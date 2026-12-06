import type { PoolClient } from "pg";
import { pool, q } from "./db";
import { getSettings } from "./settings";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Rule { id?: number; trigger: string; size: string | null; item_id: number; qty: number }

// Estados en los que el pedido ya "se vendió" y por tanto gasta inventario.
export const DEDUCT_STATUSES = ["CONFIRMADO", "EN_PREPARACION", "LISTO", "DESPACHADO", "ENTREGADO"];
const RESTORE_STATUSES = ["NUEVO", "CANCELADO"];

const GROUPS = ["prot", "veg", "top", "esp", "salsa"];

/** Calcula cuánto insumo gasta un pedido (mapa item_id → cantidad), según las recetas. */
export function consumptionFor(orderItems: any[], rules: Rule[]): Map<number, number> {
  const byTrigger = new Map<string, Rule[]>();
  for (const r of rules) {
    const k = r.trigger;
    if (!byTrigger.has(k)) byTrigger.set(k, []);
    byTrigger.get(k)!.push({ ...r, qty: Number(r.qty), item_id: Number(r.item_id) });
  }
  const out = new Map<number, number>();
  const add = (trigger: string, size: string | null, times: number) => {
    const rs = byTrigger.get(trigger);
    if (!rs || times <= 0) return false;
    // Para cada insumo: la regla del tamaño exacto gana sobre la general.
    const chosen = new Map<number, Rule>();
    for (const r of rs) {
      if (r.size && r.size !== size) continue;
      const cur = chosen.get(r.item_id);
      if (!cur || (r.size && !cur.size)) chosen.set(r.item_id, r);
    }
    for (const r of chosen.values()) out.set(r.item_id, (out.get(r.item_id) || 0) + r.qty * times);
    return chosen.size > 0;
  };

  add("order", null, 1);
  for (const i of orderItems) {
    const q = Number(i.qty) || 0;
    if (i.kind === "tenders") {
      add("tenders", null, q);
      add(`tenders:${i.pkgName}`, null, q);
      for (const s of i.sauces || []) add(`pick:${s}`, null, q);
      for (const c of i.cups || []) if (!add(`addon:${c.n}`, null, q * c.q)) add(`pick:${c.n}`, null, q * c.q);
      continue;
    }
    const size = i.size || null;
    add("burrito", size, q);
    if (i.combo) add("combo", size, q);
    for (const g of GROUPS) for (const n of i.picks?.[g] || []) add(`pick:${n}`, size, q);
    for (const e of i.extras || []) if (!add(`addon:${e.n}`, size, q * e.q)) add(`pick:${e.n}`, size, q * e.q);
  }
  return out;
}

async function loadRules(cl: PoolClient): Promise<Rule[]> {
  return (await cl.query(`select id, trigger, size, item_id, qty from recipe_rules`)).rows;
}

