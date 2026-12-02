"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Download,
  Edit2,
  Eye,
  Plus,
  Printer,
  Search,
  Trash2,
  Truck,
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
import { KeyboardTable, type KeyboardColumn } from "@/components/KeyboardTable";
import { LOAD_STATUSES } from "@/lib/constants";
import { calculateLoadFreight, formatINR } from "@/lib/calculations";
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

interface LoadRow {
  id: number;
  loadCode: string;
  loadDate: string;
  shipperId: number;
  shipperName: string;
  shipperGst: string;
  pickupLocation: string;
  loadingAddress: string;
  deliveryLocation: string;
  unloadingAddress: string;
  materialDescription: string;
  quantity: string;
  weightTons: string;
  numberOfPackages: number | null;
  expectedLoadingDate: string | null;
  expectedDeliveryDate: string | null;
  rateType: "FLAT" | "PER_TON";
  flatRate: string;
  ratePerTon: string;
  additionalCharges: string;
  deductions: string;
  totalFreight: string;
  specialInstructions: string;
  referenceNumber: string;
  remarks: string;
  status: string;
  tripCount: number;
}

const todayStr = () => new Date().toISOString().slice(0, 10);

const emptyForm = {
  loadDate: todayStr(),
  shipperId: "",
  pickupLocation: "",
  loadingAddress: "",
  deliveryLocation: "",
  unloadingAddress: "",
  materialDescription: "",
  quantity: "",
  weightTons: "10",
  numberOfPackages: "",
  expectedLoadingDate: todayStr(),
  expectedDeliveryDate: "",
  rateType: "FLAT" as "FLAT" | "PER_TON",
  flatRate: "0",
  ratePerTon: "0",
  additionalCharges: "0",
  deductions: "0",
  specialInstructions: "",
  referenceNumber: "",
  remarks: "",
  status: "Pending Truck Allocation",
};

