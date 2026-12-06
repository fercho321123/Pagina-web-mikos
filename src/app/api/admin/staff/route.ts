import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireOwner, makePasswordHash } from "@/lib/auth";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export const GET = handle(async () => { await requireOwner(); const users = await q(`select id, username, display_name, role, active, created_at from staff_users order by created_at desc`); return json({ ok: true, users }); });
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req); await requireOwner(); const b = await readJson(req, 4000);
  const username = String(b.username || "").trim().toLowerCase(); const displayName = String(b.display_name || "").trim(); const password = String(b.password || "");
  if (username === "admin") throw new ApiError(400, "Ese usuario está reservado para el dueño.");
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new ApiError(400, "El usuario debe tener 3 a 30 caracteres: letras, números, punto, guion o guion bajo.");
  if (displayName.length < 2 || displayName.length > 60) throw new ApiError(400, "Escribe un nombre de 2 a 60 caracteres.");
  if (password.length < 10) throw new ApiError(400, "La contraseña debe tener al menos 10 caracteres.");
  try { const rows = await q(`insert into staff_users(username,display_name,password_hash,role) values($1,$2,$3,'employee') returning id,username,display_name,role,active,created_at`, [username,displayName,makePasswordHash(password)]); return json({ ok:true, user:rows[0] }); }
  catch (e:any) { if (e.code === "23505") throw new ApiError(409, "Ese nombre de usuario ya existe."); throw e; }
});
