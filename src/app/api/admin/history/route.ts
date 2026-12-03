import { handle, json } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { listHistory } from "@/lib/orders";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  await requireOwner();
  const u = new URL(req.url).searchParams;
  const data = await listHistory({
    from: u.get("from") || undefined, to: u.get("to") || undefined,
    status: u.get("status") || undefined, search: u.get("search") || undefined,
  });
  return json({ ok: true, ...data });
});
