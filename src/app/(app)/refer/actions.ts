"use server";

import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireSession } from "@/lib/auth/session";
import { referralFromForm } from "@/lib/validation";

export interface ReferState {
  ok: boolean;
  errors: string[];
  /** Echo of what was typed, so the form can be refilled after an error
   *  (React resets uncontrolled forms after every action). */
  values: Record<string, string[]>;
  attempt: number;
}

function echo(fd: FormData): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$")) (out[k] ??= []).push(v);
  return out;
}

export async function submitReferral(prev: ReferState, formData: FormData): Promise<ReferState> {
  const session = await requireSession(["REFERRER", "COORDINATOR", "ADMIN"]);

  // Referrers always refer on behalf of their own organization.
  if (session.role === "REFERRER") formData.set("sourceOrgId", session.orgId ?? "");

  const parsed = referralFromForm(formData);
  if (!parsed.success) {
    return {
      ok: false,
      errors: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))],
      values: echo(formData),
      attempt: prev.attempt + 1,
    };
  }
  const v = parsed.data;

  const { patientId, referralId } = await db.transaction(async (tx) => {
    const [patient] = await tx
      .insert(schema.patients)
      .values({
        firstName: v.firstName,
        lastName: v.lastName,
        chineseName: v.chineseName ?? null,
        dateOfBirth: v.dateOfBirth,
        state: v.state,
        phone: v.phone,
        preferredLanguage: v.preferredLanguage,
        otherLanguages: v.otherLanguages.filter((l) => l !== v.preferredLanguage),
        payer: v.payer,
        insuranceMemberId: v.insuranceMemberId ?? null,
      })
      .returning({ id: schema.patients.id });

    if (v.familyName && v.familyPhone && v.familyRelationship) {
      await tx.insert(schema.familyContacts).values({
        patientId: patient.id,
        name: v.familyName,
        relationship: v.familyRelationship,
        phone: v.familyPhone,
        preferredLanguage: v.familyLanguage ?? v.preferredLanguage,
        hipaaAuthorization: v.hipaaAuthorization,
        authorizationSignedAt: v.hipaaAuthorization ? new Date() : null,
        notifyAppointments: v.notifyAppointments,
      });
    }

    const [referral] = await tx
      .insert(schema.referrals)
      .values({
        patientId: patient.id,
        sourceOrgId: v.sourceOrgId,
        referredById: session.sub,
        reasons: v.reasons,
        preferredModes: v.preferredModes,
        urgency: v.urgency,
        notes: v.notes ?? null,
      })
      .returning({ id: schema.referrals.id });

    return { patientId: patient.id, referralId: referral.id };
  });

  await audit({ userId: session.sub, action: "CREATE", entityType: "referral", entityId: referralId, patientId });
  revalidatePath("/dashboard");
  return { ok: true, errors: [], values: {}, attempt: prev.attempt + 1 };
}
