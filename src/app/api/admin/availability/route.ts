import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { catalogForAvailability } from "@/lib/legacy";
import { getUnavailable } from "@/lib/settings";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  return json({ ok: true, catalog: catalogForAvailability(), unavailable: await getUnavailable() });
});

export const PUT = handle(async (req: Request) => {
  assertSameOrigin(req);
  await requireAdmin();
  const { name, available } = await readJson(req, 1000);
  const valid = catalogForAvailability().flatMap((s) => s.items);
  if (!valid.includes(name)) throw new ApiError(400, "Producto desconocido.");
  if (available) await q(`delete from unavailable_items where name = $1`, [name]);
  else await q(`insert into unavailable_items (name) values ($1) on conflict do nothing`, [name]);
  return json({ ok: true, unavailable: await getUnavailable() });
});
