import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { q, tx } from "./db";
import { ApiError } from "./http";
import { loadLegacy } from "./legacy";
import { getSettings, getUnavailable } from "./settings";
import { syncStock, refreshAutoAvailability } from "./inventory";
import { syncPayment } from "./biz";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const STATUSES = ["NUEVO", "CONFIRMADO", "EN_PREPARACION", "LISTO", "DESPACHADO", "ENTREGADO", "CANCELADO"] as const;
export type Status = (typeof STATUSES)[number];

export interface Order {
  id: string;
  code: string;
  dailyNo: number;
  day: string;
  source: string;
  status: Status;
  customerName: string;
  customerPhone: string;
  address: string;
  neighborhood: string;
  reference: string;
  paymentMethod: string;
  payWith: number | null;
  orderNote: string;
  items: any[];
  totals: any;
  total: number;
  publicToken: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
  readyAt: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  printedAt: string | null;
  printCount: number;
  courierId: number | null;
  paymentStatus: string;
  paidMethod: string | null;
  discount: number;
  couponCode: string | null;
}

const iso = (d: any) => (d ? new Date(d).toISOString() : null);

export function mapOrder(r: any): Order {
  return {
    id: r.id,
    code: r.code,
    dailyNo: r.daily_no,
    day: typeof r.day === "string" ? r.day : new Date(r.day).toLocaleDateString("en-CA"),
    source: r.source,
    status: r.status,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    address: r.address,
    neighborhood: r.neighborhood,
    reference: r.reference,
    paymentMethod: r.payment_method,
    payWith: r.pay_with,
    orderNote: r.order_note,
    items: r.items,
    totals: r.totals,
    total: r.total,
    publicToken: r.public_token,
    createdBy: r.created_by,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
    confirmedAt: iso(r.confirmed_at),
    readyAt: iso(r.ready_at),
    dispatchedAt: iso(r.dispatched_at),
    deliveredAt: iso(r.delivered_at),
    cancelledAt: iso(r.cancelled_at),
    cancelReason: r.cancel_reason,
    printedAt: iso(r.printed_at),
    printCount: r.print_count,
    courierId: r.courier_id == null ? null : Number(r.courier_id),
    paymentStatus: r.payment_status,
    paidMethod: r.paid_method,
    discount: r.discount,
    couponCode: r.coupon_code,
  };
}

// Columnas con el día ya como texto (evita problemas de zona horaria al leer `date`)
const COLS = `id, seq, code, to_char(day,'YYYY-MM-DD') as day, daily_no, client_token, public_token, source, status,
  customer_name, customer_phone, address, neighborhood, reference, payment_method, pay_with, order_note,
  items, totals, total, created_by, created_at, updated_at, confirmed_at, ready_at, dispatched_at,
  delivered_at, cancelled_at, cancel_reason, printed_at, print_count,
  courier_id, payment_status, paid_method, discount, coupon_code`;

// ---------------------------------------------------------------------------------------------
// Validación: el servidor NUNCA confía en precios del navegador; recalcula todo desde la carta.
// ---------------------------------------------------------------------------------------------
const bad = (msg: string, extra?: Record<string, unknown>) => new ApiError(422, msg, extra);
const str = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);