async function move(cl: PoolClient, itemId: number, delta: number, type: string, actor: string, opts: { orderId?: string; note?: string; unitCost?: number | null } = {}) {
  const r = (await cl.query(
    `update inventory_items set stock = stock + $2, updated_at = now(),
       unit_cost = coalesce($3::numeric, unit_cost) where id = $1 returning stock`,
    [itemId, delta, opts.unitCost ?? null])).rows[0];
  if (!r) return null;
  await cl.query(
    `insert into inventory_movements (item_id, actor, type, qty, stock_after, unit_cost, order_id, note)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [itemId, actor, type, delta, r.stock, opts.unitCost ?? null, opts.orderId ?? null, opts.note ?? null]);
  return Number(r.stock);
}
export { move as moveStock };

/**
 * Se llama dentro de la transacción de cambio de estado.
 * Descuenta al aceptar, y devuelve al inventario si el pedido se cancela o vuelve a "Nuevo".
 * Un fallo aquí NUNCA debe frenar la cocina: se aísla con un savepoint.
 */
export async function syncStock(cl: PoolClient, orderId: string, to: string, actor: string) {
  try {
    await cl.query("savepoint inv");
    const o = (await cl.query(`select stock_deducted, items from orders where id = $1 for update`, [orderId])).rows[0];
    if (!o) { await cl.query("release savepoint inv"); return; }

    if (DEDUCT_STATUSES.includes(to) && !o.stock_deducted) {
      const use = consumptionFor(o.items, await loadRules(cl));
      for (const id of [...use.keys()].sort((a, b) => a - b)) {
        await move(cl, id, -round3(use.get(id)!), "consumo", actor, { orderId });
      }
      await cl.query(`update orders set stock_deducted = true where id = $1`, [orderId]);
    } else if (RESTORE_STATUSES.includes(to) && o.stock_deducted) {
      const net = (await cl.query(
        `select item_id, sum(qty) as q from inventory_movements
         where order_id = $1 and type in ('consumo','devolucion') group by item_id having sum(qty) <> 0 order by item_id`, [orderId])).rows;
      for (const r of net) await move(cl, Number(r.item_id), -Number(r.q), "devolucion", actor, { orderId, note: to === "CANCELADO" ? "Pedido cancelado" : "Pedido devuelto a Nuevo" });
      await cl.query(`update orders set stock_deducted = false where id = $1`, [orderId]);
    }
    await cl.query("release savepoint inv");
  } catch (e) {
    console.error("[inventario] no se pudo actualizar el stock del pedido", orderId, (e as Error).message);
    await cl.query("rollback to savepoint inv").catch(() => {});
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Nombres de la carta que se deben ocultar porque falta un insumo de su receta (si está activada la opción). */
export async function refreshAutoAvailability() {
  try {
    const s = await getSettings();
    if (!s.auto_unavailable) {
      await q(`delete from unavailable_items where auto = true`);
      return;
    }
    const rows = await q<{ trigger: string }>(
      `select distinct r.trigger from recipe_rules r join inventory_items i on i.id = r.item_id
       where i.active and i.stock <= 0 and (r.trigger like 'pick:%' or r.trigger like 'addon:%' or r.trigger like 'tenders:%')`);
    const names = rows.map((r) => r.trigger.replace(/^(pick|addon|tenders):/, ""));
    const c = await pool().connect();
    try {
      await c.query("begin");
      await c.query(`delete from unavailable_items where auto = true and not (name = any($1::text[]))`, [names]);
      for (const n of names) await c.query(`insert into unavailable_items (name, auto) values ($1, true) on conflict do nothing`, [n]);
      await c.query("commit");
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
  } catch (e) {
    console.error("[inventario] auto-agotado", (e as Error).message);
  }
}

// ---------------------------------------------------------------------------------------------
// Catálogo de "disparadores" para el editor de recetas (sale de config.js: una sola fuente).
// ---------------------------------------------------------------------------------------------
import { loadLegacy } from "./legacy";

export interface Trigger { value: string; label: string; group: string; sizeScope: boolean }

export function recipeCatalog() {
  const { MIKOS } = loadLegacy();
  const sizes: string[] = MIKOS.sizes.map((s: any) => s.name);
  const t: Trigger[] = [
    { value: "order", label: "Por cada pedido (bolsa, servilletas…)", group: "General", sizeScope: false },
    { value: "burrito", label: "Por cada burrito", group: "General", sizeScope: true },
    { value: "combo", label: "Por cada combo (papas + gaseosa)", group: "General", sizeScope: true },
    { value: "tenders", label: "Por cada paquete de tenders", group: "General", sizeScope: false },
  ];
  for (const p of MIKOS.tenders.packages) t.push({ value: `tenders:${p.name}`, label: p.name, group: "Tenders", sizeScope: false });
  for (const g of Object.keys(MIKOS.groups)) {
    for (const it of MIKOS.groups[g].items) t.push({ value: `pick:${it.n}`, label: it.n, group: MIKOS.groups[g].title, sizeScope: g === "prot" || g === "esp" || g === "top" || g === "veg" || g === "salsa" });
  }
  for (const e of MIKOS.extras || []) t.push({ value: `addon:${e.n}`, label: `${e.n} (extra)`, group: "Extras", sizeScope: false });
  return { triggers: t, sizes };
}
