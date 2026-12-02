import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { billPayments, bills } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handleApiError, todayIsoDate } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { PAYMENT_MODES } from "@/lib/constants";
import { round2, toNum } from "@/lib/calculations";

const paymentSchema = z.object({
  paymentDate: z.string().default(todayIsoDate()),
  amount: z.coerce.number().positive(),
  paymentMode: z.enum(PAYMENT_MODES).default("NEFT/RTGS"),
  referenceNumber: z.string().optional().default(""),
  remarks: z.string().optional().default(""),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canRecordPayments");
    const { id } = await context.params;
    const billId = Number(id);
    if (!Number.isInteger(billId)) throw new ApiError("Invalid bill ID", 400);

    const body = paymentSchema.parse(await req.json());
    const db = await getDb();

    const result = await db.transaction(async (tx) => {
      const [bill] = await tx.select().from(bills).where(eq(bills.id, billId)).limit(1);
      if (!bill) throw new ApiError("Bill not found", 404);
      if (bill.paymentStatus === "Cancelled") {
        throw new ApiError("Cannot record payment on a cancelled bill.", 409);
      }

      const currentBal = toNum(bill.balanceAmount);
      if (body.amount > currentBal + 0.01) {
        throw new ApiError(
          `Payment amount (${body.amount}) exceeds outstanding balance (${currentBal}).`,
          400
        );
      }

      const paymentCode = await generateSequentialCode("PAY-", "bill_payments", "payment_code", tx);
      const [payment] = await tx
        .insert(billPayments)
        .values({
          paymentCode,
          billId: bill.id,
          paymentDate: body.paymentDate,
          amount: body.amount.toFixed(2),
          paymentMode: body.paymentMode,
          referenceNumber: body.referenceNumber.trim(),
          remarks: body.remarks.trim(),
          createdById: user.id,
        })
        .returning();

      const nextPaid = round2(toNum(bill.paidAmount) + body.amount);
      const nextBalance = round2(Math.max(0, toNum(bill.netPayable) - nextPaid));
      const nextStatus = nextBalance <= 0.01 ? "Paid" : "Partially Paid";

      const [updatedBill] = await tx
        .update(bills)
        .set({
          paidAmount: nextPaid.toFixed(2),
          balanceAmount: nextBalance.toFixed(2),
          paymentStatus: nextStatus,
          updatedById: user.id,
          updatedAt: new Date(),
        })
        .where(eq(bills.id, bill.id))
        .returning();

      return { payment, bill: updatedBill };
    });

    await logAudit(db, {
      user,
      action: "PAYMENT",
      entityType: "BILL",
      entityId: result.bill.id,
      entityCode: result.bill.billNumber,
      summary: `Recorded payment ${result.payment.paymentCode} of INR ${result.payment.amount} against ${result.bill.billNumber}`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
