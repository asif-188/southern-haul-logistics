import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { ALLOWED_UPLOAD_EXTENSIONS, ALLOWED_UPLOAD_MIMES } from "@/lib/constants";

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export type StorageProvider = "SUPABASE" | "LOCAL_VAULT";

function getSupabaseClient() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return {
    client: createClient(url, key, { auth: { persistSession: false } }),
    bucket: process.env.SUPABASE_STORAGE_BUCKET?.trim() || "tms-documents",
  };
}

export function getStorageProviderName(): StorageProvider {
  return getSupabaseClient() ? "SUPABASE" : "LOCAL_VAULT";
}

function getLocalVaultRoot(): string {
  const tmpVault = path.join(os.tmpdir(), "freightflow-vault");
  const isServerless = Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  const explicit = process.env.LOCAL_STORAGE_DIR?.trim();
  if (explicit) {
    const abs = path.resolve(process.cwd(), explicit);
    const tmpRoot = path.resolve(os.tmpdir());
    const inTmp =
      abs === tmpRoot ||
      abs.startsWith(tmpRoot + path.sep) ||
      abs.startsWith("/tmp/");
    if (!isServerless || inTmp) {
      return abs;
    }
    return tmpVault;
  }
  if (isServerless) {
    return tmpVault;
  }
  return path.resolve(process.cwd(), ".data/vault");
}

export function validateUploadFile(fileName: string, mimeType: string, size: number) {
  const ext = path.extname(fileName).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
    throw new Error(`Unsupported file extension (${ext}). Allowed: ${ALLOWED_UPLOAD_EXTENSIONS.join(", ")}`);
  }
  if (mimeType && !ALLOWED_UPLOAD_MIMES.includes(mimeType) && !mimeType.startsWith("image/")) {
    throw new Error(`Unsupported MIME type (${mimeType}).`);
  }
  if (size <= 0 || size > MAX_FILE_SIZE_BYTES) {
    throw new Error("File size must be between 1 byte and 15 MB.");
  }
}

export async function uploadToCloudStorage(params: {
  entityType: string;
  entityId: number;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ provider: StorageProvider; storagePath: string }> {
  const safeName = path.basename(params.fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `${params.entityType.toLowerCase()}/${params.entityId}/${crypto.randomUUID()}-${safeName}`;

  const sb = getSupabaseClient();
  if (sb) {
    // Ensure private bucket exists
    const { data: buckets } = await sb.client.storage.listBuckets();
    if (!buckets?.some((b) => b.name === sb.bucket)) {
      await sb.client.storage.createBucket(sb.bucket, { public: false });
    }
    const { error } = await sb.client.storage
      .from(sb.bucket)
      .upload(key, params.buffer, { contentType: params.mimeType, upsert: false });
    if (error) {
      throw new Error(`Cloud storage upload failed: ${error.message}`);
    }
    return { provider: "SUPABASE", storagePath: key };
  }

  // Private local object vault (outside public webroot, never stored in database)
  const vaultRoot = getLocalVaultRoot();
  const fullPath = path.resolve(vaultRoot, key);
  if (!fullPath.startsWith(vaultRoot)) {
    throw new Error("Invalid storage path");
  }
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);
  return { provider: "LOCAL_VAULT", storagePath: key };
}

export async function downloadFromCloudStorage(
  provider: string,
  storagePath: string
): Promise<Buffer> {
  if (provider === "SUPABASE") {
    const sb = getSupabaseClient();
    if (!sb) throw new Error("Supabase Storage credentials are not configured.");
    const { data, error } = await sb.client.storage.from(sb.bucket).download(storagePath);
    if (error || !data) {
      throw new Error(`Failed to fetch document from cloud storage: ${error?.message ?? "Not found"}`);
    }
    const arrBuf = await data.arrayBuffer();
    return Buffer.from(arrBuf);
  }

  const vaultRoot = getLocalVaultRoot();
  const fullPath = path.resolve(vaultRoot, storagePath);
  if (!fullPath.startsWith(vaultRoot)) {
    throw new Error("Invalid storage path");
  }
  return fs.readFile(fullPath);
}

export async function deleteFromCloudStorage(
  provider: string,
  storagePath: string
): Promise<void> {
  if (provider === "SUPABASE") {
    const sb = getSupabaseClient();
    if (!sb) return;
    await sb.client.storage.from(sb.bucket).remove([storagePath]);
    return;
  }

  const vaultRoot = getLocalVaultRoot();
  const fullPath = path.resolve(vaultRoot, storagePath);
  if (!fullPath.startsWith(vaultRoot)) return;
  await fs.unlink(fullPath).catch(() => undefined);
}
