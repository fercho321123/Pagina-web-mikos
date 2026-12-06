import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getSettings, saveSettings, type Settings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  return json({ ok: true, settings: await getSettings() });
});

export const PUT = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const b = await readJson(req, 5000);
  const patch: Partial<Settings> = {};
  if (me.role !== "admin" && Object.keys(b).some((k) => k !== "accepting_orders")) {
    throw new ApiError(403, "Solo el dueño puede cambiar estos ajustes.");
  }
  if (typeof b.accepting_orders === "boolean") patch.accepting_orders = b.accepting_orders;
  if (typeof b.auto_print === "boolean") patch.auto_print = b.auto_print;
  if (typeof b.schedule === "string") patch.schedule = b.schedule.slice(0, 80);
  if (typeof b.closed_message === "string") patch.closed_message = b.closed_message.slice(0, 200);
  if ("delivery_fee" in b) {
    const n = b.delivery_fee === null || b.delivery_fee === "" ? null : Number(b.delivery_fee);
    if (n === null || (Number.isInteger(n) && n >= 0 && n <= 100000)) patch.delivery_fee = n;
  }
  await saveSettings(patch);
  return json({ ok: true, settings: await getSettings() });
});
