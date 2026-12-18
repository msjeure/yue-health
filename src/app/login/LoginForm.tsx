"use client";

import { useActionState } from "react";
import { login } from "./actions";
import type { Dict } from "@/i18n/dictionaries";

export function LoginForm({ t }: { t: Dict["login"] }) {
  const [state, action, pending] = useActionState(login, { error: false });
  return (
    <form action={action} className="stack">
      {state.error && <div className="alert error">{t.invalid}</div>}
      <label>
        {t.email}
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        {t.password}
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <button type="submit" disabled={pending}>
        {t.submit}
      </button>
    </form>
  );
}
