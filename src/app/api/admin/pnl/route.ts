import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";
const D = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

// Estado de resultados: ventas − costo de insumos − gastos − pago a domiciliarios = utilidad.
export const GET = handle(async (req: Request) => {
  await requireOwner();
  const u = new URL(req.url).searchParams;
  const from = D.test(u.get("from") || "") ? u.get("from")! : today().slice(0, 8) + "01", to = D.test(u.get("to") || "") ? u.get("to")! : today();
  const [sales, cogs, exp, couriers, missing] = await Promise.all([
    q(`select to_char(day,'YYYY-MM-DD') as d, count(*)::int as pedidos, sum(total)::float8 as ventas, coalesce(sum(discount),0)::float8 as descuentos
       from orders where status not in ('NUEVO','CANCELADO') and day between $1 and $2 group by day`, [from, to]),
    q(`select to_char((m.at at time zone 'America/Bogota')::date,'YYYY-MM-DD') as d, sum(-m.qty * coalesce(i.unit_cost,0))::float8 as costo
       from inventory_movements m join inventory_items i on i.id = m.item_id
       where m.type in ('consumo','devolucion') and (m.at at time zone 'America/Bogota')::date between $1 and $2 group by 1`, [from, to]),
    q(`select to_char(day,'YYYY-MM-DD') as d, sum(amount)::float8 as gastos from expenses where day between $1 and $2 group by day`, [from, to]),
    q(`select to_char((o.delivered_at at time zone 'America/Bogota')::date,'YYYY-MM-DD') as d, sum(c.pay_per_delivery)::float8 as domi
       from orders o join couriers c on c.id = o.courier_id
       where o.status='ENTREGADO' and (o.delivered_at at time zone 'America/Bogota')::date between $1 and $2 group by 1`, [from, to]),
    q(`select count(distinct i.id)::int as n from inventory_movements m join inventory_items i on i.id = m.item_id
       where m.type = 'consumo' and i.unit_cost is null and (m.at at time zone 'America/Bogota')::date between $1 and $2`, [from, to]),
  ]);
  const days = new Map<string, any>();
  const row = (d: string) => { if (!days.has(d)) days.set(d, { d, pedidos: 0, ventas: 0, descuentos: 0, costo: 0, gastos: 0, domi: 0 }); return days.get(d); };
  sales.forEach((r: any) => Object.assign(row(r.d), { pedidos: r.pedidos, ventas: r.ventas, descuentos: r.descuentos }));
  cogs.forEach((r: any) => (row(r.d).costo = r.costo));
  exp.forEach((r: any) => (row(r.d).gastos = r.gastos));
  couriers.forEach((r: any) => (row(r.d).domi = r.domi));
  const rows = [...days.values()].sort((a, b) => b.d.localeCompare(a.d)).map((r) => ({ ...r, utilidad: r.ventas - r.costo - r.gastos - r.domi }));
  const t = rows.reduce((a, r) => ({ pedidos: a.pedidos + r.pedidos, ventas: a.ventas + r.ventas, costo: a.costo + r.costo, gastos: a.gastos + r.gastos, domi: a.domi + r.domi, utilidad: a.utilidad + r.utilidad }),
    { pedidos: 0, ventas: 0, costo: 0, gastos: 0, domi: 0, utilidad: 0 });
  return json({ ok: true, from, to, rows, totals: t, itemsWithoutCost: missing[0].n });
});
