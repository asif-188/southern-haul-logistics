import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";

const profilePatchSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional().default(""),
  designation: z.string().optional().default(""),
  companyName: z.string().optional().default(""),
  address: z.string().optional().default(""),
  landmark: z.string().optional().default(""),
});

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const current = await requireUser();
    const body = profilePatchSchema.parse(await req.json());
    const db = await getDb();

    const [updated] = await db
      .update(users)
      .set({
        name: body.name.trim(),
        email: body.email.trim().toLowerCase(),
        phone: body.phone.trim(),
        designation: body.designation.trim(),
        companyName: body.companyName.trim(),
        address: body.address.trim(),
        landmark: body.landmark.trim(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, current.id))
      .returning({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        phone: users.phone,
        designation: users.designation,
        companyName: users.companyName,
        address: users.address,
        landmark: users.landmark,
        role: users.role,
      });

    await logAudit(db, {
      user: current,
      action: "UPDATE",
      entityType: "PROFILE",
      entityId: updated.id,
      entityCode: updated.email,
      summary: `Updated profile details for ${updated.name}`,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
