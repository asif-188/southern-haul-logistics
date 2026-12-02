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

interface BrokerRow {
  id: number;
  brokerCode: string;
  brokerName: string;
  companyName: string;
  mobile: string;
  email: string;
  address: string;
  panNumber: string;
  gstNumber: string;
  bankAccountNumber: string;
  bankName: string;
  ifscCode: string;
  bankDetails: string;
  tdsCategory: "Individual/HUF" | "Company/Firm" | "Exempt";
  remarks: string;
  tripCount: number;
  totalCommission: number;
  outstandingBalance: number;
}

const emptyForm = {
  brokerName: "",
  companyName: "",
  mobile: "",
  email: "",
  address: "",
  panNumber: "",
  gstNumber: "",
  bankAccountNumber: "",
  bankName: "",
  ifscCode: "",
  bankDetails: "",
  tdsCategory: "Company/Firm" as "Individual/HUF" | "Company/Firm" | "Exempt",
  remarks: "",
};

export default function BrokersPage() {
  const { hasPermission, notify } = useApp();
  const [brokers, setBrokers] = useState<BrokerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BrokerRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [queuedDocs, setQueuedDocs] = useState<PendingDocItem[]>([]);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState<{
    broker: BrokerRow;
    trips: Record<string, unknown>[];
    bills: Record<string, unknown>[];
    payments: Record<string, unknown>[];
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<BrokerRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      const res = await fetch(`/api/brokers${qs}`);
      if (res.ok) {
        const d = await res.json();
        setBrokers(d.brokers || []);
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

  function openEdit(row: BrokerRow) {
    setEditing(row);
    setQueuedDocs([]);
    setForm({
      brokerName: row.brokerName,
      companyName: row.companyName || "",
      mobile: row.mobile,
      email: row.email || "",
      address: row.address || "",
      panNumber: row.panNumber || "",
      gstNumber: row.gstNumber || "",
      bankAccountNumber: row.bankAccountNumber || "",
      bankName: row.bankName || "",
      ifscCode: row.ifscCode || "",
      bankDetails: row.bankDetails || "",
      tdsCategory: row.tdsCategory || "Company/Firm",
      remarks: row.remarks || "",
    });
    setFormOpen(true);
  }

  async function openProfile(id: number) {
    const res = await fetch(`/api/brokers/${id}`);
    if (res.ok) setProfile(await res.json());
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/brokers/${editing.id}` : "/api/brokers";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (editing) {
        notify("Broker updated.");
      } else {
        await uploadAndNotifyPendingDocuments(
          notify,
          "Broker added.",
          "BROKER",
          data.broker?.id,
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
      const res = await fetch(`/api/brokers/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Broker deleted.");
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleBrokerCellSave(row: BrokerRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (["brokerName", "companyName", "mobile"].includes(colKey)) {
        payload[colKey] = nextValue.trim();
      }
      if (colKey === "panNumber" || colKey === "gstNumber") {
        payload[colKey] = nextValue.trim().toUpperCase();
      }
      const res = await fetch(`/api/brokers/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Broker ${row.brokerCode}.`);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const brokerColumns: KeyboardColumn<BrokerRow>[] = [
    {
      key: "brokerCode",
      label: "Broker ID",
      minWidth: "110px",
      render: (b) => (
        <span className="font-mono text-xs font-semibold text-[#c2410c]">{b.brokerCode}</span>
      ),
    },
    {
      key: "brokerName",
      label: "Broker Name",
      minWidth: "160px",
      editable: hasPermission("canManageBrokers"),
      editType: "text",
      getEditValue: (b) => b.brokerName,
      render: (b) => <span className="font-semibold text-slate-900">{b.brokerName}</span>,
    },
    {
      key: "companyName",
      label: "Company / Agency",
      minWidth: "155px",
      editable: hasPermission("canManageBrokers"),
      editType: "text",
      getEditValue: (b) => b.companyName || "",
      render: (b) => <span className="text-xs text-slate-600">{b.companyName || "-"}</span>,
    },
    {
      key: "mobile",
      label: "Mobile",
      minWidth: "125px",
      editable: hasPermission("canManageBrokers"),
      editType: "text",
      getEditValue: (b) => b.mobile,
      render: (b) => <span className="text-xs text-slate-700">{b.mobile}</span>,
    },
    {
      key: "panNumber",
      label: "PAN",
      minWidth: "120px",
      editable: hasPermission("canManageBrokers"),
      editType: "text",
      getEditValue: (b) => b.panNumber || "",
      render: (b) => <span className="font-mono text-xs">{b.panNumber || "-"}</span>,
    },
    {
      key: "gstNumber",
      label: "GSTIN (Optional)",
      minWidth: "155px",
      editable: hasPermission("canManageBrokers"),
      editType: "text",
      getEditValue: (b) => b.gstNumber || "",
      render: (b) => <span className="font-mono text-xs">{b.gstNumber || "-"}</span>,
    },
    {
      key: "tripCount",
      label: "Trips",
      align: "center",
      minWidth: "80px",
      render: (b) => <span className="font-semibold">{b.tripCount}</span>,
    },
    {
      key: "totalCommission",
      label: "Total Commission",
      align: "right",
      minWidth: "135px",
      render: (b) => (
        <span className="font-medium text-slate-800">{formatINR(b.totalCommission)}</span>
      ),
    },
    {
      key: "outstandingBalance",
      label: "Outstanding",
      align: "right",
      minWidth: "125px",
      render: (b) => (
        <span className="font-semibold text-red-700">{formatINR(b.outstandingBalance)}</span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "170px",
      isAction: true,
      render: (b) => (
        <div className="flex justify-end gap-1.5">
          <button
            onClick={() => openProfile(b.id)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Eye className="h-3.5 w-3.5" /> Profile
          </button>
          {hasPermission("canManageBrokers") && (
            <button
              onClick={() => openEdit(b)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {hasPermission("canDeleteRecords") && (
            <button
              onClick={() => setDeleteTarget(b)}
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
    { key: "brokerCode", label: "Broker ID" },
    { key: "brokerName", label: "Broker Name" },
    { key: "companyName", label: "Company" },
    { key: "mobile", label: "Mobile" },
    { key: "tripCount", label: "Trips" },
    { key: "totalCommission", label: "Commission (INR)" },
    { key: "outstandingBalance", label: "Outstanding (INR)" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Broker Management"
        subtitle="Manage freight brokers, assigned trips, commissions & payable balances"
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
                    exportTableExcel("brokers", exportCols, brokers as unknown as Record<string, unknown>[])
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf(
                      "Broker Directory",
                      "FreightFlow TMS",
                      exportCols,
                      brokers as unknown as Record<string, unknown>[],
                      "brokers"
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
            {hasPermission("canManageBrokers") && (
              <button
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Plus className="h-4 w-4" /> Add Broker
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
            placeholder="Search by Broker ID, name, company, mobile..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
      </div>

      <KeyboardTable
        columns={brokerColumns}
        rows={brokers}
        rowKey={(b) => b.id}
        loading={loading}
        emptyMessage="No brokers registered yet."
        onCellSave={handleBrokerCellSave}
        renderMobileCard={(b) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-xs font-bold text-[#c2410c]">{b.brokerCode}</span>
                <div className="text-sm font-bold text-slate-900 truncate">{b.brokerName}</div>
                <div className="text-xs text-slate-600">
                  {b.companyName ? `${b.companyName} • ` : ""}
                  {b.mobile}
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#fff7ed] px-2.5 py-0.5 text-xs font-bold text-[#c2410c]">
                {b.tripCount} Trips
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Commission</div>
                <div className="font-semibold text-slate-900">{formatINR(b.totalCommission)}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500">Outstanding</div>
                <div className="font-bold text-red-700">{formatINR(b.outstandingBalance)}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => openProfile(b.id)}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Eye className="h-3.5 w-3.5" /> Profile &amp; Docs
              </button>
              {hasPermission("canManageBrokers") && (
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {hasPermission("canDeleteRecords") && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(b)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                  aria-label="Delete broker"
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
        title={editing ? `Edit Broker ${editing.brokerCode}` : "Add New Broker"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Broker Name *
            </label>
            <input
              required
              value={form.brokerName}
              onChange={(e) => setForm({ ...form, brokerName: e.target.value })}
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
              <option value="Company/Firm">Company/Firm</option>
              <option value="Individual/HUF">Individual/HUF</option>
              <option value="Exempt">Exempt</option>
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
              <DocumentManager entityType="BROKER" entityId={editing.id} />
            ) : (
              <PendingDocumentPicker
                entityType="BROKER"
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
              {saving ? "Saving..." : editing ? "Update Broker" : "Save Broker"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(profile)}
        onClose={() => setProfile(null)}
        title={
          profile
            ? `${profile.broker.brokerCode} — ${profile.broker.brokerName}`
            : "Broker Profile"
        }
        maxWidth="max-w-4xl"
      >
        {profile && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-slate-500">Assigned Trips</div>
                <div className="mt-1 text-lg font-bold">{profile.trips.length}</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-slate-500">Total Brokerage / Commission</div>
                <div className="mt-1 text-lg font-bold text-[#c2410c]">
                  {formatINR(profile.broker.totalCommission)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-slate-500">Outstanding Balance</div>
                <div className="mt-1 text-lg font-bold text-red-700">
                  {formatINR(profile.broker.outstandingBalance)}
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">Assigned Trips</h3>
              <div className="rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Trip #</th>
                      <th className="px-3 py-2">Route</th>
                      <th className="px-3 py-2">Commission</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.trips.map((t) => (
                      <tr key={String(t.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">{String(t.tripCode)}</td>
                        <td className="px-3 py-2">
                          {String(t.loadingLocation)} → {String(t.unloadingLocation)}
                        </td>
                        <td className="px-3 py-2">{formatINR(String(t.brokerCommission))}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={String(t.status)} />
                        </td>
                      </tr>
                    ))}
                    {profile.trips.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                          No trips assigned through this broker yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-slate-500">
                Payment History ({profile.payments.length})
              </h3>
              <div className="rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fcfaf2]">
                    <tr>
                      <th className="px-3 py-2">Payment #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Mode</th>
                      <th className="px-3 py-2">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.payments.map((p) => (
                      <tr key={String(p.id)}>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {String(p.paymentCode)}
                        </td>
                        <td className="px-3 py-2">{String(p.paymentDate)}</td>
                        <td className="px-3 py-2">{String(p.paymentMode)}</td>
                        <td className="px-3 py-2 font-semibold">{formatINR(String(p.amount))}</td>
                      </tr>
                    ))}
                    {profile.payments.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-slate-500">
                          No payments recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <DocumentManager entityType="BROKER" entityId={profile.broker.id} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Broker"
        message={`Delete broker ${deleteTarget?.brokerName} (${deleteTarget?.brokerCode})?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExcelImportExportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleName="brokers"
        title="Brokers"
        onImported={loadData}
      />
    </AppShell>
  );
}
