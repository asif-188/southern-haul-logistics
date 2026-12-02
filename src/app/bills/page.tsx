"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  Download,
  Eye,
  IndianRupee,
  MessageCircle,
  Plus,
  Printer,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import {
  ConfirmDialog,
  DateRangeFilter,
  DocumentManager,
  Modal,
  PageHeader,
  PendingDocumentPicker,
  StatusBadge,
  uploadPendingDocuments,
  type DatePreset,
  type PendingDocItem,
} from "@/components/ui";
import { KeyboardTable, type KeyboardColumn } from "@/components/KeyboardTable";
import { BILL_STATUSES, PAYMENT_MODES } from "@/lib/constants";
import { calculateBillAmounts, formatINR, toNum } from "@/lib/calculations";
import {
  exportTableExcel,
  exportTablePdf,
  generateBillPdf,
  getBillPdfFile,
} from "@/lib/pdf-export";

interface BillRow {
  id: number;
  billNumber: string;
  billDate: string;
  dueDate: string;
  payeeType: "OWNER" | "BROKER";
  ownerId: number | null;
  ownerName: string | null;
  ownerMobile?: string | null;
  ownerPan: string | null;
  brokerId: number | null;
  brokerName: string | null;
  brokerMobile?: string | null;
  brokerPan: string | null;
  tripId: number | null;
  tripCode: string | null;
  vehicleNumber: string;
  driverName: string;
  loadingLocation: string;
  unloadingLocation: string;
  truckHireAmount: string;
  additionalCharges: string;
  deductions: string;
  grossAmount: string;
  tdsApplicable: boolean;
  tdsRate: string;
  tdsAmount: string;
  netPayable: string;
  paidAmount: string;
  balanceAmount: string;
  paymentStatus: string;
  remarks: string;
}

