import type { PoolClient } from "pg";
import { q } from "./db";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const PAY_METHODS = ["Efectivo", "Nequi", "Daviplata", "Transferencia", "Datáfono"];
export const EXPENSE_CATEGORIES = ["Arriendo", "Servicios (luz, agua, gas, internet)", "Domiciliarios", "Publicidad", "Nómina", "Mantenimiento", "Impuestos", "Otros"];
export const isCash = (m?: string | null) => /efectivo/i.test(m || "");
export const BOG = "'America/Bogota'";

export async function openSession(): Promise<any | null> {
  return (await q(`select * from cash_sessions where closed_at is null order by id desc limit 1`))[0] || null;
}

/** Cobro automático al entregar: usa el medio que declaró el cliente; se puede corregir después. */
export async function syncPayment(cl: PoolClient, orderId: string, to: string) {
  try {
    await cl.query("savepoint pay");
    const o = (await cl.query(`select payment_status, paid_auto, payment_method, total, courier_id from orders where id = $1`, [orderId])).rows[0];
    if (o) {
      if (to === "ENTREGADO" && o.payment_status !== "PAGADO") {
        const m = o.payment_method || "Efectivo";
        await cl.query(
          `update orders set payment_status='PAGADO', paid_method=$2, paid_amount=total, paid_at=now(), paid_auto=true,
             cash_in_at = case when $3 and courier_id is null then now() else null end where id=$1`, [orderId, m, isCash(m)]);
      } else if (to !== "ENTREGADO" && o.paid_auto && o.payment_status === "PAGADO") {
        await cl.query(`update orders set payment_status='PENDIENTE', paid_method=null, paid_amount=null, paid_at=null, paid_auto=false, cash_in_at=null where id=$1`, [orderId]);
      }
    }
    await cl.query("release savepoint pay");
  } catch (e) {
    console.error("[cobro]", (e as Error).message);
    await cl.query("rollback to savepoint pay").catch(() => {});
  }
}

/** Resumen de una sesión de caja (abierta o cerrada). */
export async function sessionSummary(s: any) {
  const to = s.closed_at ? new Date(s.closed_at) : new Date();
  const [cash, movs, byMethod, pending] = await Promise.all([
    q(`select coalesce(sum(paid_amount),0)::float8 as v, count(*)::int as n from orders where paid_method ilike 'efectivo' and cash_in_at >= $1 and cash_in_at <= $2`, [s.opened_at, to]),
    q(`select id, at, type, concept, amount::float8 as amount, created_by, ref from cash_movements where session_id = $1 order by at`, [s.id]),
    q(`select paid_method as method, count(*)::int as n, sum(paid_amount)::float8 as amount from orders where paid_at >= $1 and paid_at <= $2 and payment_status='PAGADO' group by 1 order by 3 desc`, [s.opened_at, to]),
    q(`select coalesce(sum(o.paid_amount),0)::float8 as v, count(*)::int as n from orders o where o.paid_method ilike 'efectivo' and o.cash_in_at is null and o.payment_status='PAGADO' and o.courier_id is not null`),
  ]);
  const ing = movs.filter((m: any) => m.type === "ingreso").reduce((t: number, m: any) => t + m.amount, 0);
  const egr = movs.filter((m: any) => m.type === "egreso").reduce((t: number, m: any) => t + m.amount, 0);
  const opening = Number(s.opening_float);
  return {
    opening, cashSales: cash[0].v, cashOrders: cash[0].n, ingresos: ing, egresos: egr,
    expected: opening + cash[0].v + ing - egr, movements: movs, byMethod, courierCashPending: pending[0].v, courierCashOrders: pending[0].n,
  };
}
