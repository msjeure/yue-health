// Medicare in-person visit rule for mental health telehealth delivered at home.
//
// Section 1834(m) of the Social Security Act requires, for traditional Medicare:
//   - an in-person (non-telehealth) visit within 6 months before the first
//     mental health telehealth service at home, and
//   - an in-person visit within 12 months of each later telehealth service
//     (CMS allows limited, documented exceptions to the 12-month rule).
// Congress keeps delaying the date these apply from, so the last waived day is
// configuration (MEDICARE_INPERSON_WAIVER_ENDS), not code. Per CMS's FAQ,
// beneficiaries who started home telehealth before the requirement took effect
// are not subject to the initial 6-month rule.
//
// Medicare Advantage plans set their own telehealth rules, so for those we only
// say "check the plan". This is a scheduling aid, not billing or legal advice.

import type { Payer, VisitMode } from "@/db/schema";

export type InPersonStatus =
  | "NOT_APPLICABLE" // not traditional Medicare, or the visit itself is in person
  | "CHECK_PLAN" // Medicare Advantage: plan-specific rules
  | "WAIVED" // visit date falls inside the statutory waiver
  | "SATISFIED"
  | "NEEDS_IN_PERSON";

export interface PastVisit {
  date: Date;
  mode: VisitMode;
  completed: boolean;
}

export interface InPersonCheck {
  status: InPersonStatus;
  rule?: "INITIAL_6_MONTH" | "ANNUAL_12_MONTH";
  /** For SATISFIED: last day the current in-person visit keeps telehealth billable. */
  validThrough?: Date;
  lastInPerson?: Date;
}

export function defaultWaiverEnd(): Date {
  return parseDay(process.env.MEDICARE_INPERSON_WAIVER_ENDS ?? "2027-12-31");
}

export function parseDay(isoDay: string): Date {
  const d = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${isoDay}`);
  return d;
}

export function addMonthsUTC(d: Date, months: number): Date {
  const out = new Date(d.getTime());
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, lastDay));
  return out;
}

function startOfDayUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function checkInPersonRequirement(input: {
  payer: Payer;
  visitDate: Date;
  visitMode: VisitMode;
  history: PastVisit[];
  waiverEndsOn?: Date;
}): InPersonCheck {
  const { payer, visitMode, history } = input;
  const visitDay = startOfDayUTC(input.visitDate);
  const waiverEnd = startOfDayUTC(input.waiverEndsOn ?? defaultWaiverEnd());

  if (visitMode === "IN_PERSON") return { status: "NOT_APPLICABLE" };
  if (payer === "MEDICARE_ADVANTAGE") return { status: "CHECK_PLAN" };
  if (payer !== "MEDICARE") return { status: "NOT_APPLICABLE" };
  if (visitDay.getTime() <= waiverEnd.getTime()) return { status: "WAIVED" };

  const before = history.filter((v) => v.completed && v.date.getTime() <= input.visitDate.getTime());
  const lastInPerson = before
    .filter((v) => v.mode === "IN_PERSON")
    .map((v) => startOfDayUTC(v.date))
    .sort((a, b) => b.getTime() - a.getTime())[0];
  // A patient with any earlier telehealth visit is established: either they
  // started during the waiver (grandfathered out of the 6-month rule) or they
  // already met it at their first visit. Either way the 12-month rule applies.
  const isInitial = !before.some((v) => v.mode !== "IN_PERSON");
  const rule: InPersonCheck["rule"] = isInitial ? "INITIAL_6_MONTH" : "ANNUAL_12_MONTH";
  const windowMonths = rule === "INITIAL_6_MONTH" ? 6 : 12;

  if (lastInPerson && addMonthsUTC(lastInPerson, windowMonths).getTime() >= visitDay.getTime()) {
    return {
      status: "SATISFIED",
      rule,
      lastInPerson,
      // After the first telehealth visit, the 12-month clock governs.
      validThrough: addMonthsUTC(lastInPerson, 12),
    };
  }
  return { status: "NEEDS_IN_PERSON", rule, lastInPerson };
}
