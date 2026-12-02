"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, Download, Printer, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { PageHeader, StatusBadge } from "@/components/ui";
import { KeyboardTable } from "@/components/KeyboardTable";
import { formatINR } from "@/lib/calculations";
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

const REPORT_GROUPS = [
  {
    group: "Business Reports",
    items: [
      { id: "daily-sales", label: "Daily Sales Report" },
      { id: "monthly-sales", label: "Monthly Sales Report" },
      { id: "purchase", label: "Purchase Report" },
      { id: "profit", label: "Profit Report" },
      { id: "outstanding-receivables", label: "Outstanding Receivables" },
      { id: "outstanding-payables", label: "Outstanding Payables" },
    ],
  },
  {
    group: "Operational Reports",
    items: [
      { id: "load-register", label: "Load Register" },
      { id: "trip-register", label: "Trip Register" },
      { id: "vehicle-utilisation", label: "Vehicle Utilisation Report" },
      { id: "available-vehicles", label: "Available Vehicle Report" },
      { id: "completed-trips", label: "Completed Trips" },
      { id: "pending-trips", label: "Pending Trips" },
      { id: "shipper-wise-trips", label: "Shipper-wise Trip Report" },
      { id: "vehicle-wise-trips", label: "Vehicle-wise Trip Report" },
      { id: "driver-wise-trips", label: "Driver-wise Trip Report" },
      { id: "broker-wise-trips", label: "Broker-wise Trip Report" },
    ],
  },
  {
    group: "Compliance Reports",
    items: [
      { id: "rc-expiry", label: "RC Expiry Report" },
      { id: "insurance-expiry", label: "Insurance Expiry Report" },
      { id: "license-expiry", label: "Driving License Expiry Report" },
      { id: "eway-expiry", label: "E-Way Bill Expiry Report" },
      { id: "tds-report", label: "TDS Report" },
      { id: "gst-invoice-report", label: "GST Invoice Report" },
    ],
  },
];

interface FinancialOverview {
  sales: {
    totalSales: number;
    gstCollected: number;
    paymentsReceived: number;
    receivables: number;
  };
  purchases: {
    totalPurchases: number;
    tdsDeducted: number;
    paymentsMade: number;
    payables: number;
  };
  overall: {
    totalTrips: number;
    totalFreightRevenue: number;
    totalTripCost: number;
    grossProfit: number;
  };
  shipperProfitability: {
    shipperId: number;
    shipperName: string;
    trips: number;
    revenue: number;
    cost: number;
    profit: number;
  }[];
  monthlyProfitability: {
    month: string;
    trips: number;
    revenue: number;
    cost: number;
    profit: number;
  }[];
}

