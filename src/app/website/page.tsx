"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  Factory,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  PlayCircle,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import {
  buildWhatsAppHref,
  DEFAULT_PUBLIC_SITE,
  PublicSiteShell,
  type PublicSiteInfo,
} from "@/components/PublicSiteShell";

const SERVICES = [
  {
    title: "Full Truck Load (FTL)",
    description:
      "Dedicated point-to-point trucks tailored for high-volume industrial dispatches and factory cargo across India.",
    icon: Truck,
  },
  {
    title: "Part Load (PTL)",
    description:
      "Cost-effective shared cargo movement with reliable transit schedules and end-to-end consignment tracking.",
    icon: Package,
  },
  {
    title: "Industrial Transportation",
    description:
      "Heavy machinery, raw materials, steel, polymers, and plant logistics engineered for SIPCOT and industrial hubs.",
    icon: Factory,
  },
  {
    title: "Commercial Goods Transportation",
    description:
      "Safe, timely distribution for FMCG, packaged goods, retail stock, and regional wholesale shipments.",
    icon: Building2,
  },
  {
    title: "Dedicated Fleet Transportation",
    description:
      "Contracted vehicles allocated exclusively to your business lanes with priority availability and SLA adherence.",
    icon: ShieldCheck,
  },
];

const NETWORK_CORRIDORS = [
  { city: "Chennai & Gummidipoondi Hub", detail: "North SIPCOT Industrial Park & Ennore/Chennai Port" },
  { city: "Sriperumbudur & Oragadam", detail: "Automotive, Manufacturing & Export Corridors" },
  { city: "Bengaluru & Hosur", detail: "Daily FTL & Express Industrial Trunk Routes" },
  { city: "Coimbatore & Tiruppur", detail: "Engineering, Foundry & Textile Cargo Network" },
  { city: "Hyderabad & Vijayawada", detail: "Telangana & Andhra Pradesh Highway Lanes" },
  { city: "Mumbai, Pune & Pan-India", detail: "Long-Haul Container & Open-Body Interstate Routes" },
];

