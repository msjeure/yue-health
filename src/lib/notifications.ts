// SMS notices to patients and family members.
//
// Two rules are enforced here rather than in the UI, so no caller can skip them:
//   1. Family members are only contacted when the patient has signed a HIPAA
//      authorization naming them AND opted them in to appointment notices.
//   2. Messages carry the minimum necessary: first name, date, time and visit
//      type. Never a diagnosis, a reason for referral, a clinician specialty or
//      the words "therapy"/"mental health", because the phone may be shared.

import type { Language, VisitMode } from "@/db/schema";

export type Locale = "zh-Hant" | "zh-Hans" | "en";
export type TemplateId = "APPOINTMENT_SCHEDULED" | "APPOINTMENT_REMINDER" | "PLEASE_CALL_US";

export function localeForLanguage(lang: Language): Locale {
  switch (lang) {
    case "CANTONESE":
    case "TAISHANESE":
      return "zh-Hant"; // written Cantonese in Traditional characters
    case "MANDARIN":
      return "zh-Hans";
    default:
      return "en";
  }
}

const MODE_LABEL: Record<Locale, Record<VisitMode, string>> = {
  "zh-Hant": { VIDEO: "視像", PHONE: "電話", IN_PERSON: "面見" },
  "zh-Hans": { VIDEO: "视频", PHONE: "电话", IN_PERSON: "面谈" },
  en: { VIDEO: "video", PHONE: "phone", IN_PERSON: "in-person" },
};

interface Vars {
  recipientName: string;
  /** Set when writing to a family member about the patient. */
  patientFirstName?: string;
  date: string;
  time: string;
  mode: string;
  phone: string;
}

type Renderer = (v: Vars) => string;

const TEMPLATES: Record<TemplateId, Record<Locale, { self: Renderer; family: Renderer }>> = {
  APPOINTMENT_SCHEDULED: {
    "zh-Hant": {
      self: (v) =>
        `${v.recipientName}你好，Yue Health 已經幫你約好${v.date} ${v.time}嘅${v.mode}預約。如果要改時間，請打${v.phone}。`,
      family: (v) =>
        `${v.recipientName}你好，${v.patientFirstName}喺${v.date} ${v.time}有個${v.mode}預約（Yue Health）。如果有問題，請打${v.phone}。`,
    },
    "zh-Hans": {
      self: (v) =>
        `${v.recipientName}您好，Yue Health 已为您预约${v.date} ${v.time}的${v.mode}会面。如需改时间，请致电${v.phone}。`,
      family: (v) =>
        `${v.recipientName}您好，${v.patientFirstName}在${v.date} ${v.time}有一个${v.mode}预约（Yue Health）。如有问题，请致电${v.phone}。`,
    },
    en: {
      self: (v) =>
        `Hi ${v.recipientName}, your ${v.mode} appointment with Yue Health is booked for ${v.date} at ${v.time}. To reschedule, call ${v.phone}.`,
      family: (v) =>
        `Hi ${v.recipientName}, ${v.patientFirstName} has a ${v.mode} appointment with Yue Health on ${v.date} at ${v.time}. Questions? Call ${v.phone}.`,
    },
  },
  APPOINTMENT_REMINDER: {
    "zh-Hant": {
      self: (v) => `${v.recipientName}你好，提提你：${v.date} ${v.time}有${v.mode}預約。有問題請打${v.phone}。`,
      family: (v) =>
        `${v.recipientName}你好，提提你：${v.patientFirstName}${v.date} ${v.time}有${v.mode}預約。有問題請打${v.phone}。`,
    },
    "zh-Hans": {
      self: (v) => `${v.recipientName}您好，提醒您：${v.date} ${v.time}有${v.mode}预约。如有问题请致电${v.phone}。`,
      family: (v) =>
        `${v.recipientName}您好，提醒您：${v.patientFirstName}${v.date} ${v.time}有${v.mode}预约。如有问题请致电${v.phone}。`,
    },
    en: {
      self: (v) => `Reminder: ${v.recipientName}, you have a ${v.mode} appointment on ${v.date} at ${v.time}. Questions? Call ${v.phone}.`,
      family: (v) =>
        `Reminder for ${v.recipientName}: ${v.patientFirstName} has a ${v.mode} appointment on ${v.date} at ${v.time}. Questions? Call ${v.phone}.`,
    },
  },
  PLEASE_CALL_US: {
    "zh-Hant": {
      self: (v) => `${v.recipientName}你好，Yue Health 想同你傾吓，得閒請打${v.phone}。`,
      family: (v) => `${v.recipientName}你好，Yue Health 想同你傾吓關於${v.patientFirstName}嘅預約，得閒請打${v.phone}。`,
    },
    "zh-Hans": {
      self: (v) => `${v.recipientName}您好，Yue Health 想与您联系，方便时请致电${v.phone}。`,
      family: (v) => `${v.recipientName}您好，Yue Health 想与您联系${v.patientFirstName}的预约事宜，方便时请致电${v.phone}。`,
    },
    en: {
      self: (v) => `Hi ${v.recipientName}, Yue Health would like to speak with you. Please call ${v.phone}.`,
      family: (v) =>
        `Hi ${v.recipientName}, Yue Health would like to speak with you about ${v.patientFirstName}'s appointment. Please call ${v.phone}.`,
    },
  },
};

