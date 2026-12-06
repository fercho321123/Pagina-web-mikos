import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";
import { recipeCatalog, refreshAutoAvailability } from "@/lib/inventory";

export const dynamic = "force-dynamic";

// Crear o actualizar una regla de receta.
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  await requireOwner();
  const b = await readJson(req, 2000);
  const cat = recipeCatalog();
  const trig = cat.triggers.find((t) => t.value === b.trigger);
  if (!trig) throw new ApiError(400, "Producto inválido.");
  const size = b.size ? String(b.size) : null;
  if (size && (!trig.sizeScope || !cat.sizes.includes(size))) throw new ApiError(400, "Tamaño inválido.");
  const itemId = Number(b.itemId), qty = Number(b.qty);
  if (!Number.isSafeInteger(itemId)) throw new ApiError(400, "Elige el insumo.");
  if (!Number.isFinite(qty) || qty <= 0 || qty > 1e6) throw new ApiError(400, "La cantidad debe ser mayor que 0.");
  await q(
    `insert into recipe_rules (trigger, size, item_id, qty) values ($1,$2,$3,$4)
     on conflict (trigger, coalesce(size, ''), item_id) do update set qty = excluded.qty`,
    [trig.value, size, itemId, qty]);
  await refreshAutoAvailability();
  return json({ ok: true });
});

export const DELETE = handle(async (req: Request) => {
  assertSameOrigin(req);
  await requireOwner();
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id)) throw new ApiError(400, "Regla inválida.");
  await q(`delete from recipe_rules where id = $1`, [id]);
  await refreshAutoAvailability();
  return json({ ok: true });
});
