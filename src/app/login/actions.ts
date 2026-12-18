"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { verifyPassword } from "@/lib/auth/password";
import { endSession, startSession } from "@/lib/auth/session";

export async function login(_prev: { error: boolean }, formData: FormData): Promise<{ error: boolean }> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const user = email ? await db.query.users.findFirst({ where: eq(schema.users.email, email) }) : undefined;
  // Compare against a dummy hash when the user doesn't exist so timing doesn't reveal it.
  const ok = await verifyPassword(password, user?.passwordHash ?? "$2b$12$e9okf8wPIHnDi/6ktsj2QeUSDZcsvt4JU0qz9vmLTPeV0GzcrLPyG");
  if (!user || !ok) {
    if (user) await audit({ userId: user.id, action: "LOGIN_FAILED", entityType: "user", entityId: user.id });
    return { error: true };
  }

  await startSession({ sub: user.id, role: user.role, name: user.name, orgId: user.orgId });
  await audit({ userId: user.id, action: "LOGIN", entityType: "user", entityId: user.id });
  redirect(user.role === "REFERRER" ? "/refer" : "/dashboard");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
