"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Globe,
  Handshake,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Package,
  Phone,
  PlayCircle,
  Receipt,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Target,
  Truck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useApp } from "./AppContext";
import { Modal } from "./ui";
import { SouthernHaulBrandLogo, SouthernHaulIcon } from "./BrandLogo";
import type { SystemAlert } from "@/lib/alerts";

const SIDEBAR_SCROLL_KEY = "ff_sidebar_scroll";
const SIDEBAR_COLLAPSED_KEY = "ff_sidebar_collapsed";
const SIDEBAR_TRUCKER_KEY = "ff_sidebar_trucker_open";
const SIDEBAR_LOADS_KEY = "ff_sidebar_loads_open";

function readSessionBool(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  const val = sessionStorage.getItem(key);
  if (val === null) return fallback;
  return val === "1";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loadingUser, logout, refreshUser, notify, replayIntro } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const bellWrapperRef = useRef<HTMLDivElement | null>(null);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [truckerOpen, setTruckerOpen] = useState(true);
  const [loadsTripsOpen, setLoadsTripsOpen] = useState(true);

  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertsLastUpdated, setAlertsLastUpdated] = useState<string>("");
  const [readAlertIds, setReadAlertIds] = useState<string[]>([]);

  const loadAlerts = useCallback(async (manual = false) => {
    if (!user) return;
    setAlertsLoading(true);
    const started = Date.now();
    try {
      const res = await fetch(`/api/alerts?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: SystemAlert[] = data.alerts || [];
        setAlerts(list);
        const nowStr = new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        setAlertsLastUpdated(nowStr);
        if (manual) {
          notify(
            list.length > 0
              ? `Alerts refreshed — ${list.length} active alert(s).`
              : "Alerts refreshed — no pending alerts.",
            "info"
          );
        }
      } else if (manual) {
        notify("Unable to refresh alerts right now.", "error");
      }
    } catch {
      if (manual) {
        notify("Network error while refreshing alerts.", "error");
      }
    } finally {
      if (manual) {
        const elapsed = Date.now() - started;
        if (elapsed < 350) {
          await new Promise((r) => setTimeout(r, 350 - elapsed));
        }
      }
      setAlertsLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = JSON.parse(sessionStorage.getItem("ff_read_alerts") || "[]");
        if (Array.isArray(stored)) setReadAlertIds(stored);
      } catch {
        // Ignore malformed storage
      }
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadAlerts();
    }
  }, [user, pathname, loadAlerts]);

  useEffect(() => {
    if (!alertsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (bellWrapperRef.current && !bellWrapperRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAlertsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [alertsOpen]);

  const unreadCount = alerts.filter((a) => !readAlertIds.includes(a.id)).length;

  function markAllAlertsRead() {
    const ids = alerts.map((a) => a.id);
    setReadAlertIds(ids);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("ff_read_alerts", JSON.stringify(ids));
    }
  }

  function markAlertRead(id: string) {
    setReadAlertIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      if (typeof window !== "undefined") {
        sessionStorage.setItem("ff_read_alerts", JSON.stringify(next));
      }
      return next;
    });
    setAlertsOpen(false);
  }

  const [profileOpen, setProfileOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: "",
    email: "",
    phone: "",
    designation: "",
    companyName: "",
    address: "",
    landmark: "",
  });

  function openProfile() {
    if (!user) return;
    setProfileForm({
      name: user.name || "",
      email: user.email || "",
      phone: user.phone || "",
      designation: user.designation || "",
      companyName: user.companyName || "Southern Haul Logistics",
      address: user.address || "",
      landmark: user.landmark || "",
    });
    setProfileOpen(true);
  }

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update profile");
      await refreshUser();
      notify("Profile details saved.");
      setProfileOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save profile", "error");
    } finally {
      setSavingProfile(false);
    }
  }

  const saveSidebarScroll = () => {
    if (typeof window === "undefined" || !desktopNavRef.current) return;
    sessionStorage.setItem(SIDEBAR_SCROLL_KEY, String(desktopNavRef.current.scrollTop));
  };

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    setCollapsed(readSessionBool(SIDEBAR_COLLAPSED_KEY, false));
    setTruckerOpen(readSessionBool(SIDEBAR_TRUCKER_KEY, true));
    setLoadsTripsOpen(readSessionBool(SIDEBAR_LOADS_KEY, true));
  }, []);

  useLayoutEffect(() => {
    if (typeof window === "undefined" || !desktopNavRef.current) return;
    const saved = Number(sessionStorage.getItem(SIDEBAR_SCROLL_KEY) || 0);
    if (!Number.isNaN(saved) && saved > 0) {
      desktopNavRef.current.scrollTop = saved;
    }
  }, [pathname, loadingUser, user, truckerOpen, loadsTripsOpen, collapsed]);

  useEffect(() => {
    if (!loadingUser && !user && pathname !== "/login") {
      router.replace("/login");
    }
  }, [loadingUser, user, pathname, router]);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (loadingUser || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8fafc]">
        <div className="flex items-center gap-3 text-[#64748b]">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#c2410c] border-t-transparent" />
          <span className="text-sm font-medium">Loading Southern Haul Logistics...</span>
        </div>
      </div>
    );
  }

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavContent = (isDesktop: boolean) => {
    const isCollapsed = isDesktop ? collapsed : false;
    return (
    <div className="flex h-full flex-col border-r border-[#e2e8f0] bg-white text-[#64748b] shadow-[4px_0_24px_rgba(0,0,0,0.04)]">
      <div className="flex h-16 items-center justify-between border-b border-[#e2e8f0] px-3">
        <Link href="/" onClick={saveSidebarScroll} className="flex items-center overflow-hidden min-w-0">
          {isCollapsed ? (
            <SouthernHaulIcon className="h-9 w-9 shrink-0" />
          ) : (
            <SouthernHaulBrandLogo variant="light" className="h-11 w-auto max-w-[195px]" />
          )}
        </Link>
        <button
          onClick={() =>
            setCollapsed((c) => {
              const next = !c;
              if (typeof window !== "undefined") {
                sessionStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
              }
              return next;
            })
          }
          className="hidden lg:flex rounded-md p-1.5 text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0f172a]"
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-md text-[#64748b] hover:bg-slate-100 hover:text-[#0f172a]"
          aria-label="Close Navigation Menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav
        ref={isDesktop ? desktopNavRef : undefined}
        onScroll={isDesktop ? saveSidebarScroll : undefined}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1 text-sm"
      >
        {/* 1. Dashboard */}
        <SidebarItem
          href="/"
          icon={<LayoutDashboard className="h-4 w-4" />}
          label="Dashboard"
          active={isActive("/")}
          collapsed={isCollapsed}
          onClick={() => {
            saveSidebarScroll();
            setMobileOpen(false);
          }}
        />

        {/* 2. Leads */}
        <SidebarItem
          href="/leads"
          icon={<Target className="h-4 w-4" />}
          label="Leads"
          active={isActive("/leads")}
          collapsed={isCollapsed}
          onClick={() => {
            saveSidebarScroll();
            setMobileOpen(false);
          }}
        />

        {/* 3. Shippers */}
        <SidebarItem
          href="/shippers"
          icon={<Building2 className="h-4 w-4" />}
          label="Shippers"
          active={isActive("/shippers")}
          collapsed={isCollapsed}
          onClick={() => {
            saveSidebarScroll();
            setMobileOpen(false);
          }}
        />

        {/* 4. Trucker */}
        <div>
          <button
            onClick={() =>
              setTruckerOpen((o) => {
                const next = !o;
                if (typeof window !== "undefined") {
                  sessionStorage.setItem(SIDEBAR_TRUCKER_KEY, next ? "1" : "0");
                }
                return next;
              })
            }
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 font-medium transition-colors ${
              pathname.startsWith("/trucker")
                ? "bg-[#fef9c3] text-[#b45309]"
                : "text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0f172a]"
            }`}
          >
            <span className="flex items-center gap-3">
              <Truck className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span>Trucker</span>}
            </span>
            {!isCollapsed && (
              <ChevronDown
                className={`h-4 w-4 transition-transform ${truckerOpen ? "rotate-180" : ""}`}
              />
            )}
          </button>
          {truckerOpen && !isCollapsed && (
            <div className="mt-1 ml-4 space-y-1 border-l border-[#eae4d3] pl-3">
              <SidebarSubItem
                href="/trucker/fleet"
                label="Fleet"
                active={isActive("/trucker/fleet")}
                onClick={() => {
                  saveSidebarScroll();
                  setMobileOpen(false);
                }}
              />
              <SidebarSubItem
                href="/trucker/drivers"
                label="Driver Details"
                active={isActive("/trucker/drivers")}
                onClick={() => {
                  saveSidebarScroll();
                  setMobileOpen(false);
                }}
              />
              <SidebarSubItem
                href="/trucker/owners"
                label="Truck Owner"
                active={isActive("/trucker/owners")}
                onClick={() => {
                  saveSidebarScroll();
                  setMobileOpen(false);
                }}
              />
            </div>
          )}
        </div>

        {/* 5. Brokers */}
        <SidebarItem
          href="/brokers"
          icon={<Handshake className="h-4 w-4" />}
          label="Brokers"
          active={isActive("/brokers")}
          collapsed={isCollapsed}
          onClick={() => {
            saveSidebarScroll();
            setMobileOpen(false);
          }}
        />

        {/* 6. Loads and Trips */}
        <div>
          <button
            onClick={() =>
              setLoadsTripsOpen((o) => {
                const next = !o;
                if (typeof window !== "undefined") {
                  sessionStorage.setItem(SIDEBAR_LOADS_KEY, next ? "1" : "0");
                }
                return next;
              })
            }
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 font-medium transition-colors ${
              pathname.startsWith("/loads") || pathname.startsWith("/trips")
                ? "bg-[#fef9c3] text-[#b45309]"
                : "text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0f172a]"
            }`}
          >
            <span className="flex items-center gap-3">
              <Package className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span>Loads and Trips</span>}
            </span>
            {!isCollapsed && (
              <ChevronDown
                className={`h-4 w-4 transition-transform ${loadsTripsOpen ? "rotate-180" : ""}`}
              />
            )}
          </button>
          {loadsTripsOpen && !isCollapsed && (
            <div className="mt-1 ml-4 space-y-1 border-l border-[#eae4d3] pl-3">
              <SidebarSubItem
                href="/loads"
                label="Loads"
                active={isActive("/loads")}
                onClick={() => {
                  saveSidebarScroll();
                  setMobileOpen(false);
                }}
              />
              <SidebarSubItem
                href="/trips"
                label="Trips"
                active={isActive("/trips")}
                onClick={() => {
                  saveSidebarScroll();
                  setMobileOpen(false);
                }}
              />
            </div>
          )}
        </div>

        {/* 7. Invoices */}
        <SidebarItem
          href="/invoices"
          icon={<FileText className="h-4 w-4" />}
          label="Invoices"
          active={isActive("/invoices")}
          collapsed={isCollapsed}
          onClick={() => {
            saveSidebarScroll();
            setMobileOpen(false);
          }}
        />

        {/* 8. Bills */}
        <SidebarItem
          href="/bills"
          icon={<Receipt className="h-4 w-4" />}
          label="Bills"
          active={isActive("/bills")}
          collapsed={isCollapsed}
          onClick={() => {
            saveSidebarScroll();
            setMobileOpen(false);
          }}
        />

        {/* 9. Reports */}
        <SidebarItem
          href="/reports"
          icon={<BarChart3 className="h-4 w-4" />}
          label="Reports"
          active={isActive("/reports")}
          collapsed={isCollapsed}
          onClick={() => {
            saveSidebarScroll();
            setMobileOpen(false);
          }}
        />

        {/* 10. User Management (Admin only) */}
        {user.role === "ADMIN" && (
          <SidebarItem
            href="/users"
            icon={<UserCog className="h-4 w-4" />}
            label="User Management"
            active={isActive("/users")}
            collapsed={isCollapsed}
            onClick={() => {
              saveSidebarScroll();
              setMobileOpen(false);
            }}
          />
        )}

        {/* 11. Settings (Admin only) */}
        {user.role === "ADMIN" && (
          <SidebarItem
            href="/settings"
            icon={<Settings className="h-4 w-4" />}
            label="Settings"
            active={isActive("/settings")}
            collapsed={isCollapsed}
            onClick={() => {
              saveSidebarScroll();
              setMobileOpen(false);
            }}
          />
        )}

        {/* Mobile/Tablet Quick Shortcuts (visible in drawer) */}
        {!isDesktop && (
          <div className="pt-3 mt-3 border-t border-[#eae4d3] space-y-1">
            <Link
              href="/website"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3 py-2 font-medium text-[#c2410c] bg-[#fff7ed]"
            >
              <Globe className="h-4 w-4 shrink-0" />
              <span>Customer Website &amp; Track</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                replayIntro();
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 font-medium text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0f172a]"
            >
              <PlayCircle className="h-4 w-4 shrink-0 text-[#c2410c]" />
              <span>Replay Intro Video</span>
            </button>
          </div>
        )}
      </nav>

      <div className="border-t border-[#e2e8f0] p-3">
        {!isCollapsed && (
          <div className="mb-2.5 relative overflow-hidden rounded-xl bg-gradient-to-br from-[#451a03] via-[#78350f] to-[#c2410c] px-3.5 py-3 text-white shadow-xs">
            <div className="relative z-10">
              <div className="text-xs font-bold tracking-tight">Southern Haul Logistics</div>
              <div className="text-[11px] font-medium text-[#fef3c7]">
                We Level Up Your Delivery
              </div>
            </div>
            <div className="mt-2 h-1 w-14 rounded-full bg-[#fcd34d]" />
          </div>
        )}
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              openProfile();
            }}
            className="mb-2 w-full text-left rounded-lg border border-[#eae4d3] bg-[#fbf9f1] px-3 py-2 hover:border-[#c2410c] transition-colors cursor-pointer"
            title="View & Edit Profile"
          >
            <div className="flex items-center justify-between">
              <span className="truncate text-xs font-semibold text-[#0f172a]">{user.name}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  user.role === "ADMIN"
                    ? "bg-[#fef3c7] text-[#b45309]"
                    : "bg-[#ffedd5] text-[#c2410c]"
                }`}
              >
                {user.role}
              </span>
            </div>
            {user.designation && (
              <div className="truncate text-[11px] font-medium text-[#9a3412]">
                {user.designation}
              </div>
            )}
            <div className="truncate text-[11px] text-[#64748b]">{user.email}</div>
          </button>
        )}
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#64748b] hover:bg-[#fef2f2] hover:text-[#b91c1c] transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );
  };

  return (
    <div className="flex min-h-screen bg-[#f8fafc]">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 transition-all duration-150 ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(true)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0f172a]/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[82vw] h-[100dvh]">{renderNavContent(false)}</div>
        </div>
      )}

      {/* Main Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#e2e8f0] bg-white px-3 sm:px-4 lg:px-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-[#64748b] hover:bg-[#f8fafc]"
              aria-label="Open Navigation Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/" className="lg:hidden flex items-center min-w-0">
              <SouthernHaulBrandLogo variant="light" className="h-9 w-auto max-w-[165px]" />
            </Link>
            <div className="hidden lg:flex items-center gap-2 text-xs text-[#64748b]">
              <ShieldCheck className="h-4 w-4 text-[#15803d]" />
              <span>Cloud Transport & Logistics ERP</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/loads"
              className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-[#eae4d3] bg-[#fcfaf2] px-2.5 py-1.5 text-xs font-medium text-[#451a03] hover:bg-[#fef3c7]"
            >
              <Package className="h-3.5 w-3.5 text-[#c2410c]" /> Loads
            </Link>
            <Link
              href="/trips"
              className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-[#eae4d3] bg-[#fcfaf2] px-2.5 py-1.5 text-xs font-medium text-[#451a03] hover:bg-[#fef3c7]"
            >
              <Truck className="h-3.5 w-3.5 text-[#b45309]" /> Trips
            </Link>
            <Link
              href="/reports"
              className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-[#eae4d3] bg-[#fcfaf2] px-2.5 py-1.5 text-xs font-medium text-[#451a03] hover:bg-[#fef3c7]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#15803d]" /> Reports
            </Link>
            <div ref={bellWrapperRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !alertsOpen;
                  setAlertsOpen(next);
                  if (next) loadAlerts();
                }}
                className="relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#eae4d3] bg-[#fcfaf2] p-1.5 text-[#451a03] hover:bg-[#fef3c7] cursor-pointer touch-manipulation"
                title="Alerts & Notifications"
                aria-label="Alerts & Notifications"
                aria-expanded={alertsOpen}
              >
                <Bell className="h-4 w-4 text-[#c2410c]" />
                {unreadCount > 0 && (
                  <span className="pointer-events-none absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#b91c1c] px-1 text-[10px] font-bold text-white shadow-xs">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div
                  data-alerts-popover="true"
                  className="fixed left-4 right-4 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 z-50 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 bg-[#fcfaf2] px-4 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Alerts &amp; Notifications ({alerts.length})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
                        {alertsLastUpdated ? ` • ${alertsLastUpdated}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            markAllAlertsRead();
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title="Mark all notifications as read"
                        >
                          <CheckCheck className="h-3.5 w-3.5 text-emerald-700" /> Read all
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={alertsLoading}
                        onClick={(e) => {
                          e.stopPropagation();
                          loadAlerts(true);
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                        title="Refresh Alerts"
                        aria-label="Refresh Alerts"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${alertsLoading ? "animate-spin text-[#c2410c]" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlertsOpen(false)}
                        className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-50"
                        title="Close Alerts"
                        aria-label="Close Alerts"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {alerts.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No pending compliance, overdue, or follow-up alerts.
                      </div>
                    ) : (
                      alerts.map((a) => {
                        const isUnread = !readAlertIds.includes(a.id);
                        return (
                          <Link
                            key={a.id}
                            href={a.href}
                            onClick={() => markAlertRead(a.id)}
                            className={`flex items-start gap-2.5 px-4 py-3 text-xs hover:bg-[#fcfaf2] transition-colors ${
                              isUnread ? "bg-[#fff7ed]/60" : "bg-white"
                            }`}
                          >
                            <AlertTriangle
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                a.severity === "HIGH" ? "text-[#b91c1c]" : "text-[#d97706]"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[10px] font-bold uppercase tracking-wider ${
                                    a.severity === "HIGH" ? "text-[#b91c1c]" : "text-[#b45309]"
                                  }`}
                                >
                                  {a.category}
                                </span>
                                {isUnread && (
                                  <span className="h-2 w-2 rounded-full bg-[#c2410c]" />
                                )}
                              </div>
                              <div className="mt-0.5 font-medium text-slate-800">{a.message}</div>
                            </div>
                            <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          </Link>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={replayIntro}
              className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-[#eae4d3] bg-[#fcfaf2] px-2.5 py-1.5 text-xs font-medium text-[#451a03] hover:bg-[#fef3c7]"
              title="Replay Video Intro"
            >
              <PlayCircle className="h-3.5 w-3.5 text-[#c2410c]" /> Intro
            </button>
            <Link
              href="/website"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-[#fed7aa] bg-[#fff7ed] px-2.5 py-1.5 text-xs font-semibold text-[#c2410c] hover:bg-[#ffedd5]"
              title="Open Public Customer Website & Tracking Portal"
            >
              <Globe className="h-3.5 w-3.5" /> Customer Website
            </Link>
            <button
              type="button"
              onClick={openProfile}
              className="flex max-w-[140px] sm:max-w-none items-center gap-1.5 sm:gap-2 rounded-full border border-[#eae4d3] bg-[#fbf9f1] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#451a03] hover:border-[#c2410c] hover:bg-[#fef9c3] transition-colors cursor-pointer"
              title="Open Profile Details"
            >
              <Users className="h-3.5 w-3.5 shrink-0 text-[#b45309]" />
              <span className="truncate">
                {user.name}
                {user.designation ? <span className="hidden sm:inline"> • {user.designation}</span> : ""}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 lg:p-6 max-w-[1440px] w-full mx-auto min-w-0">{children}</main>
      </div>

      {/* User Profile Details Modal */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="User & Office Profile"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleProfileSave} className="space-y-4 text-sm">
          <div className="rounded-xl border border-[#eae4d3] bg-gradient-to-r from-[#fff7ed] to-[#fcfaf2] p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-[#0f172a]">
                  {profileForm.companyName || "Southern Haul Logistics"}
                </div>
                <div className="font-medium text-[#b45309]">We Level Up Your Delivery</div>
              </div>
              <span className="rounded-full bg-[#fcd34d] px-2.5 py-0.5 text-[11px] font-bold text-[#78350f]">
                {user.role}
              </span>
            </div>
            {(profileForm.phone || profileForm.email || profileForm.address) && (
              <div className="mt-2.5 space-y-1 border-t border-[#eae4d3] pt-2 text-[11px] text-[#451a03]">
                {profileForm.phone && (
                  <div className="flex items-center gap-1.5">
                    <Phone className="h-3 w-3 text-[#c2410c]" />
                    <span>{profileForm.phone}</span>
                  </div>
                )}
                {profileForm.email && (
                  <div className="flex items-center gap-1.5">
                    <Mail className="h-3 w-3 text-[#c2410c]" />
                    <span>{profileForm.email}</span>
                  </div>
                )}
                {profileForm.address && (
                  <div className="flex items-start gap-1.5">
                    <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#c2410c]" />
                    <span>
                      {profileForm.address}
                      {profileForm.landmark ? ` (Landmark: ${profileForm.landmark})` : ""}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Full Name *
              </label>
              <input
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Designation
              </label>
              <input
                value={profileForm.designation}
                onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })}
                placeholder="e.g. Operation Manager"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Company Name
              </label>
              <input
                value={profileForm.companyName}
                onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Phone Numbers
              </label>
              <input
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                placeholder="9940414444, 9176169001"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Office Address
              </label>
              <textarea
                rows={2}
                value={profileForm.address}
                onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Landmark
              </label>
              <input
                value={profileForm.landmark}
                onChange={(e) => setProfileForm({ ...profileForm, landmark: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProfileOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2410c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9a3412]"
            >
              <Save className="h-3.5 w-3.5" />
              {savingProfile ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function SidebarItem({
  href,
  icon,
  label,
  active,
  collapsed,
  onClick,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      title={collapsed ? label : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 font-medium transition-colors ${
        active
          ? "bg-[#fef9c3] text-[#b45309]"
          : "text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0f172a]"
      }`}
    >
      <span className={`shrink-0 ${active ? "text-[#b45309]" : "text-[#64748b]"}`}>{icon}</span>
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

function SidebarSubItem({
  href,
  label,
  active,
  onClick,
}: {
  href: string;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`block rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
        active
          ? "bg-[#fef9c3] text-[#b45309]"
          : "text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0f172a]"
      }`}
    >
      {label}
    </Link>
  );
}
