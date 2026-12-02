import { NextRequest, NextResponse } from "next/server";
import { desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { drivers, vehicles } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { getExpiryStatus } from "@/lib/calculations";

const driverSchema = z.object({
  driverName: z.string().min(2),
  mobile: z.string().min(8),
  alternateMobile: z.string().optional().default(""),
  address: z.string().optional().default(""),
  panNumber: z.string().optional().default(""),
  licenseNumber: z.string().min(5),
  licenseType: z.string().default("HMV"),
  licenseExpiryDate: z.string().nullable().optional(),
  assignedVehicleId: z.coerce.number().int().nullable().optional(),
  emergencyContact: z.string().optional().default(""),
  remarks: z.string().optional().default(""),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const db = await getDb();

    const rows = await db
      .select({
        id: drivers.id,
        driverCode: drivers.driverCode,
        driverName: drivers.driverName,
        mobile: drivers.mobile,
        alternateMobile: drivers.alternateMobile,
        address: drivers.address,
        panNumber: drivers.panNumber,
        licenseNumber: drivers.licenseNumber,
        licenseType: drivers.licenseType,
        licenseExpiryDate: drivers.licenseExpiryDate,
        assignedVehicleId: drivers.assignedVehicleId,
        assignedVehicleNumber: vehicles.vehicleNumber,
        emergencyContact: drivers.emergencyContact,
        remarks: drivers.remarks,
        createdAt: drivers.createdAt,
      })
      .from(drivers)
      .leftJoin(vehicles, eq(drivers.assignedVehicleId, vehicles.id))
      .where(
        search
          ? or(
              ilike(drivers.driverCode, `%${search}%`),
              ilike(drivers.driverName, `%${search}%`),
              ilike(drivers.mobile, `%${search}%`),
              ilike(drivers.licenseNumber, `%${search}%`)
            )
          : undefined
      )
      .orderBy(desc(drivers.id));

    const enriched = rows.map((d) => ({
      ...d,
      licenseAlert: getExpiryStatus(d.licenseExpiryDate),
    }));

    return NextResponse.json({ drivers: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageTruckers");
    const body = driverSchema.parse(await req.json());
    const db = await getDb();

    const driverCode = await generateSequentialCode("DRV-", "drivers", "driver_code");
    const [created] = await db
      .insert(drivers)
      .values({
        driverCode,
        driverName: body.driverName.trim(),
        mobile: body.mobile.trim(),
        alternateMobile: body.alternateMobile.trim(),
        address: body.address.trim(),
        panNumber: body.panNumber.trim().toUpperCase(),
        licenseNumber: body.licenseNumber.trim().toUpperCase(),
        licenseType: body.licenseType,
        licenseExpiryDate: body.licenseExpiryDate || null,
        assignedVehicleId: body.assignedVehicleId || null,
        emergencyContact: body.emergencyContact.trim(),
        remarks: body.remarks.trim(),
        createdById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "DRIVER",
      entityId: created.id,
      entityCode: created.driverCode,
      summary: `Created Driver ${created.driverCode} (${created.driverName})`,
    });

    return NextResponse.json({ driver: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