function BillsContent() {
  const { hasPermission, notify } = useApp();
  const searchParams = useSearchParams();
  const prefillTripId = searchParams.get("tripId");

  const [bills, setBills] = useState<BillRow[]>([]);
  const [owners, setOwners] = useState<{ id: number; ownerName: string; tdsCategory: string }[]>([]);
  const [brokers, setBrokers] = useState<{ id: number; brokerName: string; tdsCategory: string }[]>([]);
  const [trips, setTrips] = useState<
    {
      id: number;
      tripCode: string;
      ownerId: number;
      brokerId: number | null;
      allocationSource: string;
      vehicleNumber: string;
      driverName: string;
      loadingLocation: string;
      unloadingLocation: string;
      truckHireAmount: string;
      brokerCommission: string;
    }[]
  >([]);
  const [company, setCompany] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState<{
    preset: DatePreset;
    from: string;
    to: string;
  }>({ preset: "all", from: "", to: "" });

  const [createOpen, setCreateOpen] = useState(false);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    billDate: new Date().toISOString().slice(0, 10),
    dueDate: "",
    payeeType: "OWNER" as "OWNER" | "BROKER",
    ownerId: "",
    brokerId: "",
    tripId: "",
    vehicleNumber: "",
    driverName: "",
    loadingLocation: "",
    unloadingLocation: "",
    truckHireAmount: "0",
    additionalCharges: "0",
    deductions: "0",
    tdsApplicable: true,
    tdsRate: "1",
    remarks: "",
  });

  const [detailData, setDetailData] = useState<{
    bill: BillRow;
    owner: Record<string, unknown> | null;
    broker: Record<string, unknown> | null;
    company: Record<string, unknown> | null;
    payments: Record<string, unknown>[];
  } | null>(null);

  const [paymentModal, setPaymentModal] = useState<BillRow | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    paymentDate: new Date().toISOString().slice(0, 10),
    amount: "",
    paymentMode: "NEFT/RTGS",
    referenceNumber: "",
    remarks: "",
  });

  const [cancelTarget, setCancelTarget] = useState<BillRow | null>(null);
  const [waModal, setWaModal] = useState<{
    bill: BillRow;
    payeeName: string;
    payeePan: string;
    mobile: string;
    message: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      if (dateFilter.from) qs.set("from", dateFilter.from);
      if (dateFilter.to) qs.set("to", dateFilter.to);
      const [bRes, oRes, brRes, tRes, setRes] = await Promise.all([
        fetch(`/api/bills?${qs.toString()}`),
        fetch("/api/truck-owners"),
        fetch("/api/brokers"),
        fetch("/api/trips"),
        fetch("/api/settings"),
      ]);
      if (bRes.ok) setBills((await bRes.json()).bills || []);
      if (oRes.ok) setOwners((await oRes.json()).owners || []);
      if (brRes.ok) setBrokers((await brRes.json()).brokers || []);
      if (tRes.ok) setTrips((await tRes.json()).trips || []);
      if (setRes.ok) setCompany((await setRes.json()).settings || null);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, dateFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const defaultRateForCategory = useCallback(
    (category: string): string => {
      if (category === "Exempt") return "0";
      if (category === "Company/Firm") return String(company?.defaultTdsRateCompany || "2");
      return String(company?.defaultTdsRateIndividual || "1");
    },
    [company]
  );

  const applyTrip = useCallback(
    (tripIdStr: string) => {
      const t = trips.find((x) => String(x.id) === tripIdStr);
      if (!t) return;
      const payeeType: "OWNER" | "BROKER" =
        t.allocationSource === "BROKER" && t.brokerId ? "BROKER" : "OWNER";
      const owner = owners.find((o) => o.id === t.ownerId);
      const broker = brokers.find((b) => b.id === t.brokerId);
      const cat =
        payeeType === "BROKER"
          ? broker?.tdsCategory || "Company/Firm"
          : owner?.tdsCategory || "Individual/HUF";

      setForm((prev) => ({
        ...prev,
        tripId: tripIdStr,
        payeeType,
        ownerId: String(t.ownerId),
        brokerId: t.brokerId ? String(t.brokerId) : "",
        vehicleNumber: t.vehicleNumber,
        driverName: t.driverName,
        loadingLocation: t.loadingLocation,
        unloadingLocation: t.unloadingLocation,
        truckHireAmount:
          payeeType === "BROKER" && toNum(t.truckHireAmount) === 0
            ? String(t.brokerCommission)
            : String(t.truckHireAmount),
        tdsRate: defaultRateForCategory(cat),
      }));
    },
    [trips, owners, brokers, defaultRateForCategory]
  );

  useEffect(() => {
    if (prefillTripId && trips.length > 0 && company) {
      applyTrip(prefillTripId);
      setCreateOpen(true);
    }
  }, [prefillTripId, trips, company, applyTrip]);

  const calc = calculateBillAmounts({
    truckHireAmount: toNum(form.truckHireAmount),
    additionalCharges: toNum(form.additionalCharges),
    deductions: toNum(form.deductions),
    tdsApplicable: form.tdsApplicable,
    tdsRate: toNum(form.tdsRate),
  });

  function openCreate() {
    const firstOwner = owners[0];
    setQueuedDocs([]);
    setForm({
      billDate: new Date().toISOString().slice(0, 10),
      dueDate: "",
      payeeType: "OWNER",
      ownerId: firstOwner ? String(firstOwner.id) : "",
      brokerId: brokers[0] ? String(brokers[0].id) : "",
      tripId: "",
      vehicleNumber: "",
      driverName: "",
      loadingLocation: "",
      unloadingLocation: "",
      truckHireAmount: "0",
      additionalCharges: "0",
      deductions: "0",
      tdsApplicable: true,
      tdsRate: defaultRateForCategory(firstOwner?.tdsCategory || "Individual/HUF"),
      remarks: "",
    });
    setCreateOpen(true);
  }

  async function openDetail(id: number) {
    const res = await fetch(`/api/bills/${id}`);
    if (res.ok) setDetailData(await res.json());
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        ownerId: form.payeeType === "OWNER" && form.ownerId ? Number(form.ownerId) : null,
        brokerId: form.payeeType === "BROKER" && form.brokerId ? Number(form.brokerId) : null,
        tripId: form.tripId ? Number(form.tripId) : null,
        truckHireAmount: Number(form.truckHireAmount || 0),
        additionalCharges: Number(form.additionalCharges || 0),
        deductions: Number(form.deductions || 0),
        tdsRate: Number(form.tdsRate || 0),
        dueDate: form.dueDate || undefined,
      };
      const res = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate bill");
      if (queuedDocs.length > 0 && data.bill?.id) {
        const up = await uploadPendingDocuments("BILL", data.bill.id, queuedDocs);
        if (up.errorMessage) {
          notify(
            `Bill ${data.bill.billNumber} generated, but document upload failed: ${up.errorMessage}`,
            "error"
          );
        } else {
          notify(
            `Bill ${data.bill.billNumber} generated with ${up.uploadedCount} document(s)!`
          );
        }
      } else {
        notify(`Bill ${data.bill.billNumber} generated!`);
      }
      setQueuedDocs([]);
      setCreateOpen(false);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to generate", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentModal) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/bills/${paymentModal.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...paymentForm,
          amount: Number(paymentForm.amount),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Payment failed");
      notify(`Payment ${data.payment.paymentCode} recorded!`);
      setPaymentModal(null);
      loadData();
      if (detailData && detailData.bill.id === paymentModal.id) {
        openDetail(paymentModal.id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Payment failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel() {
    if (!cancelTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/bills/${cancelTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cancel failed");
      notify(`Bill ${cancelTarget.billNumber} cancelled.`);
      setCancelTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Cancel failed", "error");
    } finally {
      setSaving(false);
    }
  }

  function openWhatsAppModal(
    bill: BillRow,
    overrideName?: string,
    overridePan?: string,
    overrideMobile?: string
  ) {
    const payeeName =
      overrideName ||
      (bill.payeeType === "BROKER" ? bill.brokerName : bill.ownerName) ||
      "Partner";
    const payeePan =
      overridePan ||
      (bill.payeeType === "BROKER" ? bill.brokerPan : bill.ownerPan) ||
      "";
    const mobile =
      overrideMobile ||
      (bill.payeeType === "BROKER" ? bill.brokerMobile : bill.ownerMobile) ||
      "";
    const tripSummary = [
      bill.tripCode ? `Trip: ${bill.tripCode}` : null,
      bill.vehicleNumber ? `Vehicle: ${bill.vehicleNumber}` : null,
      bill.loadingLocation || bill.unloadingLocation
        ? `Route: ${bill.loadingLocation || "-"} -> ${bill.unloadingLocation || "-"}`
        : null,
    ]
      .filter(Boolean)
      .join(" | ");

    const message = [
      `Hello ${payeeName},`,
      `Please find your Freight Bill details:`,
      `Bill No: ${bill.billNumber}`,
      `Bill Date: ${bill.billDate}`,
      `Net Payable Amount: ${formatINR(bill.netPayable)} (Balance: ${formatINR(bill.balanceAmount)})`,
      tripSummary ? `Trip Details: ${tripSummary}` : null,
      `Bill PDF is attached/downloaded for your reference.`,
      `Regards, ${String(company?.companyName || "FreightFlow Logistics")}`,
    ]
      .filter(Boolean)
      .join("\n");

    setWaModal({ bill, payeeName, payeePan, mobile, message });
  }

  async function handleSendWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    if (!waModal) return;
    const { file, blob, filename } = getBillPdfFile({
      bill: waModal.bill as unknown as Record<string, unknown>,
      payeeName: waModal.payeeName,
      payeePan: waModal.payeePan,
      company,
    });

    // Always download PDF so desktop users can attach it directly in WhatsApp Web
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    const digits = waModal.mobile.replace(/\D/g, "");
    const phone = digits.length === 10 ? `91${digits}` : digits;

    // Try Web Share API with PDF file where supported (mobile/modern browsers)
    if (
      typeof navigator !== "undefined" &&
      "canShare" in navigator &&
      navigator.canShare?.({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: `Bill ${waModal.bill.billNumber}`,
          text: waModal.message,
        });
        notify(`Shared ${filename} with prefilled message.`);
        setWaModal(null);
        return;
      } catch {
        // Fallback to wa.me URL below if user cancels or share unavailable
      }
    }

    const waUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(waModal.message)}`
      : `https://wa.me/?text=${encodeURIComponent(waModal.message)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    notify(`Downloaded ${filename} and opened WhatsApp to ${waModal.mobile || "select contact"}.`);
    setWaModal(null);
  }

  async function handleBillCellSave(row: BillRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, string> = {};
      if (colKey === "dueDate") payload.dueDate = nextValue.trim();
      if (colKey === "remarks") payload.remarks = nextValue.trim();
      const res = await fetch(`/api/bills/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated ${row.billNumber}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const billColumns: KeyboardColumn<BillRow>[] = [
    {
      key: "billNumber",
      label: "Bill #",
      minWidth: "150px",
      render: (b) => (
        <div>
          <div className="font-mono text-xs font-bold text-slate-900">{b.billNumber}</div>
          <div className="text-[11px] text-slate-500">{b.billDate}</div>
        </div>
      ),
    },
    {
      key: "dueDate",
      label: "Due Date",
      minWidth: "120px",
      editable: hasPermission("canCreateBills"),
      editType: "date",
      getEditValue: (b) => b.dueDate,
      render: (b) => <span className="text-xs text-slate-700">{b.dueDate}</span>,
    },
    {
      key: "payee",
      label: "Payee (Owner / Broker)",
      minWidth: "180px",
      render: (b) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-900">
            {b.payeeType === "BROKER" ? b.brokerName : b.ownerName}
          </div>
          <div className="text-[11px] text-slate-500">
            {b.payeeType} • {(b.payeeType === "BROKER" ? b.brokerMobile : b.ownerMobile) || "No mobile"}
          </div>
        </div>
      ),
    },
    {
      key: "trip",
      label: "Trip & Vehicle",
      minWidth: "180px",
      render: (b) => (
        <div className="text-xs">
          <div className="font-mono">{b.vehicleNumber || "-"}</div>
          <div className="text-[11px] text-slate-500">
            {b.tripCode || "Manual"} • {b.loadingLocation} → {b.unloadingLocation}
          </div>
        </div>
      ),
    },
    {
      key: "gross",
      label: "Gross / TDS",
      align: "right",
      minWidth: "140px",
      render: (b) => (
        <div className="text-xs">
          <div>{formatINR(b.grossAmount)}</div>
          <div className="text-[11px] text-slate-500">
            TDS ({b.tdsRate}%): -{formatINR(b.tdsAmount)}
          </div>
        </div>
      ),
    },
    {
      key: "netPayable",
      label: "Net Payable",
      align: "right",
      minWidth: "120px",
      render: (b) => (
        <span className="font-semibold text-slate-900">{formatINR(b.netPayable)}</span>
      ),
    },
    {
      key: "balanceAmount",
      label: "Balance",
      align: "right",
      minWidth: "120px",
      render: (b) => (
        <span className="font-bold text-red-700">{formatINR(b.balanceAmount)}</span>
      ),
    },
    {
      key: "remarks",
      label: "Remarks",
      minWidth: "150px",
      editable: hasPermission("canCreateBills"),
      editType: "text",
      getEditValue: (b) => b.remarks || "",
      render: (b) => <span className="text-xs text-slate-600">{b.remarks || "-"}</span>,
    },
    {
      key: "paymentStatus",
      label: "Status",
      minWidth: "120px",
      render: (b) => <StatusBadge status={b.paymentStatus} />,
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "240px",
      isAction: true,
      render: (b) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => openDetail(b.id)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> View
          </button>
          <button
            onClick={() => openWhatsAppModal(b)}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-[#dcfce7] px-2 py-1 text-xs font-semibold text-[#166534] hover:bg-emerald-200"
            title="Send Bill PDF via WhatsApp"
          >
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </button>
          {b.paymentStatus !== "Cancelled" &&
            toNum(b.balanceAmount) > 0 &&
            hasPermission("canRecordPayments") && (
              <button
                onClick={() => {
                  setPaymentModal(b);
                  setPaymentForm({
                    paymentDate: new Date().toISOString().slice(0, 10),
                    amount: String(b.balanceAmount),
                    paymentMode: "NEFT/RTGS",
                    referenceNumber: "",
                    remarks: "",
                  });
                }}
                className="inline-flex items-center gap-1 rounded-md bg-[#c2410c] px-2 py-1 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <IndianRupee className="h-3.5 w-3.5" /> Pay
              </button>
            )}
          {b.paymentStatus !== "Cancelled" &&
            toNum(b.paidAmount) === 0 &&
            hasPermission("canCreateBills") && (
              <button
                onClick={() => setCancelTarget(b)}
                className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
              >
                <Ban className="h-3.5 w-3.5" />
              </button>
            )}
        </div>
      ),
    },
  ];

  const exportCols = [
    { key: "billNumber", label: "Bill #" },
    { key: "billDate", label: "Date" },
    { key: "payeeType", label: "Payee Type" },
    { key: "vehicleNumber", label: "Vehicle #" },
    { key: "grossAmount", label: "Gross" },
    { key: "tdsAmount", label: "TDS" },
    { key: "netPayable", label: "Net Payable" },
    { key: "balanceAmount", label: "Balance" },
    { key: "paymentStatus", label: "Status" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Bill Management (Owner & Broker Payables)"
        subtitle="Generate truck hire & broker bills, apply configurable TDS rules & track payables"
        actions={
          <>
            {hasPermission("canExportData") && (
              <>
                <button
                  onClick={() =>
                    exportTableExcel("bills", exportCols, bills as unknown as Record<string, unknown>[])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Purchase Bills Register",
                      "FreightFlow TMS",
                      exportCols,
                      bills as unknown as Record<string, unknown>[],
                      "bills"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> PDF
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Printer className="h-4 w-4" /> Print
                </button>
              </>
            )}
            {hasPermission("canCreateBills") && (
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Plus className="h-4 w-4" /> Generate Bill
              </button>
            )}
          </>
        }
      />

      <div className="no-print mb-4 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Bill #, Owner, Broker, Vehicle #..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            {BILL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <DateRangeFilter
          preset={dateFilter.preset}
          from={dateFilter.from}
          to={dateFilter.to}
          onChange={setDateFilter}
        />
      </div>

      <KeyboardTable
        columns={billColumns}
        rows={bills}
        rowKey={(b) => b.id}
        loading={loading}
        emptyMessage="No purchase bills generated yet."
        onCellSave={handleBillCellSave}
        renderMobileCard={(b) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-sm font-bold text-slate-900">{b.billNumber}</div>
                <div className="text-xs font-semibold text-[#c2410c] truncate">
                  {b.payeeType === "BROKER" ? b.brokerName : b.ownerName}
                </div>
                <div className="text-[11px] text-slate-500">
                  {b.vehicleNumber || "-"} • Due: {b.dueDate}
                </div>
              </div>
              <StatusBadge status={b.paymentStatus} />
            </div>

            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[10px] text-slate-500">Net Payable</div>
                <div className="font-semibold text-slate-900">{formatINR(b.netPayable)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">TDS ({b.tdsRate}%)</div>
                <div className="font-semibold text-slate-700">{formatINR(b.tdsAmount)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Balance</div>
                <div className="font-bold text-red-700">{formatINR(b.balanceAmount)}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => openDetail(b.id)}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5" /> View
              </button>
              <button
                type="button"
                onClick={() => openWhatsAppModal(b)}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-[#dcfce7] px-2.5 py-1.5 text-xs font-semibold text-[#166534]"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </button>
              {b.paymentStatus !== "Cancelled" &&
                toNum(b.balanceAmount) > 0 &&
                hasPermission("canRecordPayments") && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentModal(b);
                      setPaymentForm({
                        paymentDate: new Date().toISOString().slice(0, 10),
                        amount: String(b.balanceAmount),
                        paymentMode: "NEFT/RTGS",
                        referenceNumber: "",
                        remarks: "",
                      });
                    }}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#c2410c] px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    <IndianRupee className="h-3.5 w-3.5" /> Pay
                  </button>
                )}
            </div>
          </div>
        )}
      />

      {/* Create Bill Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Truck Owner / Broker Bill"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Link Trip (Optional)
              </label>
              <select
                value={form.tripId}
                onChange={(e) => applyTrip(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Standalone / Manual Bill</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tripCode} — {t.vehicleNumber} (Hire: {formatINR(t.truckHireAmount)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Payee Type *
              </label>
              <select
                value={form.payeeType}
                onChange={(e) => {
                  const pt = e.target.value as "OWNER" | "BROKER";
                  const cat =
                    pt === "BROKER"
                      ? brokers.find((b) => String(b.id) === form.brokerId)?.tdsCategory ||
                        "Company/Firm"
                      : owners.find((o) => String(o.id) === form.ownerId)?.tdsCategory ||
                        "Individual/HUF";
                  setForm({
                    ...form,
                    payeeType: pt,
                    tdsRate: defaultRateForCategory(cat),
                  });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="OWNER">Truck Owner</option>
                <option value="BROKER">Broker</option>
              </select>
            </div>

            {form.payeeType === "OWNER" ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Truck Owner *
                </label>
                <select
                  required
                  value={form.ownerId}
                  onChange={(e) => {
                    const o = owners.find((x) => String(x.id) === e.target.value);
                    setForm({
                      ...form,
                      ownerId: e.target.value,
                      tdsRate: defaultRateForCategory(o?.tdsCategory || "Individual/HUF"),
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Select Truck Owner...</option>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.ownerName} ({o.tdsCategory})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Broker *</label>
                <select
                  required
                  value={form.brokerId}
                  onChange={(e) => {
                    const b = brokers.find((x) => String(x.id) === e.target.value);
                    setForm({
                      ...form,
                      brokerId: e.target.value,
                      tdsRate: defaultRateForCategory(b?.tdsCategory || "Company/Firm"),
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Select Broker...</option>
                  {brokers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.brokerName} ({b.tdsCategory})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Bill Date *
              </label>
              <input
                type="date"
                required
                value={form.billDate}
                onChange={(e) => setForm({ ...form, billDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Vehicle Number
              </label>
              <input
                value={form.vehicleNumber}
                onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Driver Name</label>
              <input
                value={form.driverName}
                onChange={(e) => setForm({ ...form, driverName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Truck Hire / Base Amount (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={form.truckHireAmount}
                onChange={(e) => setForm({ ...form, truckHireAmount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Additional Charges (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.additionalCharges}
                onChange={(e) => setForm({ ...form, additionalCharges: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Deductions / Advances (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={form.deductions}
                onChange={(e) => setForm({ ...form, deductions: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                TDS Rate (%) — Configurable in Settings
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.tdsApplicable}
                  onChange={(e) => setForm({ ...form, tdsApplicable: e.target.checked })}
                />
                <input
                  type="number"
                  step="0.01"
                  disabled={!form.tdsApplicable}
                  value={form.tdsRate}
                  onChange={(e) => setForm({ ...form, tdsRate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#78350f] p-4 text-xs text-white flex flex-wrap justify-between items-center gap-2">
            <div>Gross: {formatINR(calc.grossAmount)}</div>
            <div>TDS Deducted: -{formatINR(calc.tdsAmount)}</div>
            <div className="text-base font-bold text-amber-300">
              Net Payable: {formatINR(calc.netPayable)}
            </div>
          </div>

          <PendingDocumentPicker
            entityType="BILL"
            queuedDocs={queuedDocs}
            onChange={setQueuedDocs}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#c2410c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
            >
              {saving ? "Generating..." : "Generate Bill"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bill Detail / PDF / Print / Supporting Docs */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={`Bill ${detailData?.bill.billNumber || ""}`}
        maxWidth="max-w-4xl"
      >
        {detailData && (
          <div className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <StatusBadge status={detailData.bill.paymentStatus} />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    openWhatsAppModal(
                      detailData.bill,
                      String(
                        detailData.bill.payeeType === "BROKER"
                          ? detailData.broker?.brokerName || ""
                          : detailData.owner?.ownerName || ""
                      ),
                      String(
                        detailData.bill.payeeType === "BROKER"
                          ? detailData.broker?.panNumber || ""
                          : detailData.owner?.panNumber || ""
                      ),
                      String(
                        detailData.bill.payeeType === "BROKER"
                          ? detailData.broker?.mobile || ""
                          : detailData.owner?.mobile || ""
                      )
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-[#dcfce7] px-3 py-1.5 text-xs font-semibold text-[#166534] hover:bg-emerald-200"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Send via WhatsApp
                </button>
                <button
                  onClick={() =>
                    generateBillPdf({
                      bill: detailData.bill as unknown as Record<string, unknown>,
                      payeeName: String(
                        detailData.bill.payeeType === "BROKER"
                          ? detailData.broker?.brokerName || ""
                          : detailData.owner?.ownerName || ""
                      ),
                      payeePan: String(
                        detailData.bill.payeeType === "BROKER"
                          ? detailData.broker?.panNumber || ""
                          : detailData.owner?.panNumber || ""
                      ),
                      company: detailData.company,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9a3412]"
                >
                  <Download className="h-3.5 w-3.5" /> Download PDF
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Printer className="h-3.5 w-3.5" /> Print Bill
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 text-xs space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {String(detailData.company?.companyName || "")}
                  </div>
                  <div className="text-slate-500">FREIGHT PURCHASE BILL</div>
                </div>
                <div className="sm:text-right">
                  <div className="font-mono font-bold text-sm">{detailData.bill.billNumber}</div>
                  <div>Bill Date: {detailData.bill.billDate}</div>
                  <div>Due Date: {detailData.bill.dueDate}</div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div>
                    Payee ({detailData.bill.payeeType}):{" "}
                    <strong>
                      {String(
                        detailData.bill.payeeType === "BROKER"
                          ? detailData.broker?.brokerName || ""
                          : detailData.owner?.ownerName || ""
                      )}
                    </strong>
                  </div>
                  <div>
                    Vehicle: <span className="font-mono">{detailData.bill.vehicleNumber || "-"}</span>
                  </div>
                </div>
                <div className="sm:text-right">
                  <div>Gross: {formatINR(detailData.bill.grossAmount)}</div>
                  <div>
                    TDS ({detailData.bill.tdsRate}%): -{formatINR(detailData.bill.tdsAmount)}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    Net Payable: {formatINR(detailData.bill.netPayable)}
                  </div>
                  <div className="font-bold text-red-700">
                    Balance: {formatINR(detailData.bill.balanceAmount)}
                  </div>
                </div>
              </div>
            </div>

            {detailData.payments.length > 0 && (
              <div className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="mb-2 font-bold text-slate-700">Payment History</div>
                <div className="divide-y divide-slate-100">
                  {detailData.payments.map((p) => (
                    <div key={String(p.id)} className="flex justify-between py-1.5">
                      <span>
                        <strong className="font-mono">{String(p.paymentCode)}</strong> •{" "}
                        {String(p.paymentDate)} • {String(p.paymentMode)}{" "}
                        {p.referenceNumber ? `(${String(p.referenceNumber)})` : ""}
                      </span>
                      <span className="font-bold text-[#c2410c]">{formatINR(String(p.amount))}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DocumentManager entityType="BILL" entityId={detailData.bill.id} />
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(paymentModal)}
        onClose={() => setPaymentModal(null)}
        title={`Record Bill Payout — ${paymentModal?.billNumber || ""}`}
      >
        {paymentModal && (
          <form onSubmit={handleRecordPayment} className="space-y-3 text-sm">
            <div className="rounded-lg bg-[#fcfaf2] p-3 text-xs">
              Outstanding Payable:{" "}
              <strong className="text-red-700">{formatINR(paymentModal.balanceAmount)}</strong>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Payment Date *
                </label>
                <input
                  type="date"
                  required
                  value={paymentForm.paymentDate}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Amount Paid (INR) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  max={toNum(paymentModal.balanceAmount)}
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Payment Mode
                </label>
                <select
                  value={paymentForm.paymentMode}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  UTR / Reference #
                </label>
                <input
                  value={paymentForm.referenceNumber}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#c2410c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                {saving ? "Recording..." : "Save Payout"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Bill"
        message={`Cancel bill ${cancelTarget?.billNumber}?`}
        confirmLabel="Cancel Bill"
        danger
        loading={saving}
        onConfirm={handleCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Send via WhatsApp Modal */}
      <Modal
        open={Boolean(waModal)}
        onClose={() => setWaModal(null)}
        title={`Send Bill ${waModal?.bill.billNumber || ""} via WhatsApp`}
      >
        {waModal && (
          <form onSubmit={handleSendWhatsApp} className="space-y-3 text-sm">
            <div className="rounded-lg border border-[#eae4d3] bg-[#fcfaf2] p-3 text-xs text-[#451a03]">
              Generates <strong>{waModal.bill.billNumber}.pdf</strong> and opens WhatsApp (or system
              Share Sheet with PDF attachment where supported) for{" "}
              <strong>{waModal.payeeName}</strong>.
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Registered Mobile Number (WhatsApp) *
              </label>
              <input
                required
                value={waModal.mobile}
                onChange={(e) => setWaModal({ ...waModal, mobile: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Prefilled WhatsApp Message
              </label>
              <textarea
                rows={7}
                required
                value={waModal.message}
                onChange={(e) => setWaModal({ ...waModal, message: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWaModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#166534] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <MessageCircle className="h-4 w-4" /> Generate PDF &amp; Send via WhatsApp
              </button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}

export default function BillsPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="p-8 text-center text-sm text-slate-500">Loading Bills...</div>
        </AppShell>
      }
    >
      <BillsContent />
    </Suspense>
  );
}
