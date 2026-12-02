import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { documents, users } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { uploadToCloudStorage, validateUploadFile } from "@/lib/storage";

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get("entityType")?.toUpperCase();
    const entityIdParam = searchParams.get("entityId");

    const db = await getDb();
    const conditions = [];
    if (entityType) conditions.push(eq(documents.entityType, entityType));
    if (entityIdParam) {
      const entityId = Number(entityIdParam);
      if (Number.isInteger(entityId)) conditions.push(eq(documents.entityId, entityId));
    }

    const rows = await db
      .select({
        id: documents.id,
        entityType: documents.entityType,
        entityId: documents.entityId,
        documentType: documents.documentType,
        fileName: documents.fileName,
        mimeType: documents.mimeType,
        fileSize: documents.fileSize,
        storageProvider: documents.storageProvider,
        uploadedById: documents.uploadedById,
        uploadedByName: users.name,
        uploadedAt: documents.uploadedAt,
      })
      .from(documents)
      .leftJoin(users, eq(documents.uploadedById, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(documents.uploadedAt));

    return NextResponse.json({ documents: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canUploadDocuments");
    const formData = await req.formData();

    const entityType = String(formData.get("entityType") || "").toUpperCase().trim();
    const entityId = Number(formData.get("entityId"));
    const documentType = String(formData.get("documentType") || "Other Documents").trim();

    if (!entityType || !Number.isInteger(entityId) || entityId <= 0) {
      throw new ApiError("Valid entityType and entityId are required.", 400);
    }

    const files = formData.getAll("files").filter((f): f is File => f instanceof File);
    if (files.length === 0) {
      const single = formData.get("file");
      if (single instanceof File) files.push(single);
    }
    if (files.length === 0) {
      throw new ApiError("At least one file is required.", 400);
    }

    const db = await getDb();
    const createdDocs = [];

    for (const file of files) {
      validateUploadFile(file.name, file.type, file.size);
      const buffer = Buffer.from(await file.arrayBuffer());
      const uploaded = await uploadToCloudStorage({
        entityType,
        entityId,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        buffer,
      });

      const [doc] = await db
        .insert(documents)
        .values({
          entityType,
          entityId,
          documentType,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          fileSize: file.size,
          storageProvider: uploaded.provider,
          storagePath: uploaded.storagePath,
          uploadedById: user.id,
        })
        .returning();

      createdDocs.push(doc);
    }

    await logAudit(db, {
      user,
      action: "UPLOAD",
      entityType,
      entityId,
      entityCode: documentType,
      summary: `Uploaded ${createdDocs.length} document(s) (${documentType}) for ${entityType} #${entityId}`,
    });

    return NextResponse.json({ documents: createdDocs }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
