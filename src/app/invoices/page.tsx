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
import { INDIAN_STATES, INVOICE_STATUSES, PAYMENT_MODES } from "@/lib/constants";
import {
  amountToIndianWords,
  calculateGstBreakdown,
  formatINR,
  toNum,
} from "@/lib/calculations";
import {
  exportTableExcel,
  exportTablePdf,
  generateInvoicePdf,
  getInvoicePdfFile,
} from "@/lib/pdf-export";

interface InvoiceRow {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  shipperId: number;
  shipperName: string;
  shipperMobile?: string;
  shipperGst: string;
  shipperBillingAddress?: string;
  loadId: number | null;
  loadCode: string | null;
  tripId: number | null;
  tripCode: string | null;
  lrNumber?: string;
  tripLrNumber?: string | null;
  vehicleNumber: string;
  loadingLocation: string;
  unloadingLocation: string;
  materialDescription?: string;
  hsnCode?: string;
  hsnDescription?: string;
  serviceDescription: string;
  quantityWeight: string;
  rateType: string;
  rate: string;
  freightAmount: string;
  additionalCharges: string;
  taxableAmount: string;
  gstRate: string;
  taxTreatment: "INTRA_STATE" | "INTER_STATE";
  placeOfSupplyState: string;
  placeOfSupplyCode: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceAmount: string;
  status: string;
  remarks: string;
}

