"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  Filter,
  Globe,
  Navigation,
  PackageCheck,
  RotateCcw,
  Truck,
  Upload,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { DocumentManager, Modal, StatusBadge } from "@/components/ui";
import { TRIP_STATUSES } from "@/lib/constants";
import { formatINR } from "@/lib/calculations";

export interface LoadingUnloadingSummary {
  totalLoads: number;
  unallocatedLoads?: number;
  loadingPending: number;
  loadingCompleted: number;
  inTransit: number;
  unloadingPending: number;
  unloadingCompleted: number;
  podPending: number;
  podUploaded: number;
  podApproved: number;
}

export interface TripActivityRow {
  id: number;
  tripCode: string;
  lrNumber: string;
  date: string;
  loadingDate: string | null;
  unloadingDate: string | null;
  actualDeliveryDate: string | null;
  shipperId: number;
  shipperName: string;
  vehicleId: number;
  truckNumber: string;
  loadingLocation: string;
  unloadingLocation: string;
  loadingStatus: "Loading Pending" | "Loading Completed";
  unloadingStatus:
    | "Unloading Completed"
    | "Unloading Pending"
    | "In Transit"
    | "Awaiting Loading";
  tripStatus: string;
  podStatus: "POD Pending" | "POD Uploaded" | "POD Approved";
  podUploadDate: string | null;
  podApproved: boolean;
  podApprovedDate: string | null;
  podDocCount: number;
}

export type ActivityCardKey =
  | "ALL"
  | "LOADING_PENDING"
  | "LOADING_COMPLETED"
  | "IN_TRANSIT"
  | "UNLOADING_PENDING"
  | "UNLOADING_COMPLETED"
  | "POD_PENDING"
  | "POD_UPLOADED"
  | "POD_APPROVED";

interface TripModalDetail {
  trip: {
    id: number;
    tripCode: string;
    publicTrackingCode?: string;
    podPublicEnabled?: boolean;
    podApproved?: boolean;
    podApprovedDate?: string | null;
    lrNumber?: string;
    loadingLocation: string;
    unloadingLocation: string;
    loadingDate?: string | null;
    unloadingDate?: string | null;
    expectedDeliveryDate?: string | null;
    actualDeliveryDate?: string | null;
    podDate?: string | null;
    materialDetails: string;
    totalWeight: string;
    unloadingWeight?: string;
    freightAmount: string;
    grossProfit?: number;
    status: string;
    remarks?: string;
  };
  shipper: { companyName?: string } | null;
  vehicle: { vehicleNumber?: string; vehicleType?: string } | null;
  driver: { driverName?: string; mobile?: string } | null;
  owner: { ownerName?: string; mobile?: string } | null;
  documents: { id: number; documentType: string; fileName: string; uploadedAt: string }[];
}

