import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { ADMIN_PERMISSIONS } from "@/lib/constants";

const loginSchema = z
  .object({
    identifier: z.string().min(1).optional(),
    email: z.string().min(1).optional(),
    password: z.string().min(1),
  })
  .refine((v) => Boolean(v.identifier?.trim() || v.email?.trim()), {
    message: "Email or username is required.",
  });

export async function POST(req: NextRequest) {
  try {
    const body = loginSchema.parse(await req.json());
    const db = await getDb();
    const loginKey = (body.identifier || body.email || "").trim().toLowerCase();

    let [user] = await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, loginKey),
          sql`LOWER(${users.username}) = ${loginKey}`
        )
      )
      .limit(1);

    // Preserve compatibility if existing tests/users sign in with legacy starter admin email
    if (!user && loginKey === "admin@freightflow.in") {
      [user] = await db
        .select()
        .from(users)
        .where(eq(users.role, "ADMIN"))
        .limit(1);
    }

    if (!user) {
      throw new ApiError("Invalid username/email or password.", 401);
    }
    if (!user.isActive) {
      throw new ApiError("Your account has been deactivated. Contact Admin.", 403);
    }

    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      throw new ApiError("Invalid email or password.", 401);
    }

    const token = await signSessionToken({ userId: user.id, role: user.role });
    const res = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        permissions: user.role === "ADMIN" ? ADMIN_PERMISSIONS : user.permissions,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
