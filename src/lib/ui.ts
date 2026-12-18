import type { ReferralStatus } from "@/db/schema";
import type { UiLocale } from "@/i18n/dictionaries";

export function statusTone(s: ReferralStatus): string {
  if (s === "SUBMITTED") return "warn";
  if (s === "DECLINED" || s === "CLOSED") return "grey";
  if (s === "ACTIVE") return "ok";
  return "";
}

export function orgName(org: { name: string; nameZh: string | null }, locale: UiLocale): string {
  return locale === "zh-Hant" && org.nameZh ? org.nameZh : org.name;
}