function InvoicesContent() {
  const { hasPermission, notify } = useApp();
  const searchParams = useSearchParams();
  const prefillTripId = searchParams.get("tripId");

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [shippers, setShippers] = useState<
    {
      id: number;
      customerCode: string;
      companyName: string;
      mobile?: string;
      state: string;
      stateCode: string;
      gstNumber: string;
    }[]
  >([]);
  const [trips, setTrips] = useState<
    {
      id: number;
      tripCode: string;
      lrNumber?: string;
      loadId: number;
      shipperId: number;
      shipperName: string;
      vehicleNumber: string;
      loadingLocation: string;
      unloadingLocation: string;
      materialDetails: string;
      totalWeight: string;
      freightAmount: string;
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
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: "",
    shipperId: "",
    tripId: "",
    lrNumber: "",
    vehicleNumber: "",
    loadingLocation: "",
    unloadingLocation: "",
    materialDescription: "",
    hsnCode: "",
    hsnDescription: "",
    serviceDescription: "Road Freight Transportation Services",
    quantityWeight: "",
    rateType: "FLAT" as "FLAT" | "PER_TON",
    rate: "0",
    freightAmount: "0",
    additionalCharges: "0",
    gstApplicable: false,
    gstRate: "0",
    placeOfSupplyState: "Maharashtra",
    placeOfSupplyCode: "27",
    remarks: "",
  });

  const [previewData, setPreviewData] = useState<{
    invoice: InvoiceRow;
    shipper: Record<string, unknown> | null;
    company: Record<string, unknown> | null;
    trip?: Record<string, unknown> | null;
    payments: Record<string, unknown>[];
  } | null>(null);

  const [waModal, setWaModal] = useState<{
    invoice: InvoiceRow;
    shipper: Record<string, unknown> | null;
    trip?: Record<string, unknown> | null;
    mobile: string;
    message: string;
  } | null>(null);

  const [paymentModal, setPaymentModal] = useState<InvoiceRow | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    paymentDate: new Date().toISOString().slice(0, 10),
    amount: "",
    paymentMode: "NEFT/RTGS",
    referenceNumber: "",
    remarks: "",
  });

  const [cancelTarget, setCancelTarget] = useState<InvoiceRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      if (dateFilter.from) qs.set("from", dateFilter.from);
      if (dateFilter.to) qs.set("to", dateFilter.to);
      const [iRes, sRes, tRes, setRes] = await Promise.all([
        fetch(`/api/invoices?${qs.toString()}`),
        fetch("/api/shippers"),
        fetch("/api/trips"),
        fetch("/api/settings"),
      ]);
      if (iRes.ok) setInvoices((await iRes.json()).invoices || []);
      if (sRes.ok) setShippers((await sRes.json()).shippers || []);
      if (tRes.ok) setTrips((await tRes.json()).trips || []);
      if (setRes.ok) {
        const s = await setRes.json();
        setCompany(s.settings || null);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, dateFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const applyTrip = useCallback(
    (tripIdStr: string) => {
      const t = trips.find((x) => String(x.id) === tripIdStr);
      if (!t) return;
      const s = shippers.find((x) => x.id === t.shipperId);
      setForm((prev) => ({
        ...prev,
        tripId: tripIdStr,
        shipperId: String(t.shipperId),
        lrNumber: t.lrNumber || prev.lrNumber,
        vehicleNumber: t.vehicleNumber,
        loadingLocation: t.loadingLocation,
        unloadingLocation: t.unloadingLocation,
        materialDescription: t.materialDetails,
        serviceDescription: `Freight Charges (${t.tripCode}): ${t.materialDetails}`,
        quantityWeight: `${t.totalWeight} Ton`,
        rate: String(t.freightAmount),
        freightAmount: String(t.freightAmount),
        placeOfSupplyState: s?.state || prev.placeOfSupplyState,
        placeOfSupplyCode: s?.stateCode || prev.placeOfSupplyCode,
      }));
    },
    [trips, shippers]
  );

  useEffect(() => {
    if (prefillTripId && trips.length > 0 && shippers.length > 0) {
      applyTrip(prefillTripId);
      setCreateOpen(true);
    }
  }, [prefillTripId, trips, shippers, applyTrip]);

  const companyStateCode = String(company?.stateCode || "27");
  const effectiveGstRate = form.gstApplicable ? toNum(form.gstRate) : 0;
  const gstCalc = calculateGstBreakdown({
    taxableAmount: toNum(form.freightAmount) + toNum(form.additionalCharges),
    gstRate: effectiveGstRate,
    companyStateCode,
    placeOfSupplyCode: form.placeOfSupplyCode,
  });

  function openCreate() {
    const firstShipper = shippers[0];
    setQueuedDocs([]);
    setForm({
      invoiceDate: new Date().toISOString().slice(0, 10),
      dueDate: "",
      shipperId: firstShipper ? String(firstShipper.id) : "",
      tripId: "",
      lrNumber: "",
      vehicleNumber: "",
      loadingLocation: "",
      unloadingLocation: "",
      materialDescription: "",
      hsnCode: "",
      hsnDescription: "",
      serviceDescription: "Road Freight Transportation Services",
      quantityWeight: "",
      rateType: "FLAT",
      rate: "0",
      freightAmount: "0",
      additionalCharges: "0",
      gstApplicable: false,
      gstRate: "0",
      placeOfSupplyState: firstShipper?.state || "Maharashtra",
      placeOfSupplyCode: firstShipper?.stateCode || companyStateCode,
      remarks: "",
    });
    setCreateOpen(true);
  }

  async function openPreview(id: number, autoPrint = false) {
    const res = await fetch(`/api/invoices/${id}`);
    if (res.ok) {
      setPreviewData(await res.json());
      if (autoPrint) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => window.print());
        });
      }
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        shipperId: Number(form.shipperId),
        tripId: form.tripId ? Number(form.tripId) : null,
        rate: Number(form.rate || form.freightAmount || 0),
        freightAmount: Number(form.freightAmount || 0),
        additionalCharges: Number(form.additionalCharges || 0),
        gstApplicable: form.gstApplicable,
        gstRate: form.gstApplicable ? Number(form.gstRate || 0) : 0,
        dueDate: form.dueDate || undefined,
      };
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate invoice");
      if (queuedDocs.length > 0 && data.invoice?.id) {
        const up = await uploadPendingDocuments("INVOICE", data.invoice.id, queuedDocs);
        if (up.errorMessage) {
          notify(
            `Invoice ${data.invoice.invoiceNumber} generated, but document upload failed: ${up.errorMessage}`,
            "error"
          );
        } else {
          notify(
            `Invoice ${data.invoice.invoiceNumber} generated with ${up.uploadedCount} document(s)!`
          );
        }
      } else {
        notify(`Invoice ${data.invoice.invoiceNumber} generated!`);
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
      const res = await fetch(`/api/invoices/${paymentModal.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...paymentForm,
          amount: Number(paymentForm.amount),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Payment failed");
      notify(`Receipt ${data.payment.paymentCode} recorded!`);
      setPaymentModal(null);
      loadData();
      if (previewData && previewData.invoice.id === paymentModal.id) {
        openPreview(paymentModal.id);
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
      const res = await fetch(`/api/invoices/${cancelTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cancel failed");
      notify(`Invoice ${cancelTarget.invoiceNumber} cancelled.`);
      setCancelTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Cancel failed", "error");
    } finally {
      setSaving(false);
    }
  }

  function openWhatsAppModal(
    inv: InvoiceRow,
    shipperObj?: Record<string, unknown> | null,
    tripObj?: Record<string, unknown> | null
  ) {
    const shipperRec =
      shipperObj || shippers.find((s) => s.id === inv.shipperId) || null;
    const customerName = String(
      shipperRec?.companyName || inv.shipperName || "Customer"
    );
    const mobile = String(shipperRec?.mobile || inv.shipperMobile || "");
    const message = [
      `Hello ${customerName},`,
      `Please find your Freight Invoice details:`,
      `Invoice No: ${inv.invoiceNumber}`,
      `Date: ${inv.invoiceDate}`,
      `Total Amount: ${formatINR(inv.totalAmount)}`,
      inv.loadingLocation || inv.unloadingLocation
        ? `Route: ${inv.loadingLocation || "-"} -> ${inv.unloadingLocation || "-"}`
        : null,
      `Invoice PDF is attached/downloaded for your reference.`,
      `Regards, ${String(company?.companyName || "FreightFlow Logistics")}`,
    ]
      .filter(Boolean)
      .join("\n");

    setWaModal({
      invoice: inv,
      shipper: shipperRec || {
        companyName: inv.shipperName,
        billingAddress: inv.shipperBillingAddress || "",
        gstNumber: inv.shipperGst || "",
      },
      trip: tripObj || null,
      mobile,
      message,
    });
  }

  async function handleSendWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    if (!waModal) return;

    // Fetch full invoice details if opened directly from table row
    let invObj = waModal.invoice as unknown as Record<string, unknown>;
    let shipperObj = waModal.shipper;
    let tripObj = waModal.trip || null;
    let compObj = company;
    if (!shipperObj?.billingAddress) {
      const res = await fetch(`/api/invoices/${waModal.invoice.id}`);
      if (res.ok) {
        const d = await res.json();
        invObj = d.invoice;
        shipperObj = d.shipper;
        tripObj = d.trip;
        compObj = d.company;
      }
    }

    const { file, blob, filename } = getInvoicePdfFile({
      invoice: invObj,
      shipper: shipperObj,
      company: compObj,
      trip: tripObj,
    });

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

    if (
      typeof navigator !== "undefined" &&
      "canShare" in navigator &&
      navigator.canShare?.({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: `Invoice ${waModal.invoice.invoiceNumber}`,
          text: waModal.message,
        });
        notify(`Shared ${filename} via WhatsApp.`);
        setWaModal(null);
        return;
      } catch {
        // Fallback to wa.me below
      }
    }

    const waUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(waModal.message)}`
      : `https://wa.me/?text=${encodeURIComponent(waModal.message)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    notify(`Downloaded ${filename} and opened WhatsApp to ${waModal.mobile || "select contact"}.`);
    setWaModal(null);
  }

  async function handleInvoiceCellSave(row: InvoiceRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, string> = {};
      if (colKey === "dueDate") payload.dueDate = nextValue.trim();
      if (colKey === "remarks") payload.remarks = nextValue.trim();
      const res = await fetch(`/api/invoices/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Invoice ${row.invoiceNumber}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const invoiceColumns: KeyboardColumn<InvoiceRow>[] = [
    {
      key: "invoiceNumber",
      label: "Invoice #",
      minWidth: "145px",
      render: (inv) => (
        <div>
          <div className="font-mono text-xs font-bold text-[#c2410c]">{inv.invoiceNumber}</div>
          <div className="text-[11px] text-slate-500">{inv.invoiceDate}</div>
        </div>
      ),
    },
    {
      key: "dueDate",
      label: "Due Date",
      minWidth: "120px",
      editable: hasPermission("canCreateInvoices"),
      editType: "date",
      getEditValue: (inv) => inv.dueDate,
      render: (inv) => <span className="text-xs text-slate-700">{inv.dueDate}</span>,
    },
    {
      key: "shipperName",
      label: "Shipper",
      minWidth: "175px",
      render: (inv) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-900">{inv.shipperName}</div>
          <div className="font-mono text-[11px] text-slate-500">
            {inv.shipperGst || "No GST"}
          </div>
        </div>
      ),
    },
    {
      key: "trip",
      label: "Trip / Route",
      minWidth: "180px",
      render: (inv) => (
        <div className="text-xs">
          <div>{inv.tripCode || "Manual"}</div>
          <div className="text-[11px] text-slate-500">
            {inv.loadingLocation} → {inv.unloadingLocation}
          </div>
        </div>
      ),
    },
    {
      key: "taxTreatment",
      label: "Tax Treatment",
      minWidth: "150px",
      render: (inv) => (
        <div className="text-xs">
          <div className="font-medium">
            {toNum(inv.gstRate) === 0
              ? "GST 0% (Exempt/None)"
              : `${inv.taxTreatment === "INTRA_STATE" ? "CGST + SGST" : "IGST"} (${inv.gstRate}%)`}
          </div>
          <div className="text-[11px] text-slate-500">
            POS: {inv.placeOfSupplyState} ({inv.placeOfSupplyCode})
          </div>
        </div>
      ),
    },
    {
      key: "totalAmount",
      label: "Total",
      align: "right",
      minWidth: "120px",
      render: (inv) => (
        <span className="font-semibold text-slate-900">{formatINR(inv.totalAmount)}</span>
      ),
    },
    {
      key: "balanceAmount",
      label: "Balance",
      align: "right",
      minWidth: "120px",
      render: (inv) => (
        <span className="font-bold text-amber-700">{formatINR(inv.balanceAmount)}</span>
      ),
    },
    {
      key: "remarks",
      label: "Remarks",
      minWidth: "150px",
      editable: hasPermission("canCreateInvoices"),
      editType: "text",
      getEditValue: (inv) => inv.remarks || "",
      render: (inv) => <span className="text-xs text-slate-600">{inv.remarks || "-"}</span>,
    },
    {
      key: "status",
      label: "Status",
      minWidth: "120px",
      render: (inv) => <StatusBadge status={inv.status} />,
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "305px",
      isAction: true,
      render: (inv) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => openPreview(inv.id)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> Preview
          </button>
          <button
            onClick={() => openPreview(inv.id, true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-[#fcfaf2]"
            title="Print Tax Invoice"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
          <button
            onClick={() => openWhatsAppModal(inv)}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-[#dcfce7] px-2 py-1 text-xs font-semibold text-[#166534] hover:bg-emerald-200"
            title="Send Invoice PDF via WhatsApp"
          >
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </button>
          {inv.status !== "Cancelled" &&
            toNum(inv.balanceAmount) > 0 &&
            hasPermission("canRecordPayments") && (
              <button
                onClick={() => {
                  setPaymentModal(inv);
                  setPaymentForm({
                    paymentDate: new Date().toISOString().slice(0, 10),
                    amount: String(inv.balanceAmount),
                    paymentMode: "NEFT/RTGS",
                    referenceNumber: "",
                    remarks: "",
                  });
                }}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <IndianRupee className="h-3.5 w-3.5" /> Pay
              </button>
            )}
          {inv.status !== "Cancelled" &&
            toNum(inv.paidAmount) === 0 &&
            hasPermission("canCreateInvoices") && (
              <button
                onClick={() => setCancelTarget(inv)}
                className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                title="Cancel Invoice"
              >
                <Ban className="h-3.5 w-3.5" />
              </button>
            )}
        </div>
      ),
    },
  ];

  const exportCols = [
    { key: "invoiceNumber", label: "Invoice #" },
    { key: "invoiceDate", label: "Date" },
    { key: "shipperName", label: "Shipper" },
    { key: "taxableAmount", label: "Taxable" },
    { key: "cgstAmount", label: "CGST" },
    { key: "sgstAmount", label: "SGST" },
    { key: "igstAmount", label: "IGST" },
    { key: "totalAmount", label: "Total" },
    { key: "balanceAmount", label: "Balance" },
    { key: "status", label: "Status" },
  ];

  return (
    <AppShell>
      <div className={previewData ? "no-print" : ""}>
      <PageHeader
        title="Invoice Management (Shipper Billing)"
        subtitle="Generate GST-compliant invoices, PDF/Print, record receipts & track receivables"
        actions={
          <>
            {hasPermission("canExportData") && (
              <>
                <button
                  onClick={() =>
                    exportTableExcel(
                      "invoices",
                      exportCols,
                      invoices as unknown as Record<string, unknown>[]
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Invoice Register",
                      "FreightFlow TMS",
                      exportCols,
                      invoices as unknown as Record<string, unknown>[],
                      "invoices"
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
            {hasPermission("canCreateInvoices") && (
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Plus className="h-4 w-4" /> Generate Invoice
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
              placeholder="Search by Invoice #, Shipper, Vehicle #, Route..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            {INVOICE_STATUSES.map((s) => (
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
        columns={invoiceColumns}
        rows={invoices}
        rowKey={(inv) => inv.id}
        loading={loading}
        emptyMessage="No invoices generated yet."
        onCellSave={handleInvoiceCellSave}
        renderMobileCard={(inv) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-sm font-bold text-[#c2410c]">
                  {inv.invoiceNumber}
                </div>
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {inv.shipperName}
                </div>
                <div className="text-[11px] text-slate-500">
                  Date: {inv.invoiceDate} • Due: {inv.dueDate}
                </div>
              </div>
              <StatusBadge status={inv.status} />
            </div>

            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[10px] text-slate-500">Total Amount</div>
                <div className="font-bold text-slate-900">{formatINR(inv.totalAmount)}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500">Balance Due</div>
                <div className="font-bold text-amber-700">{formatINR(inv.balanceAmount)}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => openPreview(inv.id)}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5" /> View
              </button>
              <button
                type="button"
                onClick={() => openPreview(inv.id, true)}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
              <button
                type="button"
                onClick={() => openWhatsAppModal(inv)}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-[#dcfce7] px-2.5 py-1.5 text-xs font-semibold text-[#166534]"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </button>
              {inv.status !== "Cancelled" &&
                toNum(inv.balanceAmount) > 0 &&
                hasPermission("canRecordPayments") && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentModal(inv);
                      setPaymentForm({
                        paymentDate: new Date().toISOString().slice(0, 10),
                        amount: String(inv.balanceAmount),
                        paymentMode: "NEFT/RTGS",
                        referenceNumber: "",
                        remarks: "",
                      });
                    }}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    <IndianRupee className="h-3.5 w-3.5" /> Pay
                  </button>
                )}
            </div>
          </div>
        )}
      />
      </div>

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Shipper Tax Invoice"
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
                <option value="">Standalone / Manual Invoice</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.tripCode} — {t.shipperName} ({t.vehicleNumber}) [{formatINR(t.freightAmount)}]
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Shipper *</label>
              <select
                required
                value={form.shipperId}
                onChange={(e) => {
                  const s = shippers.find((x) => String(x.id) === e.target.value);
                  setForm({
                    ...form,
                    shipperId: e.target.value,
                    placeOfSupplyState: s?.state || form.placeOfSupplyState,
                    placeOfSupplyCode: s?.stateCode || form.placeOfSupplyCode,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select Shipper...</option>
                {shippers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.customerCode} — {s.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Invoice Date *
              </label>
              <input
                type="date"
                required
                value={form.invoiceDate}
                onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Place of Supply (Determines CGST/SGST vs IGST) *
              </label>
              <select
                value={form.placeOfSupplyState}
                onChange={(e) => {
                  const st = INDIAN_STATES.find((s) => s.name === e.target.value);
                  setForm({
                    ...form,
                    placeOfSupplyState: e.target.value,
                    placeOfSupplyCode: st?.code || form.placeOfSupplyCode,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Description of Services *
              </label>
              <input
                required
                value={form.serviceDescription}
                onChange={(e) => setForm({ ...form, serviceDescription: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                LR Number (Optional)
              </label>
              <input
                value={form.lrNumber}
                onChange={(e) => setForm({ ...form, lrNumber: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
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
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Material Description
              </label>
              <input
                value={form.materialDescription}
                onChange={(e) => setForm({ ...form, materialDescription: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Quantity / Weight
              </label>
              <input
                value={form.quantityWeight}
                onChange={(e) => setForm({ ...form, quantityWeight: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                HSN Code (Optional)
              </label>
              <input
                placeholder="e.g. 996511"
                value={form.hsnCode}
                onChange={(e) => setForm({ ...form, hsnCode: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                HSN Description (Optional)
              </label>
              <input
                placeholder="e.g. Goods Transport Agency Services"
                value={form.hsnDescription}
                onChange={(e) => setForm({ ...form, hsnDescription: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Loading Location
              </label>
              <input
                value={form.loadingLocation}
                onChange={(e) => setForm({ ...form, loadingLocation: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Unloading Location
              </label>
              <input
                value={form.unloadingLocation}
                onChange={(e) => setForm({ ...form, unloadingLocation: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Rate Type &amp; Rate (INR)
              </label>
              <div className="flex gap-2">
                <select
                  value={form.rateType}
                  onChange={(e) =>
                    setForm({ ...form, rateType: e.target.value as "FLAT" | "PER_TON" })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="FLAT">Flat</option>
                  <option value="PER_TON">Per Ton</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={form.rate}
                  onChange={(e) => setForm({ ...form, rate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Freight Amount (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={form.freightAmount}
                onChange={(e) => setForm({ ...form, freightAmount: e.target.value })}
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
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>GST Rate (%) — Optional</span>
                <label className="inline-flex items-center gap-1 font-medium text-[#c2410c]">
                  <input
                    type="checkbox"
                    checked={form.gstApplicable}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        gstApplicable: e.target.checked,
                        gstRate: e.target.checked
                          ? form.gstRate === "0"
                            ? String(company?.defaultGstRate || "12")
                            : form.gstRate
                          : "0",
                      })
                    }
                  />
                  Apply GST
                </label>
              </label>
              <input
                type="number"
                step="0.01"
                disabled={!form.gstApplicable}
                value={form.gstApplicable ? form.gstRate : "0"}
                onChange={(e) => setForm({ ...form, gstRate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Due Date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#78350f] p-4 text-xs text-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                Tax Treatment:{" "}
                <strong className="text-amber-300">
                  {gstCalc.taxTreatment === "INTRA_STATE"
                    ? "Intra-State (CGST + SGST)"
                    : "Inter-State (IGST)"}
                </strong>
              </div>
              <div>
                {gstCalc.taxTreatment === "INTRA_STATE"
                  ? `CGST: ${formatINR(gstCalc.cgstAmount)} | SGST: ${formatINR(gstCalc.sgstAmount)}`
                  : `IGST: ${formatINR(gstCalc.igstAmount)}`}
              </div>
              <div className="text-base font-bold text-emerald-300">
                Grand Total: {formatINR(gstCalc.totalAmount)}
              </div>
            </div>
          </div>

          <PendingDocumentPicker
            entityType="INVOICE"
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
              {saving ? "Generating..." : "Generate Invoice"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Invoice Preview / PDF / Print / WhatsApp Modal */}
      <Modal
        open={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={`Invoice ${previewData?.invoice.invoiceNumber || ""}`}
        maxWidth="max-w-4xl"
      >
        {previewData && (
          <div className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <StatusBadge status={previewData.invoice.status} />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    openWhatsAppModal(
                      previewData.invoice,
                      previewData.shipper,
                      previewData.trip
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-[#dcfce7] px-3 py-1.5 text-xs font-semibold text-[#166534] hover:bg-emerald-200"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Send via WhatsApp
                </button>
                <button
                  onClick={() =>
                    generateInvoicePdf({
                      invoice: previewData.invoice as unknown as Record<string, unknown>,
                      shipper: previewData.shipper,
                      company: previewData.company,
                      trip: previewData.trip,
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
                  <Printer className="h-3.5 w-3.5" /> Print Invoice
                </button>
              </div>
            </div>

            <TaxInvoiceSheet previewData={previewData} />

            {previewData.payments.length > 0 && (
              <div className="rounded-lg border border-slate-200 p-3 text-xs">
                <div className="mb-2 font-bold text-slate-700">Payment History</div>
                <div className="divide-y divide-slate-100">
                  {previewData.payments.map((p) => (
                    <div key={String(p.id)} className="flex justify-between py-1.5">
                      <span>
                        <strong className="font-mono">{String(p.paymentCode)}</strong> •{" "}
                        {String(p.paymentDate)} • {String(p.paymentMode)}{" "}
                        {p.referenceNumber ? `(${String(p.referenceNumber)})` : ""}
                      </span>
                      <span className="font-bold text-emerald-700">
                        {formatINR(String(p.amount))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DocumentManager entityType="INVOICE" entityId={previewData.invoice.id} />
          </div>
        )}
      </Modal>

      {/* Dedicated Full-Page Print Sheet (renders only during window.print()) */}
      {previewData && (
        <div className="hidden print-only">
          <TaxInvoiceSheet previewData={previewData} />
        </div>
      )}

      {/* Record Receipt Payment Modal */}
      <Modal
        open={Boolean(paymentModal)}
        onClose={() => setPaymentModal(null)}
        title={`Record Payment — ${paymentModal?.invoiceNumber || ""}`}
      >
        {paymentModal && (
          <form onSubmit={handleRecordPayment} className="space-y-3 text-sm">
            <div className="rounded-lg bg-[#fcfaf2] p-3 text-xs">
              Outstanding Balance:{" "}
              <strong className="text-amber-700">{formatINR(paymentModal.balanceAmount)}</strong>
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
                  Amount Received (INR) *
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
                  UTR / Cheque / Ref #
                </label>
                <input
                  value={paymentForm.referenceNumber}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Remarks</label>
                <input
                  value={paymentForm.remarks}
                  onChange={(e) => setPaymentForm({ ...paymentForm, remarks: e.target.value })}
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
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {saving ? "Recording..." : "Save Payment"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Invoice"
        message={`Cancel invoice ${cancelTarget?.invoiceNumber}? This cannot be undone.`}
        confirmLabel="Cancel Invoice"
        danger
        loading={saving}
        onConfirm={handleCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Send Invoice via WhatsApp Modal */}
      <Modal
        open={Boolean(waModal)}
        onClose={() => setWaModal(null)}
        title={`Send Invoice ${waModal?.invoice.invoiceNumber || ""} via WhatsApp`}
      >
        {waModal && (
          <form onSubmit={handleSendWhatsApp} className="space-y-3 text-sm">
            <div className="rounded-lg border border-[#eae4d3] bg-[#fcfaf2] p-3 text-xs text-[#451a03]">
              Generates <strong>{waModal.invoice.invoiceNumber}.pdf</strong> and shares/opens
              WhatsApp to{" "}
              <strong>{String(waModal.shipper?.companyName || waModal.invoice.shipperName)}</strong>.
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Customer Registered Mobile Number (WhatsApp) *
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

function TaxInvoiceSheet({
  previewData,
}: {
  previewData: {
    invoice: InvoiceRow;
    shipper: Record<string, unknown> | null;
    company: Record<string, unknown> | null;
    trip?: Record<string, unknown> | null;
  };
}) {
  const { invoice, shipper, company, trip } = previewData;
  const gstRateNum = toNum(invoice.gstRate);
  const additionalChargesNum = toNum(invoice.additionalCharges);
  const lrNo = String(invoice.lrNumber || trip?.lrNumber || "-");
  const tripNo = String(invoice.tripCode || trip?.tripCode || "-");
  const loadNo = String(invoice.loadCode || "");
  const material = String(
    invoice.materialDescription || trip?.materialDetails || invoice.serviceDescription || "-"
  );
  const shipperFullAddress = [
    shipper?.billingAddress,
    shipper?.state
      ? `${String(shipper.state)}${shipper?.stateCode ? ` (${String(shipper.stateCode)})` : ""}`
      : null,
    shipper?.pinCode ? `PIN: ${String(shipper.pinCode)}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs space-y-4 print:rounded-none print:border-slate-300 print:p-5 print:shadow-none">
      {/* Header: Company & Invoice Details */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row print:flex-row">
        <div className="space-y-0.5">
          <div className="text-lg font-bold text-slate-900">
            {String(company?.companyName || "")}
          </div>
          <div className="text-slate-600">
            {[company?.address, company?.city, company?.state, company?.pinCode]
              .filter(Boolean)
              .join(", ")}
          </div>
          <div className="pt-0.5 font-mono text-slate-700">
            GSTIN: {String(company?.gstNumber || "Not Provided")} | State:{" "}
            {String(company?.state || "-")} ({String(company?.stateCode || "-")})
          </div>
          {(company?.panNumber || company?.phone || company?.email) ? (
            <div className="text-slate-600">
              {[
                company?.panNumber ? `PAN: ${String(company.panNumber)}` : null,
                company?.phone ? `Ph: ${String(company.phone)}` : null,
                company?.email ? `Email: ${String(company.email)}` : null,
              ]
                .filter(Boolean)
                .join(" | ")}
            </div>
          ) : null}
        </div>
        <div className="sm:text-right print:text-right shrink-0">
          <div className="text-base font-bold text-[#c2410c]">TAX INVOICE</div>
          <div className="font-mono text-sm font-bold text-slate-900">
            {invoice.invoiceNumber}
          </div>
          <div>Invoice Date: {invoice.invoiceDate}</div>
          <div>Due Date: {invoice.dueDate}</div>
          <div className="text-[11px] font-semibold text-slate-600">
            Status: {invoice.status}
          </div>
        </div>
      </div>

      {/* Customer & Consignment / Trip Metadata */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2 border-b border-slate-200 pb-4">
        <div className="space-y-0.5">
          <div className="font-bold text-slate-500 uppercase">Bill To (Customer)</div>
          <div className="text-sm font-bold text-slate-900">
            {String(shipper?.companyName || invoice.shipperName || "")}
          </div>
          {shipperFullAddress && <div className="text-slate-700">{shipperFullAddress}</div>}
          {(shipper?.contactPerson || shipper?.mobile) ? (
            <div className="text-slate-600">
              {[
                shipper?.contactPerson ? `Contact: ${String(shipper.contactPerson)}` : null,
                shipper?.mobile ? `Mobile: ${String(shipper.mobile)}` : null,
              ]
                .filter(Boolean)
                .join(" | ")}
            </div>
          ) : null}
          <div className="font-mono text-slate-800">
            GSTIN: {String(shipper?.gstNumber || "Unregistered / Not Provided")}
            {shipper?.panNumber ? ` | PAN: ${String(shipper.panNumber)}` : ""}
          </div>
          <div className="font-medium text-slate-800">
            Place of Supply: {invoice.placeOfSupplyState} ({invoice.placeOfSupplyCode})
          </div>
        </div>
        <div className="space-y-0.5 sm:text-right print:text-right">
          <div className="font-bold text-slate-500 uppercase">Consignment &amp; Trip Details</div>
          <div>
            Vehicle No:{" "}
            <span className="font-mono font-semibold text-slate-900">
              {invoice.vehicleNumber || "-"}
            </span>
          </div>
          <div>
            LR Number: <span className="font-mono font-semibold">{lrNo}</span> | Trip No:{" "}
            <span className="font-mono font-semibold">{tripNo}</span>
            {loadNo ? (
              <>
                {" "}
                | Load: <span className="font-mono font-semibold">{loadNo}</span>
              </>
            ) : null}
          </div>
          <div>
            Loading Location:{" "}
            <span className="font-medium text-slate-900">{invoice.loadingLocation || "-"}</span>
            {trip?.loadingDate ? ` (${String(trip.loadingDate)})` : ""}
          </div>
          <div>
            Unloading Location:{" "}
            <span className="font-medium text-slate-900">{invoice.unloadingLocation || "-"}</span>
            {trip?.actualDeliveryDate || trip?.expectedDeliveryDate
              ? ` (${String(trip.actualDeliveryDate || trip.expectedDeliveryDate)})`
              : ""}
          </div>
          <div>
            Tax Treatment:{" "}
            <span className="font-medium text-slate-900">
              {gstRateNum === 0
                ? "0% GST (Not Applicable / Exempt)"
                : invoice.taxTreatment === "INTRA_STATE"
                ? `Intra-State (CGST + SGST @ ${invoice.gstRate}%)`
                : `Inter-State (IGST @ ${invoice.gstRate}%)`}
            </span>
          </div>
        </div>
      </div>

      {/* Line Item Table with HSN, Material, Qty/Weight, Rate, Taxable Amount */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[560px] text-left">
        <thead className="bg-[#fcfaf2]">
          <tr>
            <th className="border-b border-slate-200 px-3 py-2">Service &amp; Material Description</th>
            <th className="border-b border-slate-200 px-3 py-2">HSN Code &amp; Desc</th>
            <th className="border-b border-slate-200 px-3 py-2">Qty / Weight</th>
            <th className="border-b border-slate-200 px-3 py-2 text-right">Rate</th>
            <th className="border-b border-slate-200 px-3 py-2 text-right">Taxable Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="px-3 py-2 align-top">
              <div className="font-medium text-slate-900">{invoice.serviceDescription}</div>
              {material && (
                <div className="text-[11px] text-slate-600">Material: {material}</div>
              )}
            </td>
            <td className="px-3 py-2 align-top">
              <div className="font-mono font-semibold">{invoice.hsnCode || "-"}</div>
              {invoice.hsnDescription && (
                <div className="text-[11px] text-slate-500">{invoice.hsnDescription}</div>
              )}
            </td>
            <td className="px-3 py-2 align-top">{invoice.quantityWeight || "-"}</td>
            <td className="px-3 py-2 text-right align-top">
              {formatINR(invoice.rate || invoice.freightAmount)}{" "}
              <span className="text-[10px] text-slate-500">({invoice.rateType})</span>
            </td>
            <td className="px-3 py-2 text-right font-semibold align-top">
              {formatINR(invoice.taxableAmount)}
            </td>
          </tr>
        </tbody>
      </table>
      </div>

      {/* Totals & Tax Breakdown */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row print:flex-row break-inside-avoid">
        <div className="flex-1 space-y-2.5">
          <div>
            <span className="font-semibold text-slate-700">Amount in Words: </span>
            <span className="italic text-slate-900">
              {amountToIndianWords(invoice.totalAmount)}
            </span>
          </div>
          {invoice.remarks && (
            <div className="text-slate-600">
              <span className="font-semibold text-slate-700">Remarks: </span>
              {invoice.remarks}
            </div>
          )}
          <div className="rounded-lg border border-slate-200 bg-[#fcfaf2] p-3 space-y-1">
            <div className="font-bold text-slate-700 uppercase text-[11px]">
              Bank Details &amp; Payment Instructions
            </div>
            <div>
              {company?.bankAccountHolder ? (
                <>
                  Account Name: <strong>{String(company.bankAccountHolder)}</strong> |{" "}
                </>
              ) : null}
              Bank: <strong>{String(company?.bankName || "-")}</strong> | A/C:{" "}
              <span className="font-mono">{String(company?.bankAccountNumber || "-")}</span> | IFSC:{" "}
              <span className="font-mono">{String(company?.ifscCode || "-")}</span> | Branch:{" "}
              {String(company?.bankBranch || "-")}
            </div>
            <div className="text-slate-600">
              Payment Terms: {String(shipper?.paymentTerms || "As agreed")}. Please mention{" "}
              <strong className="font-mono">{invoice.invoiceNumber}</strong> in remittance remarks.
            </div>
          </div>
        </div>

        <div className="w-full sm:w-72 print:w-72 shrink-0 space-y-1 rounded-lg border border-slate-200 p-3">
          <div className="flex justify-between">
            <span>Freight Charges:</span>
            <span>{formatINR(invoice.freightAmount)}</span>
          </div>
          {additionalChargesNum > 0 && (
            <div className="flex justify-between">
              <span>Additional Charges:</span>
              <span>{formatINR(invoice.additionalCharges)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-100 pt-1 font-medium">
            <span>Taxable Amount:</span>
            <span>{formatINR(invoice.taxableAmount)}</span>
          </div>
          {gstRateNum === 0 ? (
            <div className="flex justify-between text-slate-600">
              <span>GST (0.00%):</span>
              <span>{formatINR(0)}</span>
            </div>
          ) : invoice.taxTreatment === "INTRA_STATE" ? (
            <>
              <div className="flex justify-between">
                <span>CGST ({gstRateNum / 2}%):</span>
                <span>{formatINR(invoice.cgstAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>SGST ({gstRateNum / 2}%):</span>
                <span>{formatINR(invoice.sgstAmount)}</span>
              </div>
            </>
          ) : (
            <div className="flex justify-between">
              <span>IGST ({invoice.gstRate}%):</span>
              <span>{formatINR(invoice.igstAmount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-slate-900">
            <span>Total Invoice Amount:</span>
            <span>{formatINR(invoice.totalAmount)}</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>Amount Paid:</span>
            <span>{formatINR(invoice.paidAmount)}</span>
          </div>
          <div className="flex justify-between font-bold text-amber-700">
            <span>Balance Due:</span>
            <span>{formatINR(invoice.balanceAmount)}</span>
          </div>
        </div>
      </div>

      {/* Authorised Signatory */}
      <div className="flex items-end justify-between border-t border-slate-200 pt-4 text-[11px] text-slate-500 break-inside-avoid">
        <div>
          Subject to {String(company?.state || "company")} jurisdiction. This is a computer-generated Tax Invoice.
        </div>
        <div className="text-right">
          <div className="font-semibold text-slate-700">
            For {String(company?.companyName || "FreightFlow Logistics")}
          </div>
          <div className="mt-6 border-t border-slate-300 pt-1">Authorised Signatory</div>
        </div>
      </div>
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="p-8 text-center text-sm text-slate-500">Loading Invoices...</div>
        </AppShell>
      }
    >
      <InvoicesContent />
    </Suspense>
  );
}
