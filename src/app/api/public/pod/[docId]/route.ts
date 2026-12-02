import { NextRequest, NextResponse } from "next/server";
import { and, eq, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { documents, trips } from "@/db/schema";
import { downloadFromCloudStorage } from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ docId: string }> }
) {
  try {
    const { docId } = await context.params;
    const id = Number(docId);
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toUpperCase();

    if (!Number.isInteger(id) || id <= 0 || !q) {
      return NextResponse.json({ error: "Tracking reference required." }, { status: 400 });
    }

    const db = await getDb();
    const [trip] = await db
      .select({
        id: trips.id,
        podPublicEnabled: trips.podPublicEnabled,
        status: trips.status,
      })
      .from(trips)
      .where(
        or(
          sql`UPPER(${trips.lrNumber}) = ${q}`,
          sql`UPPER(${trips.tripCode}) = ${q}`,
          sql`UPPER(${trips.publicTrackingCode}) = ${q}`
        )
      )
      .limit(1);

    if (!trip || !trip.podPublicEnabled || trip.status === "Cancelled") {
      return NextResponse.json({ error: "POD access not authorized." }, { status: 403 });
    }

    const [doc] = await db
      .select()
      .from(documents)
      .where(
        and(
          eq(documents.id, id),
          eq(documents.entityType, "TRIP"),
          eq(documents.entityId, trip.id)
        )
      )
      .limit(1);

    if (!doc) {
      return NextResponse.json({ error: "POD document not found." }, { status: 404 });
    }

    const docTypeLower = (doc.documentType || "").toLowerCase();
    if (!docTypeLower.includes("pod") && !docTypeLower.includes("proof of delivery")) {
      return NextResponse.json(
        { error: "Only Proof of Delivery documents are accessible publicly." },
        { status: 403 }
      );
    }

    const buffer = await downloadFromCloudStorage(doc.storageProvider, doc.storagePath);
    const disposition = searchParams.get("inline") === "1" ? "inline" : "attachment";

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Disposition": `${disposition}; filename="${encodeURIComponent(doc.fileName)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/public/pod/[docId] error:", err);
    return NextResponse.json({ error: "Unable to retrieve POD document." }, { status: 500 });
  }
}
