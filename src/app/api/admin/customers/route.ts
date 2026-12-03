import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

// Autocompletar clientes frecuentes al crear un pedido a mano (por teléfono o nombre).
export const GET = handle(async (req: Request) => {
  await requireOwner();
  const s = (new URL(req.url).searchParams.get("q") || "").trim().replace(/[%_\\]/g, "");
  if (s.length < 3) return json({ ok: true, customers: [] });
  const rows = await q(
    `select distinct on (customer_phone) customer_name as nombre, customer_phone as tel, address as dir,
            neighborhood as barrio, reference as ref, payment_method as pago
     from orders where customer_phone like $1 or customer_name ilike $2
     order by customer_phone, created_at desc limit 6`, [`${s}%`, `%${s}%`]);
  return json({ ok: true, customers: rows });
});
