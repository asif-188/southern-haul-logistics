import { NextResponse } from "next/server";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";

export async function GET() {
  try {
    await requireAdmin();
    const db = await getDb();

    const [
      companySettings,
      leads,
      shippers,
      truckOwners,
      vehicles,
      drivers,
      brokers,
      loads,
      trips,
      invoices,
      invoicePayments,
      bills,
      billPayments,
      documents,
      auditLogs,
    ] = await Promise.all([
      db.select().from(schema.companySettings),
      db.select().from(schema.leads),
      db.select().from(schema.shippers),
      db.select().from(schema.truckOwners),
      db.select().from(schema.vehicles),
      db.select().from(schema.drivers),
      db.select().from(schema.brokers),
      db.select().from(schema.loads),
      db.select().from(schema.trips),
      db.select().from(schema.invoices),
      db.select().from(schema.invoicePayments),
      db.select().from(schema.bills),
      db.select().from(schema.billPayments),
      db.select().from(schema.documents),
      db.select().from(schema.auditLogs),
    ]);

    const backup = {
      exportedAt: new Date().toISOString(),
      version: "1.0",
      tables: {
        companySettings,
        leads,
        shippers,
        truckOwners,
        vehicles,
        drivers,
        brokers,
        loads,
        trips,
        invoices,
        invoicePayments,
        bills,
        billPayments,
        documents,
        auditLogs,
      },
    };

    return new NextResponse(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="freightflow-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