export default function CorporateWebsitePage() {
  const router = useRouter();
  const { replayIntro } = useApp();
  const [site, setSite] = useState<PublicSiteInfo>(DEFAULT_PUBLIC_SITE);
  const [trackingQuery, setTrackingQuery] = useState("");

  useEffect(() => {
    fetch("/api/public/site", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.site) setSite({ ...DEFAULT_PUBLIC_SITE, ...d.site });
      })
      .catch(() => {
        // Keep defaults
      });
  }, []);

  function handleTrackSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = trackingQuery.trim();
    if (!q) {
      router.push("/track");
      return;
    }
    router.push(`/track?q=${encodeURIComponent(q)}`);
  }

  const whyPoints = site.websiteWhyChooseText
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const waHref = buildWhatsAppHref(site);
  const phones = site.phone
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <PublicSiteShell site={site} activePage="home">
      {/* HERO SECTION WITH LARGE INDIAN TRUCK PHOTO & SHIPMENT TRACKING */}
      <section className="relative overflow-hidden bg-[#18181b] text-white">
        <img
          src="/images/hero-truck.jpg"
          alt="Southern Haul Logistics Highway Container Truck"
          loading="eager"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[65%_center] sm:object-center opacity-50 sm:opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#18181b]/90 via-[#18181b]/80 to-[#7f1d1d]/55 sm:bg-gradient-to-r sm:from-[#18181b]/95 sm:via-[#18181b]/80 sm:to-[#7f1d1d]/45" />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20 lg:py-28">
          <div className="max-w-3xl space-y-5 sm:space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#fcd34d]/40 bg-[#7f1d1d]/75 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
              <Truck className="h-3.5 w-3.5 shrink-0" /> {site.companyName}
            </div>

            <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.12]">
              {site.websiteHeroHeadline.includes("Delivery") ? (
                <>
                  We Level Up{" "}
                  <span className="text-[#fcd34d]">Your Delivery.</span>
                </>
              ) : (
                site.websiteHeroHeadline
              )}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-lg">
              {site.websiteHeroSubheadline}
            </p>

            {/* FedEx-Inspired Shipment Tracking Search Box */}
            <div className="rounded-2xl border border-white/15 bg-white/95 p-4 text-slate-900 shadow-2xl backdrop-blur-xs sm:p-5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1 text-xs font-bold uppercase tracking-wider text-[#7f1d1d]">
                <span>Track Your Shipment</span>
                <span className="text-slate-500 font-semibold normal-case text-[11px] sm:text-xs">
                  Enter LR Number, Trip ID, or Tracking Ref
                </span>
              </div>
              <form onSubmit={handleTrackSubmit} className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                  <input
                    type="text"
                    value={trackingQuery}
                    onChange={(e) => setTrackingQuery(e.target.value)}
                    placeholder="LR / Tracking Number (e.g. TRP-0001)"
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white py-3 pl-11 pr-4 text-base sm:text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-[#7f1d1d] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#7f1d1d] px-7 py-3 text-sm font-black uppercase tracking-wider text-[#fcd34d] shadow-md hover:bg-[#641414] transition-colors cursor-pointer"
                >
                  TRACK <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 pt-1 text-xs font-semibold text-slate-200">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#eab308] px-4 py-2.5 font-bold text-[#18181b] hover:bg-[#fcd34d] transition-colors"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp Enquiry
              </a>
              <button
                type="button"
                onClick={replayIntro}
                className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 font-bold text-white hover:bg-white/20 transition-colors cursor-pointer"
              >
                <PlayCircle className="h-4 w-4 text-[#fcd34d]" /> Watch Fleet Intro
              </button>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#fcd34d]" /> Live ERP Trip Sync
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#fcd34d]" /> Digital POD Ready
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* OUR SERVICES */}
      <section id="services" className="bg-slate-50 py-16 sm:py-20 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-[#7f1d1d]">
              Our Services
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Comprehensive Road Freight &amp; Logistics Solutions
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Engineered for manufacturing plants, exporters, wholesalers, and corporate supply
              chains across India.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((svc) => {
              const Icon = svc.icon;
              return (
                <div
                  key={svc.title}
                  className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs hover:border-[#7f1d1d]/50 hover:shadow-md transition-all"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#7f1d1d] text-[#fcd34d] group-hover:scale-105 transition-transform">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{svc.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{svc.description}</p>
                </div>
              );
            })}
            <div className="flex flex-col justify-between rounded-2xl border border-[#fcd34d] bg-gradient-to-br from-[#7f1d1d] to-[#18181b] p-6 text-white shadow-md">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
                  Need a Truck Today?
                </div>
                <h3 className="mt-2 text-xl font-extrabold">Fast Dispatch Quote</h3>
                <p className="mt-2 text-sm text-slate-200">
                  Connect directly with {site.contactPerson} ({site.contactDesignation}) for rates
                  and immediate vehicle placement.
                </p>
              </div>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#fcd34d] px-4 py-2.5 text-xs font-extrabold text-[#18181b] hover:bg-amber-300"
              >
                <MessageCircle className="h-4 w-4" /> Enquire on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* WHY CHOOSE US & OUR NETWORK */}
      <section id="network" className="bg-white py-16 sm:py-20 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-[#7f1d1d]">
                  Why Choose Us &amp; Our Network
                </span>
                <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  Built on Discipline, Visibility &amp; Operational Accountability
                </h2>
              </div>

              <ul className="space-y-3">
                {whyPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-slate-700">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#7f1d1d]" />
                    <span className="font-medium">{pt}</span>
                  </li>
                ))}
              </ul>

              <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-xs aspect-[16/9]">
                <img
                  src="/images/intro-aerial.jpg"
                  alt="Southern Haul Logistics Highway Corridor"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8">
                <div className="mb-4 flex items-center gap-2 text-sm font-bold text-[#7f1d1d]">
                  <Globe className="h-5 w-5" /> Key Operating Corridors
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {NETWORK_CORRIDORS.map((c) => (
                    <div
                      key={c.city}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                    >
                      <div className="font-bold text-sm text-slate-900">{c.city}</div>
                      <div className="mt-1 text-xs text-slate-600">{c.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT US */}
      <section id="about" className="bg-[#18181b] py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-[#fcd34d]">
                About Us
              </span>
              <h2 className="text-2xl font-extrabold sm:text-3xl">
                {site.companyName} — {site.tagline}
              </h2>
              <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                {site.websiteAboutText}
              </p>
            </div>
            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="text-2xl font-black text-[#fcd34d]">FTL &amp; PTL</div>
                <div className="mt-1 text-xs text-slate-300">
                  Flexible capacity for every consignment size
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="text-2xl font-black text-[#fcd34d]">Live Sync</div>
                <div className="mt-1 text-xs text-slate-300">
                  Direct ERP-connected LR &amp; Trip milestones
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="text-2xl font-black text-[#fcd34d]">Verified POD</div>
                <div className="mt-1 text-xs text-slate-300">
                  Authorized digital delivery proof download
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="text-2xl font-black text-[#fcd34d]">Pan-India</div>
                <div className="mt-1 text-xs text-slate-300">
                  Originating from Gummidipoondi, Chennai Hub
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CONTACT US */}
      <section id="contact" className="bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-bold uppercase tracking-widest text-[#7f1d1d]">
              Contact Us
            </span>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Speak Directly With Our Operations Desk
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#7f1d1d] text-[#fcd34d]">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">{site.contactPerson}</div>
                  <div className="text-xs font-semibold text-[#7f1d1d]">
                    {site.contactDesignation}
                  </div>
                </div>
              </div>
              <div className="space-y-2 text-sm text-slate-700 pt-2 border-t border-slate-100">
                {phones.map((ph) => (
                  <a
                    key={ph}
                    href={`tel:${ph.replace(/\s+/g, "")}`}
                    className="flex items-center gap-2 font-mono font-semibold hover:text-[#7f1d1d]"
                  >
                    <Phone className="h-4 w-4 text-[#7f1d1d]" /> {ph}
                  </a>
                ))}
                <a
                  href={`mailto:${site.email}`}
                  className="flex items-center gap-2 break-all hover:text-[#7f1d1d]"
                >
                  <Mail className="h-4 w-4 shrink-0 text-[#7f1d1d]" /> {site.email}
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#18181b] text-[#fcd34d]">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Head Office Address</div>
                  <div className="text-xs text-slate-500">
                    {site.city}, {site.state} – {site.pinCode}
                  </div>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-slate-700 pt-2 border-t border-slate-100">
                {site.address}, {site.city} – {site.pinCode}.
                {site.landmark && (
                  <span className="mt-1 block font-semibold text-[#7f1d1d]">
                    Landmark: {site.landmark}
                  </span>
                )}
              </p>
              <a
                href={site.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7f1d1d] hover:underline"
              >
                Open Location in Google Maps <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="rounded-2xl border border-[#fcd34d] bg-gradient-to-br from-[#7f1d1d] to-[#450a0a] p-6 text-white shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
                  Instant WhatsApp Support
                </div>
                <h3 className="mt-2 text-lg font-extrabold">
                  Book Trucks or Request Live Updates
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">
                  Message our operations team directly on WhatsApp for fleet bookings, transit ETA,
                  or POD assistance.
                </p>
              </div>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#fcd34d] px-4 py-3 text-xs font-extrabold text-[#18181b] hover:bg-amber-300"
              >
                <MessageCircle className="h-4 w-4" /> Start WhatsApp Enquiry
              </a>
            </div>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
