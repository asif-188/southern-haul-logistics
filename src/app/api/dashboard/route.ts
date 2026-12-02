import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  billPayments,
  bills,
  documents,
  drivers,
  invoicePayments,
  invoices,
  leads,
  loads,
  shippers,
  trips,
  vehicles,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { handleApiError, todayIsoDate } from "@/lib/api-helpers";
import { computeSystemAlerts } from "@/lib/alerts";
import { calculateTripProfit, round2, toNum } from "@/lib/calculations";

function resolveDateRange(range: string, fromParam?: string | null, toParam?: string | null) {
  const now = new Date();
  const today = todayIsoDate();

  if (range === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const yIso = y.toISOString().slice(0, 10);
    return { from: yIso, to: yIso };
  }
  if (range === "week") {
    const w = new Date(now);
    w.setDate(w.getDate() - 6);
    return { from: w.toISOString().slice(0, 10), to: today };
  }
  if (range === "month") {
    return { from: `${today.slice(0, 7)}-01`, to: today };
  }
  if (range === "custom" && fromParam && toParam) {
    return { from: fromParam, to: toParam };
  }
  return { from: today, to: today };
}

function inRange(dateVal: string | null | undefined, from: string, to: string): boolean {
  if (!dateVal) return false;
  const d = dateVal.slice(0, 10);
  return d >= from && d <= to;
}

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const range = searchParams.get("range") || "today";
    const { from, to } = resolveDateRange(
      range,
      searchParams.get("from"),
      searchParams.get("to")
    );

    const today = todayIsoDate();
    const monthStart = `${today.slice(0, 7)}-01`;
    const db = await getDb();

    const [
      allInvoices,
      allBills,
      allLoads,
      allTrips,
      allVehicles,
      allDrivers,
      allLeads,
      allShippers,
      invPmts,
      billPmts,
      tripDocs,
    ] = await Promise.all([
      db.select().from(invoices).orderBy(desc(invoices.id)),
      db.select().from(bills).orderBy(desc(bills.id)),
      db.select().from(loads).orderBy(desc(loads.id)),
      db.select().from(trips).orderBy(desc(trips.id)),
      db.select().from(vehicles),
      db.select().from(drivers),
      db.select().from(leads).orderBy(desc(leads.id)),
      db.select().from(shippers),
      db.select().from(invoicePayments).orderBy(desc(invoicePayments.id)),
      db.select().from(billPayments).orderBy(desc(billPayments.id)),
      db
        .select()
        .from(documents)
        .where(eq(documents.entityType, "TRIP"))
        .orderBy(desc(documents.uploadedAt)),
    ]);

    const shipperMap = new Map(allShippers.map((s) => [s.id, s.companyName]));
    const vehicleMap = new Map(allVehicles.map((v) => [v.id, v.vehicleNumber]));

    const activeInvoices = allInvoices.filter((i) => i.status !== "Cancelled");
    const activeBills = allBills.filter((b) => b.paymentStatus !== "Cancelled");
    const activeLoads = allLoads.filter((l) => l.status !== "Cancelled");
    const activeTrips = allTrips.filter((t) => t.status !== "Cancelled");

    // Selected Period Metrics (Today by default, or Yesterday/Week/Month/Custom)
    const periodSales = round2(
      activeInvoices
        .filter((i) => inRange(i.invoiceDate, from, to))
        .reduce((s, i) => s + toNum(i.totalAmount), 0)
    );
    const periodPurchase = round2(
      activeBills
        .filter((b) => inRange(b.billDate, from, to))
        .reduce((s, b) => s + toNum(b.grossAmount), 0)
    );
    const periodTripProfit = round2(
      activeTrips
        .filter((t) =>
          inRange(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
        )
        .reduce(
          (s, t) =>
            s +
            calculateTripProfit({
              freightAmount: toNum(t.freightAmount),
              truckHireAmount: toNum(t.truckHireAmount),
              brokerCommission: toNum(t.brokerCommission),
              additionalExpenses: toNum(t.additionalExpenses),
            }),
          0
        )
    );
    const periodProfit =
      periodSales > 0 || periodPurchase > 0
        ? round2(periodSales - periodPurchase)
        : periodTripProfit;

    // Monthly & Outstanding Metrics
    const monthlySales = round2(
      activeInvoices
        .filter((i) => inRange(i.invoiceDate, monthStart, today))
        .reduce((s, i) => s + toNum(i.totalAmount), 0)
    );
    const monthlyPurchase = round2(
      activeBills
        .filter((b) => inRange(b.billDate, monthStart, today))
        .reduce((s, b) => s + toNum(b.grossAmount), 0)
    );
    const outstandingReceivables = round2(
      activeInvoices.reduce((s, i) => s + toNum(i.balanceAmount), 0)
    );
    const outstandingPayables = round2(
      activeBills.reduce((s, b) => s + toNum(b.balanceAmount), 0)
    );

    // Operational Summary (date-filtered where applicable, fleet real-time)
    const loadsInPeriod = activeLoads.filter((l) =>
      range === "today" ? true : inRange(l.loadDate, from, to)
    );
    const tripsInPeriod = activeTrips.filter((t) =>
      range === "today"
        ? true
        : inRange(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
    );

    const operationalSummary = {
      totalLoads: loadsInPeriod.length,
      loadsPending: loadsInPeriod.filter((l) =>
        ["New", "Pending Truck Allocation"].includes(l.status)
      ).length,
      trucksAvailable: allVehicles.filter((v) => v.status === "Available").length,
      trucksAllocated: allVehicles.filter((v) =>
        ["Allocated", "On Trip"].includes(v.status)
      ).length,
      totalTrips: tripsInPeriod.length,
      tripsInProgress: tripsInPeriod.filter(
        (t) => !["Completed", "Cancelled"].includes(t.status)
      ).length,
      tripsCompleted: tripsInPeriod.filter((t) => t.status === "Completed").length,
      deliveriesPending: tripsInPeriod.filter(
        (t) => !["Delivered", "Completed", "Cancelled"].includes(t.status)
      ).length,
    };

    // Business Overview Time-Series (strictly from real active invoices & bills in range)
    const chartSeries: { label: string; sales: number; purchase: number }[] = [];
    if (from === to) {
      const hourBuckets = [
        { label: "9 AM", minH: 0, maxH: 10 },
        { label: "11 AM", minH: 11, maxH: 12 },
        { label: "1 PM", minH: 13, maxH: 14 },
        { label: "3 PM", minH: 15, maxH: 16 },
        { label: "5 PM", minH: 17, maxH: 18 },
        { label: "7 PM", minH: 19, maxH: 23 },
      ];
      for (const b of hourBuckets) {
        chartSeries.push({ label: b.label, sales: 0, purchase: 0 });
      }
      const bucketIdxForDate = (createdAt: Date) => {
        const h = createdAt.getHours();
        const idx = hourBuckets.findIndex((b) => h >= b.minH && h <= b.maxH);
        return idx >= 0 ? idx : 0;
      };
      for (const inv of activeInvoices) {
        if (inRange(inv.invoiceDate, from, to)) {
          const idx = bucketIdxForDate(inv.createdAt);
          chartSeries[idx].sales = round2(chartSeries[idx].sales + toNum(inv.totalAmount));
        }
      }
      for (const bl of activeBills) {
        if (inRange(bl.billDate, from, to)) {
          const idx = bucketIdxForDate(bl.createdAt);
          chartSeries[idx].purchase = round2(chartSeries[idx].purchase + toNum(bl.grossAmount));
        }
      }
    } else {
      const startDate = new Date(`${from}T00:00:00`);
      const endDate = new Date(`${to}T00:00:00`);
      const dateLabels: string[] = [];
      const cur = new Date(startDate);
      let safety = 0;
      while (cur <= endDate && safety < 62) {
        dateLabels.push(cur.toISOString().slice(0, 10));
        cur.setDate(cur.getDate() + 1);
        safety++;
      }
      for (const iso of dateLabels) {
        const sales = round2(
          activeInvoices
            .filter((i) => i.invoiceDate.slice(0, 10) === iso)
            .reduce((s, i) => s + toNum(i.totalAmount), 0)
        );
        const purchase = round2(
          activeBills
            .filter((b) => b.billDate.slice(0, 10) === iso)
            .reduce((s, b) => s + toNum(b.grossAmount), 0)
        );
        chartSeries.push({ label: iso.slice(5), sales, purchase });
      }
    }

    // Recent Transactions (Receipts + Payouts)
    const recentTransactions = [
      ...invPmts.slice(0, 8).map((p) => ({
        id: `REC-${p.id}`,
        code: p.paymentCode,
        type: "RECEIPT" as const,
        party: shipperMap.get(p.shipperId) ?? "Shipper",
        date: p.paymentDate,
        amount: toNum(p.amount),
        mode: p.paymentMode,
      })),
      ...billPmts.slice(0, 8).map((p) => ({
        id: `PAY-${p.id}`,
        code: p.paymentCode,
        type: "PAYOUT" as const,
        party: `Bill #${p.billId}`,
        date: p.paymentDate,
        amount: toNum(p.amount),
        mode: p.paymentMode,
      })),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);

    // Pending Payments (Invoices & Bills with balance > 0)
    const pendingPayments = [
      ...activeInvoices
        .filter((i) => toNum(i.balanceAmount) > 0)
        .slice(0, 5)
        .map((i) => ({
          kind: "RECEIVABLE" as const,
          partyType: "Shipper" as const,
          code: i.invoiceNumber,
          party: shipperMap.get(i.shipperId) ?? "Shipper",
          dueDate: i.dueDate,
          balance: toNum(i.balanceAmount),
          status: i.status,
          href: "/invoices",
        })),
      ...activeBills
        .filter((b) => toNum(b.balanceAmount) > 0)
        .slice(0, 5)
        .map((b) => ({
          kind: "PAYABLE" as const,
          partyType: (b.payeeType === "BROKER" ? "Broker" : "Truck Owner") as "Broker" | "Truck Owner",
          code: b.billNumber,
          party: b.payeeType === "BROKER" ? "Broker Bill" : "Truck Owner Bill",
          dueDate: b.dueDate,
          balance: toNum(b.balanceAmount),
          status: b.paymentStatus,
          href: "/bills",
        })),
    ].slice(0, 8);

    // Important Alerts
    const importantAlerts = computeSystemAlerts({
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

    const mapInvoiceDetail = (i: (typeof activeInvoices)[number]) => ({
      id: i.id,
      invoiceNumber: i.invoiceNumber,
      invoiceDate: i.invoiceDate,
      dueDate: i.dueDate,
      shipperName: shipperMap.get(i.shipperId) ?? "Shipper",
      vehicleNumber: i.vehicleNumber || "-",
      totalAmount: toNum(i.totalAmount),
      paidAmount: toNum(i.paidAmount),
      balanceAmount: toNum(i.balanceAmount),
      status: i.status,
    });

    const mapBillDetail = (b: (typeof activeBills)[number]) => ({
      id: b.id,
      billNumber: b.billNumber,
      billDate: b.billDate,
      dueDate: b.dueDate,
      payeeLabel: b.payeeType === "BROKER" ? "Broker Bill" : "Truck Owner Bill",
      grossAmount: toNum(b.grossAmount),
      tdsAmount: toNum(b.tdsAmount),
      netPayable: toNum(b.netPayable),
      balanceAmount: toNum(b.balanceAmount),
      paymentStatus: b.paymentStatus,
    });

    const mapTripDetail = (t: (typeof activeTrips)[number]) => ({
      id: t.id,
      tripCode: t.tripCode,
      loadingDate: t.loadingDate || t.createdAt.toISOString().slice(0, 10),
      shipperName: shipperMap.get(t.shipperId) ?? "Shipper",
      vehicleNumber: vehicleMap.get(t.vehicleId) ?? "-",
      route: `${t.loadingLocation} -> ${t.unloadingLocation}`,
      freightAmount: toNum(t.freightAmount),
      truckHireAmount: toNum(t.truckHireAmount),
      brokerCommission: toNum(t.brokerCommission),
      additionalExpenses: toNum(t.additionalExpenses),
      netProfit: round2(
        calculateTripProfit({
          freightAmount: toNum(t.freightAmount),
          truckHireAmount: toNum(t.truckHireAmount),
          brokerCommission: toNum(t.brokerCommission),
          additionalExpenses: toNum(t.additionalExpenses),
        })
      ),
      status: t.status,
    });

    // Real-time Loading, Unloading & POD Status across active Trip Management records
    const podDocsByTrip = new Map<number, (typeof tripDocs)[number][]>();
    for (const d of tripDocs) {
      if (d.documentType === "Proof of Delivery (POD)") {
        const list = podDocsByTrip.get(d.entityId) ?? [];
        list.push(d);
        podDocsByTrip.set(d.entityId, list);
      }
    }

    const tripActivity = activeTrips.map((t) => {
      const podDocs = podDocsByTrip.get(t.id) ?? [];
      const latestPodDoc = podDocs[0] ?? null;
      const podUploadDate = latestPodDoc
        ? latestPodDoc.uploadedAt instanceof Date
          ? latestPodDoc.uploadedAt.toISOString().slice(0, 10)
          : String(latestPodDoc.uploadedAt).slice(0, 10)
        : t.podDate || null;

      const loadingStatus: "Loading Pending" | "Loading Completed" = [
        "Truck Pending",
        "Truck Allocated",
        "Loading Pending",
      ].includes(t.status)
        ? "Loading Pending"
        : "Loading Completed";

      const unloadingStatus:
        | "Unloading Completed"
        | "Unloading Pending"
        | "In Transit"
        | "Awaiting Loading" = ["Delivered", "Completed"].includes(t.status)
        ? "Unloading Completed"
        : ["Reached Destination", "Unloading Pending"].includes(t.status)
        ? "Unloading Pending"
        : t.status === "In Transit"
        ? "In Transit"
        : "Awaiting Loading";

      const podStatus: "POD Pending" | "POD Uploaded" | "POD Approved" =
        podDocs.length === 0 && !t.podDate
          ? "POD Pending"
          : t.podApproved
          ? "POD Approved"
          : "POD Uploaded";

      return {
        id: t.id,
        tripCode: t.tripCode,
        lrNumber: t.lrNumber || t.tripCode,
        date: t.loadingDate || t.createdAt.toISOString().slice(0, 10),
        loadingDate: t.loadingDate || null,
        unloadingDate: t.unloadingDate || null,
        actualDeliveryDate: t.actualDeliveryDate || null,
        shipperId: t.shipperId,
        shipperName: shipperMap.get(t.shipperId) ?? "Shipper",
        vehicleId: t.vehicleId,
        truckNumber: vehicleMap.get(t.vehicleId) ?? "-",
        loadingLocation: t.loadingLocation,
        unloadingLocation: t.unloadingLocation,
        loadingStatus,
        unloadingStatus,
        tripStatus: t.status,
        podStatus,
        podUploadDate,
        podApproved: Boolean(t.podApproved),
        podApprovedDate: t.podApprovedDate || null,
        podDocCount: podDocs.length,
      };
    });

    const loadingUnloadingSummary = {
      totalLoads: tripActivity.length,
      unallocatedLoads: activeLoads.filter((l) =>
        ["New", "Pending Truck Allocation"].includes(l.status)
      ).length,
      loadingPending: tripActivity.filter((x) => x.loadingStatus === "Loading Pending").length,
      loadingCompleted: tripActivity.filter((x) => x.loadingStatus === "Loading Completed").length,
      inTransit: tripActivity.filter((x) => x.tripStatus === "In Transit").length,
      unloadingPending: tripActivity.filter((x) => x.unloadingStatus === "Unloading Pending")
        .length,
      unloadingCompleted: tripActivity.filter(
        (x) => x.unloadingStatus === "Unloading Completed"
      ).length,
      podPending: tripActivity.filter((x) => x.podStatus === "POD Pending").length,
      podUploaded: tripActivity.filter((x) => x.podStatus === "POD Uploaded").length,
      podApproved: tripActivity.filter((x) => x.podStatus === "POD Approved").length,
    };

    return NextResponse.json({
      dateRange: { range, from, to },
      financialSummary: {
        periodSales,
        periodPurchase,
        periodProfit,
        periodTripProfit,
        monthlySales,
        monthlyPurchase,
        outstandingReceivables,
        outstandingPayables,
      },
      operationalSummary,
      loadingUnloadingSummary,
      tripActivity,
      filterOptions: {
        shippers: allShippers.map((s) => ({ id: s.id, name: s.companyName })),
        trucks: allVehicles.map((v) => ({ id: v.id, vehicleNumber: v.vehicleNumber })),
      },
      chartSeries,
      details: {
        periodSalesInvoices: activeInvoices
          .filter((i) => inRange(i.invoiceDate, from, to))
          .map(mapInvoiceDetail),
        monthlySalesInvoices: activeInvoices
          .filter((i) => inRange(i.invoiceDate, monthStart, today))
          .map(mapInvoiceDetail),
        receivableInvoices: activeInvoices
          .filter((i) => toNum(i.balanceAmount) > 0)
          .map(mapInvoiceDetail),
        periodPurchaseBills: activeBills
          .filter((b) => inRange(b.billDate, from, to))
          .map(mapBillDetail),
        monthlyPurchaseBills: activeBills
          .filter((b) => inRange(b.billDate, monthStart, today))
          .map(mapBillDetail),
        payableBills: activeBills
          .filter((b) => toNum(b.balanceAmount) > 0)
          .map(mapBillDetail),
        profitTrips: activeTrips
          .filter((t) =>
            inRange(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
          )
          .map(mapTripDetail),
        loadsList: loadsInPeriod.map((l) => ({
          id: l.id,
          loadCode: l.loadCode,
          loadDate: l.loadDate,
          shipperName: l.shipperName,
          route: `${l.pickupLocation} -> ${l.deliveryLocation}`,
          totalFreight: toNum(l.totalFreight),
          weightTons: toNum(l.weightTons),
          status: l.status,
        })),
        vehiclesList: allVehicles.map((v) => ({
          id: v.id,
          vehicleNumber: v.vehicleNumber,
          vehicleType: v.vehicleType,
          capacity: `${v.capacity} ${v.capacityUnit}`,
          status: v.status,
        })),
        tripsList: tripsInPeriod.map(mapTripDetail),
      },
      recentTransactions,
      recentLoads: allLoads.slice(0, 5),
      recentTrips: allTrips.slice(0, 5).map((t) => ({
        ...t,
        shipperName: shipperMap.get(t.shipperId) ?? "",
        vehicleNumber: vehicleMap.get(t.vehicleId) ?? "",
      })),
      recentLeads: allLeads.slice(0, 5),
      pendingPayments,
      importantAlerts: importantAlerts.slice(0, 12),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
