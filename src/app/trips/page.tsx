"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import {
  ConfirmDialog,
  DocumentManager,
  Modal,
  PageHeader,
  PendingDocumentPicker,
  StatusBadge,
  uploadAndNotifyPendingDocuments,
  type PendingDocItem,
} from "@/components/ui";
import { TripExcelImportModal } from "@/components/TripExcelImportModal";
import { KeyboardTable, type KeyboardColumn } from "@/components/KeyboardTable";
import { TRIP_STATUSES } from "@/lib/constants";
import { formatINR } from "@/lib/calculations";
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

interface TripRow {
  id: number;
  tripCode: string;
  publicTrackingCode?: string;
  podPublicEnabled?: boolean;
  podApproved?: boolean;
  podApprovedDate?: string | null;
  lrNumber?: string;
  loadId: number;
  loadCode: string;
  shipperId: number;
  shipperName: string;
  allocationSource: "DIRECT" | "BROKER";
  vehicleId: number;
  vehicleNumber: string;
  vehicleType: string;
  ownerId: number;
  ownerName: string;
  ownerGst: string;
  driverId: number;
  driverName: string;
  driverMobile: string;
  brokerId: number | null;
  brokerName: string | null;
  loadingLocation: string;
  unloadingLocation: string;
  loadingDate: string | null;
  unloadingDate: string | null;
  expectedDeliveryDate: string | null;
  actualDeliveryDate: string | null;
  materialDetails: string;
  totalWeight: string;
  freightAmount: string;
  truckHireAmount: string;
  brokerCommission: string;
  additionalExpenses: string;
  grossProfit: number;
  status: string;
  remarks: string;
  ewayBillNumber: string;
  ewayBillExpiryDate: string | null;
  ownerGstVerified: boolean;
  gstComplianceVerified: boolean;
  gstComplianceRemarks: string;
}

