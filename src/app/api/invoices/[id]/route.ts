import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  companySettings,
  documents,
  invoicePayments,
  invoices,
  loads,
  shippers,
  trips,
} from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { toNum } from "@/lib/calculations";

const patchInvoiceSchema = z.object({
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
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId)) throw new ApiError("Invalid invoice ID", 400);

    const db = await getDb();
    const [invoice] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoiceId))
      .limit(1);
    if (!invoice) throw new ApiError("Invoice not found", 404);

    const [shipperRows, settingsRows, payments, docs, loadRows, tripRows] = await Promise.all([
      db.select().from(shippers).where(eq(shippers.id, invoice.shipperId)).limit(1),
      db.select().from(companySettings).where(eq(companySettings.id, 1)).limit(1),
      db
        .select()
        .from(invoicePayments)
        .where(eq(invoicePayments.invoiceId, invoiceId))
        .orderBy(desc(invoicePayments.id)),
      db
        .select()
        .from(documents)
        .where(and(eq(documents.entityType, "INVOICE"), eq(documents.entityId, invoiceId)))
        .orderBy(desc(documents.id)),
      invoice.loadId
        ? db.select().from(loads).where(eq(loads.id, invoice.loadId)).limit(1)
        : Promise.resolve([]),
      invoice.tripId
        ? db.select().from(trips).where(eq(trips.id, invoice.tripId)).limit(1)
        : Promise.resolve([]),
    ]);

    const trip = tripRows[0] ?? null;
    const load = loadRows[0] ?? null;

    const enrichedInvoice = {
      ...invoice,
      lrNumber: invoice.lrNumber || trip?.lrNumber || "",
      tripCode: trip?.tripCode || "",
      materialDescription: invoice.materialDescription || trip?.materialDetails || load?.materialDescription || "",
      rate:
        toNum(invoice.rate) > 0
          ? invoice.rate
          : load
          ? load.rateType === "PER_TON"
            ? load.ratePerTon
            : load.flatRate
          : invoice.freightAmount,
    };

    return NextResponse.json({
      invoice: enrichedInvoice,
      shipper: shipperRows[0] ?? null,
      company: settingsRows[0] ?? null,
      load,
      trip,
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
    const user = await requirePermission("canCreateInvoices");
    const { id } = await context.params;
    const invoiceId = Number(id);
    if (!Number.isInteger(invoiceId)) throw new ApiError("Invalid invoice ID", 400);

    const body = patchInvoiceSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoiceId))
      .limit(1);
    if (!existing) throw new ApiError("Invoice not found", 404);

    if (body.action === "CANCEL") {
      if (toNum(existing.paidAmount) > 0) {
        throw new ApiError(
          "Cannot cancel an invoice that already has recorded payments.",
          409
        );
      }
      const [cancelled] = await db
        .update(invoices)
        .set({
          status: "Cancelled",
          balanceAmount: "0.00",
          remarks: body.remarks ?? existing.remarks,
          updatedById: user.id,
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, invoiceId))
        .returning();

      await logAudit(db, {
        user,
        action: "STATUS_CHANGE",
        entityType: "INVOICE",
        entityId: cancelled.id,
        entityCode: cancelled.invoiceNumber,
        summary: `Cancelled Invoice ${cancelled.invoiceNumber}`,
      });

      return NextResponse.json({ invoice: cancelled });
    }

    const [updated] = await db
      .update(invoices)
      .set({
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        ...(body.dueDate !== undefined ? { dueDate: body.dueDate } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId))
      .returning();

    return NextResponse.json({ invoice: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
