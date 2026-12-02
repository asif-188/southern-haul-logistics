"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import {
  ConfirmDialog,
  DocumentManager,
  ExcelImportExportModal,
  Modal,
  PageHeader,
  PendingDocumentPicker,
  StatusBadge,
  uploadAndNotifyPendingDocuments,
  type PendingDocItem,
} from "@/components/ui";
import { KeyboardTable, type KeyboardColumn } from "@/components/KeyboardTable";
import { VEHICLE_STATUSES, VEHICLE_TYPES } from "@/lib/constants";
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

interface VehicleRow {
  id: number;
  vehicleNumber: string;
  vehicleType: string;
  capacity: string;
  capacityUnit: string;
  numberOfTyres: number;
  vehicleModel: string;
  rcNumber: string;
  rcExpiryDate: string | null;
  insuranceExpiryDate: string | null;
  fitnessExpiryDate: string | null;
  permitExpiryDate: string | null;
  status: string;
  ownerId: number;
  ownerName: string;
  remarks: string;
  rcExpiryAlert: { status: string; daysRemaining: number | null };
  insuranceExpiryAlert: { status: string; daysRemaining: number | null };
  fitnessExpiryAlert: { status: string; daysRemaining: number | null };
  permitExpiryAlert: { status: string; daysRemaining: number | null };
}

const emptyForm = {
  vehicleNumber: "",
  vehicleType: VEHICLE_TYPES[0] as string,
  capacity: "20",
  capacityUnit: "Ton",
  numberOfTyres: "10",
  vehicleModel: "",
  rcNumber: "",
  rcExpiryDate: "",
  insuranceExpiryDate: "",
  fitnessExpiryDate: "",
  permitExpiryDate: "",
  status: "Available",
  ownerId: "",
  remarks: "",
};

