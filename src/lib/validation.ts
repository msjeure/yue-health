import { z } from "zod";
import { languageEnum, payerEnum, specialtyEnum, urgencyEnum, visitModeEnum } from "@/db/schema";

const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "),
);

export const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""))
  .refine((v) => /^\d{10}$/.test(v));

const optional = <T extends z.ZodType>(s: T) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), s.optional());

export const referralInput = z
  .object({
    sourceOrgId: z.string().min(1),
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    chineseName: optional(z.string().trim().max(40)),
    dateOfBirth: z.iso.date().refine((d) => {
      const year = Number(d.slice(0, 4));
      return year >= 1900 && new Date(`${d}T00:00:00Z`) < new Date();
    }),
    phone,
    state: z
      .string()
      .trim()
      .toUpperCase()
      .refine((s) => US_STATES.has(s)),
    preferredLanguage: z.enum(languageEnum.enumValues),
    otherLanguages: z.array(z.enum(languageEnum.enumValues)),
    payer: z.enum(payerEnum.enumValues),
    insuranceMemberId: optional(z.string().trim().max(40)),
    reasons: z.array(z.enum(specialtyEnum.enumValues)).min(1),
    preferredModes: z.array(z.enum(visitModeEnum.enumValues)),
    urgency: z.enum(urgencyEnum.enumValues),
    notes: optional(z.string().trim().max(2000)),
    familyName: optional(z.string().trim().max(80)),
    familyRelationship: optional(z.string().trim().max(40)),
    familyPhone: optional(phone),
    familyLanguage: optional(z.enum(languageEnum.enumValues)),
    hipaaAuthorization: z.boolean(),
    notifyAppointments: z.boolean(),
  })
  .superRefine((v, ctx) => {
    // A family contact needs a name, relationship and phone together.
    if (v.familyName || v.familyPhone || v.familyRelationship) {
      if (!v.familyName) ctx.addIssue({ code: "custom", path: ["familyName"], message: "required" });
      if (!v.familyRelationship) ctx.addIssue({ code: "custom", path: ["familyRelationship"], message: "required" });
      if (!v.familyPhone) ctx.addIssue({ code: "custom", path: ["familyPhone"], message: "required" });
    }
    // Reminders to family are only allowed with a signed authorization.
    if (v.notifyAppointments && !v.hipaaAuthorization) {
      ctx.addIssue({ code: "custom", path: ["notifyAppointments"], message: "needs authorization" });
    }
  });

export type ReferralInput = z.infer<typeof referralInput>;

export function referralFromForm(fd: FormData) {
  const str = (k: string) => (fd.get(k) as string | null) ?? "";
  return referralInput.safeParse({
    sourceOrgId: str("sourceOrgId"),
    firstName: str("firstName"),
    lastName: str("lastName"),
    chineseName: str("chineseName"),
    dateOfBirth: str("dateOfBirth"),
    phone: str("phone"),
    state: str("state"),
    preferredLanguage: str("preferredLanguage"),
    otherLanguages: fd.getAll("otherLanguages"),
    payer: str("payer"),
    insuranceMemberId: str("insuranceMemberId"),
    reasons: fd.getAll("reasons"),
    preferredModes: fd.getAll("preferredModes"),
    urgency: str("urgency"),
    notes: str("notes"),
    familyName: str("familyName"),
    familyRelationship: str("familyRelationship"),
    familyPhone: str("familyPhone"),
    familyLanguage: str("familyLanguage"),
    hipaaAuthorization: fd.get("hipaaAuthorization") === "on",
    notifyAppointments: fd.get("notifyAppointments") === "on",
  });
}
