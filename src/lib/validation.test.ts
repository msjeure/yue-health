import { describe, expect, it } from "vitest";
import { referralFromForm } from "./validation";

function form(over: Record<string, string | string[]> = {}) {
  const base: Record<string, string | string[]> = {
    sourceOrgId: "org1",
    firstName: "Mei Ling",
    lastName: "Wong",
    dateOfBirth: "1948-04-12",
    phone: "(212) 555-0101",
    state: "ny",
    preferredLanguage: "CANTONESE",
    payer: "MEDICARE",
    reasons: ["DEPRESSION"],
    urgency: "ROUTINE",
    ...over,
  };
  const fd = new FormData();
  for (const [k, v] of Object.entries(base)) for (const x of [v].flat()) fd.append(k, x);
  return fd;
}

describe("referralFromForm", () => {
  it("accepts a minimal referral and normalizes phone and state", () => {
    const r = referralFromForm(form());
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.phone).toBe("2125550101");
      expect(r.data.state).toBe("NY");
      expect(r.data.familyName).toBeUndefined();
    }
  });

  it("requires at least one concern and a real state", () => {
    const r = referralFromForm(form({ reasons: [], state: "XX" }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path[0]).sort()).toEqual(["reasons", "state"]);
  });

  it("requires the whole family contact once any part is given", () => {
    const r = referralFromForm(form({ familyName: "Amy" }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path[0]).sort()).toEqual(["familyPhone", "familyRelationship"]);
  });

  it("refuses family reminders without a HIPAA authorization", () => {
    const r = referralFromForm(
      form({ familyName: "Amy", familyRelationship: "Daughter", familyPhone: "9175550111", notifyAppointments: "on" }),
    );
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(["notifyAppointments"]);
  });

  it("rejects birth dates in the future", () => {
    expect(referralFromForm(form({ dateOfBirth: "2999-01-01" })).success).toBe(false);
  });
});
