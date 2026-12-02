import { NextResponse } from "next/server";
import { desc, ne } from "drizzle-orm";
import { getDb } from "@/db";
import {
  billPayments,
  bills,
  invoicePayments,
  invoices,
  shippers,
  trips,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { calculateTripProfit, round2, toNum } from "@/lib/calculations";

export async function GET() {
  try {
    await requireUser();
    const db = await getDb();

    const [activeInvoices, activeBills, activeTrips, allShippers, invPmts, billPmts] =
      await Promise.all([
        db.select().from(invoices).where(ne(invoices.status, "Cancelled")),
        db.select().from(bills).where(ne(bills.paymentStatus, "Cancelled")),
        db.select().from(trips).where(ne(trips.status, "Cancelled")).orderBy(desc(trips.id)),
        db.select().from(shippers),
        db.select().from(invoicePayments),
        db.select().from(billPayments),
      ]);

    const shipperMap = new Map(allShippers.map((s) => [s.id, s.companyName]));

    const sales = {
      invoiceCount: activeInvoices.length,
      totalSales: round2(activeInvoices.reduce((s, i) => s + toNum(i.totalAmount), 0)),
      taxableSales: round2(activeInvoices.reduce((s, i) => s + toNum(i.taxableAmount), 0)),
      gstCollected: round2(
        activeInvoices.reduce(
          (s, i) => s + toNum(i.cgstAmount) + toNum(i.sgstAmount) + toNum(i.igstAmount),
          0
        )
      ),
      paymentsReceived: round2(invPmts.reduce((s, p) => s + toNum(p.amount), 0)),
      receivables: round2(activeInvoices.reduce((s, i) => s + toNum(i.balanceAmount), 0)),
    };

    const purchases = {
      billCount: activeBills.length,
      ownerBillsCount: activeBills.filter((b) => b.payeeType === "OWNER").length,
      brokerBillsCount: activeBills.filter((b) => b.payeeType === "BROKER").length,
      totalPurchases: round2(activeBills.reduce((s, b) => s + toNum(b.grossAmount), 0)),
      tdsDeducted: round2(activeBills.reduce((s, b) => s + toNum(b.tdsAmount), 0)),
      netPayableTotal: round2(activeBills.reduce((s, b) => s + toNum(b.netPayable), 0)),
      paymentsMade: round2(billPmts.reduce((s, p) => s + toNum(p.amount), 0)),
      payables: round2(activeBills.reduce((s, b) => s + toNum(b.balanceAmount), 0)),
    };

    // Trip-level profitability (single count per trip)
    const tripProfitability = activeTrips.map((t) => {
      const revenue = toNum(t.freightAmount);
      const hire = toNum(t.truckHireAmount);
      const commission = toNum(t.brokerCommission);
      const expenses = toNum(t.additionalExpenses);
      const profit = calculateTripProfit({
        freightAmount: revenue,
        truckHireAmount: hire,
        brokerCommission: commission,
        additionalExpenses: expenses,
      });
      return {
        tripId: t.id,
        tripCode: t.tripCode,
        shipperId: t.shipperId,
        shipperName: shipperMap.get(t.shipperId) ?? "Unknown",
        route: `${t.loadingLocation} -> ${t.unloadingLocation}`,
        date: t.loadingDate || t.createdAt.toISOString().slice(0, 10),
        revenue,
        truckHire: hire,
        brokerCommission: commission,
        additionalExpenses: expenses,
        grossProfit: profit,
      };
    });

    // Shipper-level profitability
    const shipperProfitMap = new Map<
      number,
      { shipperId: number; shipperName: string; trips: number; revenue: number; cost: number; profit: number }
    >();
    for (const tp of tripProfitability) {
      const cur = shipperProfitMap.get(tp.shipperId) ?? {
        shipperId: tp.shipperId,
        shipperName: tp.shipperName,
        trips: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };
      cur.trips += 1;
      cur.revenue = round2(cur.revenue + tp.revenue);
      cur.cost = round2(cur.cost + tp.truckHire + tp.brokerCommission + tp.additionalExpenses);
      cur.profit = round2(cur.profit + tp.grossProfit);
      shipperProfitMap.set(tp.shipperId, cur);
    }

    // Monthly profitability
    const monthlyMap = new Map<
      string,
      { month: string; trips: number; revenue: number; cost: number; profit: number }
    >();
    for (const tp of tripProfitability) {
      const month = String(tp.date).slice(0, 7);
      const cur = monthlyMap.get(month) ?? {
        month,
        trips: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };
      cur.trips += 1;
      cur.revenue = round2(cur.revenue + tp.revenue);
      cur.cost = round2(cur.cost + tp.truckHire + tp.brokerCommission + tp.additionalExpenses);
      cur.profit = round2(cur.profit + tp.grossProfit);
      monthlyMap.set(month, cur);
    }

    const overallGrossProfit = round2(
      tripProfitability.reduce((s, t) => s + t.grossProfit, 0)
    );
    const overallFreightRevenue = round2(
      tripProfitability.reduce((s, t) => s + t.revenue, 0)
    );
    const overallTripCost = round2(
      tripProfitability.reduce(
        (s, t) => s + t.truckHire + t.brokerCommission + t.additionalExpenses,
        0
      )
    );

    return NextResponse.json({
      sales,
      purchases,
      overall: {
        totalTrips: tripProfitability.length,
        totalFreightRevenue: overallFreightRevenue,
        totalTripCost: overallTripCost,
        grossProfit: overallGrossProfit,
      },
      tripProfitability,
      shipperProfitability: Array.from(shipperProfitMap.values()),
      monthlyProfitability: Array.from(monthlyMap.values()).sort((a, b) =>
        b.month.localeCompare(a.month)
      ),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
