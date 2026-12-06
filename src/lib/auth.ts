import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { createHash, timingSafeEqual, scryptSync, randomBytes } from "node:crypto";
import { ApiError } from "./http";
import { q } from "./db";

export const COOKIE = "mikos_admin";
const MAX_AGE = 60 * 60 * 24 * 14;
const activeCache = new Map<number, { ok: boolean; t: number }>();
export type UserRole = "admin" | "employee";
export type SessionUser = { name: string; role: UserRole; userId: number | null; username: string };
function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  return new TextEncoder().encode(s);
}
export function checkPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) throw new Error("Falta ADMIN_PASSWORD");
  const a = createHash("sha256").update(String(input)).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
export function makePasswordHash(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function verifyPasswordHash(password: string, stored: string): boolean {
  const [kind, salt, hash] = stored.split(":");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export async function startSession(user: SessionUser) {
  const token = await new SignJWT({ name: user.name, role: user.role, userId: user.userId, username: user.username })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(key());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE });
}
export async function endSession() { (await cookies()).delete(COOKIE); }
export async function getSession(): Promise<SessionUser | null> {
  const t = (await cookies()).get(COOKIE)?.value; if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, key());
    const role = payload.role === "employee" ? "employee" : "admin";
    const userId = typeof payload.userId === "number" ? payload.userId : null;
    if (userId !== null) {
      const hit = activeCache.get(userId);
      let ok: boolean;
      if (hit && Date.now() - hit.t < 15_000) ok = hit.ok;
      else {
        const rows = await q<{active:boolean}>("select active from staff_users where id=$1", [userId]);
        ok = !!rows[0]?.active; activeCache.set(userId, { ok, t: Date.now() });
      }
      if (!ok) return null;
    }
    return { name: String(payload.name || "Personal"), role, userId, username: String(payload.username || "admin") };
  } catch { return null; }
}
export async function requireAdmin(): Promise<SessionUser> {
  const s = await getSession(); if (!s) throw new ApiError(401, "Sesión vencida. Vuelve a entrar."); return s;
}
export async function requireOwner(): Promise<SessionUser> {
  const s = await requireAdmin(); if (s.role !== "admin") throw new ApiError(403, "No tienes permisos para esta sección."); return s;
}