function sanitizeLines(L: ReturnType<typeof loadLegacy>, raw: unknown): any[] {
  const { MIKOS, MK } = L;
  if (!Array.isArray(raw) || raw.length < 1) throw bad("Tu pedido está vacío.");
  if (raw.length > 30) throw bad("El pedido tiene demasiados productos. Divídelo en dos.");
  const maxQty = MIKOS.maxQty || 10;
  const maxNote = MIKOS.maxNote || 200;

  return raw.map((r: any, idx: number) => {
    if (!r || typeof r !== "object") throw bad(`Producto ${idx + 1} inválido.`);
    const qty = Number(r.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > maxQty) throw bad(`Cantidad inválida en el producto ${idx + 1}.`);
    const note = str(r.note, maxNote);

    if (r.kind === "tenders") {
      const pkg = MIKOS.tenders.packages.find((p: any) => p.id === r.pkg);
      if (!pkg) throw bad(`Paquete de tenders inválido en el producto ${idx + 1}.`);
      const sauces: string[] = [...new Set<string>((Array.isArray(r.sauces) ? r.sauces : []).map((s: unknown) => String(s)))];
      if (sauces.some((s) => !MIKOS.tenders.sauces.includes(s))) throw bad("Salsa inválida en los tenders.");
      const cups: Record<string, number> = {};
      for (const [n, c] of Object.entries(r.cups && typeof r.cups === "object" ? r.cups : {})) {
        const k = Number(c);
        if (!MIKOS.tenders.sauces.includes(n) || !Number.isInteger(k) || k < 0 || k > 10) throw bad("Salsa adicional inválida.");
        if (k > 0) cups[n] = k;
      }
      return { kind: "tenders", pkg: pkg.id, sauces, cups, qty, note };
    }

    const size = MIKOS.sizes.find((s: any) => s.id === r.size);
    if (!size) throw bad(`Tamaño inválido en el producto ${idx + 1}.`);
    const combo = r.combo === true;
    let drink: string | null = null;
    if (combo && MIKOS.drinks?.length) {
      drink = String(r.drink ?? "");
      if (!MIKOS.drinks.includes(drink)) throw bad("Elige la gaseosa de tu combo.");
    }
    const picks: Record<string, string[]> = {};
    for (const g of MK.KEYS) {
      const names = [...new Set<string>((Array.isArray(r.picks?.[g]) ? r.picks[g] : []).map((s: unknown) => String(s)))];
      const valid = MIKOS.groups[g].items.map((i: any) => i.n);
      if (names.some((n) => !valid.includes(n))) throw bad(`Ingrediente inválido en ${MIKOS.groups[g].title.toLowerCase()}.`);
      picks[g] = names;
    }
    const addons: Record<string, number> = {};
    for (const [k, c] of Object.entries(r.addons && typeof r.addons === "object" ? r.addons : {})) {
      const n = Number(c);
      if (!MK.ADDABLE.find((a: any) => a.key === k) || !Number.isInteger(n) || n < 0 || n > 10) throw bad("Extra inválido.");
      if (n > 0) addons[k] = n;
    }
    return { kind: "burrito", size: size.id, combo, drink, qty, note, picks, addons };
  });
}

function namesUsed(L: ReturnType<typeof loadLegacy>, lines: any[]): string[] {
  const { MK } = L;
  const out = new Set<string>();
  for (const l of lines) {
    if (l.kind === "tenders") {
      l.sauces.forEach((s: string) => out.add(s));
      Object.keys(l.cups).forEach((s) => out.add(s));
      out.add(L.MK.tenders.pkg(l.pkg).name);
    } else {
      MK.KEYS.forEach((g: string) => l.picks[g].forEach((n: string) => out.add(n)));
      Object.keys(l.addons).forEach((k) => { const a = MK.ADDABLE.find((x: any) => x.key === k); if (a) out.add(a.n); });
    }
  }
  return [...out];
}

export interface CreateInput {
  clientToken?: string | null;
  lines: unknown;
  customer: any;
  source: "web" | "manual";
  ipHash?: string | null;
  actor: string;
  skipAvailability?: boolean;
  couponCode?: string | null;
}

