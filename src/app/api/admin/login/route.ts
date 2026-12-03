import { handle, json, readJson, ipHash, assertSameOrigin, ApiError } from "@/lib/http";
import { checkPassword, startSession } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const ip = await ipHash(req);
  const tries = await q<{ n: number }>(
    `select count(*)::int as n from login_attempts where ip_hash = $1 and at > now() - interval '10 minutes'`, [ip]);
  if (tries[0].n >= 8) throw new ApiError(429, "Demasiados intentos. Espera 10 minutos.");

  const { password, name } = await readJson(req, 2000);
  if (!checkPassword(String(password ?? ""))) {
    await q(`insert into login_attempts (ip_hash) values ($1)`, [ip]);
    throw new ApiError(401, "Clave incorrecta.");
  }
  await startSession(String(name || "Caja").trim().slice(0, 30) || "Caja");
  return json({ ok: true });
});
