import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import {
  brokers,
  drivers,
  loads,
  shippers,
  trips,
  truckOwners,
  vehicles,
} from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { TRIP_STATUSES } from "@/lib/constants";
import { calculateTripProfit, getExpiryStatus, toNum } from "@/lib/calculations";

const createTripSchema = z.object({
  loadId: z.coerce.number().int().positive(),
  lrNumber: z.string().optional().default(""),
  allocationSource: z.enum(["DIRECT", "BROKER"]).default("DIRECT"),
  vehicleId: z.coerce.number().int().positive(),
  ownerId: z.coerce.number().int().positive().optional(),
  driverId: z.coerce.number().int().positive(),
  brokerId: z.coerce.number().int().nullable().optional(),
  loadingLocation: z.string().min(2).optional(),
  unloadingLocation: z.string().min(2).optional(),
  loadingDate: z.string().nullable().optional(),
  unloadingDate: z.string().nullable().optional(),
  expectedDeliveryDate: z.string().nullable().optional(),
  materialDetails: z.string().optional(),
  totalWeight: z.coerce.number().min(0).optional(),
  freightAmount: z.coerce.number().min(0).optional(),
  truckHireAmount: z.coerce.number().min(0),
  brokerCommission: z.coerce.number().min(0).default(0),
  additionalExpenses: z.coerce.number().min(0).default(0),
  status: z.enum(TRIP_STATUSES).default("Truck Allocated"),
  remarks: z.string().optional().default(""),
  ewayBillNumber: z.string().optional().default(""),
  ewayBillExpiryDate: z.string().nullable().optional(),
  ownerGstVerified: z.boolean().default(false),
  gstComplianceVerified: z.boolean().default(false),
  gstComplianceRemarks: z.string().optional().default(""),
});

