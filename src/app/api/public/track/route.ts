import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { documents, loads, shippers, trips, vehicles } from "@/db/schema";

const PUBLIC_MILESTONES = [
  "Booked",
  "Truck Allocated",
  "Loading Completed",
  "In Transit",
  "Reached Destination",
  "Delivered",
] as const;

function mapStatusToStageIndex(status: string): number {
  const s = status.toLowerCase();
  if (s === "delivered" || s === "completed") return 5;
  if (s === "reached destination" || s === "unloading pending") return 4;
  if (s === "in transit") return 3;
  if (s === "loading completed") return 2;
  if (s === "truck allocated" || s === "loading pending") return 1;
  return 0; // Truck Pending / New -> Booked
}

function formatPublicStatusLabel(status: string): string {
  const idx = mapStatusToStageIndex(status);
  if (status === "Cancelled") return "Cancelled";
  return PUBLIC_MILESTONES[idx];
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawQuery = (searchParams.get("q") || "").trim();
    if (!rawQuery) {
      return NextResponse.json(
        { error: "Please enter an LR Number, Trip ID, or Tracking Reference." },
        { status: 400 }
      );
    }

    const qUpper = rawQuery.toUpperCase();
    const db = await getDb();

    // Strict customer-safe column selection: excludes all financial/rate/internal fields
    const rows = await db
      .select({
        id: trips.id,
        tripCode: trips.tripCode,
        publicTrackingCode: trips.publicTrackingCode,
        podPublicEnabled: trips.podPublicEnabled,
        lrNumber: trips.lrNumber,
        loadCode: loads.loadCode,
        shipperCode: shippers.customerCode,
        shipperName: shippers.companyName,
        vehicleNumber: vehicles.vehicleNumber,
        vehicleType: vehicles.vehicleType,
        loadingLocation: trips.loadingLocation,
        unloadingLocation: trips.unloadingLocation,
        loadingDate: trips.loadingDate,
        unloadingDate: trips.unloadingDate,
        expectedDeliveryDate: trips.expectedDeliveryDate,
        actualDeliveryDate: trips.actualDeliveryDate,
        materialDetails: trips.materialDetails,
        totalWeight: trips.totalWeight,
        packageCount: trips.packageCount,
        status: trips.status,
      })
      .from(trips)
      .leftJoin(loads, eq(trips.loadId, loads.id))
      .leftJoin(shippers, eq(trips.shipperId, shippers.id))
      .leftJoin(vehicles, eq(trips.vehicleId, vehicles.id))
      .where(
        or(
          sql`UPPER(${trips.lrNumber}) = ${qUpper}`,
          sql`UPPER(${trips.tripCode}) = ${qUpper}`,
          sql`UPPER(${trips.publicTrackingCode}) = ${qUpper}`
        )
      )
      .orderBy(desc(trips.id))
      .limit(1);

    const trip = rows[0];
    if (!trip) {
      return NextResponse.json(
        {
          error:
            "No shipment found matching that LR Number, Trip ID, or Tracking Reference. Please check and try again.",
        },
        { status: 404 }
      );
    }

    const isCancelled = trip.status === "Cancelled";
    const stageIndex = mapStatusToStageIndex(trip.status);
    const milestones = PUBLIC_MILESTONES.map((label, idx) => ({
      step: label,
      completed: !isCancelled && idx <= stageIndex,
      current: !isCancelled && idx === stageIndex,
    }));

    // Only expose Proof of Delivery (POD) documents when authorized for public tracking
    let podDocuments: {
      id: number;
      fileName: string;
      uploadedAt: string;
      viewUrl: string;
      downloadUrl: string;
    }[] = [];

    if (trip.podPublicEnabled && !isCancelled) {
      const tripDocs = await db
        .select({
          id: documents.id,
          documentType: documents.documentType,
          fileName: documents.fileName,
          uploadedAt: documents.uploadedAt,
        })
        .from(documents)
        .where(and(eq(documents.entityType, "TRIP"), eq(documents.entityId, trip.id)))
        .orderBy(desc(documents.id));

      podDocuments = tripDocs
        .filter((d) => {
          const dt = (d.documentType || "").toLowerCase();
          return dt.includes("pod") || dt.includes("proof of delivery");
        })
        .map((d) => ({
          id: d.id,
          fileName: d.fileName,
          uploadedAt: d.uploadedAt.toISOString(),
          viewUrl: `/api/public/pod/${d.id}?q=${encodeURIComponent(rawQuery)}&inline=1`,
          downloadUrl: `/api/public/pod/${d.id}?q=${encodeURIComponent(rawQuery)}`,
        }));
    }

    return NextResponse.json({
      shipment: {
        trackingReference: trip.publicTrackingCode || `SHL-${trip.tripCode}`,
        tripCode: trip.tripCode,
        lrNumber: trip.lrNumber || "",
        loadReference: trip.loadCode || "",
        shipperReference: trip.shipperCode
          ? `${trip.shipperCode} — ${trip.shipperName || ""}`
          : trip.shipperName || "",
        vehicleNumber: trip.vehicleNumber || "-",
        vehicleType: trip.vehicleType || "",
        material: trip.materialDetails || "-",
        weightTons: trip.totalWeight,
        packageCount: trip.packageCount,
        origin: trip.loadingLocation,
        destination: trip.unloadingLocation,
        loadingDate: trip.loadingDate,
        unloadingDate: trip.unloadingDate,
        estimatedDeliveryDate: trip.expectedDeliveryDate,
        actualDeliveryDate: trip.actualDeliveryDate,
        status: formatPublicStatusLabel(trip.status),
        rawStatus: trip.status,
        cancelled: isCancelled,
        podAuthorized: Boolean(trip.podPublicEnabled),
        milestones,
        podDocuments,
      },
    });
  } catch (err) {
    console.error("GET /api/public/track error:", err);
    return NextResponse.json({ error: "Unable to track shipment at this moment." }, { status: 500 });
  }
}
