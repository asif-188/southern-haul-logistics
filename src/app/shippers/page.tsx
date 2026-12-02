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
import { INDIAN_STATES } from "@/lib/constants";
import { formatINR } from "@/lib/calculations";
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

interface ShipperRow {
  id: number;
  customerCode: string;
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  billingAddress: string;
  officeAddress: string;
  gstNumber: string;
  panNumber: string;
  state: string;
  stateCode: string;
  pinCode: string;
  customerType: string;
  openingBalance: string;
  paymentTerms: string;
  creditLimit: string;
  remarks: string;
  outstandingBalance: number;
}

const emptyForm = {
  companyName: "",
  contactPerson: "",
  mobile: "",
  email: "",
  billingAddress: "",
  officeAddress: "",
  gstNumber: "",
  panNumber: "",
  state: "Maharashtra",
  stateCode: "27",
  pinCode: "",
  customerType: "Corporate",
  openingBalance: "0",
  paymentTerms: "Net 30",
  creditLimit: "0",
  remarks: "",
};

export default function ShippersPage() {
  const { hasPermission, notify } = useApp();
  const [shippers, setShippers] = useState<ShipperRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ShipperRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [profileData, setProfileData] = useState<{
    shipper: ShipperRow;
    loads: Record<string, unknown>[];
    trips: Record<string, unknown>[];
    invoices: Record<string, unknown>[];
    payments: Record<string, unknown>[];
  } | null>(null);
  const [profileTab, setProfileTab] = useState<
    "overview" | "loads" | "trips" | "invoices" | "payments" | "docs"
  >("overview");

  const [deleteTarget, setDeleteTarget] = useState<ShipperRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const fetchShippers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (typeFilter !== "ALL") qs.set("customerType", typeFilter);
      const res = await fetch(`/api/shippers?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setShippers(d.shippers || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    fetchShippers();
  }, [fetchShippers]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm);
    setQueuedDocs([]);
    setFormOpen(true);
  }

  function openEdit(row: ShipperRow) {
    setEditing(row);
    setQueuedDocs([]);
    setForm({
      companyName: row.companyName,
      contactPerson: row.contactPerson,
      mobile: row.mobile,
      email: row.email || "",
      billingAddress: row.billingAddress,
      officeAddress: row.officeAddress || "",
      gstNumber: row.gstNumber || "",
      panNumber: row.panNumber || "",
      state: row.state,
      stateCode: row.stateCode,
      pinCode: row.pinCode || "",
      customerType: row.customerType,
      openingBalance: String(row.openingBalance || "0"),
      paymentTerms: row.paymentTerms,
      creditLimit: String(row.creditLimit || "0"),
      remarks: row.remarks || "",
    });
    setFormOpen(true);
  }

  async function openProfile(id: number) {
    const res = await fetch(`/api/shippers/${id}`);
    if (res.ok) {
      const data = await res.json();
      setProfileData(data);
      setProfileTab("overview");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        openingBalance: Number(form.openingBalance || 0),
        creditLimit: Number(form.creditLimit || 0),
      };
      const url = editing ? `/api/shippers/${editing.id}` : "/api/shippers";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (editing) {
        notify("Shipper updated.");
      } else {
        await uploadAndNotifyPendingDocuments(
          notify,
          "Shipper added.",
          "SHIPPER",
          data.shipper?.id,
          queuedDocs
        );
      }
      setQueuedDocs([]);
      setFormOpen(false);
      fetchShippers();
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
      const res = await fetch(`/api/shippers/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Shipper deleted.");
      setDeleteTarget(null);
      fetchShippers();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleShipperCellSave(row: ShipperRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (["contactPerson", "mobile", "paymentTerms"].includes(colKey)) {
        payload[colKey] = nextValue.trim();
      }
      if (colKey === "gstNumber") payload.gstNumber = nextValue.trim().toUpperCase();
      if (colKey === "creditLimit") {
        const num = Number(nextValue.replace(/,/g, "").trim());
        if (!Number.isFinite(num) || num < 0) throw new Error("Invalid credit limit.");
        payload.creditLimit = num;
      }
      const res = await fetch(`/api/shippers/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Shipper ${row.customerCode}.`);
      fetchShippers();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const shipperColumns: KeyboardColumn<ShipperRow>[] = [
    {
      key: "customerCode",
      label: "Shipper ID",
      minWidth: "115px",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[#c2410c]">
          {row.customerCode}
        </span>
      ),
    },
    {
      key: "companyName",
      label: "Company",
      minWidth: "190px",
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-900">{row.companyName}</div>
          <div className="text-[11px] text-slate-500">{row.customerType}</div>
        </div>
      ),
    },
    {
      key: "contactPerson",
      label: "Contact Person",
      minWidth: "145px",
      editable: hasPermission("canManageShippers"),
      editType: "text",
      getEditValue: (row) => row.contactPerson,
      render: (row) => <span className="text-xs font-medium text-slate-800">{row.contactPerson}</span>,
    },
    {
      key: "mobile",
      label: "Mobile",
      minWidth: "125px",
      editable: hasPermission("canManageShippers"),
      editType: "text",
      getEditValue: (row) => row.mobile,
      render: (row) => <span className="text-xs text-slate-600">{row.mobile}</span>,
    },
    {
      key: "gstNumber",
      label: "GSTIN (Optional)",
      minWidth: "160px",
      editable: hasPermission("canManageShippers"),
      editType: "text",
      getEditValue: (row) => row.gstNumber || "",
      render: (row) => (
        <div className="text-xs">
          <div className="font-mono text-slate-800">{row.gstNumber || "-"}</div>
          <div className="text-[11px] text-slate-500">
            {row.state} ({row.stateCode})
          </div>
        </div>
      ),
    },
    {
      key: "paymentTerms",
      label: "Terms",
      minWidth: "110px",
      editable: hasPermission("canManageShippers"),
      editType: "text",
      getEditValue: (row) => row.paymentTerms,
      render: (row) => <span className="text-xs text-slate-600">{row.paymentTerms}</span>,
    },
    {
      key: "creditLimit",
      label: "Credit Limit",
      align: "right",
      minWidth: "120px",
      editable: hasPermission("canManageShippers"),
      editType: "number",
      getEditValue: (row) => String(row.creditLimit || "0"),
      render: (row) => <span className="text-xs text-slate-700">{formatINR(row.creditLimit)}</span>,
    },
    {
      key: "outstandingBalance",
      label: "Outstanding",
      align: "right",
      minWidth: "125px",
      render: (row) => (
        <span className="font-semibold text-slate-900">{formatINR(row.outstandingBalance)}</span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "175px",
      isAction: true,
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => openProfile(row.id)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> Profile
          </button>
          {hasPermission("canManageShippers") && (
            <button
              onClick={() => openEdit(row)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {hasPermission("canDeleteRecords") && (
            <button
              onClick={() => setDeleteTarget(row)}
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
    { key: "customerCode", label: "Shipper ID" },
    { key: "companyName", label: "Company" },
    { key: "contactPerson", label: "Contact" },
    { key: "mobile", label: "Mobile" },
    { key: "gstNumber", label: "GSTIN" },
    { key: "state", label: "State" },
    { key: "paymentTerms", label: "Terms" },
    { key: "outstandingBalance", label: "Outstanding (INR)" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Shipper Management"
        subtitle="Manage customers, GST/PAN compliance, documents, loads & outstanding balances"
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
                      "shippers",
                      exportCols,
                      shippers as unknown as Record<string, unknown>[]
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Shipper Directory",
                      "FreightFlow TMS",
                      exportCols,
                      shippers as unknown as Record<string, unknown>[],
                      "shippers"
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
            {hasPermission("canManageShippers") && (
              <button
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Plus className="h-4 w-4" /> Add Shipper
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
            placeholder="Search by Shipper ID, company, GSTIN, mobile, state..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="ALL">All Types</option>
          <option value="Corporate">Corporate</option>
          <option value="Manufacturer">Manufacturer</option>
          <option value="Trader">Trader</option>
          <option value="Distributor">Distributor</option>
          <option value="SME">SME</option>
        </select>
      </div>

      <KeyboardTable
        columns={shipperColumns}
        rows={shippers}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage="No shippers found. Add a shipper or convert a lead."
        onCellSave={handleShipperCellSave}
        renderMobileCard={(row) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-xs font-bold text-[#c2410c]">
                  {row.customerCode}
                </span>
                <div className="text-sm font-bold text-slate-900 truncate">{row.companyName}</div>
                <div className="text-xs text-slate-600">
                  {row.contactPerson} • {row.mobile}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] text-slate-500">Outstanding</div>
                <div className="text-sm font-bold text-slate-900">
                  {formatINR(row.outstandingBalance)}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <span>{row.state} ({row.stateCode})</span>
              <span>• GST: {row.gstNumber || "None"}</span>
              <span>• {row.paymentTerms}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => openProfile(row.id)}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Eye className="h-3.5 w-3.5" /> Profile &amp; Docs
              </button>
              {hasPermission("canManageShippers") && (
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {hasPermission("canDeleteRecords") && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(row)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                  aria-label="Delete shipper"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      />

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Shipper ${editing.customerCode}` : "Add New Shipper"}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Company Name *
            </label>
            <input
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Contact Person *
            </label>
            <input
              required
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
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
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Billing Address *
            </label>
            <input
              required
              value={form.billingAddress}
              onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Office Address
            </label>
            <input
              value={form.officeAddress}
              onChange={(e) => setForm({ ...form, officeAddress: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">GST Number</label>
            <input
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">State *</label>
            <select
              value={form.state}
              onChange={(e) => {
                const st = INDIAN_STATES.find((s) => s.name === e.target.value);
                setForm({
                  ...form,
                  state: e.target.value,
                  stateCode: st?.code || form.stateCode,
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
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                State Code *
              </label>
              <input
                required
                value={form.stateCode}
                onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">PIN Code</label>
              <input
                value={form.pinCode}
                onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Customer Type
            </label>
            <select
              value={form.customerType}
              onChange={(e) => setForm({ ...form, customerType: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option>Corporate</option>
              <option>Manufacturer</option>
              <option>Trader</option>
              <option>Distributor</option>
              <option>SME</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Payment Terms
            </label>
            <input
              value={form.paymentTerms}
              onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Opening Balance (INR)
            </label>
            <input
              type="number"
              step="0.01"
              value={form.openingBalance}
              onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Credit Limit (INR)
            </label>
            <input
              type="number"
              step="0.01"
              value={form.creditLimit}
              onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Remarks</label>
            <textarea
              rows={2}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            {editing ? (
              <DocumentManager entityType="SHIPPER" entityId={editing.id} />
            ) : (
              <PendingDocumentPicker
                entityType="SHIPPER"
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
              {saving ? "Saving..." : editing ? "Update Shipper" : "Save Shipper"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Shipper Profile Modal */}
      <Modal
        open={Boolean(profileData)}
        onClose={() => setProfileData(null)}
        title={
          profileData
            ? `${profileData.shipper.customerCode} — ${profileData.shipper.companyName}`
            : "Shipper Profile"
        }
        maxWidth="max-w-4xl"
      >
        {profileData && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 text-xs font-semibold">
              {(
                [
                  { id: "overview", label: "Overview" },
                  { id: "loads", label: `Loads (${profileData.loads.length})` },
                  { id: "trips", label: `Trips (${profileData.trips.length})` },
                  { id: "invoices", label: `Invoices (${profileData.invoices.length})` },
                  { id: "payments", label: `Payments (${profileData.payments.length})` },
                  { id: "docs", label: "Documents" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setProfileTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 ${
                    profileTab === tab.id
                      ? "bg-[#c2410c] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {profileTab === "overview" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-lg border border-slate-200 p-3 space-y-1">
                  <div>
                    <span className="text-slate-500">Contact:</span>{" "}
                    <strong>{profileData.shipper.contactPerson}</strong> (
                    {profileData.shipper.mobile})
                  </div>
                  <div>
                    <span className="text-slate-500">Email:</span>{" "}
                    {profileData.shipper.email || "-"}
                  </div>
                  <div>
                    <span className="text-slate-500">Billing Address:</span>{" "}
                    {profileData.shipper.billingAddress}
                  </div>
                  <div>
                    <span className="text-slate-500">State:</span> {profileData.shipper.state} (
                    {profileData.shipper.stateCode}) - {profileData.shipper.pinCode}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 space-y-1">
                  <div>
                    <span className="text-slate-500">GSTIN:</span>{" "}
                    <span className="font-mono font-semibold">
                      {profileData.shipper.gstNumber || "Unregistered"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">PAN:</span>{" "}
                    <span className="font-mono">{profileData.shipper.panNumber || "-"}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Payment Terms / Credit Limit:</span>{" "}
                    {profileData.shipper.paymentTerms} /{" "}
                    {formatINR(profileData.shipper.creditLimit)}
                  </div>
                  <div className="pt-1 text-sm font-bold text-amber-700">
                    Outstanding Balance: {formatINR(profileData.shipper.outstandingBalance)}
                  </div>
                </div>
              </div>
            )}

            {profileTab === "loads" && (
              <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Load ID</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Route</th>
                      <th className="px-3 py-2">Freight</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profileData.loads.map((l) => (
                      <tr key={String(l.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">{String(l.loadCode)}</td>
                        <td className="px-3 py-2">{String(l.loadDate)}</td>
                        <td className="px-3 py-2">
                          {String(l.pickupLocation)} → {String(l.deliveryLocation)}
                        </td>
                        <td className="px-3 py-2">{formatINR(String(l.totalFreight))}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={String(l.status)} />
                        </td>
                      </tr>
                    ))}
                    {profileData.loads.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                          No loads yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {profileTab === "trips" && (
              <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Trip ID</th>
                      <th className="px-3 py-2">Route</th>
                      <th className="px-3 py-2">Freight</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profileData.trips.map((t) => (
                      <tr key={String(t.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">{String(t.tripCode)}</td>
                        <td className="px-3 py-2">
                          {String(t.loadingLocation)} → {String(t.unloadingLocation)}
                        </td>
                        <td className="px-3 py-2">{formatINR(String(t.freightAmount))}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={String(t.status)} />
                        </td>
                      </tr>
                    ))}
                    {profileData.trips.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                          No trips yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {profileTab === "invoices" && (
              <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Invoice #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2">Balance</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profileData.invoices.map((i) => (
                      <tr key={String(i.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {String(i.invoiceNumber)}
                        </td>
                        <td className="px-3 py-2">{String(i.invoiceDate)}</td>
                        <td className="px-3 py-2">{formatINR(String(i.totalAmount))}</td>
                        <td className="px-3 py-2">{formatINR(String(i.balanceAmount))}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={String(i.status)} />
                        </td>
                      </tr>
                    ))}
                    {profileData.invoices.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                          No invoices yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {profileTab === "payments" && (
              <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Receipt #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Mode</th>
                      <th className="px-3 py-2">Reference</th>
                      <th className="px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profileData.payments.map((p) => (
                      <tr key={String(p.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {String(p.paymentCode)}
                        </td>
                        <td className="px-3 py-2">{String(p.paymentDate)}</td>
                        <td className="px-3 py-2">{String(p.paymentMode)}</td>
                        <td className="px-3 py-2">{String(p.referenceNumber || "-")}</td>
                        <td className="px-3 py-2 font-semibold text-emerald-700">
                          {formatINR(String(p.amount))}
                        </td>
                      </tr>
                    ))}
                    {profileData.payments.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                          No payment receipts yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {profileTab === "docs" && (
              <DocumentManager entityType="SHIPPER" entityId={profileData.shipper.id} />
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Shipper"
        message={`Delete ${deleteTarget?.customerCode} (${deleteTarget?.companyName})?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExcelImportExportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleName="shippers"
        title="Shippers"
        onImported={fetchShippers}
      />
    </AppShell>
  );
}
