import crypto from "node:crypto";
import { and, ne, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { users } from "@/db/schema";
import { suggestUsername } from "./credentials";

function getAesKey(): Buffer {
  const secret =
    process.env.AUTH_SECRET?.trim() || "freightflow-tms-fallback-dev-secret-change-me";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptLoginPassword(plain: string): string {
  const text = plain.trim();
  if (!text) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptLoginPassword(cipherText: string | null | undefined): string {
  if (!cipherText || !cipherText.startsWith("enc:v1:")) return "";
  try {
    const parts = cipherText.split(":");
    if (parts.length !== 5) return "";
    const iv = Buffer.from(parts[2], "base64");
    const tag = Buffer.from(parts[3], "base64");
    const encrypted = Buffer.from(parts[4], "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getAesKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function generateServerPassword(length = 10): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%!";
  const all = upper + lower + digits + symbols;

  const pick = (pool: string) => pool[crypto.randomInt(0, pool.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export async function resolveUniqueUsername(
  db: AppDatabase,
  preferred: string | undefined,
  name: string,
  email: string,
  excludeUserId?: number
): Promise<string> {
  const base = suggestUsername(preferred?.trim() || name, preferred?.trim() ? "" : email);
  let candidate = base;
  for (let i = 0; i < 20; i++) {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(
        excludeUserId
          ? and(
              sql`LOWER(${users.username}) = ${candidate.toLowerCase()}`,
              ne(users.id, excludeUserId)
            )
          : sql`LOWER(${users.username}) = ${candidate.toLowerCase()}`
      )
      .limit(1);
    if (existing.length === 0) return candidate;
    candidate = `${base}${i + 2}`;
  }
  return `${base}${crypto.randomInt(100, 999)}`;
}
