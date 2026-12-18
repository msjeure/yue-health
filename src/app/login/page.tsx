import { redirect } from "next/navigation";
import { LocaleSwitch } from "@/components/LocaleSwitch";
import { getSession } from "@/lib/auth/session";
import { getDict } from "@/i18n/server";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  if (await getSession()) redirect("/dashboard");
  const { locale, t } = await getDict();
  return (
    <main className="login">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <span className="brand">{t.appName}</span>
        <LocaleSwitch locale={locale} label={t.locale.switchTo} />
      </div>
      <p className="muted">{t.tagline}</p>
      <div className="card">
        <h1>{t.login.title}</h1>
        <LoginForm t={t.login} />
      </div>
      {process.env.NODE_ENV !== "production" && <p className="muted small">{t.login.demoHint}</p>}
    </main>
  );
}