export default function FleetPage() {
  const { hasPermission, notify } = useApp();
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [owners, setOwners] = useState<{ id: number; ownerName: string; mobile: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [viewVehicle, setViewVehicle] = useState<VehicleRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VehicleRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      const [vRes, oRes] = await Promise.all([
        fetch(`/api/vehicles?${qs.toString()}`),
        fetch("/api/truck-owners"),
      ]);
      if (vRes.ok) {
        const d = await vRes.json();
        setVehicles(d.vehicles || []);
      }
      if (oRes.ok) {
        const d = await oRes.json();
        setOwners(d.owners || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openNew() {
    setEditing(null);
    setForm({ ...emptyForm, ownerId: owners[0] ? String(owners[0].id) : "" });
    setQueuedDocs([]);
    setFormOpen(true);
  }

  function openEdit(row: VehicleRow) {
    setEditing(row);
    setQueuedDocs([]);
    setForm({
      vehicleNumber: row.vehicleNumber,
      vehicleType: row.vehicleType,
      capacity: String(row.capacity),
      capacityUnit: row.capacityUnit,
      numberOfTyres: String(row.numberOfTyres || 10),
      vehicleModel: row.vehicleModel || "",
      rcNumber: row.rcNumber || "",
      rcExpiryDate: row.rcExpiryDate || "",
      insuranceExpiryDate: row.insuranceExpiryDate || "",
      fitnessExpiryDate: row.fitnessExpiryDate || "",
      permitExpiryDate: row.permitExpiryDate || "",
      status: row.status,
      ownerId: String(row.ownerId),
      remarks: row.remarks || "",
    });
    setFormOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        capacity: Number(form.capacity),
        numberOfTyres: Number(form.numberOfTyres || 10),
        ownerId: Number(form.ownerId),
        rcExpiryDate: form.rcExpiryDate || null,
        insuranceExpiryDate: form.insuranceExpiryDate || null,
        fitnessExpiryDate: form.fitnessExpiryDate || null,
        permitExpiryDate: form.permitExpiryDate || null,
      };
      const url = editing ? `/api/vehicles/${editing.id}` : "/api/vehicles";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (editing) {
        notify("Vehicle updated.");
      } else {
        await uploadAndNotifyPendingDocuments(
          notify,
          "Vehicle registered.",
          "VEHICLE",
          data.vehicle?.id,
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
      const res = await fetch(`/api/vehicles/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Vehicle deleted.");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleVehicleCellSave(row: VehicleRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (colKey === "vehicleType") payload.vehicleType = nextValue.trim();
      if (colKey === "capacity") {
        const num = Number(nextValue.replace(/,/g, "").trim());
        if (!Number.isFinite(num) || num <= 0) throw new Error("Capacity must be > 0.");
        payload.capacity = num;
      }
      if (colKey === "insuranceExpiryDate") payload.insuranceExpiryDate = nextValue.trim() || null;
      if (colKey === "rcExpiryDate") payload.rcExpiryDate = nextValue.trim() || null;
      if (colKey === "status") payload.status = nextValue;

      const res = await fetch(`/api/vehicles/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Vehicle ${row.vehicleNumber}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const vehicleColumns: KeyboardColumn<VehicleRow>[] = [
    {
      key: "vehicleNumber",
      label: "Vehicle Number",
      minWidth: "145px",
      render: (v) => (
        <div>
          <div className="font-mono text-sm font-bold text-slate-900">{v.vehicleNumber}</div>
          <div className="text-[11px] text-slate-500">{v.vehicleModel || "-"}</div>
        </div>
      ),
    },
    {
      key: "vehicleType",
      label: "Type",
      minWidth: "160px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (v) => v.vehicleType,
      render: (v) => <span className="text-xs font-medium text-slate-800">{v.vehicleType}</span>,
    },
    {
      key: "capacity",
      label: "Capacity (T)",
      align: "right",
      minWidth: "110px",
      editable: hasPermission("canManageTruckers"),
      editType: "number",
      getEditValue: (v) => String(v.capacity),
      render: (v) => (
        <span className="text-xs text-slate-600">
          {v.capacity} {v.capacityUnit}
        </span>
      ),
    },
    {
      key: "ownerName",
      label: "Truck Owner",
      minWidth: "150px",
      render: (v) => <span className="text-xs font-medium text-slate-800">{v.ownerName}</span>,
    },
    {
      key: "insuranceExpiryDate",
      label: "Insurance Expiry",
      minWidth: "135px",
      editable: hasPermission("canManageTruckers"),
      editType: "date",
      getEditValue: (v) => v.insuranceExpiryDate || "",
      render: (v) => {
        const alert =
          v.insuranceExpiryAlert.status === "EXPIRED" ||
          v.insuranceExpiryAlert.status === "EXPIRING_SOON";
        return (
          <div className="flex items-center gap-1 text-xs">
            {alert && <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />}
            <span>{v.insuranceExpiryDate || "Not set"}</span>
          </div>
        );
      },
    },
    {
      key: "rcExpiryDate",
      label: "RC Expiry",
      minWidth: "125px",
      editable: hasPermission("canManageTruckers"),
      editType: "date",
      getEditValue: (v) => v.rcExpiryDate || "",
      render: (v) => <span className="text-xs text-slate-600">{v.rcExpiryDate || "Not set"}</span>,
    },
    {
      key: "status",
      label: "Status",
      minWidth: "145px",
      editable: hasPermission("canManageTruckers"),
      editType: "select",
      options: VEHICLE_STATUSES,
      getEditValue: (v) => v.status,
      render: (v) => <StatusBadge status={v.status} />,
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "160px",
      isAction: true,
      render: (v) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => setViewVehicle(v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> Docs
          </button>
          {hasPermission("canManageTruckers") && (
            <button
              onClick={() => openEdit(v)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {hasPermission("canDeleteRecords") && (
            <button
              onClick={() => setDeleteTarget(v)}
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
    { key: "vehicleNumber", label: "Vehicle #" },
    { key: "vehicleType", label: "Type" },
    { key: "capacity", label: "Capacity" },
    { key: "ownerName", label: "Owner" },
    { key: "rcExpiryDate", label: "RC Expiry" },
    { key: "insuranceExpiryDate", label: "Insurance Expiry" },
    { key: "status", label: "Status" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Trucker — Fleet Management"
        subtitle="Manage registered trucks, compliance expiries, documents & live availability"
        actions={
          <>
            {hasPermission("canImportData") && (
              <button
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Import / Export
              </button>
            )}
            {hasPermission("canExportData") && (
              <>
                <button
                  onClick={() =>
                    exportTableExcel("fleet", exportCols, vehicles as unknown as Record<string, unknown>[])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Fleet Register",
                      "FreightFlow TMS",
                      exportCols,
                      vehicles as unknown as Record<string, unknown>[],
                      "fleet"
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
            {hasPermission("canManageTruckers") && (
              <button
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Plus className="h-4 w-4" /> Add Vehicle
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
            placeholder="Search by Vehicle Number, model, type, RC..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="ALL">All Vehicle Statuses</option>
          {VEHICLE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <KeyboardTable
        columns={vehicleColumns}
        rows={vehicles}
        rowKey={(v) => v.id}
        loading={loading}
        emptyMessage="No vehicles registered yet. Add a Truck Owner first, then register vehicles."
        onCellSave={handleVehicleCellSave}
        renderMobileCard={(v) => {
          const insAlert =
            v.insuranceExpiryAlert.status === "EXPIRED" ||
            v.insuranceExpiryAlert.status === "EXPIRING_SOON";
          return (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-base font-bold text-slate-900">
                    {v.vehicleNumber}
                  </div>
                  <div className="text-xs text-slate-600">
                    {v.vehicleType} • {v.capacity} {v.capacityUnit}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">Owner: {v.ownerName}</div>
                </div>
                <StatusBadge status={v.status} />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1">
                  {insAlert && <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />}
                  Ins: {v.insuranceExpiryDate || "Not set"}
                </span>
                <span>• RC Exp: {v.rcExpiryDate || "Not set"}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewVehicle(v)}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Eye className="h-3.5 w-3.5" /> Documents
                </button>
                {hasPermission("canManageTruckers") && (
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Edit2 className="h-3.5 w-3.5" /> Edit
                  </button>
                )}
                {hasPermission("canDeleteRecords") && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(v)}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                    aria-label="Delete vehicle"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        }}
      />

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Vehicle ${editing.vehicleNumber}` : "Register Vehicle"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Vehicle Number *
            </label>
            <input
              required
              placeholder="MH12AB1234"
              value={form.vehicleNumber}
              onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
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
                  {o.ownerName} ({o.mobile})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Vehicle Type *
            </label>
            <select
              value={form.vehicleType}
              onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              {VEHICLE_TYPES.map((vt) => (
                <option key={vt} value={vt}>
                  {vt}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Capacity (Ton) *
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Tyres</label>
              <input
                type="number"
                value={form.numberOfTyres}
                onChange={(e) => setForm({ ...form, numberOfTyres: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Vehicle Model
            </label>
            <input
              value={form.vehicleModel}
              onChange={(e) => setForm({ ...form, vehicleModel: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">RC Number</label>
            <input
              value={form.rcNumber}
              onChange={(e) => setForm({ ...form, rcNumber: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              RC Expiry Date
            </label>
            <input
              type="date"
              value={form.rcExpiryDate}
              onChange={(e) => setForm({ ...form, rcExpiryDate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Insurance Expiry Date
            </label>
            <input
              type="date"
              value={form.insuranceExpiryDate}
              onChange={(e) => setForm({ ...form, insuranceExpiryDate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Fitness Expiry Date
            </label>
            <input
              type="date"
              value={form.fitnessExpiryDate}
              onChange={(e) => setForm({ ...form, fitnessExpiryDate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Permit Expiry Date
            </label>
            <input
              type="date"
              value={form.permitExpiryDate}
              onChange={(e) => setForm({ ...form, permitExpiryDate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Vehicle Status
            </label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              {VEHICLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Remarks</label>
            <input
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            {editing ? (
              <DocumentManager entityType="VEHICLE" entityId={editing.id} />
            ) : (
              <PendingDocumentPicker
                entityType="VEHICLE"
                queuedDocs={queuedDocs}
                onChange={setQueuedDocs}
              />
            )}
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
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
              {saving ? "Saving..." : editing ? "Update Vehicle" : "Register Vehicle"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewVehicle)}
        onClose={() => setViewVehicle(null)}
        title={`Vehicle ${viewVehicle?.vehicleNumber || ""} — Documents`}
        maxWidth="max-w-3xl"
      >
        {viewVehicle && <DocumentManager entityType="VEHICLE" entityId={viewVehicle.id} />}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Vehicle"
        message={`Delete vehicle ${deleteTarget?.vehicleNumber}?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExcelImportExportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleName="vehicles"
        title="Fleet / Vehicles"
        onImported={loadData}
      />
    </AppShell>
  );
}