export default function ReportsPage() {
  const { hasPermission } = useApp();
  const [selectedReport, setSelectedReport] = useState("daily-sales");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");

  const [columns, setColumns] = useState<{ key: string; label: string }[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [fin, setFin] = useState<FinancialOverview | null>(null);
  const [activeTab, setActiveTab] = useState<"reports" | "profitability">("reports");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  function toggleReportGroup(groupName: string) {
    setOpenGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  }

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type: selectedReport });
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      if (search) qs.set("search", search);
      const [repRes, finRes] = await Promise.all([
        fetch(`/api/reports?${qs.toString()}`),
        fetch("/api/financials"),
      ]);
      if (repRes.ok) {
        const d = await repRes.json();
        setColumns(d.columns || []);
        setRows(d.rows || []);
      }
      if (finRes.ok) {
        setFin(await finRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, [selectedReport, from, to, search]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const currentTitle =
    REPORT_GROUPS.flatMap((g) => g.items).find((i) => i.id === selectedReport)?.label || "Report";

  return (
    <AppShell>
      <PageHeader
        title="Reports & Financial Analytics"
        subtitle="Business, operational, compliance & multi-level profitability reports"
        actions={
          <>
            {hasPermission("canExportData") && (
              <>
                <button
                  onClick={() => exportTableExcel(selectedReport, columns, rows)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Export Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      currentTitle,
                      from || to ? `Range: ${from || "Start"} to ${to || "Today"}` : "All Dates",
                      columns,
                      rows,
                      selectedReport
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Export PDF
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Printer className="h-4 w-4" /> Print
                </button>
              </>
            )}
          </>
        }
      />

      <div className="no-print mb-4 flex flex-wrap gap-2 border-b border-slate-200 pb-2 text-xs font-semibold">
        <button
          onClick={() => setActiveTab("reports")}
          className={`rounded-lg px-3.5 py-2 ${
            activeTab === "reports"
              ? "bg-[#c2410c] text-white"
              : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          Standard Reports (22)
        </button>
        <button
          onClick={() => setActiveTab("profitability")}
          className={`rounded-lg px-3.5 py-2 ${
            activeTab === "profitability"
              ? "bg-[#c2410c] text-white"
              : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          Sales, Purchases & Profitability Summary
        </button>
      </div>

      {activeTab === "profitability" && fin ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1 text-xs">
              <div className="font-bold uppercase text-[#c2410c]">Sales Summary</div>
              <div className="flex justify-between">
                <span>Total Sales (Invoices):</span>
                <strong>{formatINR(fin.sales.totalSales)}</strong>
              </div>
              <div className="flex justify-between">
                <span>GST Collected:</span>
                <strong>{formatINR(fin.sales.gstCollected)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Payments Received:</span>
                <strong className="text-emerald-700">
                  {formatINR(fin.sales.paymentsReceived)}
                </strong>
              </div>
              <div className="flex justify-between border-t pt-1">
                <span>Receivables:</span>
                <strong className="text-amber-700">{formatINR(fin.sales.receivables)}</strong>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1 text-xs">
              <div className="font-bold uppercase text-slate-700">Purchase Summary</div>
              <div className="flex justify-between">
                <span>Total Purchases (Bills):</span>
                <strong>{formatINR(fin.purchases.totalPurchases)}</strong>
              </div>
              <div className="flex justify-between">
                <span>TDS Deducted:</span>
                <strong>{formatINR(fin.purchases.tdsDeducted)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Payments Made:</span>
                <strong className="text-[#c2410c]">{formatINR(fin.purchases.paymentsMade)}</strong>
              </div>
              <div className="flex justify-between border-t pt-1">
                <span>Payables:</span>
                <strong className="text-red-700">{formatINR(fin.purchases.payables)}</strong>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1 text-xs">
              <div className="font-bold uppercase text-emerald-800">Overall Trip Profit</div>
              <div className="flex justify-between">
                <span>Active Trips:</span>
                <strong>{fin.overall.totalTrips}</strong>
              </div>
              <div className="flex justify-between">
                <span>Freight Revenue:</span>
                <strong>{formatINR(fin.overall.totalFreightRevenue)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Hire + Comm + Expenses:</span>
                <strong>{formatINR(fin.overall.totalTripCost)}</strong>
              </div>
              <div className="flex justify-between border-t border-emerald-200 pt-1 text-sm">
                <span className="font-bold">Gross Profit:</span>
                <strong className="text-emerald-800">{formatINR(fin.overall.grossProfit)}</strong>
              </div>
            </div>
          </div>

          {/* Mobile-Friendly Visual Comparison Chart */}
          {(() => {
            const maxMetric = Math.max(
              fin.sales.totalSales,
              fin.purchases.totalPurchases,
              fin.overall.totalFreightRevenue,
              fin.overall.grossProfit,
              1
            );
            const bars = [
              {
                label: "Freight Revenue",
                val: fin.overall.totalFreightRevenue,
                color: "bg-[#c2410c]",
              },
              {
                label: "Invoiced Sales",
                val: fin.sales.totalSales,
                color: "bg-[#ea580c]",
              },
              {
                label: "Purchase Bills",
                val: fin.purchases.totalPurchases,
                color: "bg-[#78350f]",
              },
              {
                label: "Gross Trip Profit",
                val: Math.max(0, fin.overall.grossProfit),
                color: "bg-emerald-600",
              },
            ];
            return (
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Financial Comparison Overview
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Scales automatically across mobile, tablet &amp; desktop
                  </span>
                </div>
                <div className="space-y-2.5">
                  {bars.map((b) => {
                    const pct = Math.max(2, Math.min(100, Math.round((b.val / maxMetric) * 100)));
                    return (
                      <div key={b.label} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-700">{b.label}</span>
                          <span className="font-mono font-bold text-slate-900">
                            {formatINR(b.val)}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${b.color} transition-all duration-300`}
                            style={{ width: `${b.val > 0 ? pct : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Shipper-wise Profitability</h3>
              <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full text-left text-xs min-w-[460px]">
                <thead className="bg-[#fcfaf2] text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Shipper</th>
                    <th className="px-3 py-2 text-center">Trips</th>
                    <th className="px-3 py-2 text-right">Revenue</th>
                    <th className="px-3 py-2 text-right">Cost</th>
                    <th className="px-3 py-2 text-right">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fin.shipperProfitability.map((s) => (
                    <tr key={s.shipperId}>
                      <td className="px-3 py-2 font-medium">{s.shipperName}</td>
                      <td className="px-3 py-2 text-center">{s.trips}</td>
                      <td className="px-3 py-2 text-right">{formatINR(s.revenue)}</td>
                      <td className="px-3 py-2 text-right">{formatINR(s.cost)}</td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-700">
                        {formatINR(s.profit)}
                      </td>
                    </tr>
                  ))}
                  {fin.shipperProfitability.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                        No trip profitability data yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Monthly Profitability</h3>
              <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="w-full text-left text-xs min-w-[460px]">
                <thead className="bg-[#fcfaf2] text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Month</th>
                    <th className="px-3 py-2 text-center">Trips</th>
                    <th className="px-3 py-2 text-right">Revenue</th>
                    <th className="px-3 py-2 text-right">Cost</th>
                    <th className="px-3 py-2 text-right">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fin.monthlyProfitability.map((m) => (
                    <tr key={m.month}>
                      <td className="px-3 py-2 font-mono font-semibold">{m.month}</td>
                      <td className="px-3 py-2 text-center">{m.trips}</td>
                      <td className="px-3 py-2 text-right">{formatINR(m.revenue)}</td>
                      <td className="px-3 py-2 text-right">{formatINR(m.cost)}</td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-700">
                        {formatINR(m.profit)}
                      </td>
                    </tr>
                  ))}
                  {fin.monthlyProfitability.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                        No monthly data yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Mobile / Tablet Compact Report Picker */}
          <div className="no-print lg:hidden rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Select Report
            </label>
            <select
              value={selectedReport}
              onChange={(e) => setSelectedReport(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
            >
              {REPORT_GROUPS.map((grp) => (
                <optgroup key={grp.group} label={grp.group}>
                  {grp.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Desktop Report Selector Sidebar */}
          <div className="no-print hidden lg:block lg:col-span-3 space-y-3">
            {REPORT_GROUPS.map((grp) => {
              const isOpen = Boolean(openGroups[grp.group]);
              const hasActiveItem = grp.items.some((i) => i.id === selectedReport);
              return (
                <div
                  key={grp.group}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleReportGroup(grp.group)}
                    aria-expanded={isOpen}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition-colors cursor-pointer ${
                      hasActiveItem
                        ? "bg-[#fff7ed] text-[#c2410c]"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider">
                        {grp.group}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {grp.items.length} reports
                      </div>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                      {grp.items.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => setSelectedReport(item.id)}
                          className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                            selectedReport === item.id
                              ? "bg-[#c2410c] text-white"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Report Table Panel */}
          <div className="lg:col-span-9 space-y-4">
            <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter report rows..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">From:</span>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">To:</span>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5"
                />
              </div>
              {(from || to || search) && (
                <button
                  onClick={() => {
                    setFrom("");
                    setTo("");
                    setSearch("");
                  }}
                  className="text-[#c2410c] hover:underline font-medium"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="border-b border-slate-200 bg-[#fcfaf2] px-4 py-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">{currentTitle}</h2>
                <span className="text-xs text-slate-500">{rows.length} record(s)</span>
              </div>
              <KeyboardTable
                columns={columns.map((c) => ({
                  key: c.key,
                  label: c.label,
                  minWidth: "130px",
                  render: (r: Record<string, unknown>) => {
                    const val = r[c.key];
                    const isStatus = c.key === "status" || c.key === "alert";
                    return isStatus ? (
                      <StatusBadge status={String(val ?? "")} />
                    ) : (
                      <span className="text-xs text-slate-800">{String(val ?? "-")}</span>
                    );
                  },
                }))}
                rows={rows.map((r, i) => ({ ...r, __rowIdx: i }))}
                rowKey={(r) => String(r.__rowIdx)}
                loading={loading}
                emptyMessage="No matching records for this report & date filter."
              />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
