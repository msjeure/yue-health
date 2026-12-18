// Session token helpers. Edge-safe (used by middleware), so no Node-only imports.
import { jwtVerify, SignJWT } from "jose";
import type { Role } from "@/db/schema";

export const SESSION_COOKIE = "yue_session";
export const SESSION_HOURS = 8; // short sessions: shared front-desk computers are common

export interface SessionClaims {
  sub: string; // user id
  role: Role;
  name: string;
  orgId: string | null;
}

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set (32+ characters)");
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT({ role: claims.role, name: claims.name, orgId: claims.orgId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return {
      sub: String(payload.sub),
      role: payload.role as Role,
      name: String(payload.name),
      orgId: (payload.orgId as string | null) ?? null,
    };
  } catch {
    return null;
  }
}
