import { setLocale } from "@/i18n/actions";
import type { UiLocale } from "@/i18n/dictionaries";

export function LocaleSwitch({ locale, label }: { locale: UiLocale; label: string }) {
  return (
    <form action={setLocale}>
      <input type="hidden" name="locale" value={locale === "en" ? "zh-Hant" : "en"} />
      <button type="submit" className="secondary">
        {label}
      </button>
    </form>
  );
}
