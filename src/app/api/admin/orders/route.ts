import { after } from "next/server";
import { handle, json, readJson, assertSameOrigin } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { createOrder, listBoard } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { notifyNewOrder } from "@/lib/notify";

export const dynamic = "force-dynamic";

// Tablero: el panel consulta esto cada pocos segundos.
export const GET = handle(async () => {
  await requireAdmin();
  const [orders, s] = await Promise.all([listBoard(), getSettings()]);
  return json({ ok: true, serverTime: new Date().toISOString(), orders, settings: { accepting_orders: s.accepting_orders, auto_print: s.auto_print } });
});

// Crear un pedido a mano (llamada telefónica, mensaje de WhatsApp, mostrador).
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const body = await readJson(req);
  const { order, duplicate } = await createOrder({
    clientToken: body.clientToken, lines: body.lines, customer: body.customer,
    source: "manual", actor: me.name, skipAvailability: true, couponCode: body.couponCode,
  });
  if (!duplicate) after(() => notifyNewOrder(order));
  return json({ ok: true, order, duplicate });
});
