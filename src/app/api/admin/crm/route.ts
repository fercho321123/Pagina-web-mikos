import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireOwner();
  const [customers, coupons] = await Promise.all([
    q(`select customer_phone as tel,
         (array_agg(customer_name order by created_at desc))[1] as nombre,
         (array_agg(neighborhood order by created_at desc))[1] as barrio,
         (array_agg(address order by created_at desc))[1] as dir,
         count(*)::int as pedidos, sum(total)::float8 as gastado, round(avg(total))::int as ticket,
         min(created_at) as primero, max(created_at) as ultimo,
         extract(day from now() - max(created_at))::int as dias
       from orders where status <> 'CANCELADO' group by customer_phone order by count(*) desc, max(created_at) desc limit 500`),
    q(`select id, code, kind, value::float8 as value, min_total, to_char(valid_until,'YYYY-MM-DD') as valid_until, max_uses, uses, active from coupons order by id desc`),
  ]);
  return json({ ok: true, customers, coupons });
});

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  await requireOwner();
  const b = await readJson(req, 1500);
  if (b.action === "coupon_save") {
    const code = String(b.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30);
    const value = Number(b.value);
    if (code.length < 3) throw new ApiError(400, "El código debe tener al menos 3 letras o números.");
    if (!["percent", "fixed"].includes(b.kind) || !(value > 0) || (b.kind === "percent" && value > 100)) throw new ApiError(400, "Revisa el tipo y el valor del descuento.");
    try {
      await q(`insert into coupons (code, kind, value, min_total, valid_until, max_uses) values ($1,$2,$3,$4,$5,$6)`,
        [code, b.kind, value, Math.max(0, Math.round(Number(b.min_total) || 0)), /^\d{4}-\d{2}-\d{2}$/.test(b.valid_until || "") ? b.valid_until : null, Number(b.max_uses) > 0 ? Math.round(Number(b.max_uses)) : null]);
    } catch (e: any) { if (e.code === "23505") throw new ApiError(409, "Ese código ya existe."); throw e; }
    return json({ ok: true });
  }
  if (b.action === "coupon_toggle") { await q(`update coupons set active = $2 where id = $1`, [Number(b.id), b.active === true]); return json({ ok: true }); }
  throw new ApiError(400, "Acción desconocida.");
});