export async function createOrder(input: CreateInput): Promise<{ order: Order; snapshot: any; duplicate: boolean }> {
  const settings = await getSettings();
  const isWeb = input.source === "web";
  if (isWeb && !settings.accepting_orders) {
    throw new ApiError(409, settings.closed_message, { code: "CLOSED" });
  }

  const L = loadLegacy({ deliveryFee: settings.delivery_fee });
  const { MK } = L;

  // Idempotencia: si este mismo envío ya se guardó (reintento por mala señal), devolvemos el mismo pedido.
  const token = input.clientToken && /^[A-Za-z0-9_-]{8,64}$/.test(input.clientToken) ? input.clientToken : null;
  if (token) {
    const prev = await q(`select ${COLS} from orders where client_token = $1`, [token]);
    if (prev[0]) return { order: mapOrder(prev[0]), snapshot: snapshotOf(mapOrder(prev[0])), duplicate: true };
  }

  const lines = sanitizeLines(L, input.lines);
  for (const l of lines) {
    const errs = MK.checkLine(l);
    if (errs.length) throw bad(errs[0].msg, { code: "INVALID_LINE" });
  }

  if (!input.skipAvailability) {
    const gone = new Set(await getUnavailable());
    const hit = namesUsed(L, lines).filter((n) => gone.has(n));
    if (hit.length) throw new ApiError(409, `Se agotó: ${hit.join(", ")}. Quítalo de tu pedido y vuelve a enviarlo.`, { code: "UNAVAILABLE", items: hit });
  }

  const c = input.customer || {};
  const cust0 = {
    nombre: str(c.nombre, 80), tel: str(c.tel, 20), dir: str(c.dir, 160), barrio: str(c.barrio, 80),
    ref: str(c.ref, 160), pago: str(c.pago, 40), pagaCon: str(c.pagaCon, 12), notas: str(c.notas, 200),
  };
  const total = MK.totals(lines).total;
  const errs = MK.checkCustomer(cust0, total);
  if (Object.keys(errs).length) throw bad(Object.values(errs)[0] as string, { code: "INVALID_CUSTOMER", fields: errs });
  const cust = { ...cust0, tel: MK.digits(cust0.tel), pagaCon: MK.isCash(cust0.pago) ? String(+MK.digits(cust0.pagaCon)) : "" };

  // Pedido manual: si el barrio tiene una zona con tarifa propia, se usa esa tarifa de domicilio.
  let snapshot = MK.buildOrder("PENDIENTE", lines, cust);
  if (input.source === "manual" && cust.barrio) {
    const z = (await q(`select fee from zones where active and lower(name) = lower($1)`, [cust.barrio]))[0];
    if (z) { const Lz = loadLegacy({ deliveryFee: Number(z.fee) }); snapshot = Lz.MK.buildOrder("PENDIENTE", lines, cust); }
  }

  // Cupón (solo pedidos creados en el panel): descuenta sobre productos, nunca sobre el domicilio.
  let discount = 0, couponCode: string | null = null;
  const code = String(input.couponCode || "").trim().toUpperCase().slice(0, 30);
  if (code) {
    const cp = (await q(`select * from coupons where code = $1 and active`, [code]))[0];
    const sub = (snapshot.totals.base || 0) + (snapshot.totals.extras || 0);
    if (!cp) throw bad("Ese cupón no existe o está desactivado.");
    if (cp.valid_until && new Date(cp.valid_until) < new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }))) throw bad("Ese cupón está vencido.");
    if (cp.max_uses && cp.uses >= cp.max_uses) throw bad("Ese cupón ya alcanzó su límite de usos.");
    if (sub < cp.min_total) throw bad(`El cupón aplica desde $${Number(cp.min_total).toLocaleString("es-CO")} en productos.`);
    discount = cp.kind === "percent" ? Math.round((sub * Number(cp.value)) / 100) : Math.round(Number(cp.value));
    discount = Math.max(0, Math.min(discount, sub));
    couponCode = code;
    snapshot.totals = { ...snapshot.totals, discount, coupon: code, total: snapshot.totals.total - discount };
  }
  const publicToken = randomBytes(9).toString("base64url");

  const run = () =>
    tx(async (cl: PoolClient) => {
      const day = (await cl.query(`select (now() at time zone 'America/Bogota')::date as d`)).rows[0].d;
      const dn = (await cl.query(
        `insert into daily_counters (day, n) values ($1, 1)
         on conflict (day) do update set n = daily_counters.n + 1 returning n`, [day])).rows[0].n;
      const seq = Number((await cl.query(`select nextval('order_seq') as s`)).rows[0].s);
      const code = "MKS-" + String(seq).padStart(4, "0");
      const row = (await cl.query(
        `insert into orders (seq, code, day, daily_no, client_token, public_token, source, status,
           customer_name, customer_phone, address, neighborhood, reference, payment_method, pay_with, order_note,
           items, totals, total, ip_hash, created_by, discount, coupon_code)
         values ($1,$2,$3,$4,$5,$6,$7,'NUEVO',$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20,$21,$22)
         returning ${COLS}`,
        [seq, code, day, dn, token, publicToken, input.source, cust.nombre, cust.tel, cust.dir, cust.barrio, cust.ref,
         cust.pago, cust.pagaCon ? Number(cust.pagaCon) : null, cust.notas, JSON.stringify(snapshot.items),
         JSON.stringify(snapshot.totals), snapshot.totals.total, input.ipHash ?? null, input.actor, discount, couponCode])).rows[0];
      if (couponCode) {
        const u = await cl.query(`update coupons set uses = uses + 1 where code = $1 and (max_uses is null or uses < max_uses)`, [couponCode]);
        if (!u.rowCount) throw bad("Ese cupón ya alcanzó su límite de usos.");
      }
      await cl.query(`insert into order_events (order_id, actor, type, to_status, note) values ($1,$2,'creado','NUEVO',$3)`,
        [row.id, input.actor, input.source === "web" ? "Pedido desde la carta web" : "Pedido creado en el panel"]);
      return mapOrder(row);
    });

  let order: Order;
  try {
    order = await run();
  } catch (e: any) {
    if (e?.code === "23505" && token) {
      const prev = await q(`select ${COLS} from orders where client_token = $1`, [token]);
      if (prev[0]) return { order: mapOrder(prev[0]), snapshot: snapshotOf(mapOrder(prev[0])), duplicate: true };
    }
    throw e;
  }
  return { order, snapshot: snapshotOf(order), duplicate: false };
}

