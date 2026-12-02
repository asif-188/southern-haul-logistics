import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  bills,
  brokers,
  documents,
  drivers,
  invoices,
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

const updateTripSchema = z.object({
  lrNumber: z.string().optional(),
  loadingDate: z.string().nullable().optional(),
  unloadingDate: z.string().nullable().optional(),
  expectedDeliveryDate: z.string().nullable().optional(),
  actualDeliveryDate: z.string().nullable().optional(),
  totalWeight: z.coerce.number().min(0).optional(),
  unloadingWeight: z.coerce.number().min(0).optional(),
  freightAmount: z.coerce.number().min(0).optional(),
  truckHireAmount: z.coerce.number().min(0).optional(),
  brokerCommission: z.coerce.number().min(0).optional(),
  additionalExpenses: z.coerce.number().min(0).optional(),
  status: z.enum(TRIP_STATUSES).optional(),
  podPublicEnabled: z.boolean().optional(),
  podApproved: z.boolean().optional(),
  podApprovedDate: z.string().nullable().optional(),
  podDate: z.string().nullable().optional(),
  remarks: z.string().optional(),
  ewayBillNumber: z.string().optional(),
  ewayBillExpiryDate: z.string().nullable().optional(),
  ownerGstVerified: z.boolean().optional(),
  gstComplianceVerified: z.boolean().optional(),
  gstComplianceRemarks: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const tripId = Number(id);
    if (!Number.isInteger(tripId)) throw new ApiError("Invalid trip ID", 400);

    const db = await getDb();
    const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
    if (!trip) throw new ApiError("Trip not found", 404);

    const [loadRows, shipperRows, vehicleRows, ownerRows, driverRows, brokerRows, tripDocs, vehicleDocs, ownerDocs, tripInvoices, tripBills] =
      await Promise.all([
        db.select().from(loads).where(eq(loads.id, trip.loadId)).limit(1),
        db.select().from(shippers).where(eq(shippers.id, trip.shipperId)).limit(1),
        db.select().from(vehicles).where(eq(vehicles.id, trip.vehicleId)).limit(1),
        db.select().from(truckOwners).where(eq(truckOwners.id, trip.ownerId)).limit(1),
        db.select().from(drivers).where(eq(drivers.id, trip.driverId)).limit(1),
        trip.brokerId
          ? db.select().from(brokers).where(eq(brokers.id, trip.brokerId)).limit(1)
          : Promise.resolve([]),
        db.select().from(documents).where(and(eq(documents.entityType, "TRIP"), eq(documents.entityId, tripId))).orderBy(desc(documents.id)),
        db.select().from(documents).where(and(eq(documents.entityType, "VEHICLE"), eq(documents.entityId, trip.vehicleId))),
        db.select().from(documents).where(and(eq(documents.entityType, "TRUCK_OWNER"), eq(documents.entityId, trip.ownerId))),
        db.select().from(invoices).where(eq(invoices.tripId, tripId)),
        db.select().from(bills).where(eq(bills.tripId, tripId)),
      ]);

    const vehicle = vehicleRows[0] ?? null;
    const owner = ownerRows[0] ?? null;

    // Vehicle GST & Compliance Tracker (explicitly separates RC/Insurance from Owner GST proof)
    const hasRcDoc = vehicleDocs.some((d) => d.documentType === "RC Copy");
    const hasInsuranceDoc = vehicleDocs.some((d) => d.documentType === "Insurance Copy");
    const hasEwayDoc = tripDocs.some((d) => d.documentType === "E-Way Bill");
    const hasLrDoc = tripDocs.some((d) => d.documentType === "Lorry Receipt (LR)");
    const hasPodDoc = tripDocs.some((d) => d.documentType === "Proof of Delivery (POD)");
    const hasOwnerGstDoc = ownerDocs.some((d) => d.documentType === "GST Certificate");

    const gstTracker = {
      vehicleNumber: vehicle?.vehicleNumber ?? "",
      ownerName: owner?.ownerName ?? "",
      ownerGstNumber: owner?.gstNumber || null,
      ownerGstPresent: Boolean(owner?.gstNumber && owner.gstNumber.trim().length >= 15),
      ownerGstDocUploaded: hasOwnerGstDoc,
      ownerGstVerified: trip.ownerGstVerified,
      rcNumber: vehicle?.rcNumber || "",
      rcDocUploaded: hasRcDoc,
      rcExpiryDate: vehicle?.rcExpiryDate ?? null,
      rcExpiryAlert: getExpiryStatus(vehicle?.rcExpiryDate),
      insuranceDocUploaded: hasInsuranceDoc,
      insuranceExpiryDate: vehicle?.insuranceExpiryDate ?? null,
      insuranceExpiryAlert: getExpiryStatus(vehicle?.insuranceExpiryDate),
      ewayBillNumber: trip.ewayBillNumber || "",
      ewayBillExpiryDate: trip.ewayBillExpiryDate ?? null,
      ewayBillExpiryAlert: getExpiryStatus(trip.ewayBillExpiryDate),
      ewayBillDocUploaded: hasEwayDoc,
      lrDocUploaded: hasLrDoc,
      podDocUploaded: hasPodDoc,
      gstComplianceVerified: trip.gstComplianceVerified,
      gstComplianceRemarks: trip.gstComplianceRemarks || "",
      note: "Vehicle RC and Insurance verify transport fitness only; GST compliance is verified independently via Owner GSTIN/GST Certificate and E-Way Bill.",
      missingItems: [
        ...(!hasRcDoc ? ["Vehicle RC Copy document"] : []),
        ...(!hasInsuranceDoc ? ["Vehicle Insurance Copy document"] : []),
        ...(!trip.ewayBillNumber ? ["E-Way Bill Number"] : []),
        ...(!hasEwayDoc ? ["E-Way Bill document"] : []),
        ...(!hasLrDoc ? ["Lorry Receipt (LR)"] : []),
        ...(owner?.gstNumber && !hasOwnerGstDoc ? ["Owner GST Certificate upload"] : []),
      ],
    };

    const grossProfit = calculateTripProfit({
      freightAmount: toNum(trip.freightAmount),
      truckHireAmount: toNum(trip.truckHireAmount),
      brokerCommission: toNum(trip.brokerCommission),
      additionalExpenses: toNum(trip.additionalExpenses),
    });

    return NextResponse.json({
      trip: { ...trip, grossProfit },
      load: loadRows[0] ?? null,
      shipper: shipperRows[0] ?? null,
      vehicle,
      owner,
      driver: driverRows[0] ?? null,
      broker: brokerRows[0] ?? null,
      documents: tripDocs,
      gstTracker,
      invoices: tripInvoices,
      bills: tripBills,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canManageTrips");
    const { id } = await context.params;
    const tripId = Number(id);
    if (!Number.isInteger(tripId)) throw new ApiError("Invalid trip ID", 400);

    const body = updateTripSchema.parse(await req.json());
    const db = await getDb();

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(trips).where(eq(trips.id, tripId)).limit(1);
      if (!existing) throw new ApiError("Trip not found", 404);

      const nextStatus = body.status ?? existing.status;

      const [saved] = await tx
        .update(trips)
        .set({
          ...(body.lrNumber !== undefined
            ? { lrNumber: body.lrNumber.trim().toUpperCase() }
            : {}),
          ...(body.loadingDate !== undefined ? { loadingDate: body.loadingDate || null } : {}),
          ...(body.unloadingDate !== undefined ? { unloadingDate: body.unloadingDate || null } : {}),
          ...(body.expectedDeliveryDate !== undefined
            ? { expectedDeliveryDate: body.expectedDeliveryDate || null }
            : {}),
          ...(body.actualDeliveryDate !== undefined
            ? { actualDeliveryDate: body.actualDeliveryDate || null }
            : {}),
          ...(body.totalWeight !== undefined ? { totalWeight: body.totalWeight.toFixed(2) } : {}),
          ...(body.unloadingWeight !== undefined
            ? { unloadingWeight: body.unloadingWeight.toFixed(2) }
            : {}),
          ...(body.freightAmount !== undefined
            ? { freightAmount: body.freightAmount.toFixed(2) }
            : {}),
          ...(body.truckHireAmount !== undefined
            ? { truckHireAmount: body.truckHireAmount.toFixed(2) }
            : {}),
          ...(body.brokerCommission !== undefined
            ? { brokerCommission: body.brokerCommission.toFixed(2) }
            : {}),
          ...(body.additionalExpenses !== undefined
            ? { additionalExpenses: body.additionalExpenses.toFixed(2) }
            : {}),
          status: nextStatus,
          ...(body.podPublicEnabled !== undefined
            ? { podPublicEnabled: body.podPublicEnabled }
            : {}),
          ...(body.podApproved !== undefined
            ? { podApproved: body.podApproved }
            : {}),
          ...(body.podApprovedDate !== undefined
            ? { podApprovedDate: body.podApprovedDate || null }
            : {}),
          ...(body.podDate !== undefined ? { podDate: body.podDate || null } : {}),
          ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
          ...(body.ewayBillNumber !== undefined
            ? { ewayBillNumber: body.ewayBillNumber.trim().toUpperCase() }
            : {}),
          ...(body.ewayBillExpiryDate !== undefined
            ? { ewayBillExpiryDate: body.ewayBillExpiryDate || null }
            : {}),
          ...(body.ownerGstVerified !== undefined
            ? { ownerGstVerified: body.ownerGstVerified }
            : {}),
          ...(body.gstComplianceVerified !== undefined
            ? { gstComplianceVerified: body.gstComplianceVerified }
            : {}),
          ...(body.gstComplianceRemarks !== undefined
            ? { gstComplianceRemarks: body.gstComplianceRemarks.trim() }
            : {}),
          updatedById: user.id,
          updatedAt: new Date(),
        })
        .where(eq(trips.id, tripId))
        .returning();

      // Synchronize vehicle status automatically
      if (["Completed", "Cancelled"].includes(nextStatus)) {
        const otherActiveTrips = await tx
          .select({ id: trips.id })
          .from(trips)
          .where(
            and(
              eq(trips.vehicleId, existing.vehicleId),
              ne(trips.id, tripId),
              ne(trips.status, "Completed"),
              ne(trips.status, "Cancelled")
            )
          )
          .limit(1);

        if (otherActiveTrips.length === 0) {
          await tx
            .update(vehicles)
            .set({ status: "Available", updatedById: user.id, updatedAt: new Date() })
            .where(eq(vehicles.id, existing.vehicleId));
        }
      } else if (
        ["Loading Completed", "In Transit", "Reached Destination", "Unloading Pending"].includes(
          nextStatus
        )
      ) {
        await tx
          .update(vehicles)
          .set({ status: "On Trip", updatedById: user.id, updatedAt: new Date() })
          .where(eq(vehicles.id, existing.vehicleId));
      } else if (nextStatus === "Delivered") {
        // Vehicle reached & delivered, still awaits final completion/POD unless completed
        await tx
          .update(vehicles)
          .set({ status: "On Trip", updatedById: user.id, updatedAt: new Date() })
          .where(eq(vehicles.id, existing.vehicleId));
      } else {
        await tx
          .update(vehicles)
          .set({ status: "Allocated", updatedById: user.id, updatedAt: new Date() })
          .where(eq(vehicles.id, existing.vehicleId));
      }

      // Synchronize Load status from its trips
      const loadTrips = await tx.select().from(trips).where(eq(trips.loadId, existing.loadId));
      const nonCancelled = loadTrips.filter((t) => t.status !== "Cancelled");
      if (nonCancelled.length > 0) {
        let nextLoadStatus = "Truck Allocated";
        if (nonCancelled.every((t) => t.status === "Completed")) {
          nextLoadStatus = "Completed";
        } else if (nonCancelled.every((t) => ["Delivered", "Completed"].includes(t.status))) {
          nextLoadStatus = "Delivered";
        } else if (
          nonCancelled.some((t) =>
            ["Loading Completed", "In Transit", "Reached Destination", "Unloading Pending", "Delivered"].includes(
              t.status
            )
          )
        ) {
          nextLoadStatus = "In Transit";
        }
        await tx
          .update(loads)
          .set({ status: nextLoadStatus, updatedById: user.id, updatedAt: new Date() })
          .where(eq(loads.id, existing.loadId));
      }

      return saved;
    });

    await logAudit(db, {
      user,
      action: "STATUS_CHANGE",
      entityType: "TRIP",
      entityId: updated.id,
      entityCode: updated.tripCode,
      summary: `Updated Trip ${updated.tripCode} (${updated.status})`,
    });

    return NextResponse.json({ trip: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canDeleteRecords");
    const { id } = await context.params;
    const tripId = Number(id);
    if (!Number.isInteger(tripId)) throw new ApiError("Invalid trip ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
    if (!existing) throw new ApiError("Trip not found", 404);

    const [hasInvoice] = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(and(eq(invoices.tripId, tripId), ne(invoices.status, "Cancelled")))
      .limit(1);
    const [hasBill] = await db
      .select({ id: bills.id })
      .from(bills)
      .where(and(eq(bills.tripId, tripId), ne(bills.paymentStatus, "Cancelled")))
      .limit(1);

    if (hasInvoice || hasBill) {
      throw new ApiError("Cannot delete a Trip that has active invoices or bills.", 409);
    }

    await db.transaction(async (tx) => {
      await tx.delete(trips).where(eq(trips.id, tripId));
      await tx
        .update(vehicles)
        .set({ status: "Available", updatedById: user.id, updatedAt: new Date() })
        .where(eq(vehicles.id, existing.vehicleId));
    });

    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "TRIP",
      entityId: tripId,
      entityCode: existing.tripCode,
      summary: `Deleted Trip ${existing.tripCode}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
