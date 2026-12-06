import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin, requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  const [couriers, zones, byCourier, byZone, cashOrders] = await Promise.all([
    q(`select c.id, c.name, c.phone, c.pay_per_delivery::float8 as pay_per_delivery, c.active,
         (select count(*)::int from orders o where o.courier_id = c.id and o.status in ('LISTO','DESPACHADO')) as en_ruta,
         (select coalesce(sum(o.paid_amount),0)::float8 from orders o where o.courier_id = c.id and o.paid_method ilike 'efectivo' and o.cash_in_at is null and o.payment_status='PAGADO') as por_rendir
       from couriers c order by c.active desc, c.name`),
    q(`select id, name, fee, est_minutes, active from zones order by name`),
    q(`select c.name, count(*)::int as entregas,
         round(avg(extract(epoch from (o.delivered_at - o.dispatched_at))/60))::int as min_ruta,
         round(avg(extract(epoch from (o.delivered_at - o.created_at))/60))::int as min_total
       from orders o join couriers c on c.id = o.courier_id
       where o.status='ENTREGADO' and o.delivered_at > now() - interval '30 days' group by c.name order by 2 desc`),
    q(`select neighborhood as zona, count(*)::int as entregas,
         round(avg(extract(epoch from (delivered_at - created_at))/60))::int as min_total
       from orders where status='ENTREGADO' and delivered_at > now() - interval '30 days' and neighborhood <> '' group by 1 order by 2 desc limit 15`),
    q(`select o.id, o.code, o.customer_name, o.paid_amount, o.courier_id from orders o where o.paid_method ilike 'efectivo' and o.cash_in_at is null and o.payment_status='PAGADO' and o.courier_id is not null order by o.paid_at`),
  ]);
  return json({ ok: true, couriers, zones, byCourier, byZone, cashOrders });
});

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const b = await readJson(req, 3000);
  const dup = (e: any) => { if (e.code === "23505") throw new ApiError(409, "Ya existe uno con ese nombre."); throw e; };

  if (b.action === "assign") {
    await requireAdmin();
    const cid = b.courierId === null || b.courierId === "" ? null : Number(b.courierId);
    const r = await q(`update orders set courier_id = $2, assigned_at = case when $2::bigint is null then null else now() end where id = $1 returning id`, [String(b.orderId), cid]);
    if (!r[0]) throw new ApiError(404, "Pedido no encontrado.");
    return json({ ok: true });
  }
  if (b.action === "settle") {   // el domiciliario entrega el efectivo que cobró → entra a la caja
    await requireAdmin();
    const r = await q(`update orders set cash_in_at = now() where courier_id = $1 and paid_method ilike 'efectivo' and cash_in_at is null and payment_status='PAGADO' returning paid_amount`, [Number(b.courierId)]);
    return json({ ok: true, orders: r.length, amount: r.reduce((t: number, x: any) => t + Number(x.paid_amount), 0) });
  }

  await requireOwner();
  if (b.action === "courier_save") {
    const name = String(b.name || "").trim().slice(0, 60); if (name.length < 2) throw new ApiError(400, "Escribe el nombre.");
    const pay = Math.max(0, Number(b.pay_per_delivery) || 0), phone = String(b.phone || "").replace(/\D/g, "").slice(0, 15);
    try {
      if (b.id) await q(`update couriers set name=$2, phone=$3, pay_per_delivery=$4, active=$5 where id=$1`, [Number(b.id), name, phone, pay, b.active !== false]);
      else await q(`insert into couriers (name, phone, pay_per_delivery) values ($1,$2,$3)`, [name, phone, pay]);
    } catch (e) { dup(e); }
    return json({ ok: true });
  }
  if (b.action === "zone_save") {
    const name = String(b.name || "").trim().slice(0, 60); if (name.length < 2) throw new ApiError(400, "Escribe el barrio o zona.");
    const fee = Math.max(0, Math.round(Number(b.fee) || 0)), est = Math.max(5, Math.min(240, Math.round(Number(b.est_minutes) || 30)));
    try {
      if (b.id) await q(`update zones set name=$2, fee=$3, est_minutes=$4, active=$5 where id=$1`, [Number(b.id), name, fee, est, b.active !== false]);
      else await q(`insert into zones (name, fee, est_minutes) values ($1,$2,$3)`, [name, fee, est]);
    } catch (e) { dup(e); }
    return json({ ok: true });
  }
  if (b.action === "zone_del") { await q(`delete from zones where id=$1`, [Number(b.id)]); return json({ ok: true }); }
  throw new ApiError(400, "Acción desconocida.");
});
