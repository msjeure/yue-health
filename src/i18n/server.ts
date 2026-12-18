import { cookies } from "next/headers";
import { dictionaries, type Dict, type UiLocale } from "./dictionaries";

export const LOCALE_COOKIE = "ui_locale";

export async function getLocale(): Promise<UiLocale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return v === "en" ? "en" : "zh-Hant";
}

export async function getDict(): Promise<{ locale: UiLocale; t: Dict }> {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}

export function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

export function formatDate(d: Date | string, locale: UiLocale, withTime = false): string {
  const date = typeof d === "string" ? new Date(`${d}T00:00:00Z`) : d;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "zh-HK", {
    timeZone: withTime ? "America/New_York" : "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(date);
}
