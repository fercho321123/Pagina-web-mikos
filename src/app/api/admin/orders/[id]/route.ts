import { ApiError, assertSameOrigin, handle, json, readJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { changeStatus, getEvents, getOrder, type Status, STATUSES } from "@/lib/orders";

export const dynamic = "force-dynamic";

// Detalle de un pedido + bitácora (la usa el Historial).
export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireAdmin();
  const { id } = await ctx.params;
  const order = await getOrder(id);
  if (!order) throw new ApiError(404, "Pedido no encontrado.");
  return json({ ok: true, order, events: await getEvents(id) });
});

// Actualiza el estado de un pedido desde el tablero.
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "Identificador de pedido inválido.");
  const body = await readJson(req, 5_000);
  if (typeof body.status !== "string" || !STATUSES.includes(body.status as Status)) throw new ApiError(400, "Estado inválido.");
  if (body.expectedFrom !== undefined && typeof body.expectedFrom !== "string") throw new ApiError(400, "Estado anterior inválido.");
  if (body.reason !== undefined && typeof body.reason !== "string") throw new ApiError(400, "Motivo inválido.");
  const order = await changeStatus(id, body.status as Status, me.name, {
    expectedFrom: body.expectedFrom,
    reason: typeof body.reason === "string" ? body.reason.slice(0, 200) : undefined,
  });
  return json({ ok: true, order });
});
