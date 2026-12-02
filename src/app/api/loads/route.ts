import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { loads, shippers, trips } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError, todayIsoDate } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { LOAD_STATUSES } from "@/lib/constants";
import { calculateLoadFreight } from "@/lib/calculations";

const loadSchema = z.object({
  loadDate: z.string().default(todayIsoDate()),
  shipperId: z.coerce.number().int().positive(),
  pickupLocation: z.string().min(2),
  loadingAddress: z.string().min(2),
  deliveryLocation: z.string().min(2),
  unloadingAddress: z.string().min(2),
  materialDescription: z.string().min(2),
  quantity: z.string().optional().default(""),
  weightTons: z.coerce.number().min(0).default(0),
  numberOfPackages: z.coerce.number().int().nullable().optional(),
  expectedLoadingDate: z.string().nullable().optional(),
  expectedDeliveryDate: z.string().nullable().optional(),
  rateType: z.enum(["FLAT", "PER_TON"]),
  flatRate: z.coerce.number().min(0).default(0),
  ratePerTon: z.coerce.number().min(0).default(0),
  additionalCharges: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
  specialInstructions: z.string().optional().default(""),
  referenceNumber: z.string().optional().default(""),
  remarks: z.string().optional().default(""),
  status: z.enum(LOAD_STATUSES).default("Pending Truck Allocation"),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status")?.trim();
    const shipperIdParam = searchParams.get("shipperId");

    const db = await getDb();
    const conditions = [];
    if (status && status !== "ALL") conditions.push(eq(loads.status, status));
    if (shipperIdParam && Number.isInteger(Number(shipperIdParam))) {
      conditions.push(eq(loads.shipperId, Number(shipperIdParam)));
    }
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(loads.loadCode, q),
          ilike(loads.shipperName, q),
          ilike(loads.pickupLocation, q),
          ilike(loads.deliveryLocation, q),
          ilike(loads.materialDescription, q),
          ilike(loads.referenceNumber, q)
        )
      );
    }

    const rows = await db
      .select()
      .from(loads)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(loads.id));

    const tripCounts = await db
      .select({
        loadId: trips.loadId,
        count: sql<number>`count(*)::int`,
      })
      .from(trips)
      .groupBy(trips.loadId);

    const tripMap = new Map(tripCounts.map((t) => [t.loadId, t.count]));
    const enriched = rows.map((l) => ({
      ...l,
      tripCount: tripMap.get(l.id) ?? 0,
    }));

    return NextResponse.json({ loads: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageLoads");
    const body = loadSchema.parse(await req.json());
    const db = await getDb();

    const [shipper] = await db
      .select()
      .from(shippers)
      .where(eq(shippers.id, body.shipperId))
      .limit(1);
    if (!shipper) throw new ApiError("Selected Shipper not found.", 404);

    if (body.rateType === "PER_TON" && body.weightTons <= 0) {
      throw new ApiError("Weight in Tons must be greater than 0 for Per Ton Rate.", 400);
    }

    const totalFreight = calculateLoadFreight({
      rateType: body.rateType,
      flatRate: body.flatRate,
      ratePerTon: body.ratePerTon,
      weightTons: body.weightTons,
      additionalCharges: body.additionalCharges,
      deductions: body.deductions,
    });

    const loadCode = await generateSequentialCode("LD-", "loads", "load_code");

    const [created] = await db
      .insert(loads)
      .values({
        loadCode,
        loadDate: body.loadDate,
        shipperId: shipper.id,
        shipperName: shipper.companyName,
        shipperGst: shipper.gstNumber || "",
        pickupLocation: body.pickupLocation.trim(),
        loadingAddress: body.loadingAddress.trim(),
        deliveryLocation: body.deliveryLocation.trim(),
        unloadingAddress: body.unloadingAddress.trim(),
        materialDescription: body.materialDescription.trim(),
        quantity: body.quantity.trim(),
        weightTons: body.weightTons.toFixed(2),
        numberOfPackages: body.numberOfPackages ?? null,
        expectedLoadingDate: body.expectedLoadingDate || null,
        expectedDeliveryDate: body.expectedDeliveryDate || null,
        rateType: body.rateType,
        flatRate: body.flatRate.toFixed(2),
        ratePerTon: body.ratePerTon.toFixed(2),
        additionalCharges: body.additionalCharges.toFixed(2),
        deductions: body.deductions.toFixed(2),
        totalFreight: totalFreight.toFixed(2),
        specialInstructions: body.specialInstructions.trim(),
        referenceNumber: body.referenceNumber.trim(),
        remarks: body.remarks.trim(),
        status: body.status,
        createdById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "LOAD",
      entityId: created.id,
      entityCode: created.loadCode,
      summary: `Created Load ${created.loadCode} for ${shipper.companyName} (${created.pickupLocation} -> ${created.deliveryLocation})`,
    });

    return NextResponse.json({ load: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
