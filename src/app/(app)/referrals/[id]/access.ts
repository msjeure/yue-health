import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db, schema } from "@/db";
import type { SessionClaims } from "@/lib/auth/token";

/** Load a referral the signed-in user is allowed to see, or stop. */
export async function loadReferralFor(session: SessionClaims, referralId: string) {
  if (session.role === "REFERRER") redirect("/refer");
  const referral = await db.query.referrals.findFirst({
    where: eq(schema.referrals.id, referralId),
    with: {
      patient: { with: { familyContacts: true } },
      sourceOrg: true,
      referredBy: { columns: { id: true, name: true } },
      assignedClinician: true,
    },
  });
  if (!referral) notFound();
  if (session.role === "CLINICIAN") {
    const me = await db.query.clinicians.findFirst({ where: eq(schema.clinicians.userId, session.sub) });
    // Clinicians see only their own patients (HIPAA minimum necessary).
    if (!me || referral.assignedClinicianId !== me.id) redirect("/dashboard?denied=1");
  }
  return referral;
}
