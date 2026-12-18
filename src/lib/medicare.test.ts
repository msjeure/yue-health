import { describe, expect, it } from "vitest";
import { addMonthsUTC, checkInPersonRequirement, parseDay, type PastVisit } from "./medicare";

const waiverEndsOn = parseDay("2027-12-31");
const d = (s: string) => parseDay(s);
const visit = (date: string, mode: PastVisit["mode"], completed = true): PastVisit => ({ date: d(date), mode, completed });

describe("checkInPersonRequirement", () => {
  const base = { payer: "MEDICARE" as const, visitMode: "VIDEO" as const, waiverEndsOn };

  it("does not apply to in-person visits or non-Medicare payers", () => {
    expect(checkInPersonRequirement({ ...base, visitMode: "IN_PERSON", visitDate: d("2028-03-01"), history: [] }).status).toBe("NOT_APPLICABLE");
    expect(checkInPersonRequirement({ ...base, payer: "MEDICAID", visitDate: d("2028-03-01"), history: [] }).status).toBe("NOT_APPLICABLE");
  });

  it("asks staff to check Medicare Advantage plan rules", () => {
    expect(checkInPersonRequirement({ ...base, payer: "MEDICARE_ADVANTAGE", visitDate: d("2028-03-01"), history: [] }).status).toBe("CHECK_PLAN");
  });

  it("is waived through the last waiver day, inclusive", () => {
    expect(checkInPersonRequirement({ ...base, visitDate: new Date("2027-12-31T22:00:00Z"), history: [] }).status).toBe("WAIVED");
    expect(checkInPersonRequirement({ ...base, visitDate: d("2028-01-01"), history: [] }).status).toBe("NEEDS_IN_PERSON");
  });

  it("requires an in-person visit within 6 months before a new patient's first telehealth visit", () => {
    const ok = checkInPersonRequirement({ ...base, visitDate: d("2028-06-01"), history: [visit("2028-01-15", "IN_PERSON")] });
    expect(ok).toMatchObject({ status: "SATISFIED", rule: "INITIAL_6_MONTH" });
    expect(ok.validThrough).toEqual(d("2029-01-15"));

    const stale = checkInPersonRequirement({ ...base, visitDate: d("2028-09-01"), history: [visit("2028-01-15", "IN_PERSON")] });
    expect(stale).toMatchObject({ status: "NEEDS_IN_PERSON", rule: "INITIAL_6_MONTH" });
  });

  it("treats patients who started telehealth during the waiver as established (12-month rule)", () => {
    const r = checkInPersonRequirement({
      ...base,
      visitDate: d("2028-03-01"),
      history: [visit("2027-05-01", "VIDEO"), visit("2027-06-01", "PHONE")],
    });
    expect(r).toMatchObject({ status: "NEEDS_IN_PERSON", rule: "ANNUAL_12_MONTH" });

    const withVisit = checkInPersonRequirement({
      ...base,
      visitDate: d("2028-03-01"),
      history: [visit("2027-05-01", "VIDEO"), visit("2027-04-10", "IN_PERSON")],
    });
    expect(withVisit.status).toBe("SATISFIED");
  });

  it("ignores in-person visits that did not happen", () => {
    const r = checkInPersonRequirement({ ...base, visitDate: d("2028-06-01"), history: [visit("2028-05-01", "IN_PERSON", false)] });
    expect(r.status).toBe("NEEDS_IN_PERSON");
  });
});

describe("addMonthsUTC", () => {
  it("clamps to the end of shorter months", () => {
    expect(addMonthsUTC(d("2028-08-31"), 6)).toEqual(d("2029-02-28"));
    expect(addMonthsUTC(d("2027-08-31"), 6)).toEqual(d("2028-02-29"));
  });
});
