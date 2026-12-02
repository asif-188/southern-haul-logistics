import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import {
  decryptLoginPassword,
  encryptLoginPassword,
  generateServerPassword,
} from "@/lib/credentials.server";

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  username: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  password: z.string().optional(),
  regeneratePassword: z.boolean().optional(),
  isActive: z.boolean().optional(),
  permissions: z
    .object({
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
    })
    .optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const userId = Number(id);
    if (!Number.isInteger(userId)) throw new ApiError("Invalid user ID", 400);

    const body = updateUserSchema.parse(await req.json());
    const db = await getDb();

    const [existing] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!existing) throw new ApiError("User not found", 404);

    if (existing.role === "ADMIN" && body.isActive === false) {
      throw new ApiError("Cannot deactivate the sole Administrator account.", 400);
    }

    const updateValues: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (body.name !== undefined) updateValues.name = body.name.trim();
    if (body.email !== undefined) updateValues.email = body.email.trim().toLowerCase();
    if (body.phone !== undefined) updateValues.phone = body.phone.trim();

    if (body.username !== undefined) {
      const normalizedUname = body.username.trim().toLowerCase();
      if (normalizedUname) {
        const [dup] = await db
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              sql`LOWER(${users.username}) = ${normalizedUname}`,
              ne(users.id, userId)
            )
          )
          .limit(1);
        if (dup) {
          throw new ApiError("Username is already in use by another account.", 400);
        }
      }
      updateValues.username = normalizedUname;
    }

    let nextPlainPassword: string | undefined;
    if (body.regeneratePassword) {
      nextPlainPassword = generateServerPassword(10);
    } else if (body.password && body.password.trim().length > 0) {
      if (body.password.trim().length < 6) {
        throw new ApiError("Password must be at least 6 characters.", 400);
      }
      nextPlainPassword = body.password.trim();
    }

    if (nextPlainPassword) {
      updateValues.passwordHash = await bcrypt.hash(nextPlainPassword, 10);
      updateValues.loginPasswordEnc = encryptLoginPassword(nextPlainPassword);
    }

    if (body.isActive !== undefined && existing.role !== "ADMIN") {
      updateValues.isActive = body.isActive;
    }
    if (body.permissions !== undefined && existing.role !== "ADMIN") {
      updateValues.permissions = body.permissions;
    }

    const [updated] = await db
      .update(users)
      .set(updateValues)
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        phone: users.phone,
        loginPasswordEnc: users.loginPasswordEnc,
        role: users.role,
        isActive: users.isActive,
        permissions: users.permissions,
        updatedAt: users.updatedAt,
      });

    await logAudit(db, {
      user: admin,
      action: "UPDATE",
      entityType: "USER",
      entityId: updated.id,
      entityCode: updated.username || updated.email,
      summary: `Updated user ${updated.name} (${updated.role})`,
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        name: updated.name,
        username: updated.username || "",
        email: updated.email,
        phone: updated.phone || "",
        loginPassword: nextPlainPassword ?? decryptLoginPassword(updated.loginPasswordEnc),
        role: updated.role,
        isActive: updated.isActive,
        permissions: updated.permissions,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const userId = Number(id);
    if (!Number.isInteger(userId)) throw new ApiError("Invalid user ID", 400);

    const db = await getDb();
    const [existing] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!existing) throw new ApiError("User not found", 404);
    if (existing.role === "ADMIN") {
      throw new ApiError("Cannot delete the Administrator account.", 400);
    }

    await db.delete(users).where(eq(users.id, userId));
    await logAudit(db, {
      user: admin,
      action: "DELETE",
      entityType: "USER",
      entityId: userId,
      entityCode: existing.email,
      summary: `Deleted Creator account ${existing.name}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
