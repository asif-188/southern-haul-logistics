import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { documents, drivers, trips } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";

const updateDriverSchema = z.object({
  driverName: z.string().min(2).optional(),
  mobile: z.string().min(8).optional(),
  alternateMobile: z.string().optional(),
  address: z.string().optional(),
  panNumber: z.string().optional(),
  licenseNumber: z.string().min(5).optional(),
  licenseType: z.string().optional(),
  licenseExpiryDate: z.string().nullable().optional(),
  assignedVehicleId: z.coerce.number().int().nullable().optional(),
  emergencyContact: z.string().optional(),
  remarks: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const driverId = Number(id);
    if (!Number.isInteger(driverId)) throw new ApiError("Invalid driver ID", 400);

    const db = await getDb();
    const [driver] = await db.select().from(drivers).where(eq(drivers.id, driverId)).limit(1);
    if (!driver) throw new ApiError("Driver not found", 404);

    const [driverTrips, docs] = await Promise.all([
      db.select().from(trips).where(eq(trips.driverId, driverId)).orderBy(desc(trips.id)),
      db.select().from(documents).where(eq(documents.entityId, driverId)).orderBy(desc(documents.id)),
    ]);

    return NextResponse.json({
      driver,
      trips: driverTrips,
      documents: docs.filter((d) => d.entityType === "DRIVER"),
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
    const driverId = Number(id);
    if (!Number.isInteger(driverId)) throw new ApiError("Invalid driver ID", 400);

    const body = updateDriverSchema.parse(await req.json());
    const db = await getDb();
    const [existing] = await db.select().from(drivers).where(eq(drivers.id, driverId)).limit(1);
    if (!existing) throw new ApiError("Driver not found", 404);

    const [updated] = await db
      .update(drivers)
      .set({
        ...(body.driverName !== undefined ? { driverName: body.driverName.trim() } : {}),
        ...(body.mobile !== undefined ? { mobile: body.mobile.trim() } : {}),
        ...(body.alternateMobile !== undefined
          ? { alternateMobile: body.alternateMobile.trim() }
          : {}),
        ...(body.address !== undefined ? { address: body.address.trim() } : {}),
        ...(body.panNumber !== undefined ? { panNumber: body.panNumber.trim().toUpperCase() } : {}),
        ...(body.licenseNumber !== undefined
          ? { licenseNumber: body.licenseNumber.trim().toUpperCase() }
          : {}),
        ...(body.licenseType !== undefined ? { licenseType: body.licenseType } : {}),
        ...(body.licenseExpiryDate !== undefined
          ? { licenseExpiryDate: body.licenseExpiryDate || null }
          : {}),
        ...(body.assignedVehicleId !== undefined
          ? { assignedVehicleId: body.assignedVehicleId || null }
          : {}),
        ...(body.emergencyContact !== undefined
          ? { emergencyContact: body.emergencyContact.trim() }
          : {}),
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(drivers.id, driverId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: "DRIVER",
      entityId: updated.id,
      entityCode: updated.driverCode,
      summary: `Updated Driver ${updated.driverCode} (${updated.driverName})`,
    });

    return NextResponse.json({ driver: updated });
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
    const driverId = Number(id);
    if (!Number.isInteger(driverId)) throw new ApiError("Invalid driver ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(drivers).where(eq(drivers.id, driverId)).limit(1);
    if (!existing) throw new ApiError("Driver not found", 404);

    const [usedInTrip] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(eq(trips.driverId, driverId))
      .limit(1);
    if (usedInTrip) {
      throw new ApiError("Cannot delete driver linked to existing trips.", 409);
    }

    await db.delete(drivers).where(eq(drivers.id, driverId));
    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "DRIVER",
      entityId: driverId,
      entityCode: existing.driverCode,
      summary: `Deleted Driver ${existing.driverCode} (${existing.driverName})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
