import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, ne, or } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { invoices, shippers } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { INDIAN_STATES } from "@/lib/constants";
import { round2, toNum } from "@/lib/calculations";

const shipperSchema = z.object({
  companyName: z.string().min(2),
  contactPerson: z.string().min(2),
  mobile: z.string().min(8),
  email: z.string().optional().default(""),
  billingAddress: z.string().min(3),
  officeAddress: z.string().optional().default(""),
  gstNumber: z.string().optional().default(""),
  panNumber: z.string().optional().default(""),
  state: z.string().min(1),
  stateCode: z.string().optional(),
  pinCode: z.string().optional().default(""),
  customerType: z.string().default("Corporate"),
  openingBalance: z.coerce.number().default(0),
  paymentTerms: z.string().default("Net 30"),
  creditLimit: z.coerce.number().default(0),
  remarks: z.string().optional().default(""),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const customerType = searchParams.get("customerType")?.trim();

    const db = await getDb();
    const conditions = [];
    if (customerType && customerType !== "ALL") {
      conditions.push(eq(shippers.customerType, customerType));
    }
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(shippers.customerCode, q),
          ilike(shippers.companyName, q),
          ilike(shippers.contactPerson, q),
          ilike(shippers.mobile, q),
          ilike(shippers.gstNumber, q),
          ilike(shippers.state, q)
        )
      );
    }

    const rows = await db
      .select()
      .from(shippers)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(shippers.id));

    const activeInvoices = await db
      .select({
        shipperId: invoices.shipperId,
        balanceAmount: invoices.balanceAmount,
      })
      .from(invoices)
      .where(ne(invoices.status, "Cancelled"));

    const invoiceBalMap = new Map<number, number>();
    for (const inv of activeInvoices) {
      invoiceBalMap.set(
        inv.shipperId,
        round2((invoiceBalMap.get(inv.shipperId) ?? 0) + toNum(inv.balanceAmount))
      );
    }

    const enriched = rows.map((s) => ({
      ...s,
      outstandingBalance: round2(toNum(s.openingBalance) + (invoiceBalMap.get(s.id) ?? 0)),
    }));

    return NextResponse.json({ shippers: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageShippers");
    const body = shipperSchema.parse(await req.json());
    const db = await getDb();

    const matchedState = INDIAN_STATES.find(
      (s) => s.name.toLowerCase() === body.state.trim().toLowerCase()
    );
    const stateCode = body.stateCode?.trim() || matchedState?.code || "27";
    const customerCode = await generateSequentialCode("SHP-", "shippers", "customer_code");

    const [created] = await db
      .insert(shippers)
      .values({
        customerCode,
        companyName: body.companyName.trim(),
        contactPerson: body.contactPerson.trim(),
        mobile: body.mobile.trim(),
        email: body.email.trim(),
        billingAddress: body.billingAddress.trim(),
        officeAddress: body.officeAddress.trim(),
        gstNumber: body.gstNumber.trim().toUpperCase(),
        panNumber: body.panNumber.trim().toUpperCase(),
        state: body.state.trim(),
        stateCode,
        pinCode: body.pinCode.trim(),
        customerType: body.customerType,
        openingBalance: body.openingBalance.toFixed(2),
        paymentTerms: body.paymentTerms,
        creditLimit: body.creditLimit.toFixed(2),
        remarks: body.remarks.trim(),
        createdById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "SHIPPER",
      entityId: created.id,
      entityCode: created.customerCode,
      summary: `Created Shipper ${created.customerCode} (${created.companyName})`,
    });

    return NextResponse.json({ shipper: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
