import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { ADMIN_PERMISSIONS, type CreatorPermissions } from "@/lib/constants";

export const SESSION_COOKIE_NAME = "ff_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET?.trim() || "freightflow-tms-fallback-dev-secret-change-me";
  return new TextEncoder().encode(secret);
}

export interface SessionUser {
  id: number;
  name: string;
  username: string;
  email: string;
  phone: string;
  designation: string;
  companyName: string;
  address: string;
  landmark: string;
  role: "ADMIN" | "CREATOR";
  isActive: boolean;
  permissions: CreatorPermissions;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function signSessionToken(payload: { userId: number; role: string }): Promise<string> {
  return new SignJWT({ userId: payload.userId, role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<{ userId: number; role: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.userId !== "number") return null;
    return { userId: payload.userId, role: String(payload.role || "CREATOR") };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const verified = await verifySessionToken(token);
  if (!verified) return null;

  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, verified.userId)).limit(1);
  if (!user || !user.isActive) return null;

  const role = user.role === "ADMIN" ? "ADMIN" : "CREATOR";
  return {
    id: user.id,
    name: user.name,
    username: user.username || "",
    email: user.email,
    phone: user.phone || "",
    designation: user.designation || "",
    companyName: user.companyName || "",
    address: user.address || "",
    landmark: user.landmark || "",
    role,
    isActive: user.isActive,
    permissions: role === "ADMIN" ? ADMIN_PERMISSIONS : user.permissions,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Authentication required. Please sign in.", 401);
  }
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") {
    throw new AuthError("Administrator access required.", 403);
  }
  return user;
}

export async function requirePermission(permission: keyof CreatorPermissions): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role === "ADMIN") return user;
  if (!user.permissions?.[permission]) {
    throw new AuthError(`Permission denied: missing ${permission}`, 403);
  }
  return user;
}
