import { auditLogs } from "@/db/schema";
import type { AppDatabase } from "@/db";
import type { SessionUser } from "@/lib/auth";

export async function logAudit(
  db: AppDatabase,
  params: {
    user: Pick<SessionUser, "id" | "name">;
    action: string;
    entityType: string;
    entityId?: number | null;
    entityCode?: string;
    summary: string;
  }
) {
  await db.insert(auditLogs).values({
    userId: params.user.id,
    userName: params.user.name,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    entityCode: params.entityCode ?? "",
    summary: params.summary,
  });
}