function vehicleStatusForTripStatus(tripStatus: string): string {
  if (["Loading Completed", "In Transit", "Reached Destination", "Unloading Pending"].includes(tripStatus)) {
    return "On Trip";
  }
  if (["Truck Pending", "Truck Allocated", "Loading Pending"].includes(tripStatus)) {
    return "Allocated";
  }
  return "Available";
}

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status")?.trim();

    const db = await getDb();
    const conditions = [];
    if (status && status !== "ALL") conditions.push(eq(trips.status, status));
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(trips.tripCode, q),
          ilike(trips.publicTrackingCode, q),
          ilike(trips.lrNumber, q),
          ilike(loads.loadCode, q),
          ilike(shippers.companyName, q),
          ilike(vehicles.vehicleNumber, q),
          ilike(drivers.driverName, q),
          ilike(trips.loadingLocation, q),
          ilike(trips.unloadingLocation, q)
        )
      );
    }

    const rows = await db
      .select({
        id: trips.id,
        tripCode: trips.tripCode,
        publicTrackingCode: trips.publicTrackingCode,
        podPublicEnabled: trips.podPublicEnabled,
        lrNumber: trips.lrNumber,
        loadId: trips.loadId,
        loadCode: loads.loadCode,
        shipperId: trips.shipperId,
        shipperName: shippers.companyName,
        shipperGst: shippers.gstNumber,
        allocationSource: trips.allocationSource,
        vehicleId: trips.vehicleId,
        vehicleNumber: vehicles.vehicleNumber,
        vehicleType: vehicles.vehicleType,
        rcNumber: vehicles.rcNumber,
        rcExpiryDate: vehicles.rcExpiryDate,
        insuranceExpiryDate: vehicles.insuranceExpiryDate,
        ownerId: trips.ownerId,
        ownerName: truckOwners.ownerName,
        ownerGst: truckOwners.gstNumber,
        driverId: trips.driverId,
        driverName: drivers.driverName,
        driverMobile: drivers.mobile,
        brokerId: trips.brokerId,
        brokerName: brokers.brokerName,
        loadingLocation: trips.loadingLocation,
        unloadingLocation: trips.unloadingLocation,
        loadingDate: trips.loadingDate,
        unloadingDate: trips.unloadingDate,
        expectedDeliveryDate: trips.expectedDeliveryDate,
        actualDeliveryDate: trips.actualDeliveryDate,
        materialDetails: trips.materialDetails,
        totalWeight: trips.totalWeight,
        unloadingWeight: trips.unloadingWeight,
        packageCount: trips.packageCount,
        unitRate: trips.unitRate,
        shipperRate: trips.shipperRate,
        freightAmount: trips.freightAmount,
        truckHireAmount: trips.truckHireAmount,
        billAmount: trips.billAmount,
        advanceAmount: trips.advanceAmount,
        paidAdvanceDate: trips.paidAdvanceDate,
        tdsDeduction: trips.tdsDeduction,
        deductionAmount: trips.deductionAmount,
        balanceAmt: trips.balanceAmt,
        paidPodAmount: trips.paidPodAmount,
        podDate: trips.podDate,
        finalBalance: trips.finalBalance,
        brokerCommission: trips.brokerCommission,
        additionalExpenses: trips.additionalExpenses,
        status: trips.status,
        remarks: trips.remarks,
        ewayBillNumber: trips.ewayBillNumber,
        ewayBillExpiryDate: trips.ewayBillExpiryDate,
        ownerGstVerified: trips.ownerGstVerified,
        gstComplianceVerified: trips.gstComplianceVerified,
        gstComplianceRemarks: trips.gstComplianceRemarks,
        createdAt: trips.createdAt,
      })
      .from(trips)
      .leftJoin(loads, eq(trips.loadId, loads.id))
      .leftJoin(shippers, eq(trips.shipperId, shippers.id))
      .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
      .leftJoin(truckOwners, eq(trips.ownerId, truckOwners.id))
      .leftJoin(drivers, eq(trips.driverId, drivers.id))
      .leftJoin(brokers, eq(trips.brokerId, brokers.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(trips.id));

    const enriched = rows.map((t) => ({
      ...t,
      grossProfit: calculateTripProfit({
        freightAmount: toNum(t.freightAmount),
        truckHireAmount: toNum(t.truckHireAmount),
        brokerCommission: toNum(t.brokerCommission),
        additionalExpenses: toNum(t.additionalExpenses),
      }),
      ewayBillAlert: getExpiryStatus(t.ewayBillExpiryDate),
      rcAlert: getExpiryStatus(t.rcExpiryDate),
      insuranceAlert: getExpiryStatus(t.insuranceExpiryDate),
    }));

    return NextResponse.json({ trips: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageTrips");
    const body = createTripSchema.parse(await req.json());
    const db = await getDb();

    if (body.allocationSource === "BROKER" && !body.brokerId) {
      throw new ApiError("Please select a Broker when allocating through a Broker.", 400);
    }

    const created = await db.transaction(async (tx) => {
      const [load] = await tx.select().from(loads).where(eq(loads.id, body.loadId)).limit(1);
      if (!load) throw new ApiError("Selected Load not found.", 404);
      if (load.status === "Cancelled") {
        throw new ApiError("Cannot create a trip for a cancelled Load.", 409);
      }

      const [vehicle] = await tx
        .select()
        .from(vehicles)
        .where(eq(vehicles.id, body.vehicleId))
        .limit(1);
      if (!vehicle) throw new ApiError("Selected Vehicle not found.", 404);
      if (vehicle.status !== "Available") {
        throw new ApiError(
          `Vehicle ${vehicle.vehicleNumber} is currently ${vehicle.status} and cannot be allocated.`,
          409
        );
      }

      const resolvedOwnerId = body.ownerId ?? vehicle.ownerId;
      const [owner] = await tx
        .select()
        .from(truckOwners)
        .where(eq(truckOwners.id, resolvedOwnerId))
        .limit(1);
      if (!owner) throw new ApiError("Truck Owner not found.", 404);

      const [driver] = await tx
        .select()
        .from(drivers)
        .where(eq(drivers.id, body.driverId))
        .limit(1);
      if (!driver) throw new ApiError("Driver not found.", 404);

      if (body.allocationSource === "BROKER" && body.brokerId) {
        const [broker] = await tx
          .select()
          .from(brokers)
          .where(eq(brokers.id, body.brokerId))
          .limit(1);
        if (!broker) throw new ApiError("Selected Broker not found.", 404);
      }

      const tripCode = await generateSequentialCode("TRP-", "trips", "trip_code", tx);

      const [newTrip] = await tx
        .insert(trips)
        .values({
          tripCode,
          publicTrackingCode: `SHL-${tripCode}`,
          podPublicEnabled: true,
          lrNumber: body.lrNumber.trim().toUpperCase(),
          loadId: load.id,
          shipperId: load.shipperId,
          allocationSource: body.allocationSource,
          vehicleId: vehicle.id,
          ownerId: owner.id,
          driverId: driver.id,
          brokerId: body.allocationSource === "BROKER" ? body.brokerId ?? null : null,
          loadingLocation: (body.loadingLocation || load.pickupLocation).trim(),
          unloadingLocation: (body.unloadingLocation || load.deliveryLocation).trim(),
          loadingDate: body.loadingDate || load.expectedLoadingDate || null,
          unloadingDate: body.unloadingDate || null,
          expectedDeliveryDate: body.expectedDeliveryDate || load.expectedDeliveryDate || null,
          materialDetails: (body.materialDetails || load.materialDescription).trim(),
          totalWeight: (body.totalWeight ?? toNum(load.weightTons)).toFixed(2),
          freightAmount: (body.freightAmount ?? toNum(load.totalFreight)).toFixed(2),
          truckHireAmount: body.truckHireAmount.toFixed(2),
          brokerCommission:
            body.allocationSource === "BROKER" ? body.brokerCommission.toFixed(2) : "0.00",
          additionalExpenses: body.additionalExpenses.toFixed(2),
          status: body.status,
          remarks: body.remarks.trim(),
          ewayBillNumber: body.ewayBillNumber.trim().toUpperCase(),
          ewayBillExpiryDate: body.ewayBillExpiryDate || null,
          ownerGstVerified: body.ownerGstVerified,
          gstComplianceVerified: body.gstComplianceVerified,
          gstComplianceRemarks: body.gstComplianceRemarks.trim(),
          createdById: user.id,
          updatedById: user.id,
        })
        .returning();

      // Update Vehicle status atomically
      const nextVehicleStatus = vehicleStatusForTripStatus(body.status);
      await tx
        .update(vehicles)
        .set({ status: nextVehicleStatus, updatedById: user.id, updatedAt: new Date() })
        .where(eq(vehicles.id, vehicle.id));

      // Advance Load status if still pending allocation
      if (["New", "Pending Truck Allocation"].includes(load.status)) {
        await tx
          .update(loads)
          .set({ status: "Truck Allocated", updatedById: user.id, updatedAt: new Date() })
          .where(eq(loads.id, load.id));
      }

      return newTrip;
    });

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "TRIP",
      entityId: created.id,
      entityCode: created.tripCode,
      summary: `Created Trip ${created.tripCode} (${created.loadingLocation} -> ${created.unloadingLocation})`,
    });

    return NextResponse.json({ trip: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
