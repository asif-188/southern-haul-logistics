"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRightCircle,
  Download,
  Edit2,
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
  ExcelImportExportModal,
  Modal,
  PageHeader,
  StatusBadge,
} from "@/components/ui";
import { KeyboardTable, type KeyboardColumn } from "@/components/KeyboardTable";
import { INDIAN_STATES, LEAD_STATUSES } from "@/lib/constants";
import { exportTableExcel, exportTablePdf } from "@/lib/pdf-export";

interface LeadRow {
  id: number;
  leadCode: string;
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  gstNumber: string;
  panNumber: string;
  address: string;
  city: string;
  state: string;
  leadSource: string;
  assignedCreatorId: number | null;
  assignedCreatorName: string | null;
  followUpDate: string | null;
  status: string;
  remarks: string;
  convertedShipperId: number | null;
}

const emptyLeadForm = {
  companyName: "",
  contactPerson: "",
  mobile: "",
  email: "",
  gstNumber: "",
  panNumber: "",
  address: "",
  city: "",
  state: "Maharashtra",
  leadSource: "Route Prospecting",
  assignedCreatorId: "",
  followUpDate: "",
  status: "New",
  remarks: "",
};

export default function LeadsPage() {
  const { hasPermission, notify } = useApp();
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [creators, setCreators] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<LeadRow | null>(null);
  const [form, setForm] = useState(emptyLeadForm);
  const [saving, setSaving] = useState(false);

  const [convertLead, setConvertLead] = useState<LeadRow | null>(null);
  const [convertForm, setConvertForm] = useState({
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
  });

  const [deleteTarget, setDeleteTarget] = useState<LeadRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      const [leadsRes, usersRes] = await Promise.all([
        fetch(`/api/leads?${qs.toString()}`),
        fetch("/api/users"),
      ]);
      if (leadsRes.ok) {
        const d = await leadsRes.json();
        setLeads(d.leads || []);
      }
      if (usersRes.ok) {
        const u = await usersRes.json();
        setCreators(u.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  function openNew() {
    setEditingLead(null);
    setForm(emptyLeadForm);
    setFormOpen(true);
  }

  function openEdit(row: LeadRow) {
    setEditingLead(row);
    setForm({
      companyName: row.companyName,
      contactPerson: row.contactPerson,
      mobile: row.mobile,
      email: row.email || "",
      gstNumber: row.gstNumber || "",
      panNumber: row.panNumber || "",
      address: row.address || "",
      city: row.city || "",
      state: row.state || "Maharashtra",
      leadSource: row.leadSource || "Route Prospecting",
      assignedCreatorId: row.assignedCreatorId ? String(row.assignedCreatorId) : "",
      followUpDate: row.followUpDate || "",
      status: row.status,
      remarks: row.remarks || "",
    });
    setFormOpen(true);
  }

  function openConvert(row: LeadRow) {
    setConvertLead(row);
    const matched = INDIAN_STATES.find(
      (s) => s.name.toLowerCase() === (row.state || "").toLowerCase()
    );
    setConvertForm({
      billingAddress: row.address || `${row.city || ""} ${row.state || ""}`.trim(),
      officeAddress: row.address || "",
      gstNumber: row.gstNumber || "",
      panNumber: row.panNumber || "",
      state: matched?.name || row.state || "Maharashtra",
      stateCode: matched?.code || "27",
      pinCode: "",
      customerType: "Corporate",
      openingBalance: "0",
      paymentTerms: "Net 30",
      creditLimit: "0",
      remarks: row.remarks || "",
    });
  }

  async function handleSaveLead(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        assignedCreatorId: form.assignedCreatorId ? Number(form.assignedCreatorId) : null,
        followUpDate: form.followUpDate || null,
      };
      const url = editingLead ? `/api/leads/${editingLead.id}` : "/api/leads";
      const method = editingLead ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save lead");
      notify(editingLead ? "Lead updated." : "Lead created.");
      setFormOpen(false);
      fetchLeads();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    if (!convertLead) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/leads/${convertLead.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...convertForm,
          openingBalance: Number(convertForm.openingBalance || 0),
          creditLimit: Number(convertForm.creditLimit || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Conversion failed");
      notify(`Converted ${convertLead.leadCode} to Shipper ${data.shipper.customerCode}!`);
      setConvertLead(null);
      fetchLeads();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Conversion failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/leads/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Lead deleted.");
      setDeleteTarget(null);
      fetchLeads();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleLeadCellSave(row: LeadRow, colKey: string, nextValue: string) {
    try {
      const payload: Record<string, unknown> = {};
      if (["contactPerson", "mobile", "city", "remarks", "status"].includes(colKey)) {
        payload[colKey] = nextValue.trim();
      }
      if (colKey === "followUpDate") payload.followUpDate = nextValue.trim() || null;

      const res = await fetch(`/api/leads/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(`Updated Lead ${row.leadCode}.`);
      fetchLeads();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  const leadColumns: KeyboardColumn<LeadRow>[] = [
    {
      key: "leadCode",
      label: "Lead ID",
      minWidth: "115px",
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[#c2410c]">{row.leadCode}</span>
      ),
    },
    {
      key: "companyName",
      label: "Company",
      minWidth: "180px",
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-900">{row.companyName}</div>
          {row.gstNumber && (
            <div className="font-mono text-[11px] text-slate-500">GST: {row.gstNumber}</div>
          )}
        </div>
      ),
    },
    {
      key: "contactPerson",
      label: "Contact Person",
      minWidth: "145px",
      editable: hasPermission("canManageLeads"),
      editType: "text",
      getEditValue: (row) => row.contactPerson,
      render: (row) => <span className="text-xs font-medium text-slate-800">{row.contactPerson}</span>,
    },
    {
      key: "mobile",
      label: "Mobile",
      minWidth: "125px",
      editable: hasPermission("canManageLeads"),
      editType: "text",
      getEditValue: (row) => row.mobile,
      render: (row) => <span className="text-xs text-slate-600">{row.mobile}</span>,
    },
    {
      key: "city",
      label: "City / State",
      minWidth: "140px",
      editable: hasPermission("canManageLeads"),
      editType: "text",
      getEditValue: (row) => row.city || "",
      render: (row) => (
        <span className="text-xs text-slate-600">
          {[row.city, row.state].filter(Boolean).join(", ") || "-"}
        </span>
      ),
    },
    {
      key: "source",
      label: "Source / Owner",
      minWidth: "145px",
      render: (row) => (
        <div className="text-xs text-slate-600">
          <div>{row.leadSource}</div>
          <div className="text-[11px] text-slate-400">
            {row.assignedCreatorName || "Unassigned"}
          </div>
        </div>
      ),
    },
    {
      key: "followUpDate",
      label: "Follow-up",
      minWidth: "125px",
      editable: hasPermission("canManageLeads"),
      editType: "date",
      getEditValue: (row) => row.followUpDate || "",
      render: (row) => <span className="text-xs text-slate-600">{row.followUpDate || "-"}</span>,
    },
    {
      key: "status",
      label: "Status",
      minWidth: "140px",
      editable: hasPermission("canManageLeads"),
      editType: "select",
      options: LEAD_STATUSES,
      getEditValue: (row) => row.status,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "remarks",
      label: "Remarks",
      minWidth: "150px",
      editable: hasPermission("canManageLeads"),
      editType: "text",
      getEditValue: (row) => row.remarks || "",
      render: (row) => <span className="text-xs text-slate-600">{row.remarks || "-"}</span>,
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      minWidth: "175px",
      isAction: true,
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          {!row.convertedShipperId && hasPermission("canManageShippers") && (
            <button
              onClick={() => openConvert(row)}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
              title="Convert to Shipper"
            >
              <ArrowRightCircle className="h-3.5 w-3.5" /> Convert
            </button>
          )}
          {hasPermission("canManageLeads") && (
            <button
              onClick={() => openEdit(row)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              title="Edit"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {hasPermission("canDeleteRecords") && !row.convertedShipperId && (
            <button
              onClick={() => setDeleteTarget(row)}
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
    { key: "leadCode", label: "Lead ID" },
    { key: "companyName", label: "Company" },
    { key: "contactPerson", label: "Contact" },
    { key: "mobile", label: "Mobile" },
    { key: "city", label: "City" },
    { key: "state", label: "State" },
    { key: "leadSource", label: "Source" },
    { key: "followUpDate", label: "Follow-up" },
    { key: "status", label: "Status" },
  ];

  return (
    <AppShell>
      <PageHeader
        title="Lead Management"
        subtitle="Track business prospects and convert confirmed leads into Shippers"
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
                  onClick={() => exportTableExcel("leads", exportCols, leads as unknown as Record<string, unknown>[])}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Download className="h-4 w-4" /> Excel
                </button>
                <button
                  onClick={() =>
                    exportTablePdf("Lead Register", "FreightFlow TMS", exportCols, leads as unknown as Record<string, unknown>[], "leads")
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
            {hasPermission("canManageLeads") && (
              <button
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                <Plus className="h-4 w-4" /> Add Lead
              </button>
            )}
          </>
        }
      />

      {/* Search & Filters */}
      <div className="no-print mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Lead ID, company, contact, mobile, city..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
        >
          <option value="ALL">All Statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <KeyboardTable
        columns={leadColumns}
        rows={leads}
        rowKey={(row) => row.id}
        loading={loading}
        emptyMessage='No leads found. Click "Add Lead" to create your first business prospect.'
        onCellSave={handleLeadCellSave}
        renderMobileCard={(row) => (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-xs font-bold text-[#c2410c]">{row.leadCode}</span>
                <div className="text-sm font-bold text-slate-900 truncate">{row.companyName}</div>
                <div className="text-xs text-slate-600">
                  {row.contactPerson} • {row.mobile}
                </div>
              </div>
              <StatusBadge status={row.status} />
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <span>Location: {[row.city, row.state].filter(Boolean).join(", ") || "-"}</span>
              <span>• Follow-up: {row.followUpDate || "Not set"}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {!row.convertedShipperId && hasPermission("canManageShippers") && (
                <button
                  type="button"
                  onClick={() => openConvert(row)}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <ArrowRightCircle className="h-3.5 w-3.5" /> Convert to Shipper
                </button>
              )}
              {hasPermission("canManageLeads") && (
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {hasPermission("canDeleteRecords") && !row.convertedShipperId && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(row)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                  aria-label="Delete lead"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      />

      {/* Add / Edit Lead Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingLead ? `Edit Lead ${editingLead.leadCode}` : "Add New Lead"}
      >
        <form onSubmit={handleSaveLead} className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              GST Number (if available)
            </label>
            <input
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              PAN Number (if available)
            </label>
            <input
              value={form.panNumber}
              onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">City</label>
            <input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">State</label>
            <select
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Lead Source</label>
            <select
              value={form.leadSource}
              onChange={(e) => setForm({ ...form, leadSource: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
            >
              <option>Route Prospecting</option>
              <option>Referral</option>
              <option>Cold Call</option>
              <option>Broker Network</option>
              <option>Website / Inbound</option>
              <option>Exhibition / Trade</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Assigned Creator
            </label>
            <select
              value={form.assignedCreatorId}
              onChange={(e) => setForm({ ...form, assignedCreatorId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="">Current User</option>
              {creators.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Follow-up Date
            </label>
            <input
              type="date"
              value={form.followUpDate}
              onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
            >
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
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
              {saving ? "Saving..." : editingLead ? "Update Lead" : "Save Lead"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Convert Lead to Shipper Modal */}
      <Modal
        open={Boolean(convertLead)}
        onClose={() => setConvertLead(null)}
        title={`Convert Lead ${convertLead?.leadCode || ""} → Shipper`}
      >
        {convertLead && (
          <form onSubmit={handleConvert} className="space-y-3 text-sm">
            <div className="rounded-lg border border-[#fed7aa] bg-[#fff7ed] p-3 text-xs text-[#78350f]">
              Converting <strong>{convertLead.companyName}</strong> ({convertLead.contactPerson},{" "}
              {convertLead.mobile}). The original lead record will remain linked to the new Shipper.
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Billing Address *
                </label>
                <input
                  required
                  value={convertForm.billingAddress}
                  onChange={(e) =>
                    setConvertForm({ ...convertForm, billingAddress: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  GST Number
                </label>
                <input
                  value={convertForm.gstNumber}
                  onChange={(e) =>
                    setConvertForm({ ...convertForm, gstNumber: e.target.value.toUpperCase() })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  PAN Number
                </label>
                <input
                  value={convertForm.panNumber}
                  onChange={(e) =>
                    setConvertForm({ ...convertForm, panNumber: e.target.value.toUpperCase() })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">State *</label>
                <select
                  value={convertForm.state}
                  onChange={(e) => {
                    const st = INDIAN_STATES.find((s) => s.name === e.target.value);
                    setConvertForm({
                      ...convertForm,
                      state: e.target.value,
                      stateCode: st?.code || convertForm.stateCode,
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
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  State Code *
                </label>
                <input
                  required
                  value={convertForm.stateCode}
                  onChange={(e) => setConvertForm({ ...convertForm, stateCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">PIN Code</label>
                <input
                  value={convertForm.pinCode}
                  onChange={(e) => setConvertForm({ ...convertForm, pinCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Customer Type
                </label>
                <select
                  value={convertForm.customerType}
                  onChange={(e) => setConvertForm({ ...convertForm, customerType: e.target.value })}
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
                  value={convertForm.paymentTerms}
                  onChange={(e) => setConvertForm({ ...convertForm, paymentTerms: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Credit Limit (INR)
                </label>
                <input
                  type="number"
                  value={convertForm.creditLimit}
                  onChange={(e) => setConvertForm({ ...convertForm, creditLimit: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConvertLead(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {saving ? "Converting..." : "Confirm Conversion to Shipper"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Lead"
        message={`Are you sure you want to delete ${deleteTarget?.leadCode} (${deleteTarget?.companyName})?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ExcelImportExportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        moduleName="leads"
        title="Leads"
        onImported={fetchLeads}
      />
    </AppShell>
  );
}
