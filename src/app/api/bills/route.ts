import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, lte, ne, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  bills,
  brokers,
  companySettings,
  drivers,
  trips,
  truckOwners,
  vehicles,
} from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { addDaysIsoDate, ApiError, handleApiError, todayIsoDate } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { calculateBillAmounts, toNum } from "@/lib/calculations";

const createBillSchema = z.object({
  billDate: z.string().default(todayIsoDate()),
  dueDate: z.string().optional(),
  payeeType: z.enum(["OWNER", "BROKER"]).default("OWNER"),
  ownerId: z.coerce.number().int().nullable().optional(),
  brokerId: z.coerce.number().int().nullable().optional(),
  tripId: z.coerce.number().int().nullable().optional(),
  vehicleNumber: z.string().optional().default(""),
  driverName: z.string().optional().default(""),
  loadingLocation: z.string().optional().default(""),
  unloadingLocation: z.string().optional().default(""),
  truckHireAmount: z.coerce.number().min(0),
  additionalCharges: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
  tdsApplicable: z.boolean().default(true),
  tdsRate: z.coerce.number().min(0).max(30).optional(),
  remarks: z.string().optional().default(""),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status")?.trim();
    const from = searchParams.get("from")?.trim();
    const to = searchParams.get("to")?.trim();

    const db = await getDb();
    const conditions = [];
    if (status && status !== "ALL") conditions.push(eq(bills.paymentStatus, status));
    if (from) conditions.push(gte(bills.billDate, from));
    if (to) conditions.push(lte(bills.billDate, to));
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(bills.billNumber, q),
          ilike(truckOwners.ownerName, q),
          ilike(brokers.brokerName, q),
          ilike(bills.vehicleNumber, q)
        )
      );
    }

    const rows = await db
      .select({
        id: bills.id,
        billNumber: bills.billNumber,
        billDate: bills.billDate,
        dueDate: bills.dueDate,
        payeeType: bills.payeeType,
        ownerId: bills.ownerId,
        ownerName: truckOwners.ownerName,
        ownerMobile: truckOwners.mobile,
        ownerPan: truckOwners.panNumber,
        brokerId: bills.brokerId,
        brokerName: brokers.brokerName,
        brokerMobile: brokers.mobile,
        brokerPan: brokers.panNumber,
        tripId: bills.tripId,
        tripCode: trips.tripCode,
        vehicleNumber: bills.vehicleNumber,
        driverName: bills.driverName,
        loadingLocation: bills.loadingLocation,
        unloadingLocation: bills.unloadingLocation,
        truckHireAmount: bills.truckHireAmount,
        additionalCharges: bills.additionalCharges,
        deductions: bills.deductions,
        grossAmount: bills.grossAmount,
        tdsApplicable: bills.tdsApplicable,
        tdsRate: bills.tdsRate,
        tdsAmount: bills.tdsAmount,
        netPayable: bills.netPayable,
        paidAmount: bills.paidAmount,
        balanceAmount: bills.balanceAmount,
        paymentStatus: bills.paymentStatus,
        remarks: bills.remarks,
        createdAt: bills.createdAt,
      })
      .from(bills)
      .leftJoin(truckOwners, eq(bills.ownerId, truckOwners.id))
      .leftJoin(brokers, eq(bills.brokerId, brokers.id))
      .leftJoin(trips, eq(bills.tripId, trips.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(bills.id));

    return NextResponse.json({ bills: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canCreateBills");
    const body = createBillSchema.parse(await req.json());
    const db = await getDb();

    if (body.payeeType === "OWNER" && !body.ownerId) {
      throw new ApiError("Truck Owner is required for an Owner Bill.", 400);
    }
    if (body.payeeType === "BROKER" && !body.brokerId) {
      throw new ApiError("Broker is required for a Broker Bill.", 400);
    }

    const created = await db.transaction(async (tx) => {
      const [settings] = await tx
        .select()
        .from(companySettings)
        .where(eq(companySettings.id, 1))
        .limit(1);
      if (!settings) throw new ApiError("Company settings missing.", 500);

      if (body.tripId) {
        const [dup] = await tx
          .select({ id: bills.id, billNumber: bills.billNumber })
          .from(bills)
          .where(
            and(
              eq(bills.tripId, body.tripId),
              eq(bills.payeeType, body.payeeType),
              ne(bills.paymentStatus, "Cancelled")
            )
          )
          .limit(1);
        if (dup) {
          throw new ApiError(
            `An active ${body.payeeType} bill (${dup.billNumber}) already exists for this Trip.`,
            409
          );
        }
      }

      let tdsCategory = "Individual/HUF";
      if (body.payeeType === "OWNER" && body.ownerId) {
        const [owner] = await tx
          .select()
          .from(truckOwners)
          .where(eq(truckOwners.id, body.ownerId))
          .limit(1);
        if (!owner) throw new ApiError("Truck Owner not found.", 404);
        tdsCategory = owner.tdsCategory;
      } else if (body.payeeType === "BROKER" && body.brokerId) {
        const [broker] = await tx
          .select()
          .from(brokers)
          .where(eq(brokers.id, body.brokerId))
          .limit(1);
        if (!broker) throw new ApiError("Broker not found.", 404);
        tdsCategory = broker.tdsCategory;
      }

      let vehicleNumber = body.vehicleNumber;
      let driverName = body.driverName;
      let loadingLocation = body.loadingLocation;
      let unloadingLocation = body.unloadingLocation;

      if (body.tripId) {
        const [trip] = await tx.select().from(trips).where(eq(trips.id, body.tripId)).limit(1);
        if (trip) {
          loadingLocation = loadingLocation || trip.loadingLocation;
          unloadingLocation = unloadingLocation || trip.unloadingLocation;
          if (!vehicleNumber) {
            const [veh] = await tx
              .select()
              .from(vehicles)
              .where(eq(vehicles.id, trip.vehicleId))
              .limit(1);
            if (veh) vehicleNumber = veh.vehicleNumber;
          }
          if (!driverName) {
            const [drv] = await tx
              .select()
              .from(drivers)
              .where(eq(drivers.id, trip.driverId))
              .limit(1);
            if (drv) driverName = drv.driverName;
          }
        }
      }

      let resolvedTdsRate = 0;
      if (body.tdsApplicable) {
        if (body.tdsRate !== undefined) {
          resolvedTdsRate = body.tdsRate;
        } else if (tdsCategory === "Exempt") {
          resolvedTdsRate = 0;
        } else if (tdsCategory === "Company/Firm") {
          resolvedTdsRate = toNum(settings.defaultTdsRateCompany);
        } else {
          resolvedTdsRate = toNum(settings.defaultTdsRateIndividual);
        }
      }

      const calc = calculateBillAmounts({
        truckHireAmount: body.truckHireAmount,
        additionalCharges: body.additionalCharges,
        deductions: body.deductions,
        tdsApplicable: body.tdsApplicable && resolvedTdsRate > 0,
        tdsRate: resolvedTdsRate,
      });

      const seq = settings.billNextNumber;
      const billNumber = `${settings.billPrefix}${String(seq).padStart(4, "0")}`;

      await tx
        .update(companySettings)
        .set({ billNextNumber: seq + 1, updatedAt: new Date() })
        .where(eq(companySettings.id, 1));

      const dueDate =
        body.dueDate?.trim() ||
        addDaysIsoDate(body.billDate, settings.defaultPaymentTermsDays);

      const [bill] = await tx
        .insert(bills)
        .values({
          billNumber,
          billDate: body.billDate,
          dueDate,
          payeeType: body.payeeType,
          ownerId: body.payeeType === "OWNER" ? body.ownerId ?? null : null,
          brokerId: body.payeeType === "BROKER" ? body.brokerId ?? null : null,
          tripId: body.tripId ?? null,
          vehicleNumber: vehicleNumber.trim().toUpperCase(),
          driverName: driverName.trim(),
          loadingLocation: loadingLocation.trim(),
          unloadingLocation: unloadingLocation.trim(),
          truckHireAmount: body.truckHireAmount.toFixed(2),
          additionalCharges: body.additionalCharges.toFixed(2),
          deductions: body.deductions.toFixed(2),
          grossAmount: calc.grossAmount.toFixed(2),
          tdsApplicable: body.tdsApplicable && resolvedTdsRate > 0,
          tdsRate: resolvedTdsRate.toFixed(2),
          tdsAmount: calc.tdsAmount.toFixed(2),
          netPayable: calc.netPayable.toFixed(2),
          paidAmount: "0.00",
          balanceAmount: calc.netPayable.toFixed(2),
          paymentStatus: "Unpaid",
          remarks: body.remarks.trim(),
          createdById: user.id,
          updatedById: user.id,
        })
        .returning();

      return bill;
    });

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "BILL",
      entityId: created.id,
      entityCode: created.billNumber,
      summary: `Generated Bill ${created.billNumber} (Net Payable INR ${created.netPayable}, TDS INR ${created.tdsAmount})`,
    });

    return NextResponse.json({ bill: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
