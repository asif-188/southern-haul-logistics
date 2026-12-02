import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { bills, drivers, invoices, leads, shippers, trips, vehicles } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { handleApiError, todayIsoDate } from "@/lib/api-helpers";
import { computeSystemAlerts } from "@/lib/alerts";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser();
    const db = await getDb();
    const today = todayIsoDate();

    const [allDrivers, allVehicles, allTrips, allInvoices, allBills, allLeads, allShippers] =
      await Promise.all([
        db.select().from(drivers),
        db.select().from(vehicles),
        db.select().from(trips),
        db.select().from(invoices),
        db.select().from(bills),
        db.select().from(leads),
        db.select({ id: shippers.id, companyName: shippers.companyName }).from(shippers),
      ]);

    const shipperMap = new Map(allShippers.map((s) => [s.id, s.companyName]));
    const vehicleMap = new Map(allVehicles.map((v) => [v.id, v.vehicleNumber]));

    const alerts = computeSystemAlerts({
      today,
      drivers: allDrivers,
      vehicles: allVehicles,
      trips: allTrips,
      invoices: allInvoices,
      bills: allBills,
      leads: allLeads,
      shipperMap,
      vehicleMap,
    });

    return NextResponse.json(
      {
        alerts,
        count: alerts.length,
        refreshedAt: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
