"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Copy,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { ConfirmDialog, Modal, PageHeader, StatusBadge } from "@/components/ui";
import { KeyboardTable } from "@/components/KeyboardTable";
import { DEFAULT_CREATOR_PERMISSIONS, type CreatorPermissions } from "@/lib/constants";
import {
  buildCreatorCredentialMessage,
  generateReadablePassword,
  suggestUsername,
} from "@/lib/credentials";

interface UserRow {
  id: number;
  name: string;
  username: string;
  email: string;
  phone: string;
  loginPassword: string;
  role: "ADMIN" | "CREATOR";
  isActive: boolean;
  permissions: CreatorPermissions;
  createdAt: string;
}

const PERMISSION_LABELS: { key: keyof CreatorPermissions; label: string }[] = [
  { key: "canManageLeads", label: "Manage Leads" },
  { key: "canManageShippers", label: "Manage Shippers" },
  { key: "canManageTruckers", label: "Manage Truckers (Fleet / Drivers / Owners)" },
  { key: "canManageBrokers", label: "Manage Brokers" },
  { key: "canManageLoads", label: "Create & Edit Loads" },
  { key: "canManageTrips", label: "Manage Trips & GST Tracker" },
  { key: "canUploadDocuments", label: "Upload & Replace Documents" },
  { key: "canCreateInvoices", label: "Create & Cancel Invoices" },
  { key: "canCreateBills", label: "Create & Cancel Bills" },
  { key: "canRecordPayments", label: "Record Invoice & Bill Payments" },
  { key: "canDeleteRecords", label: "Delete Records" },
  { key: "canImportData", label: "Import Excel Data" },
  { key: "canExportData", label: "Export Excel / PDF" },
  { key: "canViewReports", label: "View Reports" },
];

