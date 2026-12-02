import { NextRequest, NextResponse } from "next/server";
import { desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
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
import { INDIAN_STATES } from "@/lib/constants";
import { round2, toNum } from "@/lib/calculations";

const updateShipperSchema = z.object({
  companyName: z.string().min(2).optional(),
  contactPerson: z.string().min(2).optional(),
  mobile: z.string().min(8).optional(),
  email: z.string().optional(),
  billingAddress: z.string().min(3).optional(),
  officeAddress: z.string().optional(),
  gstNumber: z.string().optional(),
  panNumber: z.string().optional(),
  state: z.string().optional(),
  stateCode: z.string().optional(),
  pinCode: z.string().optional(),
  customerType: z.string().optional(),
  openingBalance: z.coerce.number().optional(),
  paymentTerms: z.string().optional(),
  creditLimit: z.coerce.number().optional(),
  remarks: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const shipperId = Number(id);
    if (!Number.isInteger(shipperId)) throw new ApiError("Invalid shipper ID", 400);

    const db = await getDb();
    const [shipper] = await db.select().from(shippers).where(eq(shippers.id, shipperId)).limit(1);
    if (!shipper) throw new ApiError("Shipper not found", 404);

    const [shipperLoads, shipperTrips, shipperInvoices, payments, shipperDocs] = await Promise.all([
      db.select().from(loads).where(eq(loads.shipperId, shipperId)).orderBy(desc(loads.id)),
      db.select().from(trips).where(eq(trips.shipperId, shipperId)).orderBy(desc(trips.id)),
      db.select().from(invoices).where(eq(invoices.shipperId, shipperId)).orderBy(desc(invoices.id)),
      db
        .select()
        .from(invoicePayments)
        .where(eq(invoicePayments.shipperId, shipperId))
        .orderBy(desc(invoicePayments.id)),
      db
        .select()
        .from(documents)
        .where(eq(documents.entityId, shipperId))
        .orderBy(desc(documents.id)),
    ]);

    const filteredDocs = shipperDocs.filter((d) => d.entityType === "SHIPPER");
    const activeInvoiceBalance = shipperInvoices
      .filter((i) => i.status !== "Cancelled")
      .reduce((acc, i) => acc + toNum(i.balanceAmount), 0);

    const outstandingBalance = round2(toNum(shipper.openingBalance) + activeInvoiceBalance);

    return NextResponse.json({
      shipper: { ...shipper, outstandingBalance },
      loads: shipperLoads,
      trips: shipperTrips,
      invoices: shipperInvoices,
      payments,
      documents: filteredDocs,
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
    const user = await requirePermission("canManageShippers");
    const { id } = await context.params;
    const shipperId = Number(id);
    if (!Number.isInteger(shipperId)) throw new ApiError("Invalid shipper ID", 400);

    const body = updateShipperSchema.parse(await req.json());
    const db = await getDb();
    const [existing] = await db.select().from(shippers).where(eq(shippers.id, shipperId)).limit(1);
    if (!existing) throw new ApiError("Shipper not found", 404);

    let stateCode = body.stateCode;
    if (body.state && !stateCode) {
      const matched = INDIAN_STATES.find(
        (s) => s.name.toLowerCase() === body.state!.trim().toLowerCase()
      );
      if (matched) stateCode = matched.code;
    }

    const [updated] = await db
      .update(shippers)
      .set({
        ...(body.companyName !== undefined ? { companyName: body.companyName.trim() } : {}),
        ...(body.contactPerson !== undefined ? { contactPerson: body.contactPerson.trim() } : {}),
        ...(body.mobile !== undefined ? { mobile: body.mobile.trim() } : {}),
        ...(body.email !== undefined ? { email: body.email.trim() } : {}),
        ...(body.billingAddress !== undefined ? { billingAddress: body.billingAddress.trim() } : {}),
        ...(body.officeAddress !== undefined ? { officeAddress: body.officeAddress.trim() } : {}),
        ...(body.gstNumber !== undefined ? { gstNumber: body.gstNumber.trim().toUpperCase() } : {}),
        ...(body.panNumber !== undefined ? { panNumber: body.panNumber.trim().toUpperCase() } : {}),
        ...(body.state !== undefined ? { state: body.state.trim() } : {}),
        ...(stateCode !== undefined ? { stateCode: stateCode.trim() } : {}),
        ...(body.pinCode !== undefined ? { pinCode: body.pinCode.trim() } : {}),
        ...(body.customerType !== undefined ? { customerType: body.customerType } : {}),
        ...(body.openingBalance !== undefined
          ? { openingBalance: body.openingBalance.toFixed(2) }
          : {}),
        ...(body.paymentTerms !== undefined ? { paymentTerms: body.paymentTerms } : {}),
        ...(body.creditLimit !== undefined ? { creditLimit: body.creditLimit.toFixed(2) } : {}),
        ...(body.remarks !== undefined ? { remarks: body.remarks.trim() } : {}),
        updatedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(shippers.id, shipperId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: "SHIPPER",
      entityId: updated.id,
      entityCode: updated.customerCode,
      summary: `Updated Shipper ${updated.customerCode} (${updated.companyName})`,
    });

    return NextResponse.json({ shipper: updated });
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
    const shipperId = Number(id);
    if (!Number.isInteger(shipperId)) throw new ApiError("Invalid shipper ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(shippers).where(eq(shippers.id, shipperId)).limit(1);
    if (!existing) throw new ApiError("Shipper not found", 404);

    const [activeLoad] = await db
      .select({ id: loads.id })
      .from(loads)
      .where(eq(loads.shipperId, shipperId))
      .limit(1);
    if (activeLoad) {
      throw new ApiError("Cannot delete Shipper with existing loads.", 409);
    }

    const [activeInv] = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(ne(invoices.status, "Cancelled"))
      .limit(1);
    void activeInv;

    await db.delete(shippers).where(eq(shippers.id, shipperId));
    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: "SHIPPER",
      entityId: shipperId,
      entityCode: existing.customerCode,
      summary: `Deleted Shipper ${existing.customerCode} (${existing.companyName})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
