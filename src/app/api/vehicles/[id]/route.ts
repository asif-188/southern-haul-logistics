import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { documents, trips, truckOwners, vehicles } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { VEHICLE_STATUSES } from "@/lib/constants";

const updateVehicleSchema = z.object({
  vehicleNumber: z.string().min(4).optional(),
  vehicleType: z.string().min(2).optional(),
  capacity: z.coerce.number().positive().optional(),
  capacityUnit: z.string().optional(),
  numberOfTyres: z.coerce.number().int().min(4).max(32).optional(),
  vehicleModel: z.string().optional(),
  rcNumber: z.string().optional(),
  rcExpiryDate: z.string().nullable().optional(),
  insuranceExpiryDate: z.string().nullable().optional(),
  fitnessExpiryDate: z.string().nullable().optional(),
  permitExpiryDate: z.string().nullable().optional(),
  status: z.enum(VEHICLE_STATUSES).optional(),
  ownerId: z.coerce.number().int().positive().optional(),
  remarks: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const vehicleId = Number(id);
    if (!Number.isInteger(vehicleId)) throw new ApiError("Invalid vehicle ID", 400);

    const db = await getDb();
    const [vehicle] = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId))
      .limit(1);
    if (!vehicle) throw new ApiError("Vehicle not found", 404);

    const [owner] = await db
      .select()
      .from(truckOwners)
      .where(eq(truckOwners.id, vehicle.ownerId))
      .limit(1);

    const [vehicleTrips, docs] = await Promise.all([
      db.select().from(trips).where(eq(trips.vehicleId, vehicleId)).orderBy(desc(trips.id)),
      db.select().from(documents).where(eq(documents.entityId, vehicleId)).orderBy(desc(documents.id)),
    ]);

    return NextResponse.json({
      vehicle,
      owner,
      trips: vehicleTrips,
      documents: docs.filter((d) => d.entityType === "VEHICLE"),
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
    const user = await requirePermission("canManageTruckers");
    const { id } = await context.params;
    const vehicleId = Number(id);
    if (!Number.isInteger(vehicleId)) throw new ApiError("Invalid vehicle ID", 400);

    const body = updateVehicleSchema.parse(await req.json());
    const db = await getDb();
    const [existing] = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId))
      .limit(1);
    if (!existing) throw new ApiError("Vehicle not found", 404);

    const [updated] = await db
      .update(vehicles)
      .set({
        ...(body.vehicleNumber !== undefined
          ? { vehicleNumber: body.vehicleNumber.replace(/\s+/g, "").toUpperCase() }
          : {}),
        ...(body.vehicleType !== undefined ? { vehicleType: body.vehicleType.trim() } : {}),
        ...(body.capacity !== undefined ? { capacity: body.capacity.toFixed(2) } : {}),
        ...(body.capacityUnit !== undefined ? { capacityUnit: body.capacityUnit } : {}),
        ...(body.numberOfTyres !== undefined ? { numberOfTyres: body.numberOfTyres } : {}),
        ...(body.vehicleModel !== undefined ? { vehicleModel: body.vehicleModel.trim() } : {}),
        ...(body.rcNumber !== undefined ? { rcNumber: body.rcNumber.trim().toUpperCase() } : {}),
        ...(body.rcExpiryDate !== undefined ? { rcExpiryDate: body.rcExpiryDate || null } : {}),
        ...(body.insuranceExpiryDate !== undefined
          ? { insuranceExpiryDate: body.insuranceExpiryDate || null }
          : {}),
        ...(body.fitnessExpiryDate !== undefined
          ? { fitnessExpiryDate: body.fitnessExpiryDate || null }
          : {}),
        ...(body.permitExpiryDate !== undefined
          ? { permitExpiryDate: body.permitExpiryDate || null }
          : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.ownerId !== undefined ? { ownerId: body.ownerId } : {}),
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(vehicles.id, vehicleId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: "VEHICLE",
      entityId: updated.id,
      entityCode: updated.vehicleNumber,
      summary: `Updated vehicle ${updated.vehicleNumber} (${updated.status})`,
    });

    return NextResponse.json({ vehicle: updated });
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
    const vehicleId = Number(id);
    if (!Number.isInteger(vehicleId)) throw new ApiError("Invalid vehicle ID", 400);

    const db = await getDb();
    const [existing] = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId))
      .limit(1);
    if (!existing) throw new ApiError("Vehicle not found", 404);

    const [usedInTrip] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(eq(trips.vehicleId, vehicleId))
      .limit(1);
    if (usedInTrip) {
      throw new ApiError("Cannot delete vehicle linked to trips. Set status to Inactive instead.", 409);
    }

    await db.delete(vehicles).where(eq(vehicles.id, vehicleId));
    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "VEHICLE",
      entityId: vehicleId,
      entityCode: existing.vehicleNumber,
      summary: `Deleted vehicle ${existing.vehicleNumber}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
