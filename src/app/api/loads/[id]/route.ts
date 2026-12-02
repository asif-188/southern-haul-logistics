import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { documents, loads, shippers, trips } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { LOAD_STATUSES } from "@/lib/constants";
import { calculateLoadFreight, toNum } from "@/lib/calculations";

const updateLoadSchema = z.object({
  loadDate: z.string().optional(),
  shipperId: z.coerce.number().int().positive().optional(),
  pickupLocation: z.string().min(2).optional(),
  loadingAddress: z.string().min(2).optional(),
  deliveryLocation: z.string().min(2).optional(),
  unloadingAddress: z.string().min(2).optional(),
  materialDescription: z.string().min(2).optional(),
  quantity: z.string().optional(),
  weightTons: z.coerce.number().min(0).optional(),
  numberOfPackages: z.coerce.number().int().nullable().optional(),
  expectedLoadingDate: z.string().nullable().optional(),
  expectedDeliveryDate: z.string().nullable().optional(),
  rateType: z.enum(["FLAT", "PER_TON"]).optional(),
  flatRate: z.coerce.number().min(0).optional(),
  ratePerTon: z.coerce.number().min(0).optional(),
  additionalCharges: z.coerce.number().min(0).optional(),
  deductions: z.coerce.number().min(0).optional(),
  specialInstructions: z.string().optional(),
  referenceNumber: z.string().optional(),
  remarks: z.string().optional(),
  status: z.enum(LOAD_STATUSES).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const loadId = Number(id);
    if (!Number.isInteger(loadId)) throw new ApiError("Invalid load ID", 400);

    const db = await getDb();
    const [load] = await db.select().from(loads).where(eq(loads.id, loadId)).limit(1);
    if (!load) throw new ApiError("Load not found", 404);

    const [loadTrips, docs] = await Promise.all([
      db.select().from(trips).where(eq(trips.loadId, loadId)).orderBy(desc(trips.id)),
      db.select().from(documents).where(eq(documents.entityId, loadId)).orderBy(desc(documents.id)),
    ]);

    return NextResponse.json({
      load,
      trips: loadTrips,
      documents: docs.filter((d) => d.entityType === "LOAD"),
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
    const user = await requirePermission("canManageLoads");
    const { id } = await context.params;
    const loadId = Number(id);
    if (!Number.isInteger(loadId)) throw new ApiError("Invalid load ID", 400);

    const body = updateLoadSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db.select().from(loads).where(eq(loads.id, loadId)).limit(1);
    if (!existing) throw new ApiError("Load not found", 404);

    let shipperName = existing.shipperName;
    let shipperGst = existing.shipperGst ?? "";
    if (body.shipperId && body.shipperId !== existing.shipperId) {
      const [s] = await db.select().from(shippers).where(eq(shippers.id, body.shipperId)).limit(1);
      if (!s) throw new ApiError("Shipper not found", 404);
      shipperName = s.companyName;
      shipperGst = s.gstNumber || "";
    }

    const rateType = (body.rateType ?? existing.rateType) as "FLAT" | "PER_TON";
    const flatRate = body.flatRate ?? toNum(existing.flatRate);
    const ratePerTon = body.ratePerTon ?? toNum(existing.ratePerTon);
    const weightTons = body.weightTons ?? toNum(existing.weightTons);
    const additionalCharges = body.additionalCharges ?? toNum(existing.additionalCharges);
    const deductions = body.deductions ?? toNum(existing.deductions);

    const totalFreight = calculateLoadFreight({
      rateType,
      flatRate,
      ratePerTon,
      weightTons,
      additionalCharges,
      deductions,
    });

    const [updated] = await db
      .update(loads)
      .set({
        ...(body.loadDate !== undefined ? { loadDate: body.loadDate } : {}),
        ...(body.shipperId !== undefined ? { shipperId: body.shipperId, shipperName, shipperGst } : {}),
        ...(body.pickupLocation !== undefined ? { pickupLocation: body.pickupLocation.trim() } : {}),
        ...(body.loadingAddress !== undefined ? { loadingAddress: body.loadingAddress.trim() } : {}),
        ...(body.deliveryLocation !== undefined ? { deliveryLocation: body.deliveryLocation.trim() } : {}),
        ...(body.unloadingAddress !== undefined ? { unloadingAddress: body.unloadingAddress.trim() } : {}),
        ...(body.materialDescription !== undefined
          ? { materialDescription: body.materialDescription.trim() }
          : {}),
        ...(body.quantity !== undefined ? { quantity: body.quantity.trim() } : {}),
        weightTons: weightTons.toFixed(2),
        ...(body.numberOfPackages !== undefined ? { numberOfPackages: body.numberOfPackages } : {}),
        ...(body.expectedLoadingDate !== undefined
          ? { expectedLoadingDate: body.expectedLoadingDate || null }
          : {}),
        ...(body.expectedDeliveryDate !== undefined
          ? { expectedDeliveryDate: body.expectedDeliveryDate || null }
          : {}),
        rateType,
        flatRate: flatRate.toFixed(2),
        ratePerTon: ratePerTon.toFixed(2),
        additionalCharges: additionalCharges.toFixed(2),
        deductions: deductions.toFixed(2),
        totalFreight: totalFreight.toFixed(2),
        ...(body.specialInstructions !== undefined
          ? { specialInstructions: body.specialInstructions.trim() }
          : {}),
        ...(body.referenceNumber !== undefined ? { referenceNumber: body.referenceNumber.trim() } : {}),
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(loads.id, loadId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: "LOAD",
      entityId: updated.id,
      entityCode: updated.loadCode,
      summary: `Updated Load ${updated.loadCode} (${updated.status})`,
    });

    return NextResponse.json({ load: updated });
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
    const loadId = Number(id);
    if (!Number.isInteger(loadId)) throw new ApiError("Invalid load ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(loads).where(eq(loads.id, loadId)).limit(1);
    if (!existing) throw new ApiError("Load not found", 404);

    const [linkedTrip] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(eq(trips.loadId, loadId))
      .limit(1);
    if (linkedTrip) {
      throw new ApiError("Cannot delete a Load that has assigned trips.", 409);
    }

    await db.delete(loads).where(eq(loads.id, loadId));
    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "LOAD",
      entityId: loadId,
      entityCode: existing.loadCode,
      summary: `Deleted Load ${existing.loadCode}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
