import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { changeStatus, getEvents, getOrder, type Status } from "@/lib/orders";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireAdmin();
  const { id } = await ctx.params;
  const order = await getOrder(id);
  if (!order) throw new ApiError(404, "Pedido no encontrado.");
  return json({ ok: true, order, events: await getEvents(id) });
});

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const { id } = await ctx.params;
  const body = await readJson(req, 2000);
  const order = await changeStatus(id, body.status as Status, me.name, {
    expectedFrom: body.expectedFrom, reason: body.reason,
  });
  return json({ ok: true, order });
});
