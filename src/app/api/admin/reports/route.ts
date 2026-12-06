import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";
const D = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

export const GET = handle(async (req: Request) => {
  await requireOwner();
  const u = new URL(req.url).searchParams;
  const from = D.test(u.get("from") || "") ? u.get("from")! : new Date(Date.now() - 29 * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Bogota" }), to = D.test(u.get("to") || "") ? u.get("to")! : today();
  const p = [from, to];
  const [products, ingredients, hours, cancels, methods, dow, totals] = await Promise.all([
    q(`select coalesce(i->>'pkgName', (i->>'size') || case when (i->>'combo')::boolean then ' · combo' else ' · solo' end) as producto,
         sum((i->>'qty')::int)::int as unidades, sum((i->>'total')::int)::float8 as ventas
       from orders o, jsonb_array_elements(o.items) i where o.status not in ('NUEVO','CANCELADO') and o.day between $1 and $2 group by 1 order by 2 desc`, p),
    q(`select v as ingrediente, sum((i->>'qty')::int)::int as veces
       from orders o, jsonb_array_elements(o.items) i, jsonb_each(coalesce(i->'picks','{}'::jsonb)) g(k, arr), jsonb_array_elements_text(g.arr) v
       where o.status not in ('NUEVO','CANCELADO') and o.day between $1 and $2 group by 1 order by 2 desc limit 15`, p),
    q(`select extract(hour from created_at at time zone 'America/Bogota')::int as hora, count(*)::int as pedidos, coalesce(sum(total),0)::float8 as ventas
       from orders where status <> 'CANCELADO' and day between $1 and $2 group by 1 order by 1`, p),
    q(`select coalesce(nullif(cancel_reason,''),'Sin motivo') as motivo, count(*)::int as pedidos, sum(total)::float8 as valor
       from orders where status = 'CANCELADO' and day between $1 and $2 group by 1 order by 2 desc`, p),
    q(`select coalesce(paid_method, 'Sin cobrar') as medio, count(*)::int as pedidos, sum(total)::float8 as valor
       from orders where status not in ('NUEVO','CANCELADO') and day between $1 and $2 group by 1 order by 3 desc`, p),
    q(`select extract(dow from created_at at time zone 'America/Bogota')::int as dia, count(*)::int as pedidos, coalesce(sum(total),0)::float8 as ventas
       from orders where status <> 'CANCELADO' and day between $1 and $2 group by 1 order by 1`, p),
    q(`select count(*) filter (where status not in ('NUEVO','CANCELADO'))::int as pedidos, count(*) filter (where status='CANCELADO')::int as cancelados,
         coalesce(sum(total) filter (where status not in ('NUEVO','CANCELADO')),0)::float8 as ventas from orders where day between $1 and $2`, p),
  ]);
  return json({ ok: true, from, to, products, ingredients, hours, cancels, methods, dow, totals: totals[0] });
});
