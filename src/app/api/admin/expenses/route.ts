import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q, tx } from "@/lib/db";
import { EXPENSE_CATEGORIES, PAY_METHODS, isCash, openSession } from "@/lib/biz";

export const dynamic = "force-dynamic";
const D = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

export const GET = handle(async (req: Request) => {
  await requireOwner();
  const u = new URL(req.url).searchParams;
  const from = D.test(u.get("from") || "") ? u.get("from")! : today().slice(0, 8) + "01", to = D.test(u.get("to") || "") ? u.get("to")! : today();
  const [rows, byCat] = await Promise.all([
    q(`select id, to_char(day,'YYYY-MM-DD') as day, category, description, amount::float8 as amount, method, created_by from expenses where day between $1 and $2 order by day desc, id desc limit 500`, [from, to]),
    q(`select category, sum(amount)::float8 as amount from expenses where day between $1 and $2 group by 1 order by 2 desc`, [from, to]),
  ]);
  return json({ ok: true, from, to, rows, byCat, categories: EXPENSE_CATEGORIES, methods: PAY_METHODS });
});

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireOwner();
  const b = await readJson(req, 2000);
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e10) throw new ApiError(400, "El valor debe ser mayor que 0.");
  const day = D.test(b.day || "") ? b.day : today();
  const category = String(b.category || "Otros").slice(0, 60), method = PAY_METHODS.includes(b.method) ? b.method : "Efectivo";
  const session = await openSession();
  await tx(async (cl) => {
    await cl.query(`insert into expenses (day, category, description, amount, method, created_by) values ($1,$2,$3,$4,$5,$6)`,
      [day, category, String(b.description || "").slice(0, 200), amount, method, me.name]);
    if (isCash(method) && session && day === today()) {   // gasto pagado en efectivo sale de la caja abierta
      await cl.query(`insert into cash_movements (session_id, type, concept, amount, created_by, ref) values ($1,'egreso',$2,$3,$4,'gasto')`, [session.id, `Gasto: ${category}`, amount, me.name]);
    }
  });
  return json({ ok: true });
});

export const DELETE = handle(async (req: Request) => {
  assertSameOrigin(req);
  await requireOwner();
  await q(`delete from expenses where id = $1`, [Number(new URL(req.url).searchParams.get("id"))]);
  return json({ ok: true });
});
