"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { appointmentStatusEnum, referralStatusEnum } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireSession } from "@/lib/auth/session";
import { VISIT_MODES } from "@/lib/enums";
import { matchClinicians } from "@/lib/matching";
import { composeNotice, consoleSmsProvider, type TemplateId } from "@/lib/notifications";
import { clinicianProfiles } from "@/lib/queries";
import { zonedLocalToUtc } from "@/lib/time";
import { loadReferralFor } from "./access";

const back: (id: string, msg?: string) => never = (id, msg) => {
  revalidatePath(`/referrals/${id}`);
  revalidatePath("/dashboard");
  redirect(`/referrals/${id}${msg ? `?msg=${msg}` : ""}`);
};

export async function assignClinician(formData: FormData) {
  const session = await requireSession(["COORDINATOR", "ADMIN"]);
  const referralId = String(formData.get("referralId"));
  const clinicianId = String(formData.get("clinicianId"));
  const referral = await loadReferralFor(session, referralId);

  // Re-check eligibility on the server: the page may be stale.
  const p = referral.patient;
  const result = matchClinicians(
    (await clinicianProfiles()).filter((c) => c.id === clinicianId),
    {
      patientState: p.state,
      payer: p.payer,
      preferredLanguage: p.preferredLanguage,
      otherLanguages: p.otherLanguages,
      reasons: referral.reasons,
      preferredModes: referral.preferredModes,
    },
  );
  if (result.ranked.length === 0) back(referralId, "not_eligible");

  await db
    .update(schema.referrals)
    .set({ assignedClinicianId: clinicianId, status: "MATCHED" })
    .where(eq(schema.referrals.id, referralId));
  await audit({ userId: session.sub, action: "ASSIGN", entityType: "referral", entityId: referralId, patientId: p.id });
  back(referralId, "assigned");
}

export async function updateStatus(formData: FormData) {
  const session = await requireSession(["COORDINATOR", "ADMIN", "CLINICIAN"]);
  const referralId = String(formData.get("referralId"));
  const status = z.enum(referralStatusEnum.enumValues).parse(formData.get("status"));
  const declineReason = String(formData.get("declineReason") ?? "").trim() || null;
  const referral = await loadReferralFor(session, referralId);

  await db
    .update(schema.referrals)
    .set({ status, declineReason: status === "DECLINED" || status === "CLOSED" ? declineReason : null })
    .where(eq(schema.referrals.id, referralId));
  await audit({ userId: session.sub, action: "UPDATE", entityType: "referral", entityId: referralId, patientId: referral.patientId });
  back(referralId, "saved");
}

export async function scheduleAppointment(formData: FormData) {
  const session = await requireSession(["COORDINATOR", "ADMIN", "CLINICIAN"]);
  const referralId = String(formData.get("referralId"));
  const referral = await loadReferralFor(session, referralId);
  if (!referral.assignedClinicianId) back(referralId, "assign_first");

  const parsed = z
    .object({ startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/), mode: z.enum(VISIT_MODES) })
    .safeParse({ startsAt: formData.get("startsAt"), mode: formData.get("mode") });
  if (!parsed.success) back(referralId, "invalid");
  const { startsAt, mode } = parsed.data;

  const [appt] = await db
    .insert(schema.appointments)
    .values({
      referralId,
      patientId: referral.patientId,
      clinicianId: referral.assignedClinicianId,
      startsAt: zonedLocalToUtc(startsAt),
      mode,
    })
    .returning({ id: schema.appointments.id });
  if (referral.status === "MATCHED" || referral.status === "TRIAGED" || referral.status === "SUBMITTED") {
    await db.update(schema.referrals).set({ status: "SCHEDULED" }).where(eq(schema.referrals.id, referralId));
  }
  await audit({ userId: session.sub, action: "SCHEDULE", entityType: "appointment", entityId: appt.id, patientId: referral.patientId });
  back(referralId, "scheduled");
}

export async function setAppointmentStatus(formData: FormData) {
  const session = await requireSession(["COORDINATOR", "ADMIN", "CLINICIAN"]);
  const referralId = String(formData.get("referralId"));
  const appointmentId = String(formData.get("appointmentId"));
  const status = z.enum(appointmentStatusEnum.enumValues).parse(formData.get("status"));
  const referral = await loadReferralFor(session, referralId);

  await db
    .update(schema.appointments)
    .set({ status })
    .where(and(eq(schema.appointments.id, appointmentId), eq(schema.appointments.referralId, referralId)));
  // The first completed visit moves the referral into active care.
  if (status === "COMPLETED" && referral.status === "SCHEDULED") {
    await db.update(schema.referrals).set({ status: "ACTIVE" }).where(eq(schema.referrals.id, referralId));
  }
  await audit({ userId: session.sub, action: "UPDATE", entityType: "appointment", entityId: appointmentId, patientId: referral.patientId });
  back(referralId, "saved");
}

export async function sendNotice(formData: FormData) {
  const session = await requireSession(["COORDINATOR", "ADMIN", "CLINICIAN"]);
  const referralId = String(formData.get("referralId"));
  const recipient = String(formData.get("recipient")); // "patient" or a family contact id
  const template = z
    .enum(["APPOINTMENT_SCHEDULED", "APPOINTMENT_REMINDER", "PLEASE_CALL_US"])
    .parse(formData.get("template")) as TemplateId;
  const referral = await loadReferralFor(session, referralId);
  const patient = referral.patient;
  const family = recipient === "patient" ? undefined : patient.familyContacts.find((f) => f.id === recipient);
  if (recipient !== "patient" && !family) back(referralId, "invalid");

  const next = await db.query.appointments.findFirst({
    where: and(eq(schema.appointments.referralId, referralId), eq(schema.appointments.status, "SCHEDULED")),
    orderBy: (a, { asc }) => [asc(a.startsAt)],
  });
  if (template !== "PLEASE_CALL_US" && !next) back(referralId, "no_appointment");

  const decision = composeNotice({
    template,
    patient,
    family,
    startsAt: next?.startsAt,
    mode: next?.mode,
    careTeamPhone: process.env.CARE_TEAM_PHONE ?? "",
  });

  if (!decision.allowed) {
    await db.insert(schema.notifications).values({
      patientId: patient.id,
      familyContactId: family?.id ?? null,
      toPhone: family?.phone ?? patient.phone,
      template,
      locale: "-",
      body: "",
      status: "BLOCKED_NO_CONSENT",
    });
    back(referralId, `blocked_${decision.reason}`);
  }

  let status: "SENT" | "FAILED" = "SENT";
  try {
    await consoleSmsProvider.send(decision.toPhone, decision.body);
  } catch {
    status = "FAILED";
  }
  await db.insert(schema.notifications).values({
    patientId: patient.id,
    familyContactId: family?.id ?? null,
    toPhone: decision.toPhone,
    template,
    locale: decision.locale,
    body: decision.body,
    status,
  });
  await audit({ userId: session.sub, action: "NOTIFY", entityType: "notification", entityId: template, patientId: patient.id });
  back(referralId, status === "SENT" ? "sent" : "send_failed");
}
