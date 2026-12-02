import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getDbMode } from "@/db";
import { companySettings } from "@/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { getStorageProviderName } from "@/lib/storage";

const settingsSchema = z.object({
  companyName: z.string().min(2),
  legalName: z.string().min(2),
  tagline: z.string().optional().default("We Level Up Your Delivery"),
  address: z.string().min(2),
  landmark: z.string().optional().default(""),
  city: z.string().min(1),
  state: z.string().min(1),
  stateCode: z.string().min(1).max(4),
  pinCode: z.string().min(1),
  gstNumber: z.string().optional().default(""),
  panNumber: z.string().optional().default(""),
  phone: z.string().min(5),
  email: z.string().email(),
  bankName: z.string().default(""),
  bankAccountNumber: z.string().default(""),
  ifscCode: z.string().default(""),
  bankBranch: z.string().default(""),
  invoicePrefix: z.string().min(1),
  invoiceNextNumber: z.coerce.number().int().min(1),
  billPrefix: z.string().min(1),
  billNextNumber: z.coerce.number().int().min(1),
  defaultGstRate: z.coerce.number().min(0).max(28),
  defaultTdsRateIndividual: z.coerce.number().min(0).max(30),
  defaultTdsRateCompany: z.coerce.number().min(0).max(30),
  defaultPaymentTermsDays: z.coerce.number().int().min(0).max(365),
  contactPerson: z.string().optional().default("Bharathi"),
  contactDesignation: z.string().optional().default("Operation Manager"),
  whatsappNumber: z.string().optional().default("919940414444"),
  googleMapsUrl: z.string().optional().default(""),
  websiteHeroHeadline: z.string().optional().default("We Level Up Your Delivery."),
  websiteHeroSubheadline: z.string().optional().default(""),
  websiteAboutText: z.string().optional().default(""),
  websiteWhyChooseText: z.string().optional().default(""),
});

export async function GET() {
  try {
    await requireUser();
    const db = await getDb();
    const [settings] = await db
      .select()
      .from(companySettings)
      .where(eq(companySettings.id, 1))
      .limit(1);

    return NextResponse.json({
      settings,
      systemInfo: {
        dbMode: getDbMode(),
        storageProvider: getStorageProviderName(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = settingsSchema.parse(await req.json());
    const db = await getDb();

    const [updated] = await db
      .update(companySettings)
      .set({
        ...body,
        defaultGstRate: body.defaultGstRate.toFixed(2),
        defaultTdsRateIndividual: body.defaultTdsRateIndividual.toFixed(2),
        defaultTdsRateCompany: body.defaultTdsRateCompany.toFixed(2),
        updatedById: admin.id,
        updatedAt: new Date(),
      })
      .where(eq(companySettings.id, 1))
      .returning();

    await logAudit(db, {
      user: admin,
      action: "UPDATE",
      entityType: "SETTINGS",
      entityId: 1,
      entityCode: "COMPANY",
      summary: "Updated company settings, GST/TDS defaults, and invoice numbering",
    });

    return NextResponse.json({ settings: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
