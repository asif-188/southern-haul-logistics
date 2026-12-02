import { NextRequest, NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { billPayments, bills, brokers, documents, trips } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { round2, toNum } from "@/lib/calculations";

const updateBrokerSchema = z.object({
  brokerName: z.string().min(2).optional(),
  companyName: z.string().optional(),
  mobile: z.string().min(8).optional(),
  email: z.string().optional(),
  address: z.string().optional(),
  panNumber: z.string().optional(),
  gstNumber: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  bankName: z.string().optional(),
  ifscCode: z.string().optional(),
  bankDetails: z.string().optional(),
  tdsCategory: z.enum(["Individual/HUF", "Company/Firm", "Exempt"]).optional(),
  remarks: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const brokerId = Number(id);
    if (!Number.isInteger(brokerId)) throw new ApiError("Invalid broker ID", 400);

    const db = await getDb();
    const [broker] = await db.select().from(brokers).where(eq(brokers.id, brokerId)).limit(1);
    if (!broker) throw new ApiError("Broker not found", 404);

    const [assignedTrips, brokerBills, docs] = await Promise.all([
      db.select().from(trips).where(eq(trips.brokerId, brokerId)).orderBy(desc(trips.id)),
      db.select().from(bills).where(eq(bills.brokerId, brokerId)).orderBy(desc(bills.id)),
      db.select().from(documents).where(eq(documents.entityId, brokerId)).orderBy(desc(documents.id)),
    ]);

    const billIds = brokerBills.map((b) => b.id);
    const payments =
      billIds.length > 0
        ? await db
            .select()
            .from(billPayments)
            .where(inArray(billPayments.billId, billIds))
            .orderBy(desc(billPayments.id))
        : [];

    const totalCommission = round2(
      assignedTrips
        .filter((t) => t.status !== "Cancelled")
        .reduce((s, t) => s + toNum(t.brokerCommission), 0)
    );
    const outstandingBalance = round2(
      brokerBills
        .filter((b) => b.paymentStatus !== "Cancelled")
        .reduce((s, b) => s + toNum(b.balanceAmount), 0)
    );

    return NextResponse.json({
      broker: { ...broker, totalCommission, outstandingBalance },
      trips: assignedTrips,
      bills: brokerBills,
      payments,
      documents: docs.filter((d) => d.entityType === "BROKER"),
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
    const user = await requirePermission("canManageBrokers");
    const { id } = await context.params;
    const brokerId = Number(id);
    if (!Number.isInteger(brokerId)) throw new ApiError("Invalid broker ID", 400);

    const body = updateBrokerSchema.parse(await req.json());
    const db = await getDb();
    const [existing] = await db.select().from(brokers).where(eq(brokers.id, brokerId)).limit(1);
    if (!existing) throw new ApiError("Broker not found", 404);

    const [updated] = await db
      .update(brokers)
      .set({
        ...(body.brokerName !== undefined ? { brokerName: body.brokerName.trim() } : {}),
        ...(body.companyName !== undefined ? { companyName: body.companyName.trim() } : {}),
        ...(body.mobile !== undefined ? { mobile: body.mobile.trim() } : {}),
        ...(body.email !== undefined ? { email: body.email.trim() } : {}),
        ...(body.address !== undefined ? { address: body.address.trim() } : {}),
        ...(body.panNumber !== undefined ? { panNumber: body.panNumber.trim().toUpperCase() } : {}),
        ...(body.gstNumber !== undefined ? { gstNumber: body.gstNumber.trim().toUpperCase() } : {}),
        ...(body.bankAccountNumber !== undefined
          ? { bankAccountNumber: body.bankAccountNumber.trim() }
          : {}),
        ...(body.bankName !== undefined ? { bankName: body.bankName.trim() } : {}),
        ...(body.ifscCode !== undefined ? { ifscCode: body.ifscCode.trim().toUpperCase() } : {}),
        ...(body.bankDetails !== undefined ? { bankDetails: body.bankDetails.trim() } : {}),
        ...(body.tdsCategory !== undefined ? { tdsCategory: body.tdsCategory } : {}),
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(brokers.id, brokerId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: "BROKER",
      entityId: updated.id,
      entityCode: updated.brokerCode,
      summary: `Updated Broker ${updated.brokerCode} (${updated.brokerName})`,
    });

    return NextResponse.json({ broker: updated });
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
    const brokerId = Number(id);
    if (!Number.isInteger(brokerId)) throw new ApiError("Invalid broker ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(brokers).where(eq(brokers.id, brokerId)).limit(1);
    if (!existing) throw new ApiError("Broker not found", 404);

    const [usedInTrip] = await db
      .select({ id: trips.id })
      .from(trips)
      .where(eq(trips.brokerId, brokerId))
      .limit(1);
    if (usedInTrip) {
      throw new ApiError("Cannot delete broker linked to existing trips.", 409);
    }

    await db.delete(brokers).where(eq(brokers.id, brokerId));
    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "BROKER",
      entityId: brokerId,
      entityCode: existing.brokerCode,
      summary: `Deleted Broker ${existing.brokerCode} (${existing.brokerName})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