function StagePill({ label }: { label: string }) {
  const cls =
    label === "Loading Completed" ||
    label === "Unloading Completed" ||
    label === "POD Approved"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : label === "POD Uploaded" || label === "In Transit"
      ? "bg-sky-50 text-sky-700 border-sky-200"
      : label === "Loading Pending" ||
        label === "Unloading Pending" ||
        label === "POD Pending"
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : "bg-slate-100 text-slate-600 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

export function LoadingUnloadingDashboardSection({
  summary,
  tripActivity,
  filterOptions,
  onDashboardUpdated,
}: {
  summary: LoadingUnloadingSummary;
  tripActivity: TripActivityRow[];
  filterOptions: {
    shippers: { id: number; name: string }[];
    trucks: { id: number; vehicleNumber: string }[];
  };
  onDashboardUpdated: () => void;
}) {
  const { hasPermission, notify } = useApp();
  const [activeCard, setActiveCard] = useState<ActivityCardKey>("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [truckFilter, setTruckFilter] = useState("");
  const [shipperFilter, setShipperFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tripDetail, setTripDetail] = useState<TripModalDetail | null>(null);
  const [editForm, setEditForm] = useState({
    lrNumber: "",
    status: "Truck Allocated",
    loadingDate: "",
    unloadingDate: "",
    actualDeliveryDate: "",
    unloadingWeight: "",
    podDate: "",
    remarks: "",
  });

  const cards: {
    key: ActivityCardKey;
    label: string;
    count: number;
    subtext?: string;
    tone: "slate" | "amber" | "emerald" | "sky" | "red";
    icon: React.ReactNode;
  }[] = [
    {
      key: "ALL",
      label: "Total Loads",
      count: summary.totalLoads,
      subtext:
        summary.unallocatedLoads && summary.unallocatedLoads > 0
          ? `+${summary.unallocatedLoads} unallocated`
          : "Active trips",
      tone: "slate",
      icon: <Truck className="h-4 w-4" />,
    },
    {
      key: "LOADING_PENDING",
      label: "Loading Pending",
      count: summary.loadingPending,
      tone: "amber",
      icon: <Clock className="h-4 w-4" />,
    },
    {
      key: "LOADING_COMPLETED",
      label: "Loading Completed",
      count: summary.loadingCompleted,
      tone: "emerald",
      icon: <PackageCheck className="h-4 w-4" />,
    },
    {
      key: "IN_TRANSIT",
      label: "In Transit",
      count: summary.inTransit,
      tone: "sky",
      icon: <Navigation className="h-4 w-4" />,
    },
    {
      key: "UNLOADING_PENDING",
      label: "Unloading Pending",
      count: summary.unloadingPending,
      tone: "amber",
      icon: <Clock className="h-4 w-4" />,
    },
    {
      key: "UNLOADING_COMPLETED",
      label: "Unloading Completed",
      count: summary.unloadingCompleted,
      tone: "emerald",
      icon: <CheckCircle2 className="h-4 w-4" />,
    },
    {
      key: "POD_PENDING",
      label: "POD Pending",
      count: summary.podPending,
      tone: "red",
      icon: <ClipboardCheck className="h-4 w-4" />,
    },
    {
      key: "POD_UPLOADED",
      label: "POD Uploaded",
      count: summary.podUploaded,
      tone: "sky",
      icon: <Upload className="h-4 w-4" />,
    },
    {
      key: "POD_APPROVED",
      label: "POD Approved",
      count: summary.podApproved,
      tone: "emerald",
      icon: <FileCheck2 className="h-4 w-4" />,
    },
  ];

  const filteredTrips = useMemo(() => {
    const truckQ = truckFilter.trim().toUpperCase();
    return tripActivity.filter((row) => {
      if (activeCard === "LOADING_PENDING" && row.loadingStatus !== "Loading Pending") {
        return false;
      }
      if (activeCard === "LOADING_COMPLETED" && row.loadingStatus !== "Loading Completed") {
        return false;
      }
      if (activeCard === "IN_TRANSIT" && row.tripStatus !== "In Transit") {
        return false;
      }
      if (activeCard === "UNLOADING_PENDING" && row.unloadingStatus !== "Unloading Pending") {
        return false;
      }
      if (activeCard === "UNLOADING_COMPLETED" && row.unloadingStatus !== "Unloading Completed") {
        return false;
      }
      if (activeCard === "POD_PENDING" && row.podStatus !== "POD Pending") {
        return false;
      }
      if (activeCard === "POD_UPLOADED" && row.podStatus !== "POD Uploaded") {
        return false;
      }
      if (activeCard === "POD_APPROVED" && row.podStatus !== "POD Approved") {
        return false;
      }

      if (dateFilter) {
        const matchesDate =
          row.date === dateFilter ||
          row.loadingDate === dateFilter ||
          row.unloadingDate === dateFilter ||
          row.actualDeliveryDate === dateFilter ||
          row.podUploadDate === dateFilter;
        if (!matchesDate) return false;
      }

      if (truckQ && !row.truckNumber.toUpperCase().includes(truckQ)) {
        return false;
      }

      if (shipperFilter !== "ALL" && String(row.shipperId) !== shipperFilter) {
        return false;
      }

      if (statusFilter !== "ALL" && row.tripStatus !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [tripActivity, activeCard, dateFilter, truckFilter, shipperFilter, statusFilter]);

  const hasActiveFilters =
    activeCard !== "ALL" ||
    Boolean(dateFilter) ||
    Boolean(truckFilter.trim()) ||
    shipperFilter !== "ALL" ||
    statusFilter !== "ALL";

  function handleCardClick(key: ActivityCardKey) {
    setActiveCard((prev) => (prev === key && key !== "ALL" ? "ALL" : key));
    setStatusFilter("ALL");
    const tableEl = document.getElementById("trip-activity-table");
    if (tableEl) {
      tableEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function resetAllFilters() {
    setActiveCard("ALL");
    setDateFilter("");
    setTruckFilter("");
    setShipperFilter("ALL");
    setStatusFilter("ALL");
  }

  async function openTripModal(tripId: number) {
    setModalOpen(true);
    setModalLoading(true);
    try {
      const res = await fetch(`/api/trips/${tripId}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Unable to load trip details");
      const data: TripModalDetail = await res.json();
      setTripDetail(data);
      setEditForm({
        lrNumber: data.trip.lrNumber || "",
        status: data.trip.status,
        loadingDate: data.trip.loadingDate || "",
        unloadingDate: data.trip.unloadingDate || "",
        actualDeliveryDate: data.trip.actualDeliveryDate || "",
        unloadingWeight: data.trip.unloadingWeight || "",
        podDate: data.trip.podDate || "",
        remarks: data.trip.remarks || "",
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load trip", "error");
      setModalOpen(false);
    } finally {
      setModalLoading(false);
    }
  }

  async function patchTrip(payload: Record<string, unknown>, successMsg: string) {
    if (!tripDetail) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/trips/${tripDetail.trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      notify(successMsg);
      await openTripModal(tripDetail.trip.id);
      onDashboardUpdated();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTripForm(e: React.FormEvent) {
    e.preventDefault();
    await patchTrip(
      {
        lrNumber: editForm.lrNumber,
        status: editForm.status,
        loadingDate: editForm.loadingDate || null,
        unloadingDate: editForm.unloadingDate || null,
        actualDeliveryDate: editForm.actualDeliveryDate || null,
        unloadingWeight: editForm.unloadingWeight ? Number(editForm.unloadingWeight) : undefined,
        podDate: editForm.podDate || null,
        remarks: editForm.remarks,
      },
      "Trip loading, unloading & POD details updated."
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const activeCardMeta = cards.find((c) => c.key === activeCard);

  return (
    <section className="rounded-2xl border border-[#eae4d3] bg-white p-4 sm:p-5 shadow-xs space-y-5">
      {/* Section Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
            Loading &amp; Unloading Status
          </h2>
          <p className="text-xs text-slate-500">
            Live operational overview from Trip Management — click any card to filter trips below
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-[#fcfaf2] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Clear Filters
            </button>
          )}
          <Link
            href="/trips"
            className="inline-flex items-center gap-1 rounded-lg border border-[#fed7aa] bg-[#fff7ed] px-3 py-1.5 text-xs font-semibold text-[#c2410c] hover:bg-[#ffedd5]"
          >
            Full Trip Register <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 9 Live Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((card) => {
          const isSelected = activeCard === card.key;
          const toneClasses =
            card.tone === "emerald"
              ? "text-emerald-700 border-emerald-200/80"
              : card.tone === "sky"
              ? "text-sky-700 border-sky-200/80"
              : card.tone === "red"
              ? "text-red-700 border-red-200/80"
              : card.tone === "amber"
              ? "text-amber-700 border-amber-200/80"
              : "text-slate-900 border-slate-200";
          const iconBg =
            card.tone === "emerald"
              ? "bg-emerald-50 text-emerald-700"
              : card.tone === "sky"
              ? "bg-sky-50 text-sky-700"
              : card.tone === "red"
              ? "bg-red-50 text-red-700"
              : card.tone === "amber"
              ? "bg-amber-50 text-amber-700"
              : "bg-slate-100 text-slate-700";

          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleCardClick(card.key)}
              className={`group text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                isSelected
                  ? "border-[#c2410c] bg-[#fff7ed] ring-2 ring-[#c2410c]/20 shadow-xs"
                  : `bg-white hover:border-[#fed7aa] hover:bg-[#fcfaf2] ${toneClasses}`
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 leading-tight">
                  {card.label}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconBg}`}
                >
                  {card.icon}
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span
                  className={`text-2xl font-extrabold tracking-tight ${
                    isSelected ? "text-[#c2410c]" : toneClasses.split(" ")[0]
                  }`}
                >
                  {card.count}
                </span>
                {card.subtext && (
                  <span className="text-[10px] font-medium text-slate-400 truncate">
                    {card.subtext}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Trip Activity Table & Filters */}
      <div id="trip-activity-table" className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">Trip Activity Table</h3>
            {activeCard !== "ALL" && activeCardMeta && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#c2410c] px-2.5 py-0.5 text-[11px] font-bold text-white">
                {activeCardMeta.label} ({filteredTrips.length})
              </span>
            )}
            <span className="text-xs text-slate-500">
              Showing {filteredTrips.length} of {tripActivity.length} trip(s)
            </span>
          </div>
        </div>

        {/* 4 Filter Controls: Date, Truck Number, Shipper, Trip Status */}
        <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-[#fcfaf2] p-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <label className="mb-1 flex items-center gap-1 font-semibold text-slate-600">
              <Filter className="h-3 w-3" /> Date
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-600">Truck Number</label>
            <input
              type="text"
              list="dashboard-truck-options"
              value={truckFilter}
              onChange={(e) => setTruckFilter(e.target.value)}
              placeholder="Search truck e.g. TN01..."
              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs uppercase text-slate-800 placeholder:normal-case"
            />
            <datalist id="dashboard-truck-options">
              {filterOptions.trucks.map((v) => (
                <option key={v.id} value={v.vehicleNumber} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-600">Shipper</label>
            <select
              value={shipperFilter}
              onChange={(e) => setShipperFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="ALL">All Shippers</option>
              {filterOptions.shippers.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-600">Trip Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="ALL">All Trip Statuses</option>
              {TRIP_STATUSES.filter((s) => s !== "Cancelled").map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Desktop & Tablet Responsive Table (md+) */}
        {filteredTrips.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 py-10 text-center text-xs text-slate-500">
            No trips match the selected status or filters.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fcfaf2] text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">Date</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">LR Number</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">Truck Number</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">Shipper Name</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">Loading Location</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">Loading Status</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">Unloading Location</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">Unloading Status</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">POD Status</th>
                    <th className="border-b px-3 py-2.5 whitespace-nowrap">POD Upload Date</th>
                    <th className="border-b px-3 py-2.5 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTrips.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => openTripModal(row.id)}
                      className="hover:bg-[#fff7ed]/60 transition-colors cursor-pointer"
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 font-medium">
                        {row.date}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#c2410c]">{row.lrNumber}</div>
                        <div className="font-mono text-[10px] text-slate-400">{row.tripCode}</div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono font-semibold text-slate-900">
                        {row.truckNumber}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-800 min-w-[140px]">
                        {row.shipperName}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 min-w-[120px]">
                        {row.loadingLocation}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StagePill label={row.loadingStatus} />
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 min-w-[120px]">
                        {row.unloadingLocation}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StagePill label={row.unloadingStatus} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StagePill label={row.podStatus} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                        {row.podUploadDate || "-"}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openTripModal(row.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#fed7aa] bg-white px-2.5 py-1 text-xs font-semibold text-[#c2410c] hover:bg-[#fff7ed] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" /> View / Update
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (<md) */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {filteredTrips.map((row) => (
                <div
                  key={row.id}
                  onClick={() => openTripModal(row.id)}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5 cursor-pointer active:bg-[#fcfaf2]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-sm font-bold text-[#c2410c]">
                        {row.lrNumber}{" "}
                        <span className="text-[11px] font-normal text-slate-400">
                          ({row.tripCode})
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-800">{row.shipperName}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {row.truckNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">{row.date}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] rounded-lg bg-slate-50 p-2">
                    <div>
                      <span className="text-slate-400 block">Loading</span>
                      <span className="font-medium text-slate-800">{row.loadingLocation}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Unloading</span>
                      <span className="font-medium text-slate-800">{row.unloadingLocation}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <StagePill label={row.loadingStatus} />
                    <StagePill label={row.unloadingStatus} />
                    <StagePill label={row.podStatus} />
                    {row.podUploadDate && (
                      <span className="text-[11px] text-slate-500 ml-auto">
                        POD: {row.podUploadDate}
                      </span>
                    )}
                  </div>

                  <div className="flex justify-end pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openTripModal(row.id);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-[#fed7aa] bg-[#fff7ed] px-3 py-1 text-xs font-semibold text-[#c2410c]"
                    >
                      <Eye className="h-3.5 w-3.5" /> View / Update
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Complete Loading, Unloading & POD Details Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setTripDetail(null);
        }}
        title={
          tripDetail
            ? `Trip ${tripDetail.trip.lrNumber || tripDetail.trip.tripCode} — Loading, Unloading & POD Details`
            : "Trip Loading, Unloading & POD Details"
        }
        maxWidth="max-w-4xl"
      >
        {modalLoading || !tripDetail ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Loading trip operational details...
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-[#eae4d3] bg-[#fcfaf2] p-3">
              <div>
                <div className="text-slate-500">Shipper</div>
                <div className="font-bold text-slate-900">
                  {tripDetail.shipper?.companyName || "-"}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Truck &amp; Driver</div>
                <div className="font-mono font-bold text-slate-900">
                  {tripDetail.vehicle?.vehicleNumber || "-"}
                </div>
                <div className="text-[11px] text-slate-500">
                  {tripDetail.driver?.driverName || "-"} {tripDetail.driver?.mobile || ""}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Route</div>
                <div className="font-semibold text-slate-800">
                  {tripDetail.trip.loadingLocation} → {tripDetail.trip.unloadingLocation}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Current Status &amp; Freight</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={tripDetail.trip.status} />
                  <span className="font-bold text-slate-900">
                    {formatINR(tripDetail.trip.freightAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Operational & POD Action Bar */}
            {hasPermission("canManageTrips") && (
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">
                    Quick Loading, Unloading &amp; POD Actions
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        patchTrip(
                          {
                            status: "Loading Completed",
                            loadingDate: editForm.loadingDate || today,
                          },
                          "Marked Loading Completed."
                        )
                      }
                      className="rounded-md bg-[#c2410c] px-2.5 py-1.5 font-semibold text-white hover:bg-[#9a3412] cursor-pointer"
                    >
                      Loading Completed
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => patchTrip({ status: "In Transit" }, "Marked In Transit.")}
                      className="rounded-md bg-sky-600 px-2.5 py-1.5 font-semibold text-white hover:bg-sky-700 cursor-pointer"
                    >
                      In Transit
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        patchTrip({ status: "Unloading Pending" }, "Marked Unloading Pending.")
                      }
                      className="rounded-md bg-amber-600 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Unloading Pending
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        patchTrip(
                          {
                            status: "Delivered",
                            unloadingDate: editForm.unloadingDate || today,
                            actualDeliveryDate: editForm.actualDeliveryDate || today,
                          },
                          "Marked Unloading Completed (Delivered)."
                        )
                      }
                      className="rounded-md bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      Unloading Completed
                    </button>
                  </div>
                </div>

                {/* POD Status & Approval Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-600">POD Status:</span>
                    {tripDetail.trip.podApproved ? (
                      <StagePill label="POD Approved" />
                    ) : tripDetail.documents.some(
                        (d) => d.documentType === "Proof of Delivery (POD)"
                      ) || tripDetail.trip.podDate ? (
                      <StagePill label="POD Uploaded" />
                    ) : (
                      <StagePill label="POD Pending" />
                    )}
                    {tripDetail.trip.podApprovedDate && (
                      <span className="text-[11px] text-slate-500">
                        Approved: {tripDetail.trip.podApprovedDate}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        const nextVal = !Boolean(tripDetail.trip.podApproved);
                        patchTrip(
                          {
                            podApproved: nextVal,
                            podApprovedDate: nextVal ? today : null,
                          },
                          nextVal ? "POD Approved." : "POD Approval Removed."
                        );
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-bold cursor-pointer ${
                        tripDetail.trip.podApproved
                          ? "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {tripDetail.trip.podApproved ? "POD Approved (Undo)" : "Approve POD"}
                    </button>
                    <a
                      href={`/track?q=${encodeURIComponent(
                        tripDetail.trip.lrNumber ||
                          tripDetail.trip.publicTrackingCode ||
                          tripDetail.trip.tripCode
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-[#fed7aa] bg-white px-2.5 py-1 font-semibold text-[#c2410c] hover:bg-[#fff7ed]"
                    >
                      <Globe className="h-3.5 w-3.5" /> Track Page
                    </a>
                  </div>
                </div>

                {/* Editable Loading / Unloading / POD Dates & Details */}
                <form onSubmit={handleSaveTripForm} className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">LR Number</label>
                    <input
                      value={editForm.lrNumber}
                      onChange={(e) =>
                        setEditForm({ ...editForm, lrNumber: e.target.value.toUpperCase() })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">Trip Status</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      {TRIP_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">Loading Date</label>
                    <input
                      type="date"
                      value={editForm.loadingDate}
                      onChange={(e) => setEditForm({ ...editForm, loadingDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Unloading Date
                    </label>
                    <input
                      type="date"
                      value={editForm.unloadingDate}
                      onChange={(e) =>
                        setEditForm({ ...editForm, unloadingDate: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Actual Delivery Date
                    </label>
                    <input
                      type="date"
                      value={editForm.actualDeliveryDate}
                      onChange={(e) =>
                        setEditForm({ ...editForm, actualDeliveryDate: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Unloading Weight (T)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editForm.unloadingWeight}
                      onChange={(e) =>
                        setEditForm({ ...editForm, unloadingWeight: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">POD Date</label>
                    <input
                      type="date"
                      value={editForm.podDate}
                      onChange={(e) => setEditForm({ ...editForm, podDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-slate-600">Remarks</label>
                    <input
                      value={editForm.remarks}
                      onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-3 flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-[#c2410c] px-4 py-1.5 font-semibold text-white hover:bg-[#9a3412] cursor-pointer"
                    >
                      {saving ? "Saving..." : "Save Trip Updates"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Inline POD & Trip Documents Upload / Preview */}
            <DocumentManager
              entityType="TRIP"
              entityId={tripDetail.trip.id}
              onChanged={() => {
                openTripModal(tripDetail.trip.id);
                onDashboardUpdated();
              }}
            />
          </div>
        )}
      </Modal>
    </section>
  );
}
