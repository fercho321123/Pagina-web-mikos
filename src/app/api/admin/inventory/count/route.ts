import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { tx } from "@/lib/db";
import { moveStock, refreshAutoAvailability } from "@/lib/inventory";

export const dynamic = "force-dynamic";

// Conteo físico: el personal escribe lo que REALMENTE hay; el sistema registra la diferencia como ajuste.
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const b = await readJson(req, 100_000);
  if (!Array.isArray(b.counts) || b.counts.length === 0 || b.counts.length > 500) throw new ApiError(400, "No hay conteos para guardar.");
  const note = String(b.note || "Conteo físico").trim().slice(0, 120);
  let changed = 0;
  await tx(async (cl) => {
    for (const c of b.counts as any[]) {
      const id = Number(c.itemId), real = Number(c.qty);
      if (!Number.isSafeInteger(id) || !Number.isFinite(real) || real < 0 || real > 1e7) continue;
      const cur = (await cl.query(`select stock from inventory_items where id = $1 for update`, [id])).rows[0];
      if (!cur) continue;
      const diff = Math.round((real - Number(cur.stock)) * 1000) / 1000;
      if (diff === 0) continue;
      await moveStock(cl, id, diff, "conteo", me.name, { note });
      changed++;
    }
  });
  await refreshAutoAvailability();
  return json({ ok: true, changed });
});
