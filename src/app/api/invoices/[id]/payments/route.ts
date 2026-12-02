import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { invoicePayments, invoices } from "@/db/schema";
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
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId)) throw new ApiError("Invalid invoice ID", 400);

    const body = paymentSchema.parse(await req.json());
    const db = await getDb();

    const result = await db.transaction(async (tx) => {
      const [inv] = await tx
        .select()
        .from(invoices)
        .where(eq(invoices.id, invoiceId))
        .limit(1);
      if (!inv) throw new ApiError("Invoice not found", 404);
      if (inv.status === "Cancelled") {
        throw new ApiError("Cannot record payment on a cancelled invoice.", 409);
      }

      const currentBal = toNum(inv.balanceAmount);
      if (body.amount > currentBal + 0.01) {
        throw new ApiError(
          `Payment amount (${body.amount}) exceeds outstanding balance (${currentBal}).`,
          400
        );
      }

      const paymentCode = await generateSequentialCode("REC-", "invoice_payments", "payment_code", tx);
      const [payment] = await tx
        .insert(invoicePayments)
        .values({
          paymentCode,
          invoiceId: inv.id,
          shipperId: inv.shipperId,
          paymentDate: body.paymentDate,
          amount: body.amount.toFixed(2),
          paymentMode: body.paymentMode,
          referenceNumber: body.referenceNumber.trim(),
          remarks: body.remarks.trim(),
          createdById: user.id,
        })
        .returning();

      const nextPaid = round2(toNum(inv.paidAmount) + body.amount);
      const nextBalance = round2(Math.max(0, toNum(inv.totalAmount) - nextPaid));
      const nextStatus = nextBalance <= 0.01 ? "Paid" : "Partially Paid";

      const [updatedInv] = await tx
        .update(invoices)
        .set({
          paidAmount: nextPaid.toFixed(2),
          balanceAmount: nextBalance.toFixed(2),
          status: nextStatus,
          updatedById: user.id,
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, inv.id))
        .returning();

      return { payment, invoice: updatedInv };
    });

    await logAudit(db, {
      user,
      action: "PAYMENT",
      entityType: "INVOICE",
      entityId: result.invoice.id,
      entityCode: result.invoice.invoiceNumber,
      summary: `Recorded receipt ${result.payment.paymentCode} of INR ${result.payment.amount} against ${result.invoice.invoiceNumber}`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
