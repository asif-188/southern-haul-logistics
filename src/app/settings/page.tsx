"use client";

import React, { useEffect, useState } from "react";
import { Database, Download, ExternalLink, Globe, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { PageHeader } from "@/components/ui";
import { INDIAN_STATES } from "@/lib/constants";

export default function SettingsPage() {
  const { user, notify } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [systemInfo, setSystemInfo] = useState<{ dbMode: string; storageProvider: string } | null>(
    null
  );

  const [form, setForm] = useState({
    companyName: "",
    legalName: "",
    tagline: "",
    address: "",
    landmark: "",
    city: "",
    state: "Maharashtra",
    stateCode: "27",
    pinCode: "",
    gstNumber: "",
    panNumber: "",
    phone: "",
    email: "",
    bankName: "",
    bankAccountNumber: "",
    ifscCode: "",
    bankBranch: "",
    invoicePrefix: "INV-",
    invoiceNextNumber: "1",
    billPrefix: "BILL-",
    billNextNumber: "1",
    defaultGstRate: "12",
    defaultTdsRateIndividual: "1",
    defaultTdsRateCompany: "2",
    defaultPaymentTermsDays: "30",
    contactPerson: "Bharathi",
    contactDesignation: "Operation Manager",
    whatsappNumber: "919940414444",
    googleMapsUrl: "",
    websiteHeroHeadline: "We Level Up Your Delivery.",
    websiteHeroSubheadline: "",
    websiteAboutText: "",
    websiteWhyChooseText: "",
  });

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/settings");
        if (res.ok) {
          const data = await res.json();
          if (data.settings) {
            setForm({
              companyName: data.settings.companyName || "",
              legalName: data.settings.legalName || "",
              tagline: data.settings.tagline || "We Level Up Your Delivery",
              address: data.settings.address || "",
              landmark: data.settings.landmark || "",
              city: data.settings.city || "",
              state: data.settings.state || "Maharashtra",
              stateCode: data.settings.stateCode || "27",
              pinCode: data.settings.pinCode || "",
              gstNumber: data.settings.gstNumber || "",
              panNumber: data.settings.panNumber || "",
              phone: data.settings.phone || "",
              email: data.settings.email || "",
              bankName: data.settings.bankName || "",
              bankAccountNumber: data.settings.bankAccountNumber || "",
              ifscCode: data.settings.ifscCode || "",
              bankBranch: data.settings.bankBranch || "",
              invoicePrefix: data.settings.invoicePrefix || "INV-",
              invoiceNextNumber: String(data.settings.invoiceNextNumber || 1),
              billPrefix: data.settings.billPrefix || "BILL-",
              billNextNumber: String(data.settings.billNextNumber || 1),
              defaultGstRate: String(data.settings.defaultGstRate || "12"),
              defaultTdsRateIndividual: String(data.settings.defaultTdsRateIndividual || "1"),
              defaultTdsRateCompany: String(data.settings.defaultTdsRateCompany || "2"),
              defaultPaymentTermsDays: String(data.settings.defaultPaymentTermsDays || 30),
              contactPerson: data.settings.contactPerson || "Bharathi",
              contactDesignation: data.settings.contactDesignation || "Operation Manager",
              whatsappNumber: data.settings.whatsappNumber || "919940414444",
              googleMapsUrl: data.settings.googleMapsUrl || "",
              websiteHeroHeadline: data.settings.websiteHeroHeadline || "We Level Up Your Delivery.",
              websiteHeroSubheadline: data.settings.websiteHeroSubheadline || "",
              websiteAboutText: data.settings.websiteAboutText || "",
              websiteWhyChooseText: data.settings.websiteWhyChooseText || "",
            });
          }
          setSystemInfo(data.systemInfo || null);
        }
      } finally {
        setLoading(false);
      }
    }
    if (user?.role === "ADMIN") load();
  }, [user]);

  if (user && user.role !== "ADMIN") {
    return (
      <AppShell>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Administrator access required. Creators cannot access Company Settings.
        </div>
      </AppShell>
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          invoiceNextNumber: Number(form.invoiceNextNumber),
          billNextNumber: Number(form.billNextNumber),
          defaultGstRate: Number(form.defaultGstRate),
          defaultTdsRateIndividual: Number(form.defaultTdsRateIndividual),
          defaultTdsRateCompany: Number(form.defaultTdsRateCompany),
          defaultPaymentTermsDays: Number(form.defaultPaymentTermsDays),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update settings");
      notify("Company settings & tax rules saved.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Company Settings & Configuration"
        subtitle="Configure company GSTIN, bank details, invoice/bill numbering, GST/TDS defaults & backups"
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href="/website"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#fed7aa] bg-[#fff7ed] px-3.5 py-2 text-xs font-semibold text-[#c2410c] hover:bg-[#ffedd5]"
            >
              <Globe className="h-4 w-4" /> Open Public Website <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="/api/settings/backup"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-[#fcfaf2]"
            >
              <Download className="h-4 w-4 text-[#c2410c]" /> Download Database Backup
            </a>
          </div>
        }
      />

      {systemInfo && (
        <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <Database className="h-4 w-4 text-emerald-600" />
            <span>
              Database Engine: <strong className="font-mono">{systemInfo.dbMode}</strong>
            </span>
          </div>
          <div>
            Cloud Storage Provider:{" "}
            <strong className="font-mono">{systemInfo.storageProvider}</strong>
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading settings...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-bold text-slate-900">
              Company & GST Registration Details
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Company Trade Name *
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
                  Legal Name *
                </label>
                <input
                  required
                  value={form.legalName}
                  onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  GSTIN (Optional)
                </label>
                <input
                  value={form.gstNumber}
                  onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  PAN (Optional)
                </label>
                <input
                  value={form.panNumber}
                  onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Phone *</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Email *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Tagline
                </label>
                <input
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  placeholder="We Level Up Your Delivery"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Address *</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Landmark
                </label>
                <input
                  value={form.landmark}
                  onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                  placeholder="Opposite To Aachi Masala Company"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">City *</label>
                <input
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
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
                    State Code
                  </label>
                  <input
                    required
                    value={form.stateCode}
                    onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    PIN Code
                  </label>
                  <input
                    required
                    value={form.pinCode}
                    onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-bold text-slate-900">
              Numbering, GST & TDS Configuration
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Invoice Prefix
                </label>
                <input
                  required
                  value={form.invoicePrefix}
                  onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Next Invoice #
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.invoiceNextNumber}
                  onChange={(e) => setForm({ ...form, invoiceNextNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Bill Prefix
                </label>
                <input
                  required
                  value={form.billPrefix}
                  onChange={(e) => setForm({ ...form, billPrefix: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Next Bill #
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.billNextNumber}
                  onChange={(e) => setForm({ ...form, billNextNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Default GST Rate (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.defaultGstRate}
                  onChange={(e) => setForm({ ...form, defaultGstRate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  TDS Rate — Individual/HUF (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.defaultTdsRateIndividual}
                  onChange={(e) => setForm({ ...form, defaultTdsRateIndividual: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  TDS Rate — Company/Firm (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.defaultTdsRateCompany}
                  onChange={(e) => setForm({ ...form, defaultTdsRateCompany: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Default Credit Days
                </label>
                <input
                  type="number"
                  value={form.defaultPaymentTermsDays}
                  onChange={(e) => setForm({ ...form, defaultPaymentTermsDays: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-sm font-bold text-slate-900">Company Bank Details</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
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
                  Account Number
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
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Branch</label>
                <input
                  value={form.bankBranch}
                  onChange={(e) => setForm({ ...form, bankBranch: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#fed7aa] bg-[#fcfaf2] p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Globe className="h-4 w-4 text-[#c2410c]" /> Public Customer Website &amp; Contact CMS
                </h2>
                <p className="text-xs text-slate-500">
                  Changes saved here automatically update the public customer website (`/website`) and shipment tracking page (`/track`).
                </p>
              </div>
              <a
                href="/website"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#c2410c] hover:underline"
              >
                Preview Customer Site <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Contact Person
                </label>
                <input
                  value={form.contactPerson}
                  onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Contact Designation
                </label>
                <input
                  value={form.contactDesignation}
                  onChange={(e) => setForm({ ...form, contactDesignation: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  WhatsApp Enquiry Number (with 91)
                </label>
                <input
                  value={form.whatsappNumber}
                  onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                  placeholder="919940414444"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Google Maps Location URL
                </label>
                <input
                  value={form.googleMapsUrl}
                  onChange={(e) => setForm({ ...form, googleMapsUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Website Hero Headline
                </label>
                <input
                  value={form.websiteHeroHeadline}
                  onChange={(e) => setForm({ ...form, websiteHeroHeadline: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Website Hero Subheadline
                </label>
                <textarea
                  rows={2}
                  value={form.websiteHeroSubheadline}
                  onChange={(e) => setForm({ ...form, websiteHeroSubheadline: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  About Us Description
                </label>
                <textarea
                  rows={3}
                  value={form.websiteAboutText}
                  onChange={(e) => setForm({ ...form, websiteAboutText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Why Choose Us Highlights (one per line)
                </label>
                <textarea
                  rows={3}
                  value={form.websiteWhyChooseText}
                  onChange={(e) => setForm({ ...form, websiteWhyChooseText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#c2410c] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9a3412] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Company Settings"}
            </button>
          </div>
        </form>
      )}
    </AppShell>
  );
}
