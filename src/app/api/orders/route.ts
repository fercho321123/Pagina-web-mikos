import { after } from "next/server";
import { handle, json, readJson, assertSameOrigin, ipHash, ApiError } from "@/lib/http";
import { createOrder, snapshotOf } from "@/lib/orders";
import { notifyNewOrder } from "@/lib/notify";

export const dynamic = "force-dynamic";

/** Crea pedidos desde la carta pública. No requiere sesión administrativa. */
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const body = await readJson(req);

  // Campo trampa del formulario: nunca aceptar pedidos rellenados por bots.
  if (typeof body.hp === "string" && body.hp.trim()) {
    throw new ApiError(400, "No pudimos validar el formulario. Recarga la página e inténtalo de nuevo.");
  }

  const { order, duplicate } = await createOrder({
    clientToken: body.clientToken,
    lines: body.lines,
    customer: body.customer,
    source: "web",
    actor: "Cliente web",
    ipHash: await ipHash(req),
  });

  if (!duplicate) after(() => notifyNewOrder(order));

  return json({
    ok: true,
    order: snapshotOf(order),
    trackPath: `/seguimiento/${order.publicToken}`,
    duplicate,
  });
});
