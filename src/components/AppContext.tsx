"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { CreatorPermissions } from "@/lib/constants";
import { IntroVideoOverlay } from "./IntroVideoOverlay";

export interface ClientUser {
  id: number;
  name: string;
  username?: string;
  email: string;
  phone?: string;
  designation?: string;
  companyName?: string;
  address?: string;
  landmark?: string;
  role: "ADMIN" | "CREATOR";
  permissions: CreatorPermissions;
}

interface ToastItem {
  id: number;
  type: "success" | "error" | "info";
  message: string;
}

interface AppContextValue {
  user: ClientUser | null;
  loadingUser: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  notify: (message: string, type?: "success" | "error" | "info") => void;
  hasPermission: (perm: keyof CreatorPermissions) => boolean;
  replayIntro: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const USER_CACHE_KEY = "shl_user_cache";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<ClientUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [showIntro, setShowIntro] = useState(false);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const cached = sessionStorage.getItem(USER_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as ClientUser;
        if (parsed?.id) {
          setUser(parsed);
          setLoadingUser(false);
        }
      }
    } catch {
      // Ignore corrupt cache
    }
    const p = window.location.pathname;
    if (p === "/" || p === "/login" || p === "/website") {
      setShowIntro(true);
    }
  }, []);

  const replayIntro = useCallback(() => {
    setShowIntro(true);
  }, []);

  const handleIntroComplete = useCallback(
    (targetHref?: string) => {
      setShowIntro(false);
      if (targetHref && typeof window !== "undefined" && window.location.pathname !== targetHref) {
        router.push(targetHref);
      }
    },
    [router]
  );

  const notify = useCallback((message: string, type: "success" | "error" | "info" = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const nextUser = data.user ?? null;
        setUser(nextUser);
        if (typeof window !== "undefined") {
          if (nextUser) sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(nextUser));
          else sessionStorage.removeItem(USER_CACHE_KEY);
        }
      } else {
        setUser(null);
        if (typeof window !== "undefined") sessionStorage.removeItem(USER_CACHE_KEY);
      }
    } catch {
      setUser(null);
      if (typeof window !== "undefined") sessionStorage.removeItem(USER_CACHE_KEY);
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const preventWheelNumberChange = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.tagName === "INPUT" &&
        (target as HTMLInputElement).type === "number" &&
        document.activeElement === target
      ) {
        (target as HTMLInputElement).blur();
      }
    };
    window.addEventListener("wheel", preventWheelNumberChange, { passive: true });
    return () => window.removeEventListener("wheel", preventWheelNumberChange);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    if (typeof window !== "undefined") sessionStorage.removeItem(USER_CACHE_KEY);
    window.location.href = "/login";
  }, []);

  const hasPermission = useCallback(
    (perm: keyof CreatorPermissions) => {
      if (!user) return false;
      if (user.role === "ADMIN") return true;
      return Boolean(user.permissions?.[perm]);
    },
    [user]
  );

  const introMode =
    pathname?.startsWith("/website") || pathname?.startsWith("/track") ? "website" : "erp";

  return (
    <AppContext.Provider
      value={{ user, loadingUser, refreshUser, logout, notify, hasPermission, replayIntro }}
    >
      <IntroVideoOverlay open={showIntro} onComplete={handleIntroComplete} mode={introMode} />
      {children}
      <div className="no-print fixed bottom-4 left-4 right-4 sm:left-auto sm:w-full z-50 flex flex-col gap-2 sm:max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.type === "error"
                ? "border-red-300 bg-red-50 text-red-900"
                : t.type === "info"
                ? "border-[#fed7aa] bg-[#fff7ed] text-[#9a3412]"
                : "border-emerald-300 bg-[#dcfce7] text-[#166534]"
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