/** Objeto con la misma forma que MK.buildOrder, pero con el código real: el navegador arma con él el mensaje de WhatsApp. */
export function snapshotOf(o: Order) {
  return {
    id: o.code,
    status: o.status,
    createdAt: o.createdAt,
    type: "DOMICILIO",
    customer: {
      nombre: o.customerName, tel: o.customerPhone, dir: o.address, barrio: o.neighborhood, ref: o.reference,
      pago: o.paymentMethod, pagaCon: o.payWith ? String(o.payWith) : "", notas: o.orderNote,
    },
    items: o.items,
    totals: o.totals,
  };
}

// ---------------------------------------------------------------------------------------------
// Consultas del panel
// ---------------------------------------------------------------------------------------------
export async function getOrder(id: string): Promise<Order | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await q(`select ${COLS} from orders where id = $1`, [id]);
  return r[0] ? mapOrder(r[0]) : null;
}

export async function getOrderByToken(token: string): Promise<Order | null> {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(token)) return null;
  const r = await q(`select ${COLS} from orders where public_token = $1`, [token]);
  return r[0] ? mapOrder(r[0]) : null;
}

/** Tablero: todo lo que sigue abierto (sin importar el día) + lo cerrado en las últimas 12 horas. */
export async function listBoard(): Promise<Order[]> {
  const r = await q(
    `select ${COLS} from orders
     where status not in ('ENTREGADO','CANCELADO') or updated_at > now() - interval '12 hours'
     order by created_at asc limit 400`);
  return r.map(mapOrder);
}

export interface HistoryFilter { from?: string; to?: string; status?: string; search?: string; limit?: number }