export interface PatientForNotice {
  firstName: string;
  phone: string;
  preferredLanguage: Language;
}

export interface FamilyForNotice {
  name: string;
  phone: string;
  preferredLanguage: Language;
  hipaaAuthorization: boolean;
  notifyAppointments: boolean;
}

export type NoticeDecision =
  | { allowed: true; toPhone: string; locale: Locale; body: string }
  | { allowed: false; reason: "NO_HIPAA_AUTHORIZATION" | "NOT_OPTED_IN" };

export function familyBlockReason(f: FamilyForNotice): Extract<NoticeDecision, { allowed: false }> | null {
  if (!f.hipaaAuthorization) return { allowed: false, reason: "NO_HIPAA_AUTHORIZATION" };
  if (!f.notifyAppointments) return { allowed: false, reason: "NOT_OPTED_IN" };
  return null;
}

export function composeNotice(input: {
  template: TemplateId;
  patient: PatientForNotice;
  family?: FamilyForNotice;
  startsAt?: Date;
  mode?: VisitMode;
  careTeamPhone: string;
  timeZone?: string;
}): NoticeDecision {
  const { template, patient, family, careTeamPhone } = input;
  const timeZone = input.timeZone ?? "America/New_York";

  if (family) {
    const blocked = familyBlockReason(family);
    if (blocked) return blocked;
  }

  const recipientLang = family ? family.preferredLanguage : patient.preferredLanguage;
  const locale = localeForLanguage(recipientLang);
  const intlLocale = locale === "en" ? "en-US" : locale === "zh-Hant" ? "zh-HK" : "zh-CN";

  const date = input.startsAt
    ? new Intl.DateTimeFormat(intlLocale, { timeZone, month: "long", day: "numeric", weekday: "short" }).format(
        input.startsAt,
      )
    : "";
  const time = input.startsAt
    ? new Intl.DateTimeFormat(intlLocale, { timeZone, hour: "numeric", minute: "2-digit" }).format(input.startsAt)
    : "";

  const vars: Vars = {
    recipientName: family ? family.name : patient.firstName,
    patientFirstName: family ? patient.firstName : undefined,
    date,
    time,
    mode: input.mode ? MODE_LABEL[locale][input.mode] : "",
    phone: careTeamPhone,
  };

  const t = TEMPLATES[template][locale];
  const body = (family ? t.family : t.self)(vars);
  return { allowed: true, toPhone: family ? family.phone : patient.phone, locale, body };
}

// ---- delivery ----

export interface SmsProvider {
  send(to: string, body: string): Promise<void>;
}

/** Development provider: logs instead of sending. Swap for a vendor that signs
 *  a BAA (and turn off message-body logging) before going live. */
export const consoleSmsProvider: SmsProvider = {
  async send(to, body) {
    console.info(`[sms:dev] to=${to.replace(/\d(?=\d{4})/g, "•")} body=${body}`);
  },
};