export default function UsersPage() {
  const { user, notify } = useApp();
  const [usersList, setUsersList] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState("FreightFlow TMS");

  // Track which row passwords are visible via the Eye icon toggle
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [usernameEditedManually, setUsernameEditedManually] = useState(false);
  const [showFormPassword, setShowFormPassword] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    isActive: true,
    permissions: { ...DEFAULT_CREATOR_PERMISSIONS },
  });

  const [credModal, setCredModal] = useState<{
    user: UserRow;
    phone: string;
    email: string;
    showPassword: boolean;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, sRes] = await Promise.all([fetch("/api/users"), fetch("/api/settings")]);
      if (uRes.ok) {
        const d = await uRes.json();
        setUsersList(d.users || []);
      }
      if (sRes.ok) {
        const s = await sRes.json();
        if (s.settings?.companyName) setCompanyName(String(s.settings.companyName));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "ADMIN") {
      loadUsers();
    }
  }, [user, loadUsers]);

  if (user && user.role !== "ADMIN") {
    return (
      <AppShell>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Administrator access required. Creators cannot access User Management.
        </div>
      </AppShell>
    );
  }

  function openNew() {
    setEditing(null);
    setUsernameEditedManually(false);
    setShowFormPassword(true);
    setForm({
      name: "",
      username: "",
      email: "",
      phone: "",
      password: generateReadablePassword(10),
      isActive: true,
      permissions: { ...DEFAULT_CREATOR_PERMISSIONS },
    });
    setFormOpen(true);
  }

  function openEdit(u: UserRow) {
    setEditing(u);
    setUsernameEditedManually(Boolean(u.username));
    setShowFormPassword(false);
    setForm({
      name: u.name,
      username: u.username || suggestUsername(u.name, u.email),
      email: u.email,
      phone: u.phone || "",
      password: "",
      isActive: u.isActive,
      permissions: { ...DEFAULT_CREATOR_PERMISSIONS, ...(u.permissions || {}) },
    });
    setFormOpen(true);
  }

  function toggleRowPassword(id: number) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function openCredentialModal(u: UserRow) {
    setCredModal({
      user: u,
      phone: u.phone || "",
      email: u.email || "",
      showPassword: false,
    });
  }

  function getLoginUrl(): string {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/login`;
    }
    return "http://localhost:3000/login";
  }

  function buildCredentialText(u: UserRow): string {
    return buildCreatorCredentialMessage({
      companyName,
      name: u.name,
      username: u.username || u.email,
      email: u.email,
      password: u.loginPassword,
      loginUrl: getLoginUrl(),
    });
  }

  async function copyCredentials(text: string, label = "Credentials copied to clipboard.") {
    try {
      await navigator.clipboard.writeText(text);
      notify(label);
    } catch {
      notify("Unable to copy automatically. Please copy manually.", "error");
    }
  }

  function sendWhatsAppCredentials(u: UserRow, phoneOverride?: string) {
    const rawPhone = (phoneOverride ?? u.phone ?? "").replace(/\D/g, "");
    const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const message = buildCredentialText(u);
    const waUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    notify(
      phone
        ? `Opened WhatsApp with login credentials for ${u.name}.`
        : "Opened WhatsApp — select the contact to send credentials."
    );
  }

  function sendEmailCredentials(u: UserRow, emailOverride?: string, useGmail = false) {
    const recipient = (emailOverride ?? u.email ?? "").trim();
    const subject = `${companyName} — Your Creator Login Credentials`;
    const body = buildCredentialText(u);
    if (useGmail) {
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        recipient
      )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.open(gmailUrl, "_blank", "noopener,noreferrer");
      notify(`Opened Gmail compose with credentials for ${recipient}.`);
      return;
    }
    const mailtoUrl = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoUrl;
    notify(`Opened email draft to ${recipient} with login credentials.`);
  }

  async function handleGeneratePasswordForUser(u: UserRow) {
    setSaving(true);
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          regeneratePassword: true,
          username: u.username || suggestUsername(u.name, u.email),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate password");
      notify(`Generated new login password for ${u.name}.`);
      await loadUsers();
      openCredentialModal(data.user);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to generate password", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/users/${editing.id}` : "/api/users";
      const method = editing ? "PATCH" : "POST";
      const payload: Record<string, unknown> = {
        name: form.name,
        username: form.username,
        email: form.email,
        phone: form.phone,
        isActive: form.isActive,
        permissions: form.permissions,
      };
      if (form.password) payload.password = form.password;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");

      const savedUser: UserRow = data.user;
      notify(editing ? "User updated." : "Creator account created with login credentials!");
      setFormOpen(false);
      await loadUsers();

      // After creating a new Creator (or resetting password), show credentials ready for WhatsApp & Email
      if (!editing || form.password) {
        openCredentialModal(savedUser);
      }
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
      const res = await fetch(`/api/users/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Creator deleted.");
      setDeleteTarget(null);
      loadUsers();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="User Management & Permissions"
        subtitle="Single Admin control panel: create Creator accounts, auto-generate login credentials & send via WhatsApp or Email"
        actions={
          <button
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
          >
            <Plus className="h-4 w-4" /> Add Creator User
          </button>
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#fed7aa] bg-[#fff7ed] p-3 text-xs text-[#78350f]">
        <Shield className="h-4 w-4 shrink-0" />
        <span>
          <strong>Security Policy:</strong> Only one Administrator account exists in the system. All
          additional accounts are created as <strong>Creator</strong> roles with auto-generated login
          credentials and customizable granular permissions.
        </span>
      </div>

      <KeyboardTable
        columns={[
          {
            key: "name",
            label: "Name",
            minWidth: "155px",
            render: (u) => <span className="font-semibold text-slate-900">{u.name}</span>,
          },
          {
            key: "username",
            label: "Username",
            minWidth: "145px",
            render: (u) =>
              u.username ? (
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                  {u.username}
                </span>
              ) : (
                <span className="text-xs text-slate-400">Use Email</span>
              ),
          },
          {
            key: "email",
            label: "Email & Phone",
            minWidth: "225px",
            render: (u) => (
              <div className="text-xs">
                <div className="text-slate-700">{u.email}</div>
                <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-slate-500">
                  <Phone className="h-3 w-3" />
                  {u.phone || "No phone"}
                </div>
              </div>
            ),
          },
          {
            key: "password",
            label: "Login Password",
            minWidth: "195px",
            render: (u) => {
              if (u.role === "ADMIN") {
                return <span className="text-xs text-slate-400">Protected (Admin)</span>;
              }
              if (!u.loginPassword) {
                return (
                  <button
                    type="button"
                    onClick={() => handleGeneratePasswordForUser(u)}
                    className="inline-flex items-center gap-1 rounded border border-[#fed7aa] bg-[#fff7ed] px-2 py-0.5 text-[11px] font-semibold text-[#c2410c] hover:bg-[#ffedd5]"
                    title="Generate new login password for this Creator"
                  >
                    <KeyRound className="h-3 w-3" /> Generate Password
                  </button>
                );
              }
              const visible = Boolean(revealedIds[u.id]);
              return (
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-800">
                    {visible ? u.loginPassword : "••••••••"}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleRowPassword(u.id)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    title={visible ? "Hide Password" : "Show Password"}
                  >
                    {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyCredentials(u.loginPassword, `Copied password for ${u.name}.`)
                    }
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    title="Copy Password"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            },
          },
          {
            key: "role",
            label: "Role",
            minWidth: "105px",
            render: (u) => (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  u.role === "ADMIN"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-[#ffedd5] text-[#9a3412]"
                }`}
              >
                {u.role}
              </span>
            ),
          },
          {
            key: "status",
            label: "Status",
            minWidth: "105px",
            render: (u) => <StatusBadge status={u.isActive ? "Available" : "Inactive"} />,
          },
          {
            key: "permissions",
            label: "Key Permissions",
            minWidth: "180px",
            render: (u) => {
              const enabledCount = Object.values(u.permissions || {}).filter(Boolean).length;
              return (
                <span className="text-xs text-slate-600">
                  {u.role === "ADMIN"
                    ? "Full System Access"
                    : `${enabledCount} / ${PERMISSION_LABELS.length} permissions enabled`}
                </span>
              );
            },
          },
          {
            key: "actions",
            label: "Actions",
            align: "right",
            minWidth: "185px",
            isAction: true,
            render: (u) => (
              <div className="flex justify-end gap-1.5">
                {u.role !== "ADMIN" && (
                  <>
                    <button
                      onClick={() => openCredentialModal(u)}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-[#dcfce7] px-2 py-1 text-[11px] font-semibold text-[#166534] hover:bg-emerald-200"
                      title="Send Credentials via WhatsApp / Email"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> Share
                    </button>
                    <button
                      onClick={() => sendEmailCredentials(u)}
                      className="rounded-md border border-[#eae4d3] bg-[#fcfaf2] p-1.5 text-[#78350f] hover:bg-[#fef3c7]"
                      title="Send Credentials via Email"
                    >
                      <Mail className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => openEdit(u)}
                  className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                  title="Edit User / Permissions"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                {u.role !== "ADMIN" && (
                  <button
                    onClick={() => setDeleteTarget(u)}
                    className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete Creator"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ),
          },
        ]}
        rows={usersList}
        rowKey={(u) => u.id}
        loading={loading}
        emptyMessage="No users found."
        renderMobileCard={(u) => {
          const visible = Boolean(revealedIds[u.id]);
          const enabledCount = Object.values(u.permissions || {}).filter(Boolean).length;
          return (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900">{u.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        u.role === "ADMIN"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-[#ffedd5] text-[#9a3412]"
                      }`}
                    >
                      {u.role}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 break-all">{u.email}</div>
                  {u.username && (
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500">
                      User: {u.username} {u.phone ? `• ${u.phone}` : ""}
                    </div>
                  )}
                </div>
                <StatusBadge status={u.isActive ? "Available" : "Inactive"} />
              </div>

              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Access:</span>
                  <span className="font-medium text-slate-700">
                    {u.role === "ADMIN"
                      ? "Full System Access"
                      : `${enabledCount}/${PERMISSION_LABELS.length} permissions`}
                  </span>
                </div>
                {u.role !== "ADMIN" && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Password:</span>
                    {u.loginPassword ? (
                      <div className="flex items-center gap-1">
                        <span className="rounded bg-white px-2 py-0.5 font-mono text-xs border border-slate-200">
                          {visible ? u.loginPassword : "••••••••"}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleRowPassword(u.id)}
                          className="rounded p-1.5 text-slate-600 hover:bg-white"
                          title={visible ? "Hide Password" : "Show Password"}
                        >
                          {visible ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleGeneratePasswordForUser(u)}
                        className="inline-flex items-center gap-1 rounded border border-[#fed7aa] bg-[#fff7ed] px-2 py-1 text-[11px] font-semibold text-[#c2410c]"
                      >
                        <KeyRound className="h-3 w-3" /> Generate Password
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {u.role !== "ADMIN" && (
                  <>
                    <button
                      type="button"
                      onClick={() => openCredentialModal(u)}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-[#dcfce7] px-2.5 py-1.5 text-xs font-semibold text-[#166534]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> Share Credentials
                    </button>
                    <button
                      type="button"
                      onClick={() => sendEmailCredentials(u)}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-[#eae4d3] bg-[#fcfaf2] px-2.5 py-1.5 text-xs font-semibold text-[#78350f]"
                    >
                      <Mail className="h-3.5 w-3.5" /> Email
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(u)}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
                {u.role !== "ADMIN" && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(u)}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-red-200 text-red-600"
                    aria-label="Delete creator"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        }}
      />

      {/* Add / Edit Creator Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit User — ${editing.name}` : "Create New Creator Account"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Full Name *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    name: nextName,
                    username:
                      !editing && !usernameEditedManually
                        ? suggestUsername(nextName, prev.email)
                        : prev.username,
                  }));
                }}
                placeholder="e.g. Mohd Asif"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => {
                  const nextEmail = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    email: nextEmail,
                    username:
                      !editing && !usernameEditedManually
                        ? suggestUsername(prev.name, nextEmail)
                        : prev.username,
                  }));
                }}
                placeholder="creator@company.in"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Phone Number (WhatsApp)
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600">
                  Login Username (Auto-generated)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setUsernameEditedManually(false);
                    setForm((prev) => ({
                      ...prev,
                      username: suggestUsername(prev.name, prev.email),
                    }));
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c2410c] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Auto
                </button>
              </div>
              <input
                value={form.username}
                onChange={(e) => {
                  setUsernameEditedManually(true);
                  setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, "") });
                }}
                placeholder="Auto-generated from name/email"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600">
                  {editing ? "New Password (leave blank to keep)" : "Login Password (Auto-generated) *"}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowFormPassword(true);
                    setForm((prev) => ({
                      ...prev,
                      password: generateReadablePassword(10),
                    }));
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c2410c] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" /> Generate
                </button>
              </div>
              <div className="relative">
                <input
                  type={showFormPassword ? "text" : "password"}
                  required={!editing}
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={editing ? "Leave blank or click Generate" : "Auto-generated"}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-3 pr-9 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowFormPassword((s) => !s)}
                  className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-800"
                  title={showFormPassword ? "Hide Password" : "Show Password"}
                >
                  {showFormPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {editing?.role !== "ADMIN" && (
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  Account Active
                </label>
              </div>
            )}
          </div>

          {!editing && (
            <div className="rounded-lg border border-[#eae4d3] bg-[#fcfaf2] px-3 py-2 text-xs text-[#451a03]">
              After saving, a credentials popup opens so you can send Username &amp; Password directly
              to the Creator via <strong>WhatsApp</strong> and <strong>Email</strong>.
            </div>
          )}

          {editing?.role !== "ADMIN" && (
            <div className="rounded-lg border border-slate-200 bg-[#fcfaf2] p-3">
              <div className="mb-2 text-xs font-bold uppercase text-slate-600">
                Creator Permissions Matrix
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                {PERMISSION_LABELS.map((p) => (
                  <label key={p.key} className="flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(form.permissions[p.key])}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          permissions: { ...form.permissions, [p.key]: e.target.checked },
                        })
                      }
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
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
              {saving ? "Saving..." : editing ? "Update User" : "Create Creator"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Creator Credentials Dispatch Modal (WhatsApp & Email) */}
      <Modal
        open={Boolean(credModal)}
        onClose={() => setCredModal(null)}
        title={`Creator Login Credentials — ${credModal?.user.name || ""}`}
        maxWidth="max-w-lg"
      >
        {credModal && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-[#eae4d3] bg-[#fcfaf2] p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-slate-600">Login Portal:</span>
                <span className="font-mono font-semibold text-slate-900 break-all">
                  {getLoginUrl()}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-slate-600">Username:</span>
                <span className="font-mono font-bold text-[#c2410c]">
                  {credModal.user.username || credModal.user.email}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-slate-600">Email:</span>
                <span className="font-mono text-slate-800 break-all">{credModal.user.email}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-slate-600">Password:</span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-slate-900 border border-slate-200">
                    {credModal.user.loginPassword
                      ? credModal.showPassword
                        ? credModal.user.loginPassword
                        : "••••••••••"
                      : "Not stored — regenerate below"}
                  </span>
                  {credModal.user.loginPassword && (
                    <button
                      type="button"
                      onClick={() =>
                        setCredModal({ ...credModal, showPassword: !credModal.showPassword })
                      }
                      className="rounded p-1 text-slate-600 hover:bg-white"
                      title={credModal.showPassword ? "Hide Password" : "Show Password"}
                    >
                      {credModal.showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {!credModal.user.loginPassword && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleGeneratePasswordForUser(credModal.user)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c2410c] bg-[#fff7ed] px-3 py-2 text-xs font-semibold text-[#c2410c] hover:bg-[#ffedd5]"
              >
                <KeyRound className="h-4 w-4" /> Generate New Password Now
              </button>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  WhatsApp Phone Number
                </label>
                <input
                  type="tel"
                  value={credModal.phone}
                  onChange={(e) => setCredModal({ ...credModal, phone: e.target.value })}
                  placeholder="e.g. 9876543210"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Recipient Email</label>
                <input
                  type="email"
                  value={credModal.email}
                  onChange={(e) => setCredModal({ ...credModal, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => copyCredentials(buildCredentialText(credModal.user))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" /> Copy All
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => sendEmailCredentials(credModal.user, credModal.email, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
                >
                  <Mail className="h-3.5 w-3.5" /> Open in Gmail
                </button>
                <button
                  type="button"
                  onClick={() => sendEmailCredentials(credModal.user, credModal.email, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-3 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
                >
                  <Mail className="h-3.5 w-3.5" /> Send via Email
                </button>
                <button
                  type="button"
                  onClick={() => sendWhatsAppCredentials(credModal.user, credModal.phone)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#166534] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Send via WhatsApp
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Creator"
        message={`Delete Creator account ${deleteTarget?.name} (${deleteTarget?.email})?`}
        confirmLabel="Delete"
        danger
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
