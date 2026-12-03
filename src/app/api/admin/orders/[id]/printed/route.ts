import { handle, json, assertSameOrigin } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { markPrinted } from "@/lib/orders";

export const dynamic = "force-dynamic";

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const { id } = await ctx.params;
  return json({ ok: true, printCount: await markPrinted(id, me.name) });
});