export async function listHistory(f: HistoryFilter) {
  const where: string[] = [];
  const p: unknown[] = [];
  const add = (sql: string, v: unknown) => { p.push(v); where.push(sql.replace("?", `$${p.length}`)); };
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) add("day >= ?", f.from);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) add("day <= ?", f.to);
  if (f.status && (STATUSES as readonly string[]).includes(f.status)) add("status = ?", f.status);
  if (f.search?.trim()) {
    const s = `%${f.search.trim().replace(/[%_\\]/g, "")}%`;
    p.push(s);
    where.push(`(code ilike $${p.length} or customer_name ilike $${p.length} or customer_phone ilike $${p.length} or address ilike $${p.length})`);
  }
  const w = where.length ? "where " + where.join(" and ") : "";
  const rows = await q(`select ${COLS} from orders ${w} order by created_at desc limit ${Math.min(f.limit || 300, 1000)}`, p);
  const sum = await q(
    `select status, count(*)::int as n, coalesce(sum(total),0)::bigint as amount from orders ${w} group by status`, p);
  return { orders: rows.map(mapOrder), summary: sum.map((s) => ({ status: s.status as string, n: s.n as number, amount: Number(s.amount) })) };
}

export async function getEvents(orderId: string) {
  return q(`select at, actor, type, from_status, to_status, note from order_events where order_id = $1 order by at asc, id asc`, [orderId]);
}

// ---------------------------------------------------------------------------------------------
// Cambios de estado (siempre dejan rastro en la bitácora; nada se borra)
// ---------------------------------------------------------------------------------------------
export async function changeStatus(id: string, to: Status, actor: string, opts: { expectedFrom?: string; reason?: string } = {}) {
  if (!STATUSES.includes(to)) throw new ApiError(400, "Estado inválido.");
  return tx(async (cl) => {
    const cur = (await cl.query(`select status from orders where id = $1 for update`, [id])).rows[0];
    if (!cur) throw new ApiError(404, "Pedido no encontrado.");
    if (opts.expectedFrom && cur.status !== opts.expectedFrom) {
      throw new ApiError(409, "Otro dispositivo ya cambió este pedido. Se actualizó la pantalla.", { code: "STALE", current: cur.status });
    }
    if (cur.status === to) return mapOrder((await cl.query(`select ${COLS} from orders where id=$1`, [id])).rows[0]);
    const reason = to === "CANCELADO" ? (opts.reason || "").slice(0, 200) : null;
    const row = (await cl.query(
      `update orders set status = $2, updated_at = now(),
         confirmed_at  = case when $2 in ('CONFIRMADO','EN_PREPARACION') and confirmed_at is null then now() else confirmed_at end,
         ready_at      = case when $2 = 'LISTO'      then coalesce(ready_at, now())      else ready_at end,
         dispatched_at = case when $2 = 'DESPACHADO' then coalesce(dispatched_at, now()) else dispatched_at end,
         delivered_at  = case when $2 = 'ENTREGADO'  then coalesce(delivered_at, now())  else delivered_at end,
         cancelled_at  = case when $2 = 'CANCELADO'  then now() else null end,
         cancel_reason = case when $2 = 'CANCELADO'  then $3 else null end
       where id = $1 returning ${COLS}`, [id, to, reason])).rows[0];
    await cl.query(
      `insert into order_events (order_id, actor, type, from_status, to_status, note) values ($1,$2,'estado',$3,$4,$5)`,
      [id, actor, cur.status, to, reason]);
    await syncStock(cl, id, to, actor);
    await syncPayment(cl, id, to);
    return mapOrder(row);
  }).then(async (o) => { await refreshAutoAvailability(); return o; });
}

export async function markPrinted(id: string, actor: string) {
  return tx(async (cl) => {
    const r = (await cl.query(
      `update orders set printed_at = now(), print_count = print_count + 1 where id = $1 returning print_count`, [id])).rows[0];
    if (!r) throw new ApiError(404, "Pedido no encontrado.");
    await cl.query(`insert into order_events (order_id, actor, type, note) values ($1,$2,'impreso',$3)`,
      [id, actor, `Tirilla #${r.print_count}`]);
    return r.print_count as number;
  });
}
