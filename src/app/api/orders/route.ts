import { after } from "next/server";
import { handle, json, readJson, assertSameOrigin, ipHash, ApiError } from "@/lib/http";
import { createOrder, snapshotOf } from "@/lib/orders";
import { notifyNewOrder } from "@/lib/notify";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Crea pedidos desde la carta pública. No requiere sesión administrativa. */
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const body = await readJson(req);

  // Campo trampa del formulario: nunca aceptar pedidos rellenados por bots.
  if (typeof body.hp === "string" && body.hp.trim()) {
    throw new ApiError(400, "No pudimos validar el formulario. Recarga la página e inténtalo de nuevo.");
  }

  const ip = await ipHash(req);
  const recent = await q<{ n: number }>(
    `select count(*)::int as n from orders where ip_hash = $1 and created_at > now() - interval '10 minutes'`, [ip]);
  if (recent[0].n >= 12) throw new ApiError(429, "Demasiados pedidos seguidos. Espera unos minutos o escríbenos por WhatsApp.");

  const { order, duplicate } = await createOrder({
    clientToken: body.clientToken,
    lines: body.lines,
    customer: body.customer,
    source: "web",
    actor: "Cliente web",
    ipHash: ip,
  });

  if (!duplicate) after(() => notifyNewOrder(order));

  return json({
    ok: true,
    order: snapshotOf(order),
    trackPath: `/seguimiento/${order.publicToken}`,
    duplicate,
  });
});
