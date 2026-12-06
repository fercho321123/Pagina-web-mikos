import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const me = await requireAdmin();
  const owner = me.role === "admin";
  const shifts = await q(
    `select id, user_name, role, clock_in, clock_out, round(extract(epoch from (coalesce(clock_out, now()) - clock_in))/3600, 2)::float8 as horas
     from staff_shifts ${owner ? "" : "where user_name = $1"} order by clock_in desc limit 100`, owner ? [] : [me.name]);
  const sessions = await q(`select id, opened_at, opened_by, closed_at, closed_by, difference::float8 as difference from cash_sessions order by id desc limit ${owner ? 30 : 5}`);
  const mine = (await q(`select id, clock_in from staff_shifts where user_name = $1 and clock_out is null order by id desc limit 1`, [me.name]))[0] || null;
  const week = owner ? await q(`select user_name, round(sum(extract(epoch from (coalesce(clock_out, now()) - clock_in))/3600)::numeric, 1)::float8 as horas, count(*)::int as turnos
     from staff_shifts where clock_in > now() - interval '7 days' group by 1 order by 2 desc`) : [];
  return json({ ok: true, me: { name: me.name, role: me.role }, mine, shifts, sessions, week });
});

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const b = await readJson(req, 500);
  if (b.action === "in") {
    const open = await q(`select id from staff_shifts where user_name=$1 and clock_out is null`, [me.name]);
    if (open[0]) throw new ApiError(409, "Ya tienes un turno abierto.");
    await q(`insert into staff_shifts (user_name, role) values ($1,$2)`, [me.name, me.role]);
    return json({ ok: true });
  }
  if (b.action === "out") {
    const r = await q(`update staff_shifts set clock_out = now() where user_name=$1 and clock_out is null returning id`, [me.name]);
    if (!r[0]) throw new ApiError(409, "No tienes un turno abierto.");
    return json({ ok: true });
  }
  throw new ApiError(400, "Acción desconocida.");
});
