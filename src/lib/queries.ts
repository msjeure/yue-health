// Shared database reads used by several pages.
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ClinicianProfile } from "./matching";
import type { PastVisit } from "./medicare";

/** Referral statuses that occupy a slot in a clinician's caseload. */
export const OPEN_CASE_STATUSES = ["MATCHED", "SCHEDULED", "ACTIVE"] as const;

export async function caseloadByClinician(): Promise<Map<string, number>> {
  const rows = await db
    .select({ clinicianId: schema.referrals.assignedClinicianId, n: sql<number>`count(*)::int` })
    .from(schema.referrals)
    .where(inArray(schema.referrals.status, [...OPEN_CASE_STATUSES]))
    .groupBy(schema.referrals.assignedClinicianId);
  return new Map(rows.filter((r) => r.clinicianId).map((r) => [r.clinicianId as string, r.n]));
}

export async function clinicianProfiles(): Promise<(ClinicianProfile & { displayNameZh: string | null; credential: string; inPersonLocation: string | null })[]> {
  const [rows, caseload] = await Promise.all([db.select().from(schema.clinicians), caseloadByClinician()]);
  return rows.map((c) => ({
    id: c.id,
    displayName: c.displayName,
    displayNameZh: c.displayNameZh,
    credential: c.credential,
    inPersonLocation: c.inPersonLocation,
    licenseStates: c.licenseStates,
    languages: c.languages,
    payers: c.payers,
    specialties: c.specialties,
    modes: c.modes,
    weeklyCapacity: c.weeklyCapacity,
    activeCaseload: caseload.get(c.id) ?? 0,
    acceptingNew: c.acceptingNew,
  }));
}

export async function visitHistory(patientId: string): Promise<PastVisit[]> {
  const rows = await db
    .select({ startsAt: schema.appointments.startsAt, mode: schema.appointments.mode, status: schema.appointments.status })
    .from(schema.appointments)
    .where(and(eq(schema.appointments.patientId, patientId)));
  return rows.map((r) => ({ date: r.startsAt, mode: r.mode, completed: r.status === "COMPLETED" }));
}
