import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { truckOwners, vehicles } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { VEHICLE_STATUSES } from "@/lib/constants";
import { getExpiryStatus } from "@/lib/calculations";

const vehicleSchema = z.object({
  vehicleNumber: z.string().min(4),
  vehicleType: z.string().min(2),
  capacity: z.coerce.number().positive(),
  capacityUnit: z.string().default("Ton"),
  numberOfTyres: z.coerce.number().int().min(4).max(32).default(10),
  vehicleModel: z.string().optional().default(""),
  rcNumber: z.string().optional().default(""),
  rcExpiryDate: z.string().nullable().optional(),
  insuranceExpiryDate: z.string().nullable().optional(),
  fitnessExpiryDate: z.string().nullable().optional(),
  permitExpiryDate: z.string().nullable().optional(),
  status: z.enum(VEHICLE_STATUSES).default("Available"),
  ownerId: z.coerce.number().int().positive(),
  remarks: z.string().optional().default(""),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status")?.trim();
    const ownerIdParam = searchParams.get("ownerId");

    const db = await getDb();
    const conditions = [];
    if (status && status !== "ALL") conditions.push(eq(vehicles.status, status));
    if (ownerIdParam && Number.isInteger(Number(ownerIdParam))) {
      conditions.push(eq(vehicles.ownerId, Number(ownerIdParam)));
    }
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(vehicles.vehicleNumber, q),
          ilike(vehicles.vehicleType, q),
          ilike(vehicles.vehicleModel, q),
          ilike(vehicles.rcNumber, q)
        )
      );
    }

    const rows = await db
      .select({
        id: vehicles.id,
        vehicleNumber: vehicles.vehicleNumber,
        vehicleType: vehicles.vehicleType,
        capacity: vehicles.capacity,
        capacityUnit: vehicles.capacityUnit,
        numberOfTyres: vehicles.numberOfTyres,
        vehicleModel: vehicles.vehicleModel,
        rcNumber: vehicles.rcNumber,
        rcExpiryDate: vehicles.rcExpiryDate,
        insuranceExpiryDate: vehicles.insuranceExpiryDate,
        fitnessExpiryDate: vehicles.fitnessExpiryDate,
        permitExpiryDate: vehicles.permitExpiryDate,
        status: vehicles.status,
        ownerId: vehicles.ownerId,
        ownerName: truckOwners.ownerName,
        ownerCompany: truckOwners.companyName,
        ownerGst: truckOwners.gstNumber,
        remarks: vehicles.remarks,
        createdAt: vehicles.createdAt,
      })
      .from(vehicles)
      .leftJoin(truckOwners, eq(vehicles.ownerId, truckOwners.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(vehicles.id));

    const enriched = rows.map((v) => ({
      ...v,
      rcExpiryAlert: getExpiryStatus(v.rcExpiryDate),
      insuranceExpiryAlert: getExpiryStatus(v.insuranceExpiryDate),
      fitnessExpiryAlert: getExpiryStatus(v.fitnessExpiryDate),
      permitExpiryAlert: getExpiryStatus(v.permitExpiryDate),
    }));

    return NextResponse.json({ vehicles: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageTruckers");
    const body = vehicleSchema.parse(await req.json());
    const db = await getDb();

    const [owner] = await db
      .select()
      .from(truckOwners)
      .where(eq(truckOwners.id, body.ownerId))
      .limit(1);
    if (!owner) throw new ApiError("Selected Truck Owner not found.", 404);

    const normalizedNum = body.vehicleNumber.replace(/\s+/g, "").toUpperCase();
    const [created] = await db
      .insert(vehicles)
      .values({
        vehicleNumber: normalizedNum,
        vehicleType: body.vehicleType.trim(),
        capacity: body.capacity.toFixed(2),
        capacityUnit: body.capacityUnit,
        numberOfTyres: body.numberOfTyres,
        vehicleModel: body.vehicleModel.trim(),
        rcNumber: body.rcNumber.trim().toUpperCase(),
        rcExpiryDate: body.rcExpiryDate || null,
        insuranceExpiryDate: body.insuranceExpiryDate || null,
        fitnessExpiryDate: body.fitnessExpiryDate || null,
        permitExpiryDate: body.permitExpiryDate || null,
        status: body.status,
        ownerId: body.ownerId,
        remarks: body.remarks.trim(),
        createdById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "VEHICLE",
      entityId: created.id,
      entityCode: created.vehicleNumber,
      summary: `Registered vehicle ${created.vehicleNumber} (${created.vehicleType}) under ${owner.ownerName}`,
    });

    return NextResponse.json({ vehicle: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
