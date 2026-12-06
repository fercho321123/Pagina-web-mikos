import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { q, tx } from "@/lib/db";
import { PAY_METHODS, isCash, openSession, sessionSummary } from "@/lib/biz";

export const dynamic = "force-dynamic";
const money = (v: unknown) => { const n = Math.round(Number(v)); if (!Number.isFinite(n) || n < 0 || n > 1e10) throw new ApiError(400, "Valor inválido."); return n; };

export const GET = handle(async () => {
  await requireAdmin();
  const s = await openSession();
  const history = await q(`select id, opened_at, opened_by, closed_at, closed_by, opening_float::float8 as opening_float, expected_cash::float8 as expected_cash,
      counted_cash::float8 as counted_cash, difference::float8 as difference, note from cash_sessions where closed_at is not null order by id desc limit 20`);
  const unpaid = await q(`select id, code, customer_name, total, status, payment_method from orders where payment_status='PENDIENTE' and status in ('DESPACHADO','LISTO') order by created_at limit 30`);
  return json({ ok: true, methods: PAY_METHODS, session: s, summary: s ? await sessionSummary(s) : null, history, unpaid });
});

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const b = await readJson(req, 3000);

  if (b.action === "open") {
    if (await openSession()) throw new ApiError(409, "Ya hay una caja abierta.");
    const r = await q(`insert into cash_sessions (opened_by, opening_float) values ($1,$2) returning id`, [me.name, money(b.float ?? 0)]);
    return json({ ok: true, id: r[0].id });
  }
  if (b.action === "move") {
    const s = await openSession();
    if (!s) throw new ApiError(409, "Abre la caja primero.");
    if (b.type !== "ingreso" && b.type !== "egreso") throw new ApiError(400, "Tipo inválido.");
    const concept = String(b.concept || "").trim().slice(0, 120);
    if (!concept) throw new ApiError(400, "Escribe el concepto.");
    const amount = money(b.amount); if (amount <= 0) throw new ApiError(400, "El valor debe ser mayor que 0.");
    await q(`insert into cash_movements (session_id, type, concept, amount, created_by) values ($1,$2,$3,$4,$5)`, [s.id, b.type, concept, amount, me.name]);
    return json({ ok: true });
  }
  if (b.action === "close") {
    const s = await openSession();
    if (!s) throw new ApiError(409, "No hay caja abierta.");
    const sum = await sessionSummary(s), counted = money(b.counted);
    await q(`update cash_sessions set closed_at=now(), closed_by=$2, expected_cash=$3, counted_cash=$4, difference=$5, note=$6 where id=$1`,
      [s.id, me.name, sum.expected, counted, counted - sum.expected, String(b.note || "").slice(0, 200)]);
    return json({ ok: true, expected: sum.expected, counted, difference: counted - sum.expected });
  }
  if (b.action === "pay") {
    const method = PAY_METHODS.includes(b.method) ? b.method : null;
    if (!method) throw new ApiError(400, "Medio de pago inválido.");
    const r = await q(
      `update orders set payment_status='PAGADO', paid_method=$2, paid_amount=total, paid_at=coalesce(paid_at, now()), paid_auto=false,
         cash_in_at = case when $3 and courier_id is null then coalesce(cash_in_at, now()) else null end
       where id=$1 and status <> 'CANCELADO' returning id`, [String(b.orderId), method, isCash(method)]);
    if (!r[0]) throw new ApiError(404, "Pedido no encontrado.");
    return json({ ok: true });
  }
  throw new ApiError(400, "Acción desconocida.");
});
