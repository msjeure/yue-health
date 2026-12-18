import { db, schema } from "@/db";

export type AuditAction = "VIEW" | "CREATE" | "UPDATE" | "ASSIGN" | "SCHEDULE" | "NOTIFY" | "LOGIN" | "LOGIN_FAILED";

/**
 * Record who touched PHI. Call this from every server action or page that
 * reads or changes a patient's record. The table is append-only by convention;
 * in production, also revoke UPDATE/DELETE on it from the app's DB role.
 */
export async function audit(entry: {
  userId: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  patientId?: string | null;
}) {
  await db.insert(schema.auditLogs).values({
    userId: entry.userId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    patientId: entry.patientId ?? null,
  });
}
