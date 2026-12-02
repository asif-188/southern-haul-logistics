import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { documents } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import {
  deleteFromCloudStorage,
  downloadFromCloudStorage,
  uploadToCloudStorage,
  validateUploadFile,
} from "@/lib/storage";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser();
    const { id } = await context.params;
    const docId = Number(id);
    if (!Number.isInteger(docId)) throw new ApiError("Invalid document ID", 400);

    const db = await getDb();
    const [doc] = await db.select().from(documents).where(eq(documents.id, docId)).limit(1);
    if (!doc) throw new ApiError("Document not found", 404);

    const buffer = await downloadFromCloudStorage(doc.storageProvider, doc.storagePath);
    const { searchParams } = new URL(req.url);
    const disposition = searchParams.get("inline") === "1" ? "inline" : "attachment";

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Disposition": `${disposition}; filename="${encodeURIComponent(doc.fileName)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canUploadDocuments");
    const { id } = await context.params;
    const docId = Number(id);
    if (!Number.isInteger(docId)) throw new ApiError("Invalid document ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(documents).where(eq(documents.id, docId)).limit(1);
    if (!existing) throw new ApiError("Document not found", 404);

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ApiError("Replacement file is required", 400);

    validateUploadFile(file.name, file.type, file.size);
    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadToCloudStorage({
      entityType: existing.entityType,
      entityId: existing.entityId,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      buffer,
    });

    await deleteFromCloudStorage(existing.storageProvider, existing.storagePath);

    const [updated] = await db
      .update(documents)
      .set({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileSize: file.size,
        storageProvider: uploaded.provider,
        storagePath: uploaded.storagePath,
        uploadedById: user.id,
        updatedAt: new Date(),
      })
      .where(eq(documents.id, docId))
      .returning();

    await logAudit(db, {
      user,
      action: "UPDATE",
      entityType: existing.entityType,
      entityId: existing.entityId,
      entityCode: existing.documentType,
      summary: `Replaced document ${existing.fileName} with ${file.name}`,
    });

    return NextResponse.json({ document: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("canDeleteRecords");
    const { id } = await context.params;
    const docId = Number(id);
    if (!Number.isInteger(docId)) throw new ApiError("Invalid document ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(documents).where(eq(documents.id, docId)).limit(1);
    if (!existing) throw new ApiError("Document not found", 404);

    await deleteFromCloudStorage(existing.storageProvider, existing.storagePath);
    await db.delete(documents).where(eq(documents.id, docId));

    await logAudit(db, {
      user,
      action: "DELETE",
      entityType: existing.entityType,
      entityId: existing.entityId,
      entityCode: existing.documentType,
      summary: `Deleted document ${existing.fileName}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
