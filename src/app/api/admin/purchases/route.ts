import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q, tx } from "@/lib/db";
import { moveStock, refreshAutoAvailability } from "@/lib/inventory";
import { PAY_METHODS, isCash, openSession } from "@/lib/biz";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  await requireOwner();
  const itemId = Number(new URL(req.url).searchParams.get("item"));
  const [suppliers, orders, items, suggested] = await Promise.all([
    q(`select id, name, phone, notes, active from suppliers order by active desc, name`),
    q(`select p.id, p.status, p.note, p.created_at, p.created_by, p.received_at, p.received_by, p.paid_method, p.total::float8 as total, s.name as supplier,
         (select json_agg(json_build_object('id', l.id, 'item_id', l.item_id, 'item', i.name, 'unit', i.unit, 'qty', l.qty::float8, 'unit_cost', l.unit_cost::float8) order by l.id)
            from purchase_lines l join inventory_items i on i.id = l.item_id where l.po_id = p.id) as lines
       from purchase_orders p left join suppliers s on s.id = p.supplier_id order by p.id desc limit 60`),
    q(`select id, name, unit, unit_cost::float8 as unit_cost from inventory_items where active order by name`),
    // Sugerido: lo que está en/bajo el mínimo, o que no alcanza para la venta de la última semana.
    q(`with week as (
         select item_id, -sum(qty)::float8 as used from inventory_movements
         where type in ('consumo','devolucion') and at > now() - interval '7 days' group by item_id)
       select i.id, i.name, i.unit, i.stock::float8 as stock, i.min_stock::float8 as min_stock, i.unit_cost::float8 as unit_cost,
              coalesce(w.used,0) as week_used,
              ceil(greatest(i.min_stock * 2 - i.stock, coalesce(w.used,0) - i.stock, 0))::float8 as qty,
              (select s.name from purchase_lines l join purchase_orders p on p.id = l.po_id left join suppliers s on s.id = p.supplier_id
                where l.item_id = i.id and p.status='RECIBIDA' order by p.received_at desc limit 1) as last_supplier
       from inventory_items i left join week w on w.item_id = i.id
       where i.active and ((i.min_stock > 0 and i.stock <= i.min_stock) or (coalesce(w.used,0) > i.stock and coalesce(w.used,0) > 0))
       order by i.name`),
  ]);
  const history = Number.isSafeInteger(itemId) && itemId > 0 ? await q(
    `select p.received_at, s.name as supplier, l.qty::float8 as qty, l.unit_cost::float8 as unit_cost
     from purchase_lines l join purchase_orders p on p.id = l.po_id left join suppliers s on s.id = p.supplier_id
     where l.item_id = $1 and p.status = 'RECIBIDA' order by p.received_at desc limit 20`, [itemId]) : [];
  return json({ ok: true, suppliers, orders, items, suggested, history, methods: [...PAY_METHODS, "Crédito"] });
});

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireOwner();
  const b = await readJson(req, 100_000);

  if (b.action === "supplier_save") {
    const name = String(b.name || "").trim().slice(0, 80); if (name.length < 2) throw new ApiError(400, "Escribe el nombre del proveedor.");
    try {
      if (b.id) await q(`update suppliers set name=$2, phone=$3, notes=$4, active=$5 where id=$1`, [Number(b.id), name, String(b.phone || "").slice(0, 30), String(b.notes || "").slice(0, 200), b.active !== false]);
      else await q(`insert into suppliers (name, phone, notes) values ($1,$2,$3)`, [name, String(b.phone || "").slice(0, 30), String(b.notes || "").slice(0, 200)]);
    } catch (e: any) { if (e.code === "23505") throw new ApiError(409, "Ya existe un proveedor con ese nombre."); throw e; }
    return json({ ok: true });
  }

  if (b.action === "po_create") {
    const lines = (Array.isArray(b.lines) ? b.lines : []).map((l: any) => ({ itemId: Number(l.itemId), qty: Number(l.qty), cost: Math.max(0, Number(l.unitCost) || 0) }))
      .filter((l: any) => Number.isSafeInteger(l.itemId) && l.qty > 0 && l.qty < 1e6);
    if (!lines.length) throw new ApiError(400, "Agrega al menos un insumo con cantidad.");
    const id = await tx(async (cl) => {
      const po = (await cl.query(`insert into purchase_orders (supplier_id, note, created_by, total) values ($1,$2,$3,$4) returning id`,
        [b.supplierId ? Number(b.supplierId) : null, String(b.note || "").slice(0, 200), me.name, lines.reduce((t: number, l: any) => t + l.qty * l.cost, 0)])).rows[0];
      for (const l of lines) await cl.query(`insert into purchase_lines (po_id, item_id, qty, unit_cost) values ($1,$2,$3,$4)`, [po.id, l.itemId, l.qty, l.cost]);
      return po.id;
    });
    return json({ ok: true, id });
  }

  if (b.action === "po_cancel") {
    const r = await q(`update purchase_orders set status='CANCELADA' where id=$1 and status='PEDIDA' returning id`, [Number(b.id)]);
    if (!r[0]) throw new ApiError(404, "La orden no existe o ya fue recibida.");
    return json({ ok: true });
  }

  if (b.action === "po_receive") {   // llegó la mercancía: suma al inventario y guarda el precio pagado
    const method = [...PAY_METHODS, "Crédito"].includes(b.method) ? b.method : "Efectivo";
    const edits = new Map<number, { qty: number; cost: number }>((Array.isArray(b.lines) ? b.lines : []).map((l: any) => [Number(l.lineId), { qty: Number(l.qty), cost: Math.max(0, Number(l.unitCost) || 0) }]));
    const session = await openSession();
    const total = await tx(async (cl) => {
      const po = (await cl.query(`select id, status from purchase_orders where id=$1 for update`, [Number(b.id)])).rows[0];
      if (!po) throw new ApiError(404, "Orden no encontrada.");
      if (po.status !== "PEDIDA") throw new ApiError(409, "Esa orden ya fue recibida o cancelada.");
      const lines = (await cl.query(`select id, item_id, qty, unit_cost from purchase_lines where po_id=$1 order by id`, [po.id])).rows;
      let sum = 0;
      for (const l of lines) {
        const e = edits.get(Number(l.id));
        const qty = e && e.qty >= 0 ? e.qty : Number(l.qty), cost = e ? e.cost : Number(l.unit_cost);
        await cl.query(`update purchase_lines set qty=$2, unit_cost=$3 where id=$1`, [l.id, Math.max(qty, 0.001), cost]);
        if (qty > 0) { await moveStock(cl, Number(l.item_id), qty, "entrada", me.name, { note: `Compra #${po.id}`, unitCost: cost > 0 ? cost : null }); sum += qty * cost; }
      }
      await cl.query(`update purchase_orders set status='RECIBIDA', received_at=now(), received_by=$2, paid_method=$3, total=$4 where id=$1`, [po.id, me.name, method, sum]);
      if (isCash(method) && session && sum > 0) {
        await cl.query(`insert into cash_movements (session_id, type, concept, amount, created_by, ref) values ($1,'egreso',$2,$3,$4,$5)`, [session.id, `Compra #${po.id}`, sum, me.name, `PO${po.id}`]);
      }
      return sum;
    });
    await refreshAutoAvailability();
    return json({ ok: true, total });
  }
  throw new ApiError(400, "Acción desconocida.");
});
