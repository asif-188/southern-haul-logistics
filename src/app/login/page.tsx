"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { SouthernHaulBrandLogo } from "@/components/BrandLogo";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser, notify } = useApp();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, email: identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      await refreshUser();
      notify(`Welcome back, ${data.user.name}`);
      router.replace("/");
    } catch {
      setError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#fcfaf2] p-3 sm:p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#eae4d3] bg-white p-5 sm:p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-start gap-1.5 border-b border-[#eae4d3] pb-4">
          <SouthernHaulBrandLogo variant="light" className="h-14 w-auto max-w-full" />
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#b45309] pl-1">
            Transport ERP &amp; TMS Operations Portal
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2.5 text-sm text-[#b91c1c]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#64748b]">
              Email or Username
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#94a3b8]" />
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full rounded-lg border border-[#e2e8f0] py-2 pl-9 pr-3 text-sm focus:border-[#c2410c] focus:outline-none"
                placeholder="you@company.in or username"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#64748b]">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#94a3b8]" />
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-[#e2e8f0] py-2 pl-9 pr-9 text-sm focus:border-[#c2410c] focus:outline-none"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-2.5 text-[#94a3b8] hover:text-[#475569]"
                title={showPassword ? "Hide Password" : "Show Password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#c2410c] py-2.5 text-sm font-semibold text-white hover:bg-[#9a3412] disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
