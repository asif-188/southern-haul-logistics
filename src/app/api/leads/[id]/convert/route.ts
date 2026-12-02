import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { leads, shippers } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { INDIAN_STATES } from "@/lib/constants";

const convertSchema = z.object({
  companyName: z.string().min(2).optional(),
  contactPerson: z.string().min(2).optional(),
  mobile: z.string().min(8).optional(),
  email: z.string().optional(),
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

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canManageShippers");
    const { id } = await context.params;
    const leadId = Number(id);
    if (!Number.isInteger(leadId)) throw new ApiError("Invalid lead ID", 400);

    const body = convertSchema.parse(await req.json());
    const db = await getDb();

    const result = await db.transaction(async (tx) => {
      const [lead] = await tx.select().from(leads).where(eq(leads.id, leadId)).limit(1);
      if (!lead) throw new ApiError("Lead not found", 404);
      if (lead.convertedShipperId) {
        throw new ApiError("Lead is already converted to a Shipper.", 409);
      }

      const matchedState = INDIAN_STATES.find(
        (s) => s.name.toLowerCase() === body.state.trim().toLowerCase()
      );
      const stateCode = body.stateCode?.trim() || matchedState?.code || "27";
      const customerCode = await generateSequentialCode("SHP-", "shippers", "customer_code", tx);

      const [createdShipper] = await tx
        .insert(shippers)
        .values({
          customerCode,
          companyName: (body.companyName ?? lead.companyName).trim(),
          contactPerson: (body.contactPerson ?? lead.contactPerson).trim(),
          mobile: (body.mobile ?? lead.mobile).trim(),
          email: (body.email ?? lead.email ?? "").trim(),
          billingAddress: body.billingAddress.trim(),
          officeAddress: (body.officeAddress || lead.address || "").trim(),
          gstNumber: (body.gstNumber || lead.gstNumber || "").trim().toUpperCase(),
          panNumber: (body.panNumber || lead.panNumber || "").trim().toUpperCase(),
          state: body.state.trim(),
          stateCode,
          pinCode: body.pinCode.trim(),
          customerType: body.customerType,
          openingBalance: body.openingBalance.toFixed(2),
          paymentTerms: body.paymentTerms,
          creditLimit: body.creditLimit.toFixed(2),
          remarks: (body.remarks || lead.remarks || "").trim(),
          sourceLeadId: lead.id,
          createdById: user.id,
          updatedById: user.id,
        })
        .returning();

      const [updatedLead] = await tx
        .update(leads)
        .set({
          status: "Converted",
          convertedShipperId: createdShipper.id,
          convertedAt: new Date(),
          updatedById: user.id,
          updatedAt: new Date(),
        })
        .where(eq(leads.id, lead.id))
        .returning();

      return { shipper: createdShipper, lead: updatedLead };
    });

    await logAudit(db, {
      user,
      action: "CONVERT",
      entityType: "LEAD",
      entityId: result.lead.id,
      entityCode: result.lead.leadCode,
      summary: `Converted Lead ${result.lead.leadCode} to Shipper ${result.shipper.customerCode} (${result.shipper.companyName})`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
