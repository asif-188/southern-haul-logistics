"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, MapPin, Menu, MessageCircle, Phone, Search, X } from "lucide-react";
import { SouthernHaulBrandLogo } from "./BrandLogo";

export interface PublicSiteInfo {
  companyName: string;
  tagline: string;
  address: string;
  landmark: string;
  city: string;
  state: string;
  pinCode: string;
  phone: string;
  email: string;
  contactPerson: string;
  contactDesignation: string;
  whatsappNumber: string;
  googleMapsUrl: string;
  websiteHeroHeadline: string;
  websiteHeroSubheadline: string;
  websiteAboutText: string;
  websiteWhyChooseText: string;
}

export const DEFAULT_PUBLIC_SITE: PublicSiteInfo = {
  companyName: "Southern Haul Logistics",
  tagline: "We Level Up Your Delivery",
  address: "Plot No : 1016, North Sipcot Road, TNHB, Pappankuppam, Gummidipoondi",
  landmark: "Opposite To Aachi Masala Company",
  city: "Chennai",
  state: "Tamil Nadu",
  pinCode: "601201",
  phone: "9940414444, 9176169001",
  email: "operationsshlogistics@gmail.com",
  contactPerson: "Bharathi",
  contactDesignation: "Operation Manager",
  whatsappNumber: "919940414444",
  googleMapsUrl:
    "https://www.google.com/maps/search/?api=1&query=Plot+No+1016+North+Sipcot+Road+TNHB+Pappankuppam+Gummidipoondi+Chennai+601201",
  websiteHeroHeadline: "We Level Up Your Delivery.",
  websiteHeroSubheadline:
    "Reliable Full Truck Load, Part Load, Industrial & Dedicated Fleet road transport across India from Gummidipoondi, Chennai — with live shipment tracking and verified POD.",
  websiteAboutText:
    "Southern Haul Logistics is a Chennai-based road transport and freight management partner delivering industrial, commercial, and dedicated fleet cargo across India. Located at North Sipcot Road, Gummidipoondi (Opposite to Aachi Masala Company), our operations team ensures on-time dispatch, transparent shipment milestones, and prompt Proof of Delivery.",
  websiteWhyChooseText:
    "Real-time ERP-synced LR & Trip tracking\nDirect fleet & verified partner truck network\nDedicated Operation Manager support\nSafe handling for industrial & commercial freight\nAuthorized digital POD access on delivery",
};

export function SouthernHaulLogo({ inverted = false }: { inverted?: boolean }) {
  return (
    <SouthernHaulBrandLogo
      variant={inverted ? "dark" : "light"}
      className={inverted ? "h-12 sm:h-14 w-auto" : "h-10 sm:h-12 w-auto max-w-[215px] sm:max-w-none"}
    />
  );
}

