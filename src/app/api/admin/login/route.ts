import { handle, json, readJson, ipHash, assertSameOrigin, ApiError } from "@/lib/http";
import { checkPassword, startSession, verifyPasswordHash } from "@/lib/auth";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const ip = await ipHash(req);
  if (Math.random() < 0.05) await q(`delete from login_attempts where at < now() - interval '1 day'`);
  const tries = await q<{ n: number }>(`select count(*)::int as n from login_attempts where ip_hash = $1 and at > now() - interval '10 minutes'`, [ip]);
  if (tries[0].n >= 8) throw new ApiError(429, "Demasiados intentos. Espera 10 minutos.");
  const { password, username, name } = await readJson(req, 3000);
  const user = String(username || "admin").trim().toLowerCase();
  const pass = String(password ?? "");
  const rows = await q<{id:number; username:string; display_name:string; password_hash:string; role:"admin"|"employee"; active:boolean}>(
    `select id, username, display_name, password_hash, role, active from staff_users where username=$1 limit 1`, [user]);
  const dbUser = rows[0];
  if (dbUser) {
    if (!dbUser.active || !verifyPasswordHash(pass, dbUser.password_hash)) {
      await q(`insert into login_attempts (ip_hash) values ($1)`, [ip]); throw new ApiError(401, "Usuario o contraseña incorrectos.");
    }
    await startSession({ name: dbUser.display_name, role: dbUser.role, userId: Number(dbUser.id), username: dbUser.username });
    return json({ ok: true, role: dbUser.role, name: dbUser.display_name });
  }
  // Compatibilidad con la clave ADMIN_PASSWORD que ya usaba la instalación inicial.
  if (user !== "admin" || !checkPassword(pass)) {
    await q(`insert into login_attempts (ip_hash) values ($1)`, [ip]); throw new ApiError(401, "Usuario o contraseña incorrectos.");
  }
  await startSession({ name: String(name || "Administrador").trim().slice(0, 50) || "Administrador", role: "admin", userId: null, username: "admin" });
  return json({ ok: true, role: "admin" });
});
