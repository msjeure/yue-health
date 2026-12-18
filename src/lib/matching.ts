// Clinician matching for a referral.
//
// Pure functions only (no database access) so the rules are easy to test and
// to explain to a care coordinator. Hard requirements filter clinicians out;
// everything else adds to a score. Every result carries reason codes that the
// UI translates, so a coordinator can see why someone was ranked or excluded.

import type { Language, Payer, Specialty, VisitMode } from "@/db/schema";

export interface MatchCriteria {
  patientState: string;
  payer: Payer;
  preferredLanguage: Language;
  otherLanguages: Language[];
  reasons: Specialty[];
  preferredModes: VisitMode[];
  /** True when the patient needs (or is about to need) an in-person visit,
   *  e.g. for the Medicare in-person requirement. */
  needsInPerson?: boolean;
}

export interface ClinicianProfile {
  id: string;
  displayName: string;
  licenseStates: string[];
  languages: Language[];
  payers: Payer[];
  specialties: Specialty[];
  modes: VisitMode[];
  weeklyCapacity: number;
  activeCaseload: number;
  acceptingNew: boolean;
}

export type ExclusionReason =
  | "NOT_LICENSED_IN_STATE"
  | "PAYER_NOT_ACCEPTED"
  | "NO_SHARED_LANGUAGE"
  | "NOT_ACCEPTING_NEW"
  | "AT_CAPACITY";

export type MatchReason =
  | "PREFERRED_LANGUAGE"
  | "DIALECT_MATCH"
  | "SECONDARY_LANGUAGE"
  | "SPECIALTY_MATCH"
  | "MODE_MATCH"
  | "OFFERS_IN_PERSON"
  | "HAS_CAPACITY";

export interface RankedClinician<C extends ClinicianProfile = ClinicianProfile> {
  clinician: C;
  score: number;
  reasons: { code: MatchReason; detail?: string }[];
}

export interface ExcludedClinician<C extends ClinicianProfile = ClinicianProfile> {
  clinician: C;
  exclusions: ExclusionReason[];
}

export interface MatchResult<C extends ClinicianProfile = ClinicianProfile> {
  ranked: RankedClinician<C>[];
  excluded: ExcludedClinician<C>[];
}

export const WEIGHTS = {
  preferredLanguage: 50,
  // Taishanese speakers are often poorly served even by Cantonese clinicians,
  // so an exact dialect match counts extra on top of the language match.
  dialect: 15,
  secondaryLanguage: 20,
  perSpecialty: 10,
  maxSpecialty: 30,
  mode: 10,
  // When Medicare needs an in-person visit, being able to do it outweighs
  // specialty fit (the visit can be done by a colleague in the same group, so
  // this is a strong preference rather than a hard filter).
  inPerson: 25,
  maxCapacity: 10,
} as const;

/** Dialects that get the extra dialect bonus when matched exactly. */
const DIALECTS: ReadonlySet<Language> = new Set(["TAISHANESE"]);

export function exclusionsFor(c: ClinicianProfile, q: MatchCriteria): ExclusionReason[] {
  const out: ExclusionReason[] = [];
  if (!c.licenseStates.includes(q.patientState.toUpperCase())) out.push("NOT_LICENSED_IN_STATE");
  // Self-pay patients can see anyone.
  if (q.payer !== "SELF_PAY" && !c.payers.includes(q.payer)) out.push("PAYER_NOT_ACCEPTED");
  const patientLanguages = new Set([q.preferredLanguage, ...q.otherLanguages]);
  if (!c.languages.some((l) => patientLanguages.has(l))) out.push("NO_SHARED_LANGUAGE");
  if (!c.acceptingNew) out.push("NOT_ACCEPTING_NEW");
  else if (c.activeCaseload >= c.weeklyCapacity) out.push("AT_CAPACITY");
  return out;
}

export function scoreClinician<C extends ClinicianProfile>(c: C, q: MatchCriteria): RankedClinician<C> {
  const reasons: RankedClinician["reasons"] = [];
  let score = 0;

  if (c.languages.includes(q.preferredLanguage)) {
    score += WEIGHTS.preferredLanguage;
    reasons.push({ code: "PREFERRED_LANGUAGE", detail: q.preferredLanguage });
    if (DIALECTS.has(q.preferredLanguage)) {
      score += WEIGHTS.dialect;
      reasons.push({ code: "DIALECT_MATCH", detail: q.preferredLanguage });
    }
  } else {
    const shared = q.otherLanguages.find((l) => c.languages.includes(l));
    if (shared) {
      score += WEIGHTS.secondaryLanguage;
      reasons.push({ code: "SECONDARY_LANGUAGE", detail: shared });
    }
  }

  const specialties = q.reasons.filter((r) => c.specialties.includes(r));
  if (specialties.length > 0) {
    score += Math.min(WEIGHTS.maxSpecialty, specialties.length * WEIGHTS.perSpecialty);
    reasons.push({ code: "SPECIALTY_MATCH", detail: specialties.join(",") });
  }

  if (q.preferredModes.length === 0 || q.preferredModes.some((m) => c.modes.includes(m))) {
    score += WEIGHTS.mode;
    reasons.push({ code: "MODE_MATCH" });
  }

  if (q.needsInPerson && c.modes.includes("IN_PERSON")) {
    score += WEIGHTS.inPerson;
    reasons.push({ code: "OFFERS_IN_PERSON" });
  }

  const openSlots = Math.max(0, c.weeklyCapacity - c.activeCaseload);
  if (c.weeklyCapacity > 0 && openSlots > 0) {
    score += Math.round((openSlots / c.weeklyCapacity) * WEIGHTS.maxCapacity);
    reasons.push({ code: "HAS_CAPACITY", detail: String(openSlots) });
  }

  return { clinician: c, score, reasons };
}

export function matchClinicians<C extends ClinicianProfile>(
  clinicians: C[],
  criteria: MatchCriteria,
  limit = 5,
): MatchResult<C> {
  const ranked: RankedClinician<C>[] = [];
  const excluded: ExcludedClinician<C>[] = [];

  for (const c of clinicians) {
    const exclusions = exclusionsFor(c, criteria);
    if (exclusions.length > 0) excluded.push({ clinician: c, exclusions });
    else ranked.push(scoreClinician(c, criteria));
  }

  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      // Tie-break: more open slots first, then name for stable output.
      b.clinician.weeklyCapacity -
        b.clinician.activeCaseload -
        (a.clinician.weeklyCapacity - a.clinician.activeCaseload) ||
      a.clinician.displayName.localeCompare(b.clinician.displayName),
  );

  return { ranked: ranked.slice(0, limit), excluded };
}