export default function LoadsPage() {
  const { hasPermission, notify } = useApp();
  const [loads, setLoads] = useState<LoadRow[]>([]);
  const [shippers, setShippers] = useState<
    { id: number; customerCode: string; companyName: string; gstNumber: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LoadRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [viewLoad, setViewLoad] = useState<LoadRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LoadRow | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      const [lRes, sRes] = await Promise.all([
        fetch(`/api/loads?${qs.toString()}`),
        fetch("/api/shippers"),
      ]);
      if (lRes.ok) {
        const d = await lRes.json();
        setLoads(d.loads || []);
      }
      if (sRes.ok) {
        const s = await sRes.json();
        setShippers(s.shippers || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const previewFreight = calculateLoadFreight({
    rateType: form.rateType,
    flatRate: Number(form.flatRate || 0),
    ratePerTon: Number(form.ratePerTon || 0),
    weightTons: Number(form.weightTons || 0),
    additionalCharges: Number(form.additionalCharges || 0),
    deductions: Number(form.deductions || 0),
  });

  function openNew() {
    setEditing(null);
    setForm({ ...emptyForm, shipperId: shippers[0] ? String(shippers[0].id) : "" });
    setQueuedDocs([]);
    setFormOpen(true);
  }

  function openEdit(row: LoadRow) {
    setEditing(row);
    setQueuedDocs([]);
    setForm({
      loadDate: row.loadDate,
      shipperId: String(row.shipperId),
      pickupLocation: row.pickupLocation,
      loadingAddress: row.loadingAddress,
      deliveryLocation: row.deliveryLocation,
      unloadingAddress: row.unloadingAddress,
      materialDescription: row.materialDescription,
      quantity: row.quantity || "",
      weightTons: String(row.weightTons),
      numberOfPackages: row.numberOfPackages ? String(row.numberOfPackages) : "",
      expectedLoadingDate: row.expectedLoadingDate || "",
      expectedDeliveryDate: row.expectedDeliveryDate || "",
      rateType: row.rateType,
      flatRate: String(row.flatRate),
      ratePerTon: String(row.ratePerTon),
      additionalCharges: String(row.additionalCharges),
      deductions: String(row.deductions),
      specialInstructions: row.specialInstructions || "",
      referenceNumber: row.referenceNumber || "",
      remarks: row.remarks || "",
      status: row.status,
    });
    setFormOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        shipperId: Number(form.shipperId),
        weightTons: Number(form.weightTons || 0),
        numberOfPackages: form.numberOfPackages ? Number(form.numberOfPackages) : null,
        expectedLoadingDate: form.expectedLoadingDate || null,
        expectedDeliveryDate: form.expectedDeliveryDate || null,
        flatRate: Number(form.flatRate || 0),
        ratePerTon: Number(form.ratePerTon || 0),
        additionalCharges: Number(form.additionalCharges || 0),
        deductions: Number(form.deductions || 0),
      };
      const url = editing ? `/api/loads/${editing.id}` : "/api/loads";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (editing) {
        notify("Load updated.");
      } else {
        await uploadAndNotifyPendingDocuments(
          notify,
          "Load created.",
          "LOAD",
          data.load?.id,
          queuedDocs
        );
      }
      setQueuedDocs([]);
      setFormOpen(false);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/loads/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Load deleted.");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleLoadCellSave(row: LoadRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (colKey === "materialDescription") payload.materialDescription = nextValue.trim();
      if (colKey === "weightTons") {
        const num = Number(nextValue.replace(/,/g, "").trim());
        if (!Number.isFinite(num) || num < 0) throw new Error("Invalid weight.");
        payload.weightTons = num;
      }
      if (colKey === "status") payload.status = nextValue;
      if (colKey === "remarks") payload.remarks = nextValue.trim();

      const res = await fetch(`/api/loads/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Load ${row.loadCode}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const loadColumns: KeyboardColumn<LoadRow>[] = [
    {
      key: "loadCode",
      label: "Load ID",
      minWidth: "120px",
      render: (l) => (
        <div>
          <div className="font-mono text-xs font-bold text-[#c2410c]">{l.loadCode}</div>
          <div className="text-[11px] text-slate-500">{l.loadDate}</div>
        </div>
      ),
    },
    {
      key: "shipperName",
      label: "Shipper",
      minWidth: "180px",
      render: (l) => (
        <div>
          <div className="font-semibold text-slate-900">{l.shipperName}</div>
          {l.referenceNumber && (
            <div className="text-[11px] text-slate-500">Ref: {l.referenceNumber}</div>
          )}
        </div>
      ),
    },
    {
      key: "route",
      label: "Route",
      minWidth: "180px",
      render: (l) => (
        <div className="text-xs">
          <div className="font-medium text-slate-800">
            {l.pickupLocation} → {l.deliveryLocation}
          </div>
          <div className="text-[11px] text-slate-500">Exp Del: {l.expectedDeliveryDate || "-"}</div>
        </div>
      ),
    },
    {
      key: "materialDescription",
      label: "Material",
      minWidth: "160px",
      editable: hasPermission("canManageLoads"),
      editType: "text",
      getEditValue: (l) => l.materialDescription,
      render: (l) => <span className="text-xs text-slate-800">{l.materialDescription}</span>,
    },
    {
      key: "weightTons",
      label: "Weight (T)",
      align: "right",
      minWidth: "100px",
      editable: hasPermission("canManageLoads"),
      editType: "number",
      getEditValue: (l) => String(l.weightTons),
      render: (l) => <span className="text-xs text-slate-700">{l.weightTons} T</span>,
    },
    {
      key: "totalFreight",
      label: "Rate & Freight",
      align: "right",
      minWidth: "130px",
      render: (l) => (
        <div className="text-xs">
          <div className="font-bold text-slate-900">{formatINR(l.totalFreight)}</div>
          <div className="text-[11px] text-slate-500">
            {l.rateType === "PER_TON" ? `${formatINR(l.ratePerTon)}/T` : "Flat Rate"}
          </div>
        </div>
      ),
    },
    {
      key: "tripCount",
      label: "Trips",
      align: "center",
      minWidth: "80px",
      render: (l) => <span className="font-semibold">{l.tripCount}</span>,
    },
    {
      key: "status",
      label: "Status",
      minWidth: "165px",
      editable: hasPermission("canManageLoads"),
      editType: "select",
      options: LOAD_STATUSES,
      getEditValue: (l) => l.status,
      render: (l) => <StatusBadge status={l.status} />,
    },
    {
      key: "remarks",
      label: "Remarks",
      minWidth: "150px",
      editable: hasPermission("canManageLoads"),
      editType: "text",
      getEditValue: (l) => l.remarks || "",
      render: (l) => <span className="text-xs text-slate-600">{l.remarks || "-"}</span>,
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "200px",
      isAction: true,
      render: (l) => (
        <div className="flex justify-end gap-1.5">
          {l.status !== "Cancelled" && hasPermission("canManageTrips") && (
            <Link
              href={`/trips?loadId=${l.id}`}
              className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
              title="Allocate Truck & Create Trip"
            >
              <Truck className="h-3.5 w-3.5" /> Allocate
            </Link>
          )}
          <button
            onClick={() => setViewLoad(l)}
            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            title="View & Documents"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          {hasPermission("canManageLoads") && (
            <button
              onClick={() => openEdit(l)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              title="Edit"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {hasPermission("canDeleteRecords") && l.tripCount === 0 && (
            <button
              onClick={() => setDeleteTarget(l)}
              className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const exportCols = [
    { key: "loadCode", label: "Load ID" },
    { key: "loadDate", label: "Date" },
    { key: "shipperName", label: "Shipper" },
    { key: "pickupLocation", label: "Pickup" },
    { key: "deliveryLocation", label: "Delivery" },
    { key: "materialDescription", label: "Material" },
    { key: "weightTons", label: "Weight (T)" },
    { key: "rateType", label: "Rate Type" },
    { key: "totalFreight", label: "Total Freight" },
    { key: "status", label: "Status" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Load Management"
        subtitle="Manage shipper orders, Flat/Per-Ton freight calculations & truck allocation"
        actions={
          <>
            {hasPermission("canExportData") && (
              <>
                <button
                  onClick={() =>
                    exportTableExcel("loads", exportCols, loads as unknown as Record<string, unknown>[])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Load Register",
                      "FreightFlow TMS",
                      exportCols,
                      loads as unknown as Record<string, unknown>[],
                      "loads"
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
            {hasPermission("canManageLoads") && (
              <button
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Plus className="h-4 w-4" /> Create Load
              </button>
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
            placeholder="Search by Load ID, shipper, pickup, delivery, material..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="ALL">All Statuses</option>
          {LOAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <KeyboardTable
        columns={loadColumns}
        rows={loads}
        rowKey={(l) => l.id}
        loading={loading}
        emptyMessage="No loads created yet."
        onCellSave={handleLoadCellSave}
        renderMobileCard={(l) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#c2410c]">{l.loadCode}</span>
                  <span className="text-[11px] text-slate-400">{l.loadDate}</span>
                </div>
                <div className="text-sm font-bold text-slate-900 truncate">{l.shipperName}</div>
                <div className="text-xs font-medium text-slate-600">
                  {l.pickupLocation} → {l.deliveryLocation}
                </div>
              </div>
              <StatusBadge status={l.status} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Material &amp; Weight</div>
                <div className="font-medium text-slate-800">
                  {l.materialDescription} ({l.weightTons} T)
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500">Total Freight</div>
                <div className="font-bold text-slate-900">{formatINR(l.totalFreight)}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {l.status !== "Cancelled" && hasPermission("canManageTrips") && (
                <Link
                  href={`/trips?loadId=${l.id}`}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Truck className="h-3.5 w-3.5" /> Allocate Truck
                </Link>
              )}
              <button
                type="button"
                onClick={() => setViewLoad(l)}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Eye className="h-3.5 w-3.5" /> Docs
              </button>
              {hasPermission("canManageLoads") && (
                <button
                  type="button"
                  onClick={() => openEdit(l)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {hasPermission("canDeleteRecords") && l.tripCount === 0 && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(l)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                  aria-label="Delete load"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      />

      {/* Create / Edit Load Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Load ${editing.loadCode}` : "Create New Load"}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">Shipper *</label>
              <select
                required
                value={form.shipperId}
                onChange={(e) => setForm({ ...form, shipperId: e.target.value })}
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
                Load Date *
              </label>
              <input
                type="date"
                required
                value={form.loadDate}
                onChange={(e) => setForm({ ...form, loadDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Pickup Location *
              </label>
              <input
                required
                placeholder="e.g. Mumbai"
                value={form.pickupLocation}
                onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Loading Address *
              </label>
              <input
                required
                value={form.loadingAddress}
                onChange={(e) => setForm({ ...form, loadingAddress: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Delivery Location *
              </label>
              <input
                required
                placeholder="e.g. Delhi"
                value={form.deliveryLocation}
                onChange={(e) => setForm({ ...form, deliveryLocation: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Unloading Address *
              </label>
              <input
                required
                value={form.unloadingAddress}
                onChange={(e) => setForm({ ...form, unloadingAddress: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Material / Goods Description *
              </label>
              <input
                required
                value={form.materialDescription}
                onChange={(e) => setForm({ ...form, materialDescription: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Weight (Tons) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={form.weightTons}
                onChange={(e) => setForm({ ...form, weightTons: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Quantity</label>
              <input
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Packages</label>
              <input
                type="number"
                value={form.numberOfPackages}
                onChange={(e) => setForm({ ...form, numberOfPackages: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Reference Number
              </label>
              <input
                value={form.referenceNumber}
                onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Expected Loading Date
              </label>
              <input
                type="date"
                value={form.expectedLoadingDate}
                onChange={(e) => setForm({ ...form, expectedLoadingDate: e.target.value })}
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
              <label className="mb-1 block text-xs font-semibold text-slate-600">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {LOAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Rate Selection */}
          <div className="rounded-xl border border-[#fed7aa] bg-[#fcfaf2] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-[#78350f]">
                Rate Calculation Method
              </div>
              <div className="flex flex-wrap w-full sm:w-auto rounded-lg border border-[#fed7aa] bg-white p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, rateType: "FLAT" })}
                  className={`rounded-md px-3 py-1 ${
                    form.rateType === "FLAT" ? "bg-[#c2410c] text-white" : "text-slate-600"
                  }`}
                >
                  Option 1: Flat Rate
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, rateType: "PER_TON" })}
                  className={`rounded-md px-3 py-1 ${
                    form.rateType === "PER_TON" ? "bg-[#c2410c] text-white" : "text-slate-600"
                  }`}
                >
                  Option 2: Per Ton Rate
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              {form.rateType === "FLAT" ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Flat Freight Amount (INR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.flatRate}
                    onChange={(e) => setForm({ ...form, flatRate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Rate Per Ton (INR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.ratePerTon}
                    onChange={(e) => setForm({ ...form, ratePerTon: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Additional Charges (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.additionalCharges}
                  onChange={(e) => setForm({ ...form, additionalCharges: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Deductions (INR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.deductions}
                  onChange={(e) => setForm({ ...form, deductions: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="flex flex-col justify-center rounded-lg bg-[#78350f] px-3 py-2 text-white">
                <div className="text-[11px] text-slate-300">Calculated Total Freight</div>
                <div className="text-base font-bold text-amber-300">
                  {formatINR(previewFreight)}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Special Instructions
              </label>
              <input
                value={form.specialInstructions}
                onChange={(e) => setForm({ ...form, specialInstructions: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Remarks</label>
              <input
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          {editing ? (
            <DocumentManager entityType="LOAD" entityId={editing.id} />
          ) : (
            <PendingDocumentPicker
              entityType="LOAD"
              queuedDocs={queuedDocs}
              onChange={setQueuedDocs}
            />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#c2410c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
            >
              {saving ? "Saving..." : editing ? "Update Load" : "Save Load"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewLoad)}
        onClose={() => setViewLoad(null)}
        title={`Load ${viewLoad?.loadCode || ""} — Details & Documents`}
        maxWidth="max-w-3xl"
      >
        {viewLoad && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-lg border border-slate-200 p-3">
              <div>
                <span className="text-slate-500">Shipper:</span>{" "}
                <strong>{viewLoad.shipperName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Total Freight:</span>{" "}
                <strong>{formatINR(viewLoad.totalFreight)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Loading:</span> {viewLoad.loadingAddress}
              </div>
              <div>
                <span className="text-slate-500">Unloading:</span> {viewLoad.unloadingAddress}
              </div>
            </div>
            <DocumentManager entityType="LOAD" entityId={viewLoad.id} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Load"
        message={`Delete Load ${deleteTarget?.loadCode}?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
