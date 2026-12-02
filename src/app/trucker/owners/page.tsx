"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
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
import { formatINR } from "@/lib/calculations";
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

interface OwnerRow {
  id: number;
  ownerCode: string;
  ownerName: string;
  companyName: string;
  mobile: string;
  email: string;
  address: string;
  panNumber: string;
  gstNumber: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankName: string;
  ifscCode: string;
  paymentDetails: string;
  tdsCategory: "Individual/HUF" | "Company/Firm" | "Exempt";
  vehicleCount: number;
}

const emptyForm = {
  ownerName: "",
  companyName: "",
  mobile: "",
  email: "",
  address: "",
  panNumber: "",
  gstNumber: "",
  bankAccountName: "",
  bankAccountNumber: "",
  bankName: "",
  ifscCode: "",
  paymentDetails: "",
  tdsCategory: "Individual/HUF" as "Individual/HUF" | "Company/Firm" | "Exempt",
};

export default function TruckOwnersPage() {
  const { hasPermission, notify } = useApp();
  const [owners, setOwners] = useState<OwnerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OwnerRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState<{
    owner: OwnerRow;
    vehicles: Record<string, unknown>[];
    trips: Record<string, unknown>[];
    bills: Record<string, unknown>[];
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<OwnerRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await fetch(`/api/truck-owners${qs}`);
      if (res.ok) {
        const d = await res.json();
        setOwners(d.owners || []);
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

  function openEdit(row: OwnerRow) {
    setEditing(row);
    setQueuedDocs([]);
    setForm({
      ownerName: row.ownerName,
      companyName: row.companyName || "",
      mobile: row.mobile,
      email: row.email || "",
      address: row.address || "",
      panNumber: row.panNumber || "",
      gstNumber: row.gstNumber || "",
      bankAccountName: row.bankAccountName || "",
      bankAccountNumber: row.bankAccountNumber || "",
      bankName: row.bankName || "",
      ifscCode: row.ifscCode || "",
      paymentDetails: row.paymentDetails || "",
      tdsCategory: row.tdsCategory || "Individual/HUF",
    });
    setFormOpen(true);
  }

  async function openProfile(id: number) {
    const res = await fetch(`/api/truck-owners/${id}`);
    if (res.ok) {
      setProfile(await res.json());
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/truck-owners/${editing.id}` : "/api/truck-owners";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (editing) {
        notify("Truck Owner updated.");
      } else {
        await uploadAndNotifyPendingDocuments(
          notify,
          "Truck Owner added.",
          "TRUCK_OWNER",
          data.owner?.id,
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
      const res = await fetch(`/api/truck-owners/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Truck Owner deleted.");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleOwnerCellSave(row: OwnerRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (["ownerName", "companyName", "mobile", "tdsCategory"].includes(colKey)) {
        payload[colKey] = nextValue.trim();
      }
      if (colKey === "panNumber" || colKey === "gstNumber") {
        payload[colKey] = nextValue.trim().toUpperCase();
      }
      const res = await fetch(`/api/truck-owners/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Owner ${row.ownerCode}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const ownerColumns: KeyboardColumn<OwnerRow>[] = [
    {
      key: "ownerCode",
      label: "Owner ID",
      minWidth: "110px",
      render: (o) => (
        <span className="font-mono text-xs font-semibold text-[#c2410c]">{o.ownerCode}</span>
      ),
    },
    {
      key: "ownerName",
      label: "Owner Name",
      minWidth: "160px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (o) => o.ownerName,
      render: (o) => <span className="font-semibold text-slate-900">{o.ownerName}</span>,
    },
    {
      key: "companyName",
      label: "Company",
      minWidth: "150px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (o) => o.companyName || "",
      render: (o) => <span className="text-xs text-slate-600">{o.companyName || "-"}</span>,
    },
    {
      key: "mobile",
      label: "Mobile",
      minWidth: "125px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (o) => o.mobile,
      render: (o) => <span className="text-xs text-slate-700">{o.mobile}</span>,
    },
    {
      key: "panNumber",
      label: "PAN",
      minWidth: "120px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (o) => o.panNumber || "",
      render: (o) => <span className="font-mono text-xs">{o.panNumber || "-"}</span>,
    },
    {
      key: "gstNumber",
      label: "GSTIN (Optional)",
      minWidth: "155px",
      editable: hasPermission("canManageTruckers"),
      editType: "text",
      getEditValue: (o) => o.gstNumber || "",
      render: (o) => <span className="font-mono text-xs">{o.gstNumber || "-"}</span>,
    },
    {
      key: "tdsCategory",
      label: "TDS Category",
      minWidth: "145px",
      editable: hasPermission("canManageTruckers"),
      editType: "select",
      options: ["Individual/HUF", "Company/Firm", "Exempt"],
      getEditValue: (o) => o.tdsCategory,
      render: (o) => <span className="text-xs text-slate-600">{o.tdsCategory}</span>,
    },
    {
      key: "vehicleCount",
      label: "Vehicles",
      align: "center",
      minWidth: "90px",
      render: (o) => (
        <span className="rounded-full bg-[#fff7ed] px-2.5 py-0.5 text-xs font-bold text-[#c2410c]">
          {o.vehicleCount}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "205px",
      isAction: true,
      render: (o) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => openProfile(o.id)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> Vehicles & Docs
          </button>
          {hasPermission("canManageTruckers") && (
            <button
              onClick={() => openEdit(o)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {hasPermission("canDeleteRecords") && (
            <button
              onClick={() => setDeleteTarget(o)}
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
    { key: "ownerCode", label: "Owner ID" },
    { key: "ownerName", label: "Owner Name" },
    { key: "companyName", label: "Company" },
    { key: "mobile", label: "Mobile" },
    { key: "panNumber", label: "PAN" },
    { key: "gstNumber", label: "GSTIN" },
    { key: "tdsCategory", label: "TDS Category" },
    { key: "vehicleCount", label: "Vehicles" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Trucker — Truck Owners"
        subtitle="Manage fleet owners, bank/TDS details, documents & view all vehicles per owner"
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
                    exportTableExcel(
                      "truck-owners",
                      exportCols,
                      owners as unknown as Record<string, unknown>[]
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Truck Owners Register",
                      "FreightFlow TMS",
                      exportCols,
                      owners as unknown as Record<string, unknown>[],
                      "truck-owners"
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
                <Plus className="h-4 w-4" /> Add Truck Owner
              </button>
            )}
          </>
        }
      />

      <div className="no-print mb-4 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Owner ID, name, company, mobile, PAN..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
      </div>

      <KeyboardTable
        columns={ownerColumns}
        rows={owners}
        rowKey={(o) => o.id}
        loading={loading}
        emptyMessage="No truck owners registered yet."
        onCellSave={handleOwnerCellSave}
        renderMobileCard={(o) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-xs font-bold text-[#c2410c]">{o.ownerCode}</span>
                <div className="text-sm font-bold text-slate-900 truncate">{o.ownerName}</div>
                <div className="text-xs text-slate-600">
                  {o.companyName ? `${o.companyName} • ` : ""}
                  {o.mobile}
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#fff7ed] px-2.5 py-0.5 text-xs font-bold text-[#c2410c]">
                {o.vehicleCount} Trucks
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <span>TDS: {o.tdsCategory}</span>
              <span>• PAN: {o.panNumber || "-"}</span>
              <span>• GST: {o.gstNumber || "-"}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => openProfile(o.id)}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Eye className="h-3.5 w-3.5" /> Vehicles &amp; Docs
              </button>
              {hasPermission("canManageTruckers") && (
                <button
                  type="button"
                  onClick={() => openEdit(o)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {hasPermission("canDeleteRecords") && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(o)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                  aria-label="Delete truck owner"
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
        title={editing ? `Edit Truck Owner ${editing.ownerCode}` : "Add Truck Owner"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Owner Name *
            </label>
            <input
              required
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Company Name
            </label>
            <input
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">Email ID</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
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
              GST Number (if applicable)
            </label>
            <input
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              TDS Category
            </label>
            <select
              value={form.tdsCategory}
              onChange={(e) =>
                setForm({
                  ...form,
                  tdsCategory: e.target.value as "Individual/HUF" | "Company/Firm" | "Exempt",
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="Individual/HUF">Individual/HUF</option>
              <option value="Company/Firm">Company/Firm</option>
              <option value="Exempt">Exempt (Declaration Submitted)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Bank Name</label>
            <input
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Bank Account Number
            </label>
            <input
              value={form.bankAccountNumber}
              onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">IFSC Code</label>
            <input
              value={form.ifscCode}
              onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Payment Details / Notes
            </label>
            <input
              value={form.paymentDetails}
              onChange={(e) => setForm({ ...form, paymentDetails: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            {editing ? (
              <DocumentManager entityType="TRUCK_OWNER" entityId={editing.id} />
            ) : (
              <PendingDocumentPicker
                entityType="TRUCK_OWNER"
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
              {saving ? "Saving..." : editing ? "Update Owner" : "Save Owner"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Owner Profile with Multiple Vehicles & Docs */}
      <Modal
        open={Boolean(profile)}
        onClose={() => setProfile(null)}
        title={
          profile
            ? `${profile.owner.ownerCode} — ${profile.owner.ownerName}`
            : "Owner Profile"
        }
        maxWidth="max-w-4xl"
      >
        {profile && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">
                Registered Vehicles ({profile.vehicles.length})
              </h3>
              <div className="rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Vehicle #</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Capacity</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.vehicles.map((v) => (
                      <tr key={String(v.id)}>
                        <td className="px-3 py-2 font-mono font-bold">
                          {String(v.vehicleNumber)}
                        </td>
                        <td className="px-3 py-2">{String(v.vehicleType)}</td>
                        <td className="px-3 py-2">
                          {String(v.capacity)} {String(v.capacityUnit)}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={String(v.status)} />
                        </td>
                      </tr>
                    ))}
                    {profile.vehicles.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                          No vehicles registered under this owner yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">
                Owner Bills ({profile.bills.length})
              </h3>
              <div className="rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Bill #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Net Payable</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.bills.map((b) => (
                      <tr key={String(b.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {String(b.billNumber)}
                        </td>
                        <td className="px-3 py-2">{String(b.billDate)}</td>
                        <td className="px-3 py-2">{formatINR(String(b.netPayable))}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={String(b.paymentStatus)} />
                        </td>
                      </tr>
                    ))}
                    {profile.bills.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                          No bills yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <DocumentManager entityType="TRUCK_OWNER" entityId={profile.owner.id} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Truck Owner"
        message={`Delete ${deleteTarget?.ownerName} (${deleteTarget?.ownerCode})?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExcelImportExportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleName="truck_owners"
        title="Truck Owners"
        onImported={loadData}
      />
    </AppShell>
  );
}
