"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import {
  buildWhatsAppHref,
  DEFAULT_PUBLIC_SITE,
  PublicSiteShell,
  type PublicSiteInfo,
} from "@/components/PublicSiteShell";

interface TrackingShipment {
  trackingReference: string;
  tripCode: string;
  lrNumber: string;
  loadReference: string;
  shipperReference: string;
  vehicleNumber: string;
  vehicleType: string;
  material: string;
  weightTons: string;
  packageCount: number | null;
  origin: string;
  destination: string;
  loadingDate: string | null;
  unloadingDate: string | null;
  estimatedDeliveryDate: string | null;
  actualDeliveryDate: string | null;
  status: string;
  rawStatus: string;
  cancelled: boolean;
  podAuthorized: boolean;
  milestones: {
    step: string;
    completed: boolean;
    current: boolean;
  }[];
  podDocuments: {
    id: number;
    fileName: string;
    uploadedAt: string;
    viewUrl: string;
    downloadUrl: string;
  }[];
}

function TrackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") || "";

  const [site, setSite] = useState<PublicSiteInfo>(DEFAULT_PUBLIC_SITE);
  const [queryInput, setQueryInput] = useState(urlQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [shipment, setShipment] = useState<TrackingShipment | null>(null);
  const [previewPodUrl, setPreviewPodUrl] = useState<{ url: string; name: string } | null>(null);

  useEffect(() => {
    fetch("/api/public/site", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.site) setSite({ ...DEFAULT_PUBLIC_SITE, ...d.site });
      })
      .catch(() => {});
  }, []);

  const fetchTracking = useCallback(async (q: string) => {
    const clean = q.trim();
    if (!clean) {
      setShipment(null);
      setError("");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/public/track?q=${encodeURIComponent(clean)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setShipment(null);
        setError(data.error || "No shipment found.");
        return;
      }
      setShipment(data.shipment);
    } catch {
      setError("Network error while tracking shipment.");
      setShipment(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setQueryInput(urlQuery);
    if (urlQuery.trim()) {
      fetchTracking(urlQuery);
    }
  }, [urlQuery, fetchTracking]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const clean = queryInput.trim();
    if (!clean) {
      setError("Please enter an LR Number, Trip ID, or Tracking Reference.");
      return;
    }
    router.replace(`/track?q=${encodeURIComponent(clean)}`);
    fetchTracking(clean);
  }

  const supportPhone =
    site.phone
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)[0] || "9940414444";

  const waSupportHref = buildWhatsAppHref(
    site,
    shipment
      ? `Hello ${site.contactPerson}, I am checking status for Shipment ${
          shipment.lrNumber || shipment.tripCode
        } (${shipment.origin} -> ${shipment.destination}). Please share an update.`
      : `Hello ${site.contactPerson}, I need assistance tracking my shipment with ${site.companyName}.`
  );

  return (
    <PublicSiteShell site={site} activePage="track">
      {/* Tracking Hero Header */}
      <section className="bg-gradient-to-r from-[#18181b] via-[#27272a] to-[#7f1d1d] py-12 text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#fcd34d]/40 bg-black/30 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
            <Truck className="h-3.5 w-3.5" /> Live Road Freight Tracking
          </div>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
            Track Your Shipment
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Enter your LR Number, Trip ID, or Southern Haul Tracking Reference to view live transit
            milestones and authorized Proof of Delivery (POD).
          </p>

          <form
            onSubmit={handleSearch}
            className="mx-auto mt-7 flex max-w-2xl flex-col gap-2.5 rounded-2xl bg-white p-3 shadow-2xl sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Enter LR / Tracking Number (e.g. TRP-0001 or SHL-TRP-0001)"
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-base sm:text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-[#7f1d1d] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] w-full sm:w-auto rounded-xl bg-[#7f1d1d] px-8 py-3 text-sm font-black uppercase tracking-wider text-[#fcd34d] hover:bg-[#641414] disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Tracking..." : "TRACK"}
            </button>
          </form>
        </div>
      </section>

      {/* Results Area */}
      <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-900">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <div className="font-bold">Shipment Not Found</div>
              <p className="mt-1 text-xs text-red-800">{error}</p>
            </div>
          </div>
        )}

        {!shipment && !error && !loading && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
            <Package className="mx-auto h-10 w-10 text-[#7f1d1d]" />
            <h2 className="mt-3 text-lg font-bold text-slate-900">
              Real-Time Customer Tracking Portal
            </h2>
            <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-600">
              Status updates recorded by our operations desk appear here automatically — from booking
              and truck allocation through transit and delivery POD.
            </p>
          </div>
        )}

        {shipment && (
          <div className="space-y-6">
            {/* Summary Header Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Tracking Reference:{" "}
                    <span className="font-mono text-[#7f1d1d]">{shipment.trackingReference}</span>
                  </div>
                  <h2 className="mt-1 text-2xl font-black text-slate-900">
                    {shipment.lrNumber ? `LR #${shipment.lrNumber}` : shipment.tripCode}
                  </h2>
                  <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600">
                    <span>
                      Trip ID: <strong className="font-mono text-slate-900">{shipment.tripCode}</strong>
                    </span>
                    {shipment.loadReference && (
                      <span>
                        Order Ref:{" "}
                        <strong className="font-mono text-slate-900">{shipment.loadReference}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="sm:text-right">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold uppercase tracking-wide ${
                      shipment.cancelled
                        ? "bg-red-100 text-red-800"
                        : shipment.status === "Delivered"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-[#fcd34d] text-[#18181b]"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {shipment.status}
                  </span>
                  {(shipment.actualDeliveryDate || shipment.estimatedDeliveryDate) && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 sm:justify-end">
                      <Calendar className="h-3.5 w-3.5 text-[#7f1d1d]" />
                      {shipment.actualDeliveryDate ? (
                        <span>
                          Delivered on <strong>{shipment.actualDeliveryDate}</strong>
                        </span>
                      ) : (
                        <span>
                          Estimated Delivery: <strong>{shipment.estimatedDeliveryDate}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 6-Stage Shipment Timeline */}
              {!shipment.cancelled && (
                <div className="py-6">
                  <div className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-500">
                    Shipment Status Timeline
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {shipment.milestones.map((m, idx) => (
                      <div
                        key={m.step}
                        className={`relative rounded-xl border p-3 transition-all ${
                          m.current
                            ? "border-[#7f1d1d] bg-[#7f1d1d] text-white shadow-md"
                            : m.completed
                            ? "border-[#eab308] bg-amber-50 text-slate-900"
                            : "border-slate-200 bg-slate-50 text-slate-400"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                              m.current
                                ? "bg-[#fcd34d] text-[#18181b]"
                                : m.completed
                                ? "bg-[#7f1d1d] text-white"
                                : "bg-slate-200 text-slate-500"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          {m.completed && (
                            <CheckCircle2
                              className={`h-4 w-4 ${
                                m.current ? "text-[#fcd34d]" : "text-emerald-700"
                              }`}
                            />
                          )}
                        </div>
                        <div className="mt-2 text-xs font-bold leading-snug">{m.step}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Origin -> Destination & Consignment Metadata */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                  <div className="font-bold uppercase tracking-wider text-[#7f1d1d]">
                    Loading &amp; Unloading Route
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                        Origin (Loading)
                      </div>
                      <div className="text-sm font-bold text-slate-900">{shipment.origin}</div>
                      {shipment.loadingDate && (
                        <div className="text-slate-600">Loading Date: {shipment.loadingDate}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 pt-1 border-t border-slate-200">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#7f1d1d]" />
                    <div>
                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                        Destination (Unloading)
                      </div>
                      <div className="text-sm font-bold text-slate-900">{shipment.destination}</div>
                      {shipment.unloadingDate && (
                        <div className="text-slate-600">
                          Unloading Date: {shipment.unloadingDate}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                  <div className="font-bold uppercase tracking-wider text-[#7f1d1d]">
                    Consignment Details
                  </div>
                  <div className="flex justify-between gap-3 py-1.5 border-b border-slate-200">
                    <span className="text-slate-500 shrink-0">Shipper Reference</span>
                    <span className="font-semibold text-slate-900 text-right break-words min-w-0">
                      {shipment.shipperReference}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 py-1.5 border-b border-slate-200">
                    <span className="text-slate-500 shrink-0">Vehicle Number</span>
                    <span className="font-mono font-bold text-slate-900 text-right break-words min-w-0">
                      {shipment.vehicleNumber}
                      {shipment.vehicleType ? ` (${shipment.vehicleType})` : ""}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 py-1.5 border-b border-slate-200">
                    <span className="text-slate-500 shrink-0">Material</span>
                    <span className="font-semibold text-slate-900 text-right break-words min-w-0">
                      {shipment.material}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 py-1.5">
                    <span className="text-slate-500 shrink-0">Quantity / Weight</span>
                    <span className="font-semibold text-slate-900 text-right">
                      {shipment.weightTons} Ton
                      {shipment.packageCount ? ` • ${shipment.packageCount} Pkgs` : ""}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Proof of Delivery (POD) Section */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-5 w-5 text-[#7f1d1d]" />
                  <h3 className="text-base font-bold text-slate-900">
                    Proof of Delivery (POD)
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" /> Customer-Authorized Access
                </span>
              </div>

              {!shipment.podAuthorized ? (
                <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  Online POD access is currently restricted for this shipment. Contact{" "}
                  <strong>{site.contactPerson}</strong> ({supportPhone}) for delivery confirmation.
                </p>
              ) : shipment.podDocuments.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
                  POD has not been uploaded yet. Once delivery is completed and POD is uploaded by
                  our operations team, you can view and download it right here.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
                  {shipment.podDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-900">{doc.fileName}</div>
                        <div className="text-xs text-slate-500">
                          Verified POD • Uploaded{" "}
                          {new Date(doc.uploadedAt).toLocaleDateString("en-IN")}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPodUrl({ url: doc.viewUrl, name: doc.fileName })
                          }
                          className="inline-flex min-h-[40px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" /> View POD
                        </button>
                        <a
                          href={doc.downloadUrl}
                          className="inline-flex min-h-[40px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg bg-[#7f1d1d] px-3.5 py-2 text-xs font-bold text-[#fcd34d] hover:bg-[#641414]"
                        >
                          <Download className="h-3.5 w-3.5" /> Download POD
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Direct Customer Support Bar */}
            <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#fcd34d] bg-amber-50/70 p-5 sm:flex-row sm:items-center">
              <div className="text-xs text-slate-800">
                <div className="text-sm font-bold text-slate-900">
                  Need Assistance With This Shipment?
                </div>
                <div className="mt-0.5">
                  Contact <strong>{site.contactPerson}</strong> ({site.contactDesignation}) for
                  live dispatch or delivery updates.
                </div>
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <a
                  href={`tel:${supportPhone.replace(/\s+/g, "")}`}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <Phone className="h-3.5 w-3.5 text-[#7f1d1d]" /> Call {supportPhone}
                </a>
                <a
                  href={waSupportHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Support
                </a>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* POD Preview Modal */}
      {previewPodUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div className="truncate text-sm font-bold text-slate-900">
                POD — {previewPodUrl.name}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewPodUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#7f1d1d] hover:bg-slate-50"
                >
                  Open
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPodUrl(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="p-3 sm:p-4 max-h-[82dvh] overflow-auto flex justify-center bg-slate-100">
              {/\.(jpg|jpeg|png|webp)$/i.test(previewPodUrl.name) ? (
                <img
                  src={previewPodUrl.url}
                  alt={previewPodUrl.name}
                  className="max-h-[72dvh] rounded object-contain"
                />
              ) : (
                <iframe
                  src={previewPodUrl.url}
                  title={previewPodUrl.name}
                  className="h-[72dvh] w-full rounded border border-slate-300 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </PublicSiteShell>
  );
}

export default function TrackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-sm text-slate-500">
          Loading Shipment Tracker...
        </div>
      }
    >
      <TrackContent />
    </Suspense>
  );
}