export function buildWhatsAppHref(site: PublicSiteInfo, customText?: string): string {
  const digits = (site.whatsappNumber || "919940414444").replace(/\D/g, "");
  const phone = digits.length === 10 ? `91${digits}` : digits || "919940414444";
  const msg =
    customText ||
    `Hello ${site.contactPerson || "Team"}, I would like to enquire about transport & logistics services with ${site.companyName}.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export function PublicSiteShell({
  site,
  activePage,
  children,
}: {
  site: PublicSiteInfo;
  activePage: "home" | "track";
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const phones = site.phone
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const primaryPhone = phones[0] || "9940414444";
  const waHref = buildWhatsAppHref(site);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 overflow-x-hidden">
      {/* Top Contact Bar in Dark Charcoal & Golden-Yellow */}
      <div className="bg-[#18181b] text-slate-200 text-[11px] sm:text-xs border-b border-[#7f1d1d]/40">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 shrink-0 text-[#fcd34d]" />
              {phones.length > 0 ? (
                phones.map((ph, idx) => (
                  <React.Fragment key={ph}>
                    <a
                      href={`tel:${ph.replace(/\s+/g, "")}`}
                      className="hover:text-[#fcd34d] transition-colors font-medium"
                    >
                      {ph}
                    </a>
                    {idx < phones.length - 1 && <span className="text-slate-500">/</span>}
                  </React.Fragment>
                ))
              ) : (
                <a href={`tel:${primaryPhone}`} className="hover:text-[#fcd34d] transition-colors">
                  {site.phone}
                </a>
              )}
            </div>
            <a
              href={`mailto:${site.email}`}
              className="inline-flex items-center gap-1.5 hover:text-[#fcd34d] transition-colors truncate max-w-full"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-[#fcd34d]" />
              <span className="truncate">{site.email}</span>
            </a>
          </div>
          <div className="hidden lg:flex items-center gap-2 text-slate-300">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#fcd34d]" />
            <span>
              {site.city}, {site.state} – {site.pinCode} • {site.contactPerson} ({site.contactDesignation})
            </span>
          </div>
        </div>
      </div>

      {/* Main Sticky Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm shadow-2xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <Link href="/website" className="min-w-0 shrink">
            <SouthernHaulLogo />
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-700">
            <Link
              href="/website"
              className={`hover:text-[#7f1d1d] transition-colors ${
                activePage === "home" ? "text-[#7f1d1d]" : ""
              }`}
            >
              Home
            </Link>
            <Link
              href="/track"
              className={`hover:text-[#7f1d1d] transition-colors ${
                activePage === "track" ? "text-[#7f1d1d]" : ""
              }`}
            >
              Track Shipment
            </Link>
            <Link href="/website#services" className="hover:text-[#7f1d1d] transition-colors">
              Our Services
            </Link>
            <Link href="/website#about" className="hover:text-[#7f1d1d] transition-colors">
              About Us
            </Link>
            <Link href="/website#network" className="hover:text-[#7f1d1d] transition-colors">
              Our Network
            </Link>
            <Link href="/website#contact" className="hover:text-[#7f1d1d] transition-colors">
              Contact Us
            </Link>
          </nav>

          <div className="hidden lg:flex items-center gap-2.5">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition-colors"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
            <Link
              href="/track"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#7f1d1d] px-4 py-2 text-xs font-bold text-[#fcd34d] shadow-xs hover:bg-[#641414] transition-colors"
            >
              <Search className="h-3.5 w-3.5" /> Track Your Shipment
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 active:bg-slate-100"
            aria-label="Toggle Navigation"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile & Tablet Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1.5 text-sm font-semibold text-slate-800 shadow-lg">
            <Link
              href="/website"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-lg px-3 py-2.5 hover:bg-slate-50"
            >
              Home
            </Link>
            <Link
              href="/track"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-[#7f1d1d] bg-amber-50/70"
            >
              Track Shipment
            </Link>
            <Link
              href="/website#services"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-lg px-3 py-2.5 hover:bg-slate-50"
            >
              Our Services
            </Link>
            <Link
              href="/website#about"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-lg px-3 py-2.5 hover:bg-slate-50"
            >
              About Us
            </Link>
            <Link
              href="/website#network"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-lg px-3 py-2.5 hover:bg-slate-50"
            >
              Our Network
            </Link>
            <Link
              href="/website#contact"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-lg px-3 py-2.5 hover:bg-slate-50"
            >
              Contact Us
            </Link>
            <div className="grid grid-cols-1 gap-2 pt-3 sm:grid-cols-2">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp Enquiry
              </a>
              <Link
                href="/track"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#7f1d1d] px-3 py-2.5 text-xs font-bold text-[#fcd34d]"
              >
                <Search className="h-4 w-4" /> Track Shipment
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Corporate Footer */}
      <footer className="bg-[#18181b] text-slate-300 border-t-4 border-[#eab308]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <SouthernHaulLogo inverted />
              <p className="text-xs leading-relaxed text-slate-400">
                {site.companyName} — {site.tagline}. Trusted Indian road transport &amp; dedicated
                fleet operations headquartered in Gummidipoondi, Chennai.
              </p>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7f1d1d] px-3.5 py-2 text-xs font-bold text-[#fcd34d] hover:bg-[#991b1b]"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp Support
              </a>
            </div>

            <div>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
                Quick Links
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <Link href="/website" className="hover:text-white">
                    Home
                  </Link>
                </li>
                <li>
                  <Link href="/track" className="hover:text-white">
                    Track Your Shipment
                  </Link>
                </li>
                <li>
                  <Link href="/website#services" className="hover:text-white">
                    Our Services
                  </Link>
                </li>
                <li>
                  <Link href="/website#about" className="hover:text-white">
                    About Us
                  </Link>
                </li>
                <li>
                  <Link href="/website#contact" className="hover:text-white">
                    Contact Us
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="text-slate-400 hover:text-[#fcd34d]">
                    Operations Staff Portal
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
                Transport Services
              </h4>
              <ul className="space-y-2 text-xs text-slate-300">
                <li>
                  <Link href="/website#services" className="hover:text-white">
                    Full Truck Load (FTL) &amp; Part Load (PTL)
                  </Link>
                </li>
                <li>
                  <Link href="/website#services" className="hover:text-white">
                    White Goods &amp; Closed Containers
                  </Link>
                </li>
                <li>
                  <Link href="/website#services" className="hover:text-white">
                    FMCG Products Distribution
                  </Link>
                </li>
                <li>
                  <Link href="/website#services" className="hover:text-white">
                    Coal &amp; Bulk Industrial Transport
                  </Link>
                </li>
                <li>
                  <Link href="/website#services" className="hover:text-white">
                    Dedicated Fleet (500+ Truck Network)
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2 text-xs">
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
                Contact Details
              </h4>
              <div className="font-semibold text-white">
                {site.contactPerson} — {site.contactDesignation}
              </div>
              <div className="flex items-start gap-1.5">
                <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fcd34d]" />
                <span>{site.phone}, +91 8056232418, +91 9566677321</span>
              </div>
              <div className="flex items-start gap-1.5 min-w-0">
                <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fcd34d]" />
                <div className="flex flex-col gap-0.5 min-w-0">
                  <a href={`mailto:${site.email}`} className="hover:text-white break-all">
                    {site.email}
                  </a>
                  <a href="mailto:saleshlogistics@gmail.com" className="hover:text-white break-all">
                    saleshlogistics@gmail.com
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fcd34d]" />
                <span>
                  {site.address}, {site.city} – {site.pinCode}.
                  {site.landmark ? ` Landmark: ${site.landmark}.` : ""}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-800 pt-6 text-xs text-slate-400 sm:flex-row">
            <div>
              © {new Date().getFullYear()} {site.companyName}. All Rights Reserved.
            </div>
            <div>{site.tagline}</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
