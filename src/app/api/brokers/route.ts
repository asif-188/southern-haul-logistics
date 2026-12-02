import { NextRequest, NextResponse } from "next/server";
import { desc, eq, ilike, ne, or } from "drizzle-orm";
import { z } from "zod";
import { generateSequentialCode, getDb } from "@/db";
import { bills, brokers, trips } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { round2, toNum } from "@/lib/calculations";

const brokerSchema = z.object({
  brokerName: z.string().min(2),
  companyName: z.string().optional().default(""),
  mobile: z.string().min(8),
  email: z.string().optional().default(""),
  address: z.string().optional().default(""),
  panNumber: z.string().optional().default(""),
  gstNumber: z.string().optional().default(""),
  bankAccountNumber: z.string().optional().default(""),
  bankName: z.string().optional().default(""),
  ifscCode: z.string().optional().default(""),
  bankDetails: z.string().optional().default(""),
  tdsCategory: z.enum(["Individual/HUF", "Company/Firm", "Exempt"]).default("Company/Firm"),
  remarks: z.string().optional().default(""),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const db = await getDb();

    const rows = await db
      .select()
      .from(brokers)
      .where(
        search
          ? or(
              ilike(brokers.brokerCode, `%${search}%`),
              ilike(brokers.brokerName, `%${search}%`),
              ilike(brokers.companyName, `%${search}%`),
              ilike(brokers.mobile, `%${search}%`)
            )
          : undefined
      )
      .orderBy(desc(brokers.id));

    const [brokerTrips, brokerBills] = await Promise.all([
      db.select().from(trips).where(ne(trips.status, "Cancelled")),
      db.select().from(bills).where(ne(bills.paymentStatus, "Cancelled")),
    ]);

    const enriched = rows.map((b) => {
      const assignedTrips = brokerTrips.filter((t) => t.brokerId === b.id);
      const totalCommission = round2(
        assignedTrips.reduce((s, t) => s + toNum(t.brokerCommission), 0)
      );
      const bBills = brokerBills.filter((bill) => bill.brokerId === b.id);
      const outstandingBalance = round2(
        bBills.reduce((s, bill) => s + toNum(bill.balanceAmount), 0)
      );
      return {
        ...b,
        tripCount: assignedTrips.length,
        totalCommission,
        outstandingBalance,
      };
    });

    return NextResponse.json({ brokers: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageBrokers");
    const body = brokerSchema.parse(await req.json());
    const db = await getDb();

    const brokerCode = await generateSequentialCode("BRK-", "brokers", "broker_code");
    const [created] = await db
      .insert(brokers)
      .values({
        brokerCode,
        brokerName: body.brokerName.trim(),
        companyName: body.companyName.trim(),
        mobile: body.mobile.trim(),
        email: body.email.trim(),
        address: body.address.trim(),
        panNumber: body.panNumber.trim().toUpperCase(),
        gstNumber: body.gstNumber.trim().toUpperCase(),
        bankAccountNumber: body.bankAccountNumber.trim(),
        bankName: body.bankName.trim(),
        ifscCode: body.ifscCode.trim().toUpperCase(),
        bankDetails: body.bankDetails.trim(),
        tdsCategory: body.tdsCategory,
        remarks: body.remarks.trim(),
        createdById: user.id,
        updatedById: user.id,
      })
      .returning();

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "BROKER",
      entityId: created.id,
      entityCode: created.brokerCode,
      summary: `Created Broker ${created.brokerCode} (${created.brokerName})`,
    });

    return NextResponse.json({ broker: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
