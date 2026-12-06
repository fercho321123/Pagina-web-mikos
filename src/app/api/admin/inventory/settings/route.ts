import { handle, json, readJson, assertSameOrigin } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { saveSettings } from "@/lib/settings";
import { refreshAutoAvailability } from "@/lib/inventory";

export const dynamic = "force-dynamic";

export const PUT = handle(async (req: Request) => {
  assertSameOrigin(req);
  await requireOwner();
  const b = await readJson(req, 500);
  await saveSettings({ auto_unavailable: b.auto_unavailable === true });
  await refreshAutoAvailability();
  return json({ ok: true });
});
