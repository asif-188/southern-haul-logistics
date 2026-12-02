"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  Calendar,
  FileText,
  Handshake,
  IndianRupee,
  Info,
  Package,
  PackagePlus,
  PlusCircle,
  Receipt,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Truck,
  UserPlus,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  LoadingUnloadingDashboardSection,
  type LoadingUnloadingSummary,
  type TripActivityRow,
} from "@/components/LoadingUnloadingDashboardSection";
import { Modal, StatusBadge } from "@/components/ui";
import { formatINR } from "@/lib/calculations";

interface DashboardInvoiceDetail {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  shipperName: string;
  vehicleNumber: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: string;
}

interface DashboardBillDetail {
  id: number;
  billNumber: string;
  billDate: string;
  dueDate: string;
  payeeLabel: string;
  grossAmount: number;
  tdsAmount: number;
  netPayable: number;
  balanceAmount: number;
  paymentStatus: string;
}

interface DashboardTripDetail {
  id: number;
  tripCode: string;
  loadingDate: string;
  shipperName: string;
  vehicleNumber: string;
  route: string;
  freightAmount: number;
  truckHireAmount: number;
  brokerCommission: number;
  additionalExpenses: number;
  netProfit: number;
  status: string;
}

interface DashboardLoadDetail {
  id: number;
  loadCode: string;
  loadDate: string;
  shipperName: string;
  route: string;
  totalFreight: number;
  weightTons: number;
  status: string;
}

interface DashboardVehicleDetail {
  id: number;
  vehicleNumber: string;
  vehicleType: string;
  capacity: string;
  status: string;
}

type DetailKey =
  | "periodSales"
  | "periodPurchase"
  | "periodProfit"
  | "totalTrips"
  | "monthlySales"
  | "monthlyPurchase"
  | "receivables"
  | "payables"
  | "totalLoads"
  | "loadsPending"
  | "trucksAvailable"
  | "trucksAllocated"
  | "tripsInProgress"
  | "tripsCompleted"
  | "deliveriesPending";

interface DashboardData {
  dateRange: { range: string; from: string; to: string };
  financialSummary: {
    periodSales: number;
    periodPurchase: number;
    periodProfit: number;
    periodTripProfit: number;
    monthlySales: number;
    monthlyPurchase: number;
    outstandingReceivables: number;
    outstandingPayables: number;
  };
  operationalSummary: {
    totalLoads: number;
    loadsPending: number;
    trucksAvailable: number;
    trucksAllocated: number;
    totalTrips?: number;
    tripsInProgress: number;
    tripsCompleted: number;
    deliveriesPending: number;
  };
  loadingUnloadingSummary?: LoadingUnloadingSummary;
  tripActivity?: TripActivityRow[];
  filterOptions?: {
    shippers: { id: number; name: string }[];
    trucks: { id: number; vehicleNumber: string }[];
  };
  chartSeries?: {
    label: string;
    sales: number;
    purchase: number;
  }[];
  details?: {
    periodSalesInvoices: DashboardInvoiceDetail[];
    monthlySalesInvoices: DashboardInvoiceDetail[];
    receivableInvoices: DashboardInvoiceDetail[];
    periodPurchaseBills: DashboardBillDetail[];
    monthlyPurchaseBills: DashboardBillDetail[];
    payableBills: DashboardBillDetail[];
    profitTrips: DashboardTripDetail[];
    loadsList: DashboardLoadDetail[];
    vehiclesList: DashboardVehicleDetail[];
    tripsList: DashboardTripDetail[];
  };
  recentTransactions: {
    id: string;
    code: string;
    type: "RECEIPT" | "PAYOUT";
    party: string;
    date: string;
    amount: number;
    mode: string;
  }[];
  recentLoads: {
    id: number;
    loadCode: string;
    shipperName: string;
    pickupLocation: string;
    deliveryLocation: string;
    totalFreight: string;
    status: string;
  }[];
  recentTrips: {
    id: number;
    tripCode: string;
    shipperName: string;
    vehicleNumber: string;
    loadingLocation: string;
    unloadingLocation: string;
    expectedDeliveryDate?: string | null;
    actualDeliveryDate?: string | null;
    loadingDate?: string | null;
    status: string;
  }[];
  recentLeads: {
    id: number;
    leadCode: string;
    companyName: string;
    contactPerson: string;
    city: string;
    status: string;
  }[];
  pendingPayments: {
    kind: "RECEIVABLE" | "PAYABLE";
    partyType?: "Shipper" | "Truck Owner" | "Broker";
    code: string;
    party: string;
    dueDate: string;
    balance: number;
    status: string;
    href: string;
  }[];
  importantAlerts: {
    severity: "HIGH" | "MEDIUM";
    category: string;
    message: string;
    href: string;
  }[];
}

