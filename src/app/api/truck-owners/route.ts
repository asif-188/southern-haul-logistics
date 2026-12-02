import { NextRequest, NextResponse } from "next/server";
import { desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { truckOwners, vehicles } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";

const ownerSchema = z.object({
  ownerName: z.string().min(2),
  companyName: z.string().optional().default(""),
  mobile: z.string().min(8),
  email: z.string().optional().default(""),
  address: z.string().optional().default(""),
  panNumber: z.string().optional().default(""),
  gstNumber: z.string().optional().default(""),
  bankAccountName: z.string().optional().default(""),
  bankAccountNumber: z.string().optional().default(""),
  bankName: z.string().optional().default(""),
  ifscCode: z.string().optional().default(""),
  paymentDetails: z.string().optional().default(""),
  tdsCategory: z.enum(["Individual/HUF", "Company/Firm", "Exempt"]).default("Individual/HUF"),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const db = await getDb();

    const rows = await db
      .select()
      .from(truckOwners)
      .where(
        search
          ? or(
              ilike(truckOwners.ownerCode, `%${search}%`),
              ilike(truckOwners.ownerName, `%${search}%`),
              ilike(truckOwners.companyName, `%${search}%`),
              ilike(truckOwners.mobile, `%${search}%`),
              ilike(truckOwners.panNumber, `%${search}%`)
            )
          : undefined
      )
      .orderBy(desc(truckOwners.id));

    const vehicleCounts = await db
      .select({
        ownerId: vehicles.ownerId,
        count: sql<number>`count(*)::int`,
      })
      .from(vehicles)
      .groupBy(vehicles.ownerId);

    const countMap = new Map(vehicleCounts.map((v) => [v.ownerId, v.count]));
    const enriched = rows.map((o) => ({
      ...o,
      vehicleCount: countMap.get(o.id) ?? 0,
    }));

    return NextResponse.json({ owners: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageTruckers");
    const body = ownerSchema.parse(await req.json());
    const db = await getDb();

    const ownerCode = await generateSequentialCode("OWN-", "truck_owners", "owner_code");
    const [created] = await db
      .insert(truckOwners)
      .values({
        ownerCode,
        ownerName: body.ownerName.trim(),
        companyName: body.companyName.trim(),
        mobile: body.mobile.trim(),
        email: body.email.trim(),
        address: body.address.trim(),
        panNumber: body.panNumber.trim().toUpperCase(),
        gstNumber: body.gstNumber.trim().toUpperCase(),
        bankAccountName: body.bankAccountName.trim(),
        bankAccountNumber: body.bankAccountNumber.trim(),
        bankName: body.bankName.trim(),
        ifscCode: body.ifscCode.trim().toUpperCase(),
        paymentDetails: body.paymentDetails.trim(),
        tdsCategory: body.tdsCategory,
        createdById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "TRUCK_OWNER",
      entityId: created.id,
      entityCode: created.ownerCode,
      summary: `Created Truck Owner ${created.ownerCode} (${created.ownerName})`,
    });

    return NextResponse.json({ owner: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
