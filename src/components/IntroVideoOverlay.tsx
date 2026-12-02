"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Play, X } from "lucide-react";
import { SouthernHaulBrandLogo } from "./BrandLogo";

interface IntroVideoOverlayProps {
  open: boolean;
  onComplete: (targetHref?: string) => void;
  mode?: "erp" | "website";
}

const INTRO_DURATION_MS = 6000;

export function IntroVideoOverlay({
  open,
  onComplete,
  mode = "erp",
}: IntroVideoOverlayProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [remainingSec, setRemainingSec] = useState(6);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setFadingOut(false);
      setRemainingSec(6);
      if (progressBarRef.current) {
        progressBarRef.current.style.width = "0%";
      }
      return;
    }

    const startedAt = performance.now();
    let rafId = 0;
    let lastSec = 6;
    let completed = false;

    const frame = (now: number) => {
      const elapsed = now - startedAt;
      const pct = Math.min(100, (elapsed / INTRO_DURATION_MS) * 100);
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${pct.toFixed(2)}%`;
      }
      const secs = Math.max(0, Math.ceil((INTRO_DURATION_MS - elapsed) / 1000));
      if (secs !== lastSec) {
        lastSec = secs;
        setRemainingSec(secs);
      }
      if (elapsed >= INTRO_DURATION_MS) {
        if (!completed) {
          completed = true;
          setFadingOut(true);
          setTimeout(() => onComplete(), 450);
        }
        return;
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [open, onComplete]);

  if (!open) return null;

  const dismiss = (targetHref?: string) => {
    if (fadingOut) return;
    setFadingOut(true);
    setTimeout(() => onComplete(targetHref), 320);
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col justify-between bg-[#090b10] text-white transition-opacity duration-500 ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Fullscreen Looping Highway Trucking Video (stabilized & GPU-composited) */}
      <video
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        poster="/images/intro-aerial.jpg"
        style={{ transform: "translate3d(0, 0, 0) scale(1.01)" }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85 will-change-transform"
      >
        <source src="/videos/freightflow-intro.mp4" type="video/mp4" />
      </video>

      {/* Atmospheric Dark Vignette Overlays */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/80 via-black/30 to-black/85" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,rgba(0,0,0,0.65)_100%)]" />

      {/* Top Navigation Bar matching reference */}
      <header className="relative z-10 border-b border-white/20 bg-black/35 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-8">
          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-white/80">
            {mode === "website" ? (
              <>
                <button
                  type="button"
                  onClick={() => dismiss("/website")}
                  className="font-semibold text-white hover:text-[#fcd34d] transition-colors cursor-pointer"
                >
                  Home
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("/track")}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Track Shipment
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("/website#services")}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Services
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => dismiss("/")}
                  className="font-semibold text-white hover:text-[#fcd34d] transition-colors cursor-pointer"
                >
                  Home
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("/loads")}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Loads
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("/trips")}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Trips
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("/trucker/fleet")}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Fleet
                </button>
              </>
            )}
          </nav>

          {/* Centered Brand Mark */}
          <button
            type="button"
            onClick={() => dismiss(mode === "website" ? "/website" : "/")}
            className="flex items-center cursor-pointer group"
          >
            <SouthernHaulBrandLogo
              variant="dark"
              className="h-10 sm:h-12 w-auto max-w-[190px] sm:max-w-none group-hover:scale-[1.02] transition-transform"
            />
          </button>

          <div className="flex items-center gap-5 text-xs font-medium text-white/80">
            {mode === "website" ? (
              <>
                <button
                  type="button"
                  onClick={() => dismiss("/website#about")}
                  className="hidden md:inline-block hover:text-white transition-colors cursor-pointer"
                >
                  About Us
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("/website#contact")}
                  className="hidden md:inline-block hover:text-white transition-colors cursor-pointer"
                >
                  Contact
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => dismiss("/invoices")}
                  className="hidden md:inline-block hover:text-white transition-colors cursor-pointer"
                >
                  Invoices
                </button>
                <button
                  type="button"
                  onClick={() => dismiss("/reports")}
                  className="hidden md:inline-block hover:text-white transition-colors cursor-pointer"
                >
                  Reports
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => dismiss()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#c2410c] hover:border-[#c2410c] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Skip Intro
            </button>
          </div>
        </div>
      </header>

      {/* Center Hero Headline & Explore CTA */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/45 px-3.5 py-1 text-[11px] font-semibold tracking-wider text-[#fcd34d] backdrop-blur-xs">
          <Play className="h-3 w-3 fill-current" /> WE LEVEL UP YOUR DELIVERY
        </div>

        <h1 className="max-w-5xl text-4xl font-black uppercase tracking-tight sm:text-6xl lg:text-7xl drop-shadow-[0_6px_28px_rgba(0,0,0,0.75)]">
          <span className="bg-gradient-to-r from-[#ef4444] via-[#ea580c] to-[#f97316] bg-clip-text text-transparent">
            SOUTHERN HAUL
          </span>
        </h1>
        <p className="mt-2 max-w-4xl text-xl font-normal uppercase tracking-[0.14em] text-white sm:text-3xl lg:text-4xl drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
          {mode === "website" ? "INDIA'S TRUSTED LOGISTICS PARTNER" : "DIGITAL TRUCKING PLATFORM"}
        </p>

        <button
          type="button"
          onClick={() => dismiss(mode === "website" ? "/website" : "/")}
          className="mt-8 inline-flex items-center gap-2.5 rounded-full border border-white/45 bg-black/45 px-7 py-3 text-sm font-semibold text-white backdrop-blur-sm shadow-xl hover:border-[#c2410c] hover:bg-[#c2410c] hover:scale-105 transition-all cursor-pointer"
        >
          <span>Explore</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </main>

      {/* Bottom Frame & Auto-Enter Progress Bar */}
      <footer className="relative z-10 border-t border-white/20 bg-black/45 backdrop-blur-xs">
        <div className="h-0.5 w-full bg-white/10">
          <div
            ref={progressBarRef}
            className="h-full w-0 bg-gradient-to-r from-[#c2410c] via-[#ef4444] to-[#fcd34d]"
          />
        </div>
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 text-[11px] tracking-[0.2em] text-white/60 sm:px-8">
          <span>© {new Date().getFullYear()} SOUTHERN HAUL LOGISTICS</span>
          <button
            type="button"
            onClick={() => dismiss()}
            className="font-semibold tracking-normal text-white/85 hover:text-[#fcd34d] transition-colors cursor-pointer"
          >
            {mode === "website"
              ? `Entering Website in ${remainingSec}s →`
              : `Entering Dashboard in ${remainingSec}s →`}
          </button>
        </div>
      </footer>
    </div>
  );
}
