import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { DEFAULT_CREATOR_PERMISSIONS } from "@/lib/constants";
import {
  decryptLoginPassword,
  encryptLoginPassword,
  generateServerPassword,
  resolveUniqueUsername,
} from "@/lib/credentials.server";

const permissionsSchema = z.object({
  canManageLeads: z.boolean(),
  canManageShippers: z.boolean(),
  canManageTruckers: z.boolean(),
  canManageBrokers: z.boolean(),
  canManageLoads: z.boolean(),
  canManageTrips: z.boolean(),
  canUploadDocuments: z.boolean(),
  canCreateInvoices: z.boolean(),
  canCreateBills: z.boolean(),
  canRecordPayments: z.boolean(),
  canDeleteRecords: z.boolean(),
  canImportData: z.boolean(),
  canExportData: z.boolean(),
  canViewReports: z.boolean(),
});

const createUserSchema = z.object({
  name: z.string().min(2),
  username: z.string().optional().default(""),
  email: z.string().email(),
  phone: z.string().optional().default(""),
  password: z.string().optional().default(""),
  isActive: z.boolean().optional().default(true),
  permissions: permissionsSchema.optional(),
});

export async function GET() {
  try {
    const current = await requireUser();
    const db = await getDb();
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        phone: users.phone,
        loginPasswordEnc: users.loginPasswordEnc,
        role: users.role,
        isActive: users.isActive,
        permissions: users.permissions,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .orderBy(asc(users.id));

    // Non-admin only sees basic id/name list for assignment dropdowns
    if (current.role !== "ADMIN") {
      return NextResponse.json({
        users: rows.map((u) => ({ id: u.id, name: u.name, role: u.role, isActive: u.isActive })),
      });
    }

    return NextResponse.json({
      users: rows.map((u) => ({
        id: u.id,
        name: u.name,
        username: u.username || "",
        email: u.email,
        phone: u.phone || "",
        loginPassword: decryptLoginPassword(u.loginPasswordEnc),
        role: u.role,
        isActive: u.isActive,
        permissions: u.permissions,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = createUserSchema.parse(await req.json());
    const db = await getDb();

    const normalizedEmail = body.email.trim().toLowerCase();
    const [existingEmail] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existingEmail) {
      throw new ApiError("A user with this email address already exists.", 400);
    }

    const requestedUsername = body.username?.trim().toLowerCase();
    if (requestedUsername) {
      const [existingUname] = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`LOWER(${users.username}) = ${requestedUsername}`)
        .limit(1);
      if (existingUname) {
        throw new ApiError("Username is already in use. Choose another or leave blank to auto-generate.", 400);
      }
    }

    const finalUsername =
      requestedUsername ||
      (await resolveUniqueUsername(db, undefined, body.name, normalizedEmail));

    const plainPassword =
      body.password && body.password.trim().length >= 6
        ? body.password.trim()
        : generateServerPassword(10);

    const passwordHash = await bcrypt.hash(plainPassword, 10);
    const loginPasswordEnc = encryptLoginPassword(plainPassword);

    const [created] = await db
      .insert(users)
      .values({
        name: body.name.trim(),
        username: finalUsername,
        email: normalizedEmail,
        phone: body.phone.trim(),
        passwordHash,
        loginPasswordEnc,
        role: "CREATOR", // Strictly enforce only one Admin account
        isActive: body.isActive,
        permissions: body.permissions ?? DEFAULT_CREATOR_PERMISSIONS,
      })
      .returning({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
        permissions: users.permissions,
        createdAt: users.createdAt,
      });

    if (!created) throw new ApiError("Failed to create user.", 500);

    await logAudit(db, {
      user: admin,
      action: "CREATE",
      entityType: "USER",
      entityId: created.id,
      entityCode: created.username || created.email,
      summary: `Created Creator account ${created.name} (username: ${created.username}, email: ${created.email})`,
    });

    return NextResponse.json(
      {
        user: {
          ...created,
          loginPassword: plainPassword,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