function TripsContent() {
  const { hasPermission, notify } = useApp();
  const searchParams = useSearchParams();
  const initialLoadId = searchParams.get("loadId");

  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loads, setLoads] = useState<
    {
      id: number;
      loadCode: string;
      shipperName: string;
      pickupLocation: string;
      deliveryLocation: string;
      materialDescription: string;
      weightTons: string;
      totalFreight: string;
      expectedLoadingDate: string | null;
      expectedDeliveryDate: string | null;
      status: string;
    }[]
  >([]);
  const [vehicles, setVehicles] = useState<
    { id: number; vehicleNumber: string; vehicleType: string; ownerId: number; ownerName: string; status: string }[]
  >([]);
  const [owners, setOwners] = useState<{ id: number; ownerName: string; gstNumber: string }[]>([]);
  const [drivers, setDrivers] = useState<{ id: number; driverName: string; mobile: string }[]>([]);
  const [brokers, setBrokers] = useState<{ id: number; brokerName: string; companyName: string }[]>([]);

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [createOpen, setCreateOpen] = useState(false);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    loadId: "",
    allocationSource: "DIRECT" as "DIRECT" | "BROKER",
    vehicleId: "",
    ownerId: "",
    driverId: "",
    brokerId: "",
    loadingLocation: "",
    unloadingLocation: "",
    loadingDate: "",
    expectedDeliveryDate: "",
    materialDetails: "",
    totalWeight: "",
    freightAmount: "",
    truckHireAmount: "",
    brokerCommission: "",
    additionalExpenses: "",
    status: "Truck Allocated",
    ewayBillNumber: "",
    ewayBillExpiryDate: "",
    remarks: "",
  });

  const [detailData, setDetailData] = useState<{
    trip: TripRow;
    gstTracker: {
      vehicleNumber: string;
      ownerName: string;
      ownerGstNumber: string | null;
      ownerGstPresent: boolean;
      ownerGstDocUploaded: boolean;
      ownerGstVerified: boolean;
      rcNumber: string;
      rcDocUploaded: boolean;
      rcExpiryDate: string | null;
      rcExpiryAlert: { status: string; daysRemaining: number | null };
      insuranceDocUploaded: boolean;
      insuranceExpiryDate: string | null;
      insuranceExpiryAlert: { status: string; daysRemaining: number | null };
      ewayBillNumber: string;
      ewayBillExpiryDate: string | null;
      ewayBillExpiryAlert: { status: string; daysRemaining: number | null };
      ewayBillDocUploaded: boolean;
      lrDocUploaded: boolean;
      podDocUploaded: boolean;
      gstComplianceVerified: boolean;
      gstComplianceRemarks: string;
      note: string;
      missingItems: string[];
    };
    invoices: Record<string, unknown>[];
    bills: Record<string, unknown>[];
  } | null>(null);
  const [detailTab, setDetailTab] = useState<"workflow" | "gst" | "docs">("workflow");
  const [gstForm, setGstForm] = useState({
    ewayBillNumber: "",
    ewayBillExpiryDate: "",
    ownerGstVerified: false,
    gstComplianceVerified: false,
    gstComplianceRemarks: "",
  });
  const [progressForm, setProgressForm] = useState({
    status: "Truck Allocated",
    loadingDate: "",
    unloadingDate: "",
    actualDeliveryDate: "",
    additionalExpenses: "0",
    remarks: "",
  });

  const [deleteTarget, setDeleteTarget] = useState<TripRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      const [tRes, lRes, vRes, oRes, dRes, bRes] = await Promise.all([
        fetch(`/api/trips?${qs.toString()}`),
        fetch("/api/loads"),
        fetch("/api/vehicles"),
        fetch("/api/truck-owners"),
        fetch("/api/drivers"),
        fetch("/api/brokers"),
      ]);
      if (tRes.ok) setTrips((await tRes.json()).trips || []);
      if (lRes.ok) setLoads((await lRes.json()).loads || []);
      if (vRes.ok) setVehicles((await vRes.json()).vehicles || []);
      if (oRes.ok) setOwners((await oRes.json()).owners || []);
      if (dRes.ok) setDrivers((await dRes.json()).drivers || []);
      if (bRes.ok) setBrokers((await bRes.json()).brokers || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const applyLoadToForm = useCallback(
    (loadIdStr: string) => {
      if (!loadIdStr) {
        setForm((prev) => ({
          ...prev,
          loadId: "",
          loadingLocation: "",
          unloadingLocation: "",
          loadingDate: "",
          expectedDeliveryDate: "",
          materialDetails: "",
          totalWeight: "",
          freightAmount: "",
        }));
        return;
      }
      const l = loads.find((x) => String(x.id) === loadIdStr);
      if (!l) return;
      setForm((prev) => ({
        ...prev,
        loadId: loadIdStr,
        loadingLocation: l.pickupLocation,
        unloadingLocation: l.deliveryLocation,
        loadingDate: l.expectedLoadingDate || "",
        expectedDeliveryDate: l.expectedDeliveryDate || "",
        materialDetails: l.materialDescription,
        totalWeight: String(l.weightTons),
        freightAmount: String(l.totalFreight),
      }));
    },
    [loads]
  );

  useEffect(() => {
    if (initialLoadId && loads.length > 0) {
      applyLoadToForm(initialLoadId);
      setCreateOpen(true);
    }
  }, [initialLoadId, loads, applyLoadToForm]);

  const availableVehicles = vehicles.filter((v) => v.status === "Available");

  function openCreate() {
    setQueuedDocs([]);
    setForm({
      loadId: "",
      allocationSource: "DIRECT",
      vehicleId: "",
      ownerId: "",
      driverId: "",
      brokerId: "",
      loadingLocation: "",
      unloadingLocation: "",
      loadingDate: "",
      expectedDeliveryDate: "",
      materialDetails: "",
      totalWeight: "",
      freightAmount: "",
      truckHireAmount: "",
      brokerCommission: "",
      additionalExpenses: "",
      status: "Truck Allocated",
      ewayBillNumber: "",
      ewayBillExpiryDate: "",
      remarks: "",
    });
    setCreateOpen(true);
  }

  async function openDetail(tripId: number, tab: "workflow" | "gst" | "docs" = "workflow") {
    const res = await fetch(`/api/trips/${tripId}`);
    if (res.ok) {
      const data = await res.json();
      setDetailData(data);
      setDetailTab(tab);
      setGstForm({
        ewayBillNumber: data.trip.ewayBillNumber || "",
        ewayBillExpiryDate: data.trip.ewayBillExpiryDate || "",
        ownerGstVerified: Boolean(data.trip.ownerGstVerified),
        gstComplianceVerified: Boolean(data.trip.gstComplianceVerified),
        gstComplianceRemarks: data.trip.gstComplianceRemarks || "",
      });
      setProgressForm({
        status: data.trip.status,
        loadingDate: data.trip.loadingDate || "",
        unloadingDate: data.trip.unloadingDate || "",
        actualDeliveryDate: data.trip.actualDeliveryDate || "",
        additionalExpenses: String(data.trip.additionalExpenses || "0"),
        remarks: data.trip.remarks || "",
      });
    }
  }

  async function handleCreateTrip(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        loadId: Number(form.loadId),
        vehicleId: Number(form.vehicleId),
        ownerId: form.ownerId ? Number(form.ownerId) : undefined,
        driverId: Number(form.driverId),
        brokerId: form.allocationSource === "BROKER" && form.brokerId ? Number(form.brokerId) : null,
        totalWeight: Number(form.totalWeight || 0),
        freightAmount: Number(form.freightAmount || 0),
        truckHireAmount: Number(form.truckHireAmount || 0),
        brokerCommission:
          form.allocationSource === "BROKER" ? Number(form.brokerCommission || 0) : 0,
        additionalExpenses: Number(form.additionalExpenses || 0),
        loadingDate: form.loadingDate || null,
        expectedDeliveryDate: form.expectedDeliveryDate || null,
        ewayBillExpiryDate: form.ewayBillExpiryDate || null,
      };
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create trip");
      await uploadAndNotifyPendingDocuments(
        notify,
        `Trip ${data.trip.tripCode} created and truck allocated!`,
        "TRIP",
        data.trip?.id,
        queuedDocs
      );
      setQueuedDocs([]);
      setCreateOpen(false);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to create trip", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateProgress(customStatus?: string) {
    if (!detailData) return;
    setSaving(true);
    try {
      const nextStatus = customStatus || progressForm.status;
      const today = new Date().toISOString().slice(0, 10);
      const payload = {
        status: nextStatus,
        loadingDate: progressForm.loadingDate || (nextStatus === "Loading Completed" ? today : null),
        unloadingDate: progressForm.unloadingDate || (nextStatus === "Delivered" ? today : null),
        actualDeliveryDate:
          progressForm.actualDeliveryDate ||
          (["Delivered", "Completed"].includes(nextStatus) ? today : null),
        additionalExpenses: Number(progressForm.additionalExpenses || 0),
        remarks: progressForm.remarks,
      };
      const res = await fetch(`/api/trips/${detailData.trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(
        nextStatus === "Completed"
          ? `Trip ${detailData.trip.tripCode} completed and vehicle released to Available!`
          : `Trip status updated to ${nextStatus}.`
      );
      await openDetail(detailData.trip.id, detailTab);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveGst(e: React.FormEvent) {
    e.preventDefault();
    if (!detailData) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/trips/${detailData.trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ewayBillNumber: gstForm.ewayBillNumber,
          ewayBillExpiryDate: gstForm.ewayBillExpiryDate || null,
          ownerGstVerified: gstForm.ownerGstVerified,
          gstComplianceVerified: gstForm.gstComplianceVerified,
          gstComplianceRemarks: gstForm.gstComplianceRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify("GST & compliance tracker updated.");
      await openDetail(detailData.trip.id, "gst");
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/trips/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Trip deleted and vehicle released.");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleTripCellSave(row: TripRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (colKey === "lrNumber") payload.lrNumber = nextValue.trim().toUpperCase();
      if (colKey === "loadingDate") payload.loadingDate = nextValue.trim() || null;
      if (["freightAmount", "truckHireAmount", "additionalExpenses"].includes(colKey)) {
        const num = Number(nextValue.replace(/,/g, "").trim());
        if (!Number.isFinite(num) || num < 0) throw new Error("Enter a valid non-negative number.");
        payload[colKey] = num;
      }
      if (colKey === "status") payload.status = nextValue;
      if (colKey === "remarks") payload.remarks = nextValue.trim();

      const res = await fetch(`/api/trips/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Trip ${row.tripCode}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const tripColumns: KeyboardColumn<TripRow>[] = [
    {
      key: "tripCode",
      label: "Trip / Load",
      minWidth: "140px",
      render: (t) => (
        <div>
          <div className="font-mono text-xs font-bold text-[#c2410c]">{t.tripCode}</div>
          <div className="font-mono text-[11px] text-slate-500">{t.loadCode}</div>
          {t.publicTrackingCode && (
            <div className="font-mono text-[10px] text-emerald-700">{t.publicTrackingCode}</div>
          )}
        </div>
      ),
    },
    {
      key: "lrNumber",
      label: "LR No",
      minWidth: "130px",
      editable: hasPermission("canManageTrips"),
      editType: "text",
      getEditValue: (t) => t.lrNumber || "",
      render: (t) => (
        <span className="font-mono text-xs font-semibold text-[#78350f]">
          {t.lrNumber || "-"}
        </span>
      ),
    },
    {
      key: "loadingDate",
      label: "Loading Date",
      minWidth: "125px",
      editable: hasPermission("canManageTrips"),
      editType: "date",
      getEditValue: (t) => t.loadingDate || "",
      render: (t) => <span className="text-xs text-slate-700">{t.loadingDate || "-"}</span>,
    },
    {
      key: "shipperRoute",
      label: "Shipper & Route",
      minWidth: "200px",
      render: (t) => (
        <div className="text-xs">
          <div className="font-semibold text-slate-900">{t.shipperName}</div>
          <div className="text-slate-600">
            {t.loadingLocation} → {t.unloadingLocation}
          </div>
        </div>
      ),
    },
    {
      key: "vehicleDriver",
      label: "Vehicle & Driver",
      minWidth: "160px",
      render: (t) => (
        <div className="text-xs">
          <div className="font-mono font-bold text-slate-900">{t.vehicleNumber}</div>
          <div className="text-slate-500">{t.driverName}</div>
        </div>
      ),
    },
    {
      key: "source",
      label: "Source",
      minWidth: "145px",
      render: (t) => (
        <div className="text-xs">
          <div>{t.allocationSource === "BROKER" ? "Through Broker" : "Direct Owner"}</div>
          <div className="text-[11px] text-slate-500">
            {t.allocationSource === "BROKER" ? t.brokerName : t.ownerName}
          </div>
        </div>
      ),
    },
    {
      key: "freightAmount",
      label: "Freight",
      align: "right",
      minWidth: "120px",
      editable: hasPermission("canManageTrips"),
      editType: "number",
      getEditValue: (t) => String(t.freightAmount),
      render: (t) => (
        <span className="text-xs font-semibold text-slate-900">
          {formatINR(t.freightAmount)}
        </span>
      ),
    },
    {
      key: "truckHireAmount",
      label: "Truck Hire",
      align: "right",
      minWidth: "120px",
      editable: hasPermission("canManageTrips"),
      editType: "number",
      getEditValue: (t) => String(t.truckHireAmount),
      render: (t) => <span className="text-xs text-slate-700">{formatINR(t.truckHireAmount)}</span>,
    },
    {
      key: "grossProfit",
      label: "Profit",
      align: "right",
      minWidth: "115px",
      render: (t) => (
        <span
          className={`text-xs font-semibold ${
            t.grossProfit >= 0 ? "text-emerald-700" : "text-red-700"
          }`}
        >
          {formatINR(t.grossProfit)}
        </span>
      ),
    },
    {
      key: "gstTracker",
      label: "GST Tracker",
      minWidth: "110px",
      render: (t) => (
        <button
          onClick={() => openDetail(t.id, "gst")}
          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
            t.gstComplianceVerified
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-800"
          }`}
        >
          <ShieldCheck className="h-3 w-3" />
          {t.gstComplianceVerified ? "Verified" : "Review"}
        </button>
      ),
    },
    {
      key: "status",
      label: "Status",
      minWidth: "155px",
      editable: hasPermission("canManageTrips"),
      editType: "select",
      options: TRIP_STATUSES,
      getEditValue: (t) => t.status,
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: "remarks",
      label: "Remarks",
      minWidth: "150px",
      editable: hasPermission("canManageTrips"),
      editType: "text",
      getEditValue: (t) => t.remarks || "",
      render: (t) => <span className="text-xs text-slate-600">{t.remarks || "-"}</span>,
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "140px",
      isAction: true,
      render: (t) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => openDetail(t.id, "workflow")}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> Manage
          </button>
          {hasPermission("canDeleteRecords") && (
            <button
              onClick={() => setDeleteTarget(t)}
              className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const exportCols = [
    { key: "tripCode", label: "Trip ID" },
    { key: "lrNumber", label: "LR No" },
    { key: "loadCode", label: "Load ID" },
    { key: "shipperName", label: "Shipper" },
    { key: "vehicleNumber", label: "Vehicle #" },
    { key: "driverName", label: "Driver" },
    { key: "loadingLocation", label: "Origin" },
    { key: "unloadingLocation", label: "Destination" },
    { key: "freightAmount", label: "Freight" },
    { key: "truckHireAmount", label: "Hire" },
    { key: "grossProfit", label: "Gross Profit" },
    { key: "status", label: "Status" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Trip Management & Vehicle GST Tracker"
        subtitle="Dispatch trucks, track loading/unloading, verify GST & E-Way compliance, and release fleet"
        actions={
          <>
            {hasPermission("canExportData") && (
              <>
                <button
                  onClick={() =>
                    exportTableExcel("trips", exportCols, trips as unknown as Record<string, unknown>[])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Trip Register",
                      "FreightFlow TMS",
                      exportCols,
                      trips as unknown as Record<string, unknown>[],
                      "trips"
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
            {hasPermission("canManageTrips") && (
              <>
                <button
                  onClick={() => setImportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#c2410c]" /> Import Excel
                </button>
                <button
                  onClick={openCreate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
                >
                  <Plus className="h-4 w-4" /> Create Trip & Allocate Truck
                </button>
              </>
            )}
          </>
        }
      />

      <div className="no-print mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Trip ID, LR No, Load ID, Vehicle #, Shipper, Driver..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="ALL">All Trip Statuses</option>
          {TRIP_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <KeyboardTable
        columns={tripColumns}
        rows={trips}
        rowKey={(t) => t.id}
        loading={loading}
        emptyMessage="No trips yet. Create a Load and allocate an available truck to dispatch a Trip."
        onCellSave={handleTripCellSave}
        renderMobileCard={(t) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-sm font-bold text-[#c2410c]">{t.tripCode}</span>
                  {t.lrNumber && (
                    <span className="rounded bg-[#fcfaf2] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#78350f] border border-[#eae4d3]">
                      LR: {t.lrNumber}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-slate-900 truncate">
                  {t.shipperName}
                </div>
              </div>
              <StatusBadge status={t.status} />
            </div>

            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs space-y-1">
              <div className="font-semibold text-slate-800">
                {t.loadingLocation} → {t.unloadingLocation}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                <span className="font-mono font-bold text-slate-900">{t.vehicleNumber}</span>
                <span>• {t.driverName}</span>
                {t.loadingDate && <span>• {t.loadingDate}</span>}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center rounded-lg border border-slate-100 bg-[#fcfaf2]/60 p-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Freight</div>
                <div className="font-semibold text-slate-900">{formatINR(t.freightAmount)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Hire</div>
                <div className="font-semibold text-slate-700">{formatINR(t.truckHireAmount)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Profit</div>
                <div
                  className={`font-bold ${
                    t.grossProfit >= 0 ? "text-emerald-700" : "text-red-700"
                  }`}
                >
                  {formatINR(t.grossProfit)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => openDetail(t.id, "workflow")}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#c2410c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Eye className="h-3.5 w-3.5" /> Status / Manage
              </button>
              <button
                type="button"
                onClick={() => openDetail(t.id, "docs")}
                className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5 text-[#c2410c]" /> Docs / POD
              </button>
              {hasPermission("canDeleteRecords") && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(t)}
                  className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                  aria-label="Delete trip"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      />

      {/* Create Trip Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Allocate Truck & Create Trip"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreateTrip} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                1. Select Load *
              </label>
              <select
                required
                value={form.loadId}
                onChange={(e) => applyLoadToForm(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select Load...</option>
                {loads
                  .filter((l) => l.status !== "Cancelled")
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.loadCode} — {l.shipperName} ({l.pickupLocation} → {l.deliveryLocation}) [
                      {formatINR(l.totalFreight)}]
                    </option>
                  ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                2. Truck Allocation Source *
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, allocationSource: "DIRECT", brokerId: "", brokerCommission: "" })}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold ${
                    form.allocationSource === "DIRECT"
                      ? "border-[#c2410c] bg-[#fff7ed] text-[#9a3412]"
                      : "border-slate-300 bg-white text-slate-600"
                  }`}
                >
                  Option 1: Direct Truck Owner
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      allocationSource: "BROKER",
                      brokerId: "",
                    })
                  }
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold ${
                    form.allocationSource === "BROKER"
                      ? "border-[#c2410c] bg-[#fff7ed] text-[#9a3412]"
                      : "border-slate-300 bg-white text-slate-600"
                  }`}
                >
                  Option 2: Through Broker
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                3. Available Vehicle * ({availableVehicles.length} free)
              </label>
              <select
                required
                value={form.vehicleId}
                onChange={(e) => {
                  const veh = vehicles.find((v) => String(v.id) === e.target.value);
                  setForm({
                    ...form,
                    vehicleId: e.target.value,
                    ownerId: veh ? String(veh.ownerId) : "",
                  });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select Available Vehicle...</option>
                {availableVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicleNumber} ({v.vehicleType}) — {v.ownerName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Truck Owner *
              </label>
              <select
                required
                value={form.ownerId}
                onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select Owner...</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.ownerName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Driver *</label>
              <select
                required
                value={form.driverId}
                onChange={(e) => setForm({ ...form, driverId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Select Driver...</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.driverName} ({d.mobile})
                  </option>
                ))}
              </select>
            </div>

            {form.allocationSource === "BROKER" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Select Broker *
                </label>
                <select
                  required
                  value={form.brokerId}
                  onChange={(e) => setForm({ ...form, brokerId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Select Broker...</option>
                  {brokers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.brokerName} ({b.companyName || "Individual"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Shipper Freight Amount (INR)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={form.freightAmount}
                onChange={(e) => setForm({ ...form, freightAmount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Truck Hire Rate (INR) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="0.00"
                value={form.truckHireAmount}
                onChange={(e) => setForm({ ...form, truckHireAmount: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            {form.allocationSource === "BROKER" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Broker Commission (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={form.brokerCommission}
                  onChange={(e) => setForm({ ...form, brokerCommission: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Additional Expenses (INR)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={form.additionalExpenses}
                onChange={(e) => setForm({ ...form, additionalExpenses: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Loading Date
              </label>
              <input
                type="date"
                value={form.loadingDate}
                onChange={(e) => setForm({ ...form, loadingDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Expected Delivery Date
              </label>
              <input
                type="date"
                value={form.expectedDeliveryDate}
                onChange={(e) => setForm({ ...form, expectedDeliveryDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                E-Way Bill Number
              </label>
              <input
                value={form.ewayBillNumber}
                onChange={(e) =>
                  setForm({ ...form, ewayBillNumber: e.target.value.toUpperCase() })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                E-Way Bill Expiry
              </label>
              <input
                type="date"
                value={form.ewayBillExpiryDate}
                onChange={(e) => setForm({ ...form, ewayBillExpiryDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Trip Remarks
              </label>
              <input
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <PendingDocumentPicker
            entityType="TRIP"
            queuedDocs={queuedDocs}
            onChange={setQueuedDocs}
          />

          <div className="flex justify-end gap-2 pt-2">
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
              {saving ? "Creating..." : "Create Trip & Allocate Truck"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Trip + Vehicle GST Tracker + Documents */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={
          detailData
            ? `${detailData.trip.tripCode} — ${detailData.gstTracker.vehicleNumber} (${detailData.trip.loadingLocation} → ${detailData.trip.unloadingLocation})`
            : "Trip Details"
        }
        maxWidth="max-w-4xl"
      >
        {detailData && (
          <div className="space-y-4">
            <div className="flex flex-col gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                <button
                  onClick={() => setDetailTab("workflow")}
                  className={`rounded-md px-3 py-1.5 ${
                    detailTab === "workflow"
                      ? "bg-[#c2410c] text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Workflow & Financials
                </button>
                <button
                  onClick={() => setDetailTab("gst")}
                  className={`rounded-md px-3 py-1.5 ${
                    detailTab === "gst"
                      ? "bg-[#c2410c] text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Vehicle GST Tracker
                </button>
                <button
                  onClick={() => setDetailTab("docs")}
                  className={`rounded-md px-3 py-1.5 ${
                    detailTab === "docs"
                      ? "bg-[#c2410c] text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Trip Documents (LR / POD / E-Way)
                </button>
              </div>
              <div className="flex gap-2">
                {detailData.invoices.length === 0 && hasPermission("canCreateInvoices") && (
                  <Link
                    href={`/invoices?tripId=${detailData.trip.id}`}
                    className="inline-flex items-center gap-1 rounded-md bg-[#c2410c] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9a3412]"
                  >
                    <FileText className="h-3.5 w-3.5" /> Generate Invoice
                  </Link>
                )}
                {detailData.bills.length === 0 && hasPermission("canCreateBills") && (
                  <Link
                    href={`/bills?tripId=${detailData.trip.id}`}
                    className="inline-flex items-center gap-1 rounded-md bg-[#78350f] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#451a03]"
                  >
                    <Receipt className="h-3.5 w-3.5" /> Generate Bill
                  </Link>
                )}
              </div>
            </div>

            {detailTab === "workflow" && (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#eae4d3] bg-[#fcfaf2] px-3 py-2.5">
                  <div>
                    <span className="font-semibold text-slate-600">Public Tracking Ref: </span>
                    <span className="font-mono font-bold text-[#c2410c]">
                      {detailData.trip.publicTrackingCode || `SHL-${detailData.trip.tripCode}`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {hasPermission("canManageTrips") && (
                      <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={detailData.trip.podPublicEnabled !== false}
                          onChange={async (e) => {
                            const nextVal = e.target.checked;
                            const res = await fetch(`/api/trips/${detailData.trip.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ podPublicEnabled: nextVal }),
                            });
                            if (res.ok) {
                              notify(
                                nextVal
                                  ? "Customer POD download enabled on public tracking page."
                                  : "Customer POD download disabled on public tracking page."
                              );
                              openDetail(detailData.trip.id, "workflow");
                            }
                          }}
                        />
                        <span>Authorize Public POD Download</span>
                      </label>
                    )}
                    {hasPermission("canManageTrips") && (
                      <label className="inline-flex items-center gap-1.5 font-medium text-emerald-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(detailData.trip.podApproved)}
                          onChange={async (e) => {
                            const nextVal = e.target.checked;
                            const today = new Date().toISOString().slice(0, 10);
                            const res = await fetch(`/api/trips/${detailData.trip.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                podApproved: nextVal,
                                podApprovedDate: nextVal ? today : null,
                              }),
                            });
                            if (res.ok) {
                              notify(
                                nextVal
                                  ? "POD marked as Approved."
                                  : "POD approval removed."
                              );
                              openDetail(detailData.trip.id, "workflow");
                            }
                          }}
                        />
                        <span>POD Approved</span>
                      </label>
                    )}
                    <a
                      href={`/track?q=${encodeURIComponent(
                        detailData.trip.lrNumber ||
                          detailData.trip.publicTrackingCode ||
                          detailData.trip.tripCode
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#fed7aa] bg-white px-2.5 py-1 font-semibold text-[#c2410c] hover:bg-[#fff7ed]"
                    >
                      <Globe className="h-3.5 w-3.5" /> Open Customer Track Page
                    </a>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <div className="text-slate-500">Freight Revenue</div>
                    <div className="text-sm font-bold text-slate-900">
                      {formatINR(detailData.trip.freightAmount)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <div className="text-slate-500">Truck Hire</div>
                    <div className="text-sm font-bold text-slate-900">
                      {formatINR(detailData.trip.truckHireAmount)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <div className="text-slate-500">Broker Comm + Exp</div>
                    <div className="text-sm font-bold text-slate-900">
                      {formatINR(
                        Number(detailData.trip.brokerCommission) +
                          Number(detailData.trip.additionalExpenses)
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
                    <div className="text-emerald-700">Trip Gross Profit</div>
                    <div className="text-sm font-bold text-emerald-800">
                      {formatINR(detailData.trip.grossProfit)}
                    </div>
                  </div>
                </div>

                {/* Quick Step Transitions */}
                {hasPermission("canManageTrips") && (
                  <div className="rounded-lg border border-slate-200 bg-[#fcfaf2] p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700">
                        Quick Trip Actions (Current:{" "}
                        <StatusBadge status={detailData.trip.status} />)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleUpdateProgress("Loading Completed")}
                          className="rounded bg-[#c2410c] px-2.5 py-1 font-semibold text-white hover:bg-[#9a3412]"
                        >
                          Confirm Loading (On Trip)
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleUpdateProgress("In Transit")}
                          className="rounded bg-[#ea580c] px-2.5 py-1 font-semibold text-white hover:bg-[#c2410c]"
                        >
                          In Transit
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleUpdateProgress("Delivered")}
                          className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
                        >
                          Mark Delivered
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleUpdateProgress("Completed")}
                          className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                        >
                          Complete & Release Vehicle
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block font-semibold text-slate-600">Status</label>
                        <select
                          value={progressForm.status}
                          onChange={(e) =>
                            setProgressForm({ ...progressForm, status: e.target.value })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                        >
                          {TRIP_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-slate-600">
                          Loading Date
                        </label>
                        <input
                          type="date"
                          value={progressForm.loadingDate}
                          onChange={(e) =>
                            setProgressForm({ ...progressForm, loadingDate: e.target.value })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-slate-600">
                          Actual Delivery Date
                        </label>
                        <input
                          type="date"
                          value={progressForm.actualDeliveryDate}
                          onChange={(e) =>
                            setProgressForm({
                              ...progressForm,
                              actualDeliveryDate: e.target.value,
                            })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-semibold text-slate-600">
                          Additional Expenses (INR)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={progressForm.additionalExpenses}
                          onChange={(e) =>
                            setProgressForm({
                              ...progressForm,
                              additionalExpenses: e.target.value,
                            })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block font-semibold text-slate-600">Remarks</label>
                        <input
                          value={progressForm.remarks}
                          onChange={(e) =>
                            setProgressForm({ ...progressForm, remarks: e.target.value })
                          }
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleUpdateProgress()}
                        className="rounded-md bg-[#78350f] px-3 py-1.5 font-semibold text-white hover:bg-[#451a03]"
                      >
                        Save Trip Changes
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {detailTab === "gst" && (
              <div className="space-y-4 text-xs">
                <div className="rounded-lg border border-[#fed7aa] bg-[#fff7ed] p-3 text-[#78350f]">
                  <strong>Compliance Policy:</strong> {detailData.gstTracker.note}
                </div>

                {detailData.gstTracker.missingItems.length > 0 && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-4 w-4" /> Missing / Pending Compliance Items:
                    </div>
                    <ul className="mt-1 list-disc pl-5">
                      {detailData.gstTracker.missingItems.map((m, idx) => (
                        <li key={idx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
                    <div className="font-bold text-slate-800">
                      Truck Owner GST Details (Independent of RC/Insurance)
                    </div>
                    <div>Owner: {detailData.gstTracker.ownerName}</div>
                    <div>
                      Owner GSTIN:{" "}
                      <span className="font-mono font-semibold">
                        {detailData.gstTracker.ownerGstNumber || "Not Provided / Unregistered"}
                      </span>
                    </div>
                    <div>
                      Owner GST Certificate:{" "}
                      {detailData.gstTracker.ownerGstDocUploaded ? (
                        <span className="text-emerald-700 font-semibold">Uploaded</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Not Uploaded</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
                    <div className="font-bold text-slate-800">
                      Vehicle Transport Documents (RC & Insurance)
                    </div>
                    <div>
                      RC ({detailData.gstTracker.rcNumber || "-"}):{" "}
                      {detailData.gstTracker.rcDocUploaded ? "Uploaded" : "Missing"} • Exp:{" "}
                      {detailData.gstTracker.rcExpiryDate || "Not set"}{" "}
                      {detailData.gstTracker.rcExpiryAlert.status !== "NOT_SET" && (
                        <StatusBadge status={detailData.gstTracker.rcExpiryAlert.status} />
                      )}
                    </div>
                    <div>
                      Insurance: {detailData.gstTracker.insuranceDocUploaded ? "Uploaded" : "Missing"}{" "}
                      • Exp: {detailData.gstTracker.insuranceExpiryDate || "Not set"}{" "}
                      {detailData.gstTracker.insuranceExpiryAlert.status !== "NOT_SET" && (
                        <StatusBadge status={detailData.gstTracker.insuranceExpiryAlert.status} />
                      )}
                    </div>
                    <div>
                      Trip Docs: LR ({detailData.gstTracker.lrDocUploaded ? "Yes" : "No"}), POD (
                      {detailData.gstTracker.podDocUploaded ? "Yes" : "No"}), E-Way Doc (
                      {detailData.gstTracker.ewayBillDocUploaded ? "Yes" : "No"})
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleSaveGst}
                  className="rounded-lg border border-slate-200 bg-[#fcfaf2] p-3 space-y-3"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-600">
                        E-Way Bill Number
                      </label>
                      <input
                        value={gstForm.ewayBillNumber}
                        onChange={(e) =>
                          setGstForm({ ...gstForm, ewayBillNumber: e.target.value.toUpperCase() })
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-600">
                        E-Way Bill Expiry Date
                      </label>
                      <input
                        type="date"
                        value={gstForm.ewayBillExpiryDate}
                        onChange={(e) =>
                          setGstForm({ ...gstForm, ewayBillExpiryDate: e.target.value })
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <label className="flex items-center gap-2 font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={gstForm.ownerGstVerified}
                        onChange={(e) =>
                          setGstForm({ ...gstForm, ownerGstVerified: e.target.checked })
                        }
                      />
                      Owner GST Registration / Declaration Verified
                    </label>
                    <label className="flex items-center gap-2 font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={gstForm.gstComplianceVerified}
                        onChange={(e) =>
                          setGstForm({ ...gstForm, gstComplianceVerified: e.target.checked })
                        }
                      />
                      All Trip GST & Transport Documents Verified
                    </label>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-slate-600">
                        GST Compliance Remarks
                      </label>
                      <input
                        value={gstForm.gstComplianceRemarks}
                        onChange={(e) =>
                          setGstForm({ ...gstForm, gstComplianceRemarks: e.target.value })
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Update GST Tracker
                    </button>
                  </div>
                </form>
              </div>
            )}

            {detailTab === "docs" && (
              <DocumentManager
                entityType="TRIP"
                entityId={detailData.trip.id}
                onChanged={() => openDetail(detailData.trip.id, "docs")}
              />
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Trip"
        message={`Delete Trip ${deleteTarget?.tripCode}?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <TripExcelImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={loadData}
      />
    </AppShell>
  );
}

export default function TripsPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="p-8 text-center text-sm text-slate-500">Loading Trips...</div>
        </AppShell>
      }
    >
      <TripsContent />
    </Suspense>
  );
}
