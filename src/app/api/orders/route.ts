import { after } from "next/server";
import { handle, json, readJson, ipHash, ApiError } from "@/lib/http";
import { createOrder } from "@/lib/orders";
import { notifyNewOrder } from "@/lib/notify";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

// Pedido del cliente desde la carta web. Se guarda ANTES de abrir WhatsApp.
export const POST = handle(async (req: Request) => {
  const body = await readJson(req);
  if (body.hp) return json({ ok: true, code: "MKS-0000" }); // trampa para bots (campo oculto)

  const ip = await ipHash(req);
  const recent = await q<{ n: number }>(
    `select count(*)::int as n from orders where ip_hash = $1 and created_at > now() - interval '10 minutes'`, [ip]);
  if (recent[0].n >= 12) throw new ApiError(429, "Demasiados pedidos seguidos. Espera unos minutos o escríbenos por WhatsApp.");

  const { order, snapshot, duplicate } = await createOrder({
    clientToken: body.clientToken,
    lines: body.lines,
    customer: body.customer,
    source: "web",
    ipHash: ip,
    actor: "cliente",
  });
  if (!duplicate) after(() => notifyNewOrder(order));

  return json({
    ok: true,
    duplicate,
    code: order.code,
    dailyNo: order.dailyNo,
    trackPath: `/seguimiento/${order.publicToken}`,
    order: snapshot, // misma forma que MK.buildOrder, con el código real
  });
});
