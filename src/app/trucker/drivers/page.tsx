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
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

interface DriverRow {
  id: number;
  driverCode: string;
  driverName: string;
  mobile: string;
  alternateMobile: string;
  address: string;
  panNumber: string;
  licenseNumber: string;
  licenseType: string;
  licenseExpiryDate: string | null;
  assignedVehicleId: number | null;
  assignedVehicleNumber: string | null;
  emergencyContact: string;
  remarks: string;
  licenseAlert: { status: string; daysRemaining: number | null };
}

const emptyForm = {
  driverName: "",
  mobile: "",
  alternateMobile: "",
  address: "",
  panNumber: "",
  licenseNumber: "",
  licenseType: "HMV",
  licenseExpiryDate: "",
  assignedVehicleId: "",
  emergencyContact: "",
  remarks: "",
};

export default function DriversPage() {
  const { hasPermission, notify } = useApp();
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [vehicles, setVehicles] = useState<{ id: number; vehicleNumber: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DriverRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [viewDriver, setViewDriver] = useState<DriverRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DriverRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const [dRes, vRes] = await Promise.all([
        fetch(`/api/drivers${qs}`),
        fetch("/api/vehicles"),
      ]);
      if (dRes.ok) {
        const d = await dRes.json();
        setDrivers(d.drivers || []);
      }
      if (vRes.ok) {
        const v = await vRes.json();
        setVehicles(v.vehicles || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm);
    setQueuedDocs([]);
    setFormOpen(true);
  }

  function openEdit(row: DriverRow) {
    setEditing(row);
    setQueuedDocs([]);
    setForm({
      driverName: row.driverName,
      mobile: row.mobile,
      alternateMobile: row.alternateMobile || "",
      address: row.address || "",
      panNumber: row.panNumber || "",
      licenseNumber: row.licenseNumber,
      licenseType: row.licenseType,
      licenseExpiryDate: row.licenseExpiryDate || "",
      assignedVehicleId: row.assignedVehicleId ? String(row.assignedVehicleId) : "",
      emergencyContact: row.emergencyContact || "",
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
        licenseExpiryDate: form.licenseExpiryDate || null,
        assignedVehicleId: form.assignedVehicleId ? Number(form.assignedVehicleId) : null,
      };
      const url = editing ? `/api/drivers/${editing.id}` : "/api/drivers";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (editing) {
        notify("Driver updated.");
      } else {
        await uploadAndNotifyPendingDocuments(
          notify,
          "Driver added.",
          "DRIVER",
          data.driver?.id,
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
      const res = await fetch(`/api/drivers/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Driver deleted.");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  const expiringDrivers = drivers.filter(
    (d) => d.licenseAlert.status === "EXPIRED" || d.licenseAlert.status === "EXPIRING_SOON"
  );

  async function handleDriverCellSave(row: DriverRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (["driverName", "mobile"].includes(colKey)) payload[colKey] = nextValue.trim();
      if (colKey === "licenseExpiryDate") payload.licenseExpiryDate = nextValue.trim() || null;

      const res = await fetch(`/api/drivers/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Driver ${row.driverCode}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const driverColumns: KeyboardColumn<DriverRow>[] = [
    {
      key: "driverCode",
      label: "Driver ID",
      minWidth: "110px",
      render: (d) => (
        <span className="font-mono text-xs font-semibold text-[#c2410c]">{d.driverCode}</span>
      ),
    },
    {
      key: "driverName",
      label: "Driver Name",
      minWidth: "160px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (d) => d.driverName,
      render: (d) => (
        <div>
          <div className="font-semibold text-slate-900">{d.driverName}</div>
          {d.panNumber && (
            <div className="font-mono text-[11px] text-slate-500">PAN: {d.panNumber}</div>
          )}
        </div>
      ),
    },
    {
      key: "mobile",
      label: "Mobile",
      minWidth: "130px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (d) => d.mobile,
      render: (d) => (
        <div className="text-xs">
          <div>{d.mobile}</div>
          {d.alternateMobile && <div className="text-slate-400">Alt: {d.alternateMobile}</div>}
        </div>
      ),
    },
    {
      key: "licenseNumber",
      label: "License #",
      minWidth: "165px",
      render: (d) => (
        <div className="font-mono text-xs font-semibold text-slate-800">
          {d.licenseNumber} ({d.licenseType})
        </div>
      ),
    },
    {
      key: "licenseExpiryDate",
      label: "License Expiry",
      minWidth: "165px",
      editable: hasPermission("canManageTruckers"),
      editType: "date",
      getEditValue: (d) => d.licenseExpiryDate || "",
      render: (d) => (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">{d.licenseExpiryDate || "Not set"}</span>
          {d.licenseAlert.status !== "NOT_SET" && <StatusBadge status={d.licenseAlert.status} />}
        </div>
      ),
    },
    {
      key: "assignedVehicleNumber",
      label: "Assigned Vehicle",
      minWidth: "130px",
      render: (d) => (
        <span className="font-mono text-xs font-semibold text-slate-700">
          {d.assignedVehicleNumber || "-"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "160px",
      isAction: true,
      render: (d) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => setViewDriver(d)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> Docs
          </button>
          {hasPermission("canManageTruckers") && (
            <button
              onClick={() => openEdit(d)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {hasPermission("canDeleteRecords") && (
            <button
              onClick={() => setDeleteTarget(d)}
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
    { key: "driverCode", label: "Driver ID" },
    { key: "driverName", label: "Name" },
    { key: "mobile", label: "Mobile" },
    { key: "licenseNumber", label: "License #" },
    { key: "licenseType", label: "Type" },
    { key: "licenseExpiryDate", label: "Expiry" },
    { key: "assignedVehicleNumber", label: "Vehicle" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Trucker — Driver Details"
        subtitle="Maintain driver records, license expiry alerts & KYC documents"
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
                    exportTableExcel("drivers", exportCols, drivers as unknown as Record<string, unknown>[])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Driver Register",
                      "FreightFlow TMS",
                      exportCols,
                      drivers as unknown as Record<string, unknown>[],
                      "drivers"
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
                <Plus className="h-4 w-4" /> Add Driver
              </button>
            )}
          </>
        }
      />

      {expiringDrivers.length > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <strong>Driving License Expiry Alert:</strong>{" "}
            {expiringDrivers
              .map(
                (d) =>
                  `${d.driverName} (${d.licenseNumber} — ${
                    d.licenseAlert.status === "EXPIRED"
                      ? "EXPIRED"
                      : `${d.licenseAlert.daysRemaining}d left`
                  })`
              )
              .join(", ")}
          </div>
        </div>
      )}

      <div className="no-print mb-4 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Driver ID, name, mobile, license number..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
      </div>

      <KeyboardTable
        columns={driverColumns}
        rows={drivers}
        rowKey={(d) => d.id}
        loading={loading}
        emptyMessage="No drivers registered yet."
        onCellSave={handleDriverCellSave}
        renderMobileCard={(d) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-xs font-bold text-[#c2410c]">{d.driverCode}</span>
                <div className="text-sm font-bold text-slate-900 truncate">{d.driverName}</div>
                <div className="text-xs text-slate-600">
                  {d.mobile}
                  {d.assignedVehicleNumber ? ` • Truck: ${d.assignedVehicleNumber}` : ""}
                </div>
              </div>
              {d.licenseAlert.status !== "NOT_SET" && <StatusBadge status={d.licenseAlert.status} />}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <span className="font-mono font-semibold text-slate-800">
                {d.licenseNumber} ({d.licenseType})
              </span>
              <span>• Exp: {d.licenseExpiryDate || "Not set"}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setViewDriver(d)}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Eye className="h-3.5 w-3.5" /> KYC Docs
              </button>
              {hasPermission("canManageTruckers") && (
                <button
                  type="button"
                  onClick={() => openEdit(d)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {hasPermission("canDeleteRecords") && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(d)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                  aria-label="Delete driver"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      />

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Driver ${editing.driverCode}` : "Add New Driver"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Driver Name *
            </label>
            <input
              required
              value={form.driverName}
              onChange={(e) => setForm({ ...form, driverName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Mobile Number *
            </label>
            <input
              required
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Alternate Mobile
            </label>
            <input
              value={form.alternateMobile}
              onChange={(e) => setForm({ ...form, alternateMobile: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Emergency Contact
            </label>
            <input
              value={form.emergencyContact}
              onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Driving License Number *
            </label>
            <input
              required
              value={form.licenseNumber}
              onChange={(e) => setForm({ ...form, licenseNumber: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                License Type
              </label>
              <select
                value={form.licenseType}
                onChange={(e) => setForm({ ...form, licenseType: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option>HMV</option>
                <option>Transport</option>
                <option>LMV</option>
                <option>Hazardous</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                License Expiry
              </label>
              <input
                type="date"
                value={form.licenseExpiryDate}
                onChange={(e) => setForm({ ...form, licenseExpiryDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">PAN Number</label>
            <input
              value={form.panNumber}
              onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Assigned Vehicle
            </label>
            <select
              value={form.assignedVehicleId}
              onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="">None</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicleNumber}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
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
              <DocumentManager entityType="DRIVER" entityId={editing.id} />
            ) : (
              <PendingDocumentPicker
                entityType="DRIVER"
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
              {saving ? "Saving..." : editing ? "Update Driver" : "Save Driver"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewDriver)}
        onClose={() => setViewDriver(null)}
        title={`Driver ${viewDriver?.driverCode || ""} — ${viewDriver?.driverName || ""}`}
        maxWidth="max-w-3xl"
      >
        {viewDriver && <DocumentManager entityType="DRIVER" entityId={viewDriver.id} />}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Driver"
        message={`Delete driver ${deleteTarget?.driverName} (${deleteTarget?.driverCode})?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExcelImportExportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleName="drivers"
        title="Drivers"
        onImported={loadData}
      />
    </AppShell>
  );
}