export default function DashboardPage() {
  const [range, setRange] = useState<"today" | "yesterday" | "week" | "month" | "custom">("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeDetail, setActiveDetail] = useState<DetailKey | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      if (range === "custom" && customFrom && customTo) {
        params.set("from", customFrom);
        params.set("to", customTo);
      }
      const res = await fetch(`/api/dashboard?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo]);

  useEffect(() => {
    if (range !== "custom" || (customFrom && customTo)) {
      loadDashboard();
    }
  }, [range, customFrom, customTo, loadDashboard]);

  const periodLabel =
    range === "today"
      ? "Today's"
      : range === "yesterday"
      ? "Yesterday's"
      : range === "week"
      ? "This Week's"
      : range === "month"
      ? "This Month's"
      : "Selected Range";

  const totalTripsCount =
    data?.operationalSummary.totalTrips ??
    (data
      ? data.operationalSummary.tripsInProgress + data.operationalSummary.tripsCompleted
      : 0);

  return (
    <AppShell>
      {!data ? (
        <div className="rounded-2xl border border-[#eae4d3] bg-white p-10 text-center text-sm text-slate-500">
          Loading dashboard metrics...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Hero Banner matching reference with FreightFlow warm palette */}
          <section className="relative overflow-hidden rounded-2xl border border-[#eae4d3] bg-white shadow-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
              <div className="relative z-10 px-6 py-7 sm:px-8 lg:col-span-6 bg-gradient-to-r from-white via-[#fcfaf2] to-white/85">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#fed7aa] bg-[#fff7ed] px-2.5 py-0.5 text-[11px] font-semibold text-[#c2410c]">
                  Live Metrics: {data.dateRange.from} to {data.dateRange.to}
                </span>
                <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                  Southern Haul <span className="text-[#c2410c]">Logistics</span>
                </h1>
                <p className="mt-1 text-sm font-medium text-slate-600">
                  We Level Up Your Delivery — Plan. Transport. Deliver.
                </p>
              </div>
              <div className="relative h-40 sm:h-48 lg:h-48 lg:col-span-6 overflow-hidden">
                <img
                  src="/images/hero-truck.jpg"
                  alt="Southern Haul Logistics Truck"
                  className="h-full w-full object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#fcfaf2] via-[#fcfaf2]/65 to-transparent hidden lg:block" />
              </div>
            </div>
          </section>

          {/* 4 Featured KPI Cards with Circular Icons (All Clickable) */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <HeroKpiCard
              icon={<IndianRupee className="h-5 w-5" />}
              iconBg="bg-[#c2410c]"
              label={`${periodLabel} Sales`}
              value={formatINR(data.financialSummary.periodSales)}
              badge={`${data.details?.periodSalesInvoices.length ?? 0} invoices`}
              onClick={() => setActiveDetail("periodSales")}
            />
            <HeroKpiCard
              icon={<ShoppingBag className="h-5 w-5" />}
              iconBg="bg-[#ea580c]"
              label={`${periodLabel} Purchase`}
              value={formatINR(data.financialSummary.periodPurchase)}
              badge={`${data.details?.periodPurchaseBills.length ?? 0} bills`}
              onClick={() => setActiveDetail("periodPurchase")}
            />
            <HeroKpiCard
              icon={<TrendingUp className="h-5 w-5" />}
              iconBg={data.financialSummary.periodProfit >= 0 ? "bg-[#15803d]" : "bg-[#b91c1c]"}
              label={`${periodLabel} Profit`}
              value={formatINR(data.financialSummary.periodProfit)}
              badge="Net margin"
              onClick={() => setActiveDetail("periodProfit")}
            />
            <HeroKpiCard
              icon={<Truck className="h-5 w-5" />}
              iconBg="bg-[#b45309]"
              label="Total Trips"
              value={String(totalTripsCount)}
              badge={`${data.operationalSummary.tripsCompleted} completed`}
              onClick={() => setActiveDetail("totalTrips")}
            />
          </section>

          {/* Date Filter & Quick Actions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-[#c2410c]" />
                <h2 className="text-base font-bold text-slate-900">Quick Actions</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-[#fcfaf2] p-0.5 text-xs font-medium">
                  {(
                    [
                      { id: "today", label: "Today" },
                      { id: "yesterday", label: "Yesterday" },
                      { id: "week", label: "This Week" },
                      { id: "month", label: "This Month" },
                      { id: "custom", label: "Custom" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRange(opt.id)}
                      className={`rounded-md px-2.5 py-1.5 sm:py-1 transition-colors ${
                        range === opt.id
                          ? "bg-[#c2410c] text-white font-semibold shadow-xs"
                          : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={loadDashboard}
                  title="Refresh Dashboard"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-[#fcfaf2]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {range === "custom" && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Calendar className="h-4 w-4 text-slate-400" />
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1"
                />
                <span className="text-slate-500">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <QuickActionTile
                href="/loads"
                icon={<PackagePlus className="h-5 w-5 text-[#c2410c]" />}
                label="Add Load"
              />
              <QuickActionTile
                href="/trips"
                icon={<Truck className="h-5 w-5 text-[#c2410c]" />}
                label="Create Trip"
              />
              <QuickActionTile
                href="/invoices"
                icon={<FileText className="h-5 w-5 text-[#c2410c]" />}
                label="Generate Invoice"
              />
              <QuickActionTile
                href="/bills"
                icon={<Receipt className="h-5 w-5 text-[#b45309]" />}
                label="Create Bill"
              />
              <QuickActionTile
                href="/shippers"
                icon={<UserPlus className="h-5 w-5 text-[#c2410c]" />}
                label="Add Shipper"
              />
              <QuickActionTile
                href="/trucker/fleet"
                icon={<PlusCircle className="h-5 w-5 text-[#15803d]" />}
                label="Add Truck"
              />
            </div>
          </section>

          {/* Loading & Unloading Status Summary Cards + Filterable Trip Activity Table */}
          <LoadingUnloadingDashboardSection
            summary={
              data.loadingUnloadingSummary ?? {
                totalLoads: totalTripsCount,
                unallocatedLoads: data.operationalSummary.loadsPending,
                loadingPending: 0,
                loadingCompleted: 0,
                inTransit: 0,
                unloadingPending: 0,
                unloadingCompleted: 0,
                podPending: 0,
                podUploaded: 0,
                podApproved: 0,
              }
            }
            tripActivity={data.tripActivity ?? []}
            filterOptions={data.filterOptions ?? { shippers: [], trucks: [] }}
            onDashboardUpdated={loadDashboard}
          />

          {/* Primary 3-Column Row: Recent Trips, Outstanding Payments, Alerts */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Recent Trips */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Truck className="h-4 w-4 text-[#c2410c]" /> Recent Trips
                </h3>
                <Link
                  href="/trips"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#c2410c] hover:underline"
                >
                  View All <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {data.recentTrips.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No trips dispatched yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                        <th className="py-2 pr-2">Trip No.</th>
                        <th className="py-2 pr-2">Vehicle No.</th>
                        <th className="py-2 pr-2">Status</th>
                        <th className="py-2 text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.recentTrips.slice(0, 4).map((t) => (
                        <tr key={t.id} className="hover:bg-[#fcfaf2]">
                          <td className="py-2.5 pr-2 font-mono font-semibold text-slate-900">
                            <Link href="/trips" className="hover:text-[#c2410c]">
                              {t.tripCode}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-2 font-mono text-slate-700">
                            {t.vehicleNumber}
                          </td>
                          <td className="py-2.5 pr-2">
                            <StatusBadge status={t.status} />
                          </td>
                          <td className="py-2.5 text-right text-slate-500">
                            {t.actualDeliveryDate ||
                              t.expectedDeliveryDate ||
                              t.loadingDate ||
                              "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Outstanding Payments */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <IndianRupee className="h-4 w-4 text-[#c2410c]" /> Outstanding Payments
                </h3>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Link
                    href="/invoices"
                    className="inline-flex items-center gap-1 text-[#c2410c] hover:underline"
                  >
                    View All <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
              {data.pendingPayments.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  All invoices and bills are settled.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                        <th className="py-2 pr-2">Party Type</th>
                        <th className="py-2 pr-2">Amount</th>
                        <th className="py-2 text-right">Due Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.pendingPayments.slice(0, 4).map((p, idx) => (
                        <tr key={idx} className="hover:bg-[#fcfaf2]">
                          <td className="py-2.5 pr-2">
                            <Link href={p.href} className="flex items-center gap-1.5 font-medium text-slate-800">
                              {p.partyType === "Broker" ? (
                                <Handshake className="h-3.5 w-3.5 text-[#b45309]" />
                              ) : p.partyType === "Truck Owner" ? (
                                <Truck className="h-3.5 w-3.5 text-[#c2410c]" />
                              ) : (
                                <Building2 className="h-3.5 w-3.5 text-[#0f172a]" />
                              )}
                              <span>{p.partyType || (p.kind === "RECEIVABLE" ? "Shipper" : "Payee")}</span>
                            </Link>
                          </td>
                          <td
                            className={`py-2.5 pr-2 font-bold ${
                              p.kind === "RECEIVABLE" ? "text-[#166534]" : "text-[#c2410c]"
                            }`}
                          >
                            {formatINR(p.balance)}
                          </td>
                          <td className="py-2.5 text-right text-slate-500">{p.dueDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Alerts */}
            <div id="alerts" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Bell className="h-4 w-4 text-[#c2410c]" /> Alerts
                </h3>
                <span className="rounded-full bg-[#fef9c3] px-2 py-0.5 text-[11px] font-bold text-[#b45309]">
                  {data.importantAlerts.length} active
                </span>
              </div>
              {data.importantAlerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-xs text-slate-500">
                  <Info className="mb-1 h-5 w-5 text-slate-400" />
                  No compliance expiry or overdue alerts.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {data.importantAlerts.map((a, idx) => (
                    <Link
                      key={idx}
                      href={a.href}
                      className="flex items-center justify-between gap-2 py-2.5 px-1 text-xs hover:bg-[#fcfaf2] rounded"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle
                          className={`h-4 w-4 shrink-0 ${
                            a.severity === "HIGH" ? "text-[#b91c1c]" : "text-[#d97706]"
                          }`}
                        />
                        <span className="truncate font-medium text-slate-800">{a.message}</span>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-0.5 font-semibold text-[#c2410c]">
                        View <ArrowRight className="h-3 w-3" />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Extended Monthly & Operational Metrics (All Clickable for Full Drill-Down) */}
          <section className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Monthly Sales"
                value={formatINR(data.financialSummary.monthlySales)}
                tone="blue"
                onClick={() => setActiveDetail("monthlySales")}
              />
              <KpiCard
                label="Monthly Purchase"
                value={formatINR(data.financialSummary.monthlyPurchase)}
                tone="slate"
                onClick={() => setActiveDetail("monthlyPurchase")}
              />
              <KpiCard
                label="Outstanding Receivables"
                value={formatINR(data.financialSummary.outstandingReceivables)}
                tone="amber"
                onClick={() => setActiveDetail("receivables")}
              />
              <KpiCard
                label="Outstanding Payables"
                value={formatINR(data.financialSummary.outstandingPayables)}
                tone="red"
                onClick={() => setActiveDetail("payables")}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              <OpCard
                label="Total Loads"
                value={data.operationalSummary.totalLoads}
                onClick={() => setActiveDetail("totalLoads")}
              />
              <OpCard
                label="Loads Pending"
                value={data.operationalSummary.loadsPending}
                onClick={() => setActiveDetail("loadsPending")}
                highlight="amber"
              />
              <OpCard
                label="Trucks Available"
                value={data.operationalSummary.trucksAvailable}
                onClick={() => setActiveDetail("trucksAvailable")}
                highlight="emerald"
              />
              <OpCard
                label="Trucks Allocated"
                value={data.operationalSummary.trucksAllocated}
                onClick={() => setActiveDetail("trucksAllocated")}
                highlight="blue"
              />
              <OpCard
                label="Trips In Progress"
                value={data.operationalSummary.tripsInProgress}
                onClick={() => setActiveDetail("tripsInProgress")}
                highlight="blue"
              />
              <OpCard
                label="Trips Completed"
                value={data.operationalSummary.tripsCompleted}
                onClick={() => setActiveDetail("tripsCompleted")}
                highlight="emerald"
              />
              <OpCard
                label="Deliveries Pending"
                value={data.operationalSummary.deliveriesPending}
                onClick={() => setActiveDetail("deliveriesPending")}
                highlight="amber"
              />
            </div>
          </section>

          {/* Recent Loads, Transactions & Leads */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Package className="h-4 w-4 text-[#c2410c]" /> Recent Loads
                </h3>
                <Link href="/loads" className="text-xs font-semibold text-[#c2410c] hover:underline">
                  View All
                </Link>
              </div>
              {data.recentLoads.length === 0 ? (
                <p className="py-5 text-center text-xs text-slate-500">No loads created yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentLoads.map((l) => (
                    <Link
                      key={l.id}
                      href="/loads"
                      className="flex items-center justify-between py-2 px-1 rounded text-xs hover:bg-[#fcfaf2]"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{l.loadCode}</span>
                        <span className="ml-2 font-medium text-slate-700">{l.shipperName}</span>
                        <div className="text-[11px] text-slate-500">
                          {l.pickupLocation} → {l.deliveryLocation}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-slate-900">
                          {formatINR(l.totalFreight)}
                        </div>
                        <StatusBadge status={l.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Recent Transactions</h3>
                <Link href="/reports" className="text-xs font-semibold text-[#c2410c] hover:underline">
                  Financials
                </Link>
              </div>
              {data.recentTransactions.length === 0 ? (
                <p className="py-5 text-center text-xs text-slate-500">
                  No receipts or payouts recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentTransactions.slice(0, 5).map((tx) => (
                    <Link
                      key={tx.id}
                      href={tx.type === "RECEIPT" ? "/invoices" : "/bills"}
                      className="flex items-center justify-between py-2 px-1 rounded text-xs hover:bg-[#fcfaf2]"
                    >
                      <div className="flex items-center gap-2">
                        {tx.type === "RECEIPT" ? (
                          <ArrowDownRight className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4 text-red-600" />
                        )}
                        <div>
                          <span className="font-mono font-semibold">{tx.code}</span>
                          <span className="ml-2 text-slate-600">{tx.party}</span>
                          <div className="text-[11px] text-slate-400">
                            {tx.date} • {tx.mode}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-bold ${
                          tx.type === "RECEIPT" ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {tx.type === "RECEIPT" ? "+" : "-"}
                        {formatINR(tx.amount)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Recent Leads</h3>
                <Link href="/leads" className="text-xs font-semibold text-[#c2410c] hover:underline">
                  View All
                </Link>
              </div>
              {data.recentLeads.length === 0 ? (
                <p className="py-5 text-center text-xs text-slate-500">No leads added yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentLeads.map((ld) => (
                    <Link
                      key={ld.id}
                      href="/leads"
                      className="flex items-center justify-between py-2 px-1 rounded text-xs hover:bg-[#fcfaf2]"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-900">
                          {ld.leadCode}
                        </span>
                        <span className="ml-2 font-medium text-slate-700">{ld.companyName}</span>
                        <div className="text-[11px] text-slate-500">
                          {ld.contactPerson} {ld.city ? `• ${ld.city}` : ""}
                        </div>
                      </div>
                      <StatusBadge status={ld.status} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>

          <DashboardDetailModal
            detailKey={activeDetail}
            periodLabel={periodLabel}
            data={data}
            onClose={() => setActiveDetail(null)}
          />
        </div>
      )}
    </AppShell>
  );
}

function HeroKpiCard({
  icon,
  iconBg,
  label,
  value,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  value: string;
  badge: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs hover:border-[#fed7aa] hover:bg-[#fcfaf2] transition-all cursor-pointer"
    >
      <div
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-xs ${iconBg}`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
          <span className="truncate">{label}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#c2410c]" />
        </div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-xl font-extrabold tracking-tight text-slate-900 truncate">
            {value}
          </span>
          <span className="text-[11px] font-semibold text-emerald-700 shrink-0">{badge}</span>
        </div>
      </div>
    </button>
  );
}

function QuickActionTile({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#eae4d3] bg-[#fcfaf2] px-3 py-4 text-center text-xs font-semibold text-slate-800 hover:border-[#c2410c] hover:bg-[#fef9c3] transition-colors"
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white border border-[#eae4d3] shadow-2xs">
        {icon}
      </div>
      <span>{label}</span>
    </Link>
  );
}

function DashboardDetailModal({
  detailKey,
  periodLabel,
  data,
  onClose,
}: {
  detailKey: DetailKey | null;
  periodLabel: string;
  data: DashboardData;
  onClose: () => void;
}) {
  if (!detailKey) return null;
  const details = data.details;

  const meta: Record<DetailKey, { title: string; href: string; actionLabel: string }> = {
    periodSales: {
      title: `${periodLabel} Sales Details (${formatINR(data.financialSummary.periodSales)})`,
      href: "/invoices",
      actionLabel: "Open Invoices",
    },
    periodPurchase: {
      title: `${periodLabel} Purchase Details (${formatINR(data.financialSummary.periodPurchase)})`,
      href: "/bills",
      actionLabel: "Open Bills",
    },
    periodProfit: {
      title: `${periodLabel} Profit Breakdown (${formatINR(data.financialSummary.periodProfit)})`,
      href: "/reports",
      actionLabel: "Open Financial Reports",
    },
    totalTrips: {
      title: `Total Trips (${data.operationalSummary.totalTrips ?? data.operationalSummary.tripsInProgress + data.operationalSummary.tripsCompleted})`,
      href: "/trips",
      actionLabel: "Open Trips",
    },
    monthlySales: {
      title: `Monthly Sales Details (${formatINR(data.financialSummary.monthlySales)})`,
      href: "/invoices",
      actionLabel: "Open Invoices",
    },
    monthlyPurchase: {
      title: `Monthly Purchase Details (${formatINR(data.financialSummary.monthlyPurchase)})`,
      href: "/bills",
      actionLabel: "Open Bills",
    },
    receivables: {
      title: `Outstanding Receivables (${formatINR(data.financialSummary.outstandingReceivables)})`,
      href: "/invoices",
      actionLabel: "Manage Receivables",
    },
    payables: {
      title: `Outstanding Payables (${formatINR(data.financialSummary.outstandingPayables)})`,
      href: "/bills",
      actionLabel: "Manage Payables",
    },
    totalLoads: {
      title: `Total Loads (${data.operationalSummary.totalLoads})`,
      href: "/loads",
      actionLabel: "Open Loads",
    },
    loadsPending: {
      title: `Loads Pending Allocation (${data.operationalSummary.loadsPending})`,
      href: "/loads",
      actionLabel: "Allocate Trucks",
    },
    trucksAvailable: {
      title: `Trucks Available (${data.operationalSummary.trucksAvailable})`,
      href: "/trucker/fleet",
      actionLabel: "Open Fleet",
    },
    trucksAllocated: {
      title: `Trucks Allocated / On Trip (${data.operationalSummary.trucksAllocated})`,
      href: "/trucker/fleet",
      actionLabel: "Open Fleet",
    },
    tripsInProgress: {
      title: `Trips In Progress (${data.operationalSummary.tripsInProgress})`,
      href: "/trips",
      actionLabel: "Open Trips",
    },
    tripsCompleted: {
      title: `Trips Completed (${data.operationalSummary.tripsCompleted})`,
      href: "/trips",
      actionLabel: "Open Trips",
    },
    deliveriesPending: {
      title: `Deliveries Pending (${data.operationalSummary.deliveriesPending})`,
      href: "/trips",
      actionLabel: "Open Trips",
    },
  };

  const info = meta[detailKey];

  const invoiceRows =
    detailKey === "periodSales"
      ? details?.periodSalesInvoices || []
      : detailKey === "monthlySales"
      ? details?.monthlySalesInvoices || []
      : detailKey === "receivables"
      ? details?.receivableInvoices || []
      : null;

  const billRows =
    detailKey === "periodPurchase"
      ? details?.periodPurchaseBills || []
      : detailKey === "monthlyPurchase"
      ? details?.monthlyPurchaseBills || []
      : detailKey === "payables"
      ? details?.payableBills || []
      : null;

  const loadRows =
    detailKey === "totalLoads"
      ? details?.loadsList || []
      : detailKey === "loadsPending"
      ? (details?.loadsList || []).filter((l) =>
          ["New", "Pending Truck Allocation"].includes(l.status)
        )
      : null;

  const vehicleRows =
    detailKey === "trucksAvailable"
      ? (details?.vehiclesList || []).filter((v) => v.status === "Available")
      : detailKey === "trucksAllocated"
      ? (details?.vehiclesList || []).filter((v) =>
          ["Allocated", "On Trip"].includes(v.status)
        )
      : null;

  const tripRows =
    detailKey === "totalTrips"
      ? details?.tripsList || []
      : detailKey === "tripsInProgress"
      ? (details?.tripsList || []).filter((t) => !["Completed", "Cancelled"].includes(t.status))
      : detailKey === "tripsCompleted"
      ? (details?.tripsList || []).filter((t) => t.status === "Completed")
      : detailKey === "deliveriesPending"
      ? (details?.tripsList || []).filter(
          (t) => !["Delivered", "Completed", "Cancelled"].includes(t.status)
        )
      : null;

  return (
    <Modal open={true} onClose={onClose} title={info.title} maxWidth="max-w-3xl">
      <div className="space-y-4 text-xs">
        {invoiceRows && (
          <InvoiceDetailTable rows={invoiceRows} empty="No matching invoices for this period." />
        )}

        {billRows && (
          <BillDetailTable rows={billRows} empty="No matching bills for this period." />
        )}

        {detailKey === "periodProfit" && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-[#eae4d3] bg-[#fcfaf2] p-3">
              <div>
                <div className="text-[11px] text-slate-500">Period Sales (Invoices)</div>
                <div className="text-sm font-bold text-[#c2410c]">
                  {formatINR(data.financialSummary.periodSales)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Period Purchase (Bills)</div>
                <div className="text-sm font-bold text-slate-800">
                  {formatINR(data.financialSummary.periodPurchase)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Net Period Profit</div>
                <div className="text-sm font-bold text-emerald-700">
                  {formatINR(data.financialSummary.periodProfit)}
                </div>
              </div>
            </div>
            {(details?.profitTrips || []).length === 0 ? (
              <p className="py-4 text-center text-slate-500">
                No trips recorded in {data.dateRange.from} to {data.dateRange.to}.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border-b px-3 py-2">Trip #</th>
                    <th className="border-b px-3 py-2">Shipper / Route</th>
                    <th className="border-b px-3 py-2 text-right">Freight</th>
                    <th className="border-b px-3 py-2 text-right">Hire + Exp</th>
                    <th className="border-b px-3 py-2 text-right">Trip Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(details?.profitTrips || []).map((t) => (
                    <tr key={t.id}>
                      <td className="px-3 py-2 font-mono font-semibold text-[#c2410c]">
                        {t.tripCode}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-800">{t.shipperName}</div>
                        <div className="text-[11px] text-slate-500">{t.route}</div>
                      </td>
                      <td className="px-3 py-2 text-right">{formatINR(t.freightAmount)}</td>
                      <td className="px-3 py-2 text-right">
                        {formatINR(t.truckHireAmount + t.brokerCommission + t.additionalExpenses)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-700">
                        {formatINR(t.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>
        )}

        {loadRows &&
          (loadRows.length === 0 ? (
            <p className="py-6 text-center text-slate-500">No matching loads found.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="border-b px-3 py-2">Load #</th>
                  <th className="border-b px-3 py-2">Shipper &amp; Route</th>
                  <th className="border-b px-3 py-2 text-right">Weight</th>
                  <th className="border-b px-3 py-2 text-right">Freight</th>
                  <th className="border-b px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadRows.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 font-mono font-semibold text-[#c2410c]">
                      {l.loadCode}
                      <div className="text-[10px] text-slate-400">{l.loadDate}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-800">{l.shipperName}</div>
                      <div className="text-[11px] text-slate-500">{l.route}</div>
                    </td>
                    <td className="px-3 py-2 text-right">{l.weightTons} Ton</td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatINR(l.totalFreight)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={l.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ))}

        {vehicleRows &&
          (vehicleRows.length === 0 ? (
            <p className="py-6 text-center text-slate-500">No matching vehicles found.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="border-b px-3 py-2">Vehicle #</th>
                  <th className="border-b px-3 py-2">Type</th>
                  <th className="border-b px-3 py-2">Capacity</th>
                  <th className="border-b px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicleRows.map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                      {v.vehicleNumber}
                    </td>
                    <td className="px-3 py-2">{v.vehicleType}</td>
                    <td className="px-3 py-2">{v.capacity}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={v.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ))}

        {tripRows &&
          (tripRows.length === 0 ? (
            <p className="py-6 text-center text-slate-500">No matching trips found.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="border-b px-3 py-2">Trip #</th>
                  <th className="border-b px-3 py-2">Vehicle &amp; Route</th>
                  <th className="border-b px-3 py-2 text-right">Freight</th>
                  <th className="border-b px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tripRows.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2 font-mono font-semibold text-[#c2410c]">
                      {t.tripCode}
                      <div className="text-[10px] text-slate-400">{t.loadingDate}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-800">
                        {t.vehicleNumber} • {t.shipperName}
                      </div>
                      <div className="text-[11px] text-slate-500">{t.route}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatINR(t.freightAmount)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ))}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            Close
          </button>
          <Link
            href={info.href}
            className="inline-flex items-center gap-1 rounded-lg bg-[#c2410c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
          >
            {info.actionLabel} <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </Modal>
  );
}

function InvoiceDetailTable({
  rows,
  empty,
}: {
  rows: DashboardInvoiceDetail[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-slate-500">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
    <table className="w-full text-left">
      <thead className="bg-slate-50 text-slate-600">
        <tr>
          <th className="border-b px-3 py-2">Invoice #</th>
          <th className="border-b px-3 py-2">Shipper &amp; Vehicle</th>
          <th className="border-b px-3 py-2 text-right">Total</th>
          <th className="border-b px-3 py-2 text-right">Balance</th>
          <th className="border-b px-3 py-2">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((inv) => (
          <tr key={inv.id}>
            <td className="px-3 py-2 font-mono font-semibold text-[#c2410c]">
              {inv.invoiceNumber}
              <div className="text-[10px] text-slate-400">{inv.invoiceDate}</div>
            </td>
            <td className="px-3 py-2">
              <div className="font-medium text-slate-800">{inv.shipperName}</div>
              <div className="text-[11px] font-mono text-slate-500">{inv.vehicleNumber}</div>
            </td>
            <td className="px-3 py-2 text-right font-semibold">{formatINR(inv.totalAmount)}</td>
            <td className="px-3 py-2 text-right font-bold text-amber-700">
              {formatINR(inv.balanceAmount)}
            </td>
            <td className="px-3 py-2">
              <StatusBadge status={inv.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function BillDetailTable({
  rows,
  empty,
}: {
  rows: DashboardBillDetail[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-slate-500">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
    <table className="w-full text-left">
      <thead className="bg-slate-50 text-slate-600">
        <tr>
          <th className="border-b px-3 py-2">Bill #</th>
          <th className="border-b px-3 py-2">Payee</th>
          <th className="border-b px-3 py-2 text-right">Net Payable</th>
          <th className="border-b px-3 py-2 text-right">Balance</th>
          <th className="border-b px-3 py-2">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((b) => (
          <tr key={b.id}>
            <td className="px-3 py-2 font-mono font-semibold text-[#c2410c]">
              {b.billNumber}
              <div className="text-[10px] text-slate-400">{b.billDate}</div>
            </td>
            <td className="px-3 py-2 text-slate-700">{b.payeeLabel}</td>
            <td className="px-3 py-2 text-right font-semibold">{formatINR(b.netPayable)}</td>
            <td className="px-3 py-2 text-right font-bold text-red-700">
              {formatINR(b.balanceAmount)}
            </td>
            <td className="px-3 py-2">
              <StatusBadge status={b.paymentStatus} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  tone: "blue" | "emerald" | "amber" | "red" | "slate";
  onClick: () => void;
}) {
  const accent =
    tone === "blue"
      ? "border-l-[#c2410c]"
      : tone === "emerald"
      ? "border-l-emerald-600"
      : tone === "amber"
      ? "border-l-amber-500"
      : tone === "red"
      ? "border-l-red-600"
      : "border-l-slate-500";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-xl border border-slate-200 border-l-4 ${accent} bg-white p-3.5 shadow-xs hover:border-[#fed7aa] hover:bg-[#fcfaf2] transition-colors cursor-pointer`}
    >
      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        <span>{label}</span>
        <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400" />
      </div>
      <div className="mt-1.5 text-lg font-bold text-slate-900 truncate">{value}</div>
    </button>
  );
}

function OpCard({
  label,
  value,
  onClick,
  highlight = "slate",
}: {
  label: string;
  value: number;
  onClick: () => void;
  highlight?: "slate" | "blue" | "emerald" | "amber";
}) {
  const numCls =
    highlight === "blue"
      ? "text-[#c2410c]"
      : highlight === "emerald"
      ? "text-emerald-700"
      : highlight === "amber"
      ? "text-amber-700"
      : "text-slate-900";
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs hover:border-[#fed7aa] hover:bg-[#fcfaf2] transition-colors cursor-pointer"
    >
      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500">
        <span>{label}</span>
        <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400" />
      </div>
      <div className={`mt-1 text-2xl font-bold ${numCls}`}>{value}</div>
    </button>
  );
}
