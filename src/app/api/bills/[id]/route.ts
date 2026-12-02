import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  billPayments,
  bills,
  brokers,
  companySettings,
  documents,
  trips,
  truckOwners,
} from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { toNum } from "@/lib/calculations";

const patchBillSchema = z.object({
  action: z.enum(["CANCEL"]).optional(),
  remarks: z.string().optional(),
  dueDate: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const billId = Number(id);
    if (!Number.isInteger(billId)) throw new ApiError("Invalid bill ID", 400);

    const db = await getDb();
    const [bill] = await db.select().from(bills).where(eq(bills.id, billId)).limit(1);
    if (!bill) throw new ApiError("Bill not found", 404);

    const [ownerRows, brokerRows, settingsRows, payments, docs, tripRows] = await Promise.all([
      bill.ownerId
        ? db.select().from(truckOwners).where(eq(truckOwners.id, bill.ownerId)).limit(1)
        : Promise.resolve([]),
      bill.brokerId
        ? db.select().from(brokers).where(eq(brokers.id, bill.brokerId)).limit(1)
        : Promise.resolve([]),
      db.select().from(companySettings).where(eq(companySettings.id, 1)).limit(1),
      db
        .select()
        .from(billPayments)
        .where(eq(billPayments.billId, billId))
        .orderBy(desc(billPayments.id)),
      db
        .select()
        .from(documents)
        .where(and(eq(documents.entityType, "BILL"), eq(documents.entityId, billId)))
        .orderBy(desc(documents.id)),
      bill.tripId
        ? db.select().from(trips).where(eq(trips.id, bill.tripId)).limit(1)
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      bill,
      owner: ownerRows[0] ?? null,
      broker: brokerRows[0] ?? null,
      company: settingsRows[0] ?? null,
      trip: tripRows[0] ?? null,
      payments,
      documents: docs,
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
    const user = await requirePermission("canCreateBills");
    const { id } = await context.params;
    const billId = Number(id);
    if (!Number.isInteger(billId)) throw new ApiError("Invalid bill ID", 400);

    const body = patchBillSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db.select().from(bills).where(eq(bills.id, billId)).limit(1);
    if (!existing) throw new ApiError("Bill not found", 404);

    if (body.action === "CANCEL") {
      if (toNum(existing.paidAmount) > 0) {
        throw new ApiError("Cannot cancel a bill that already has recorded payments.", 409);
      }
      const [cancelled] = await db
        .update(bills)
        .set({
          paymentStatus: "Cancelled",
          balanceAmount: "0.00",
          remarks: body.remarks ?? existing.remarks,
          updatedById: user.id,
          updatedAt: new Date(),
        })
        .where(eq(bills.id, billId))
        .returning();

      await logAudit(db, {
        user,
        action: "STATUS_CHANGE",
        entityType: "BILL",
        entityId: cancelled.id,
        entityCode: cancelled.billNumber,
        summary: `Cancelled Bill ${cancelled.billNumber}`,
      });

      return NextResponse.json({ bill: cancelled });
    }

    const [updated] = await db
      .update(bills)
      .set({
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        ...(body.dueDate !== undefined ? { dueDate: body.dueDate } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(bills.id, billId))
      .returning();

    return NextResponse.json({ bill: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
