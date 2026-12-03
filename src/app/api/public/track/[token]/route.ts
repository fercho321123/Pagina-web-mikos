import { handle, json, ApiError } from "@/lib/http";
import { getOrderByToken } from "@/lib/orders";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ token: string }> }) => {
  const { token } = await ctx.params;
  const o = await getOrderByToken(token);
  if (!o) throw new ApiError(404, "No encontramos ese pedido.");
  return json({
    ok: true,
    code: o.code,
    status: o.status,
    createdAt: o.createdAt,
    confirmedAt: o.confirmedAt,
    readyAt: o.readyAt,
    dispatchedAt: o.dispatchedAt,
    deliveredAt: o.deliveredAt,
    cancelReason: o.cancelReason,
    total: o.total,
    customerName: o.customerName.split(" ")[0],
    items: o.items.map((i: any) => ({ label: i.label, qty: i.qty, name: i.kind === "tenders" ? i.pkgName : `${i.size}${i.combo ? " combo" : ""}`, total: i.total })),
  });
});
