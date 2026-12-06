import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";
import { refreshAutoAvailability } from "@/lib/inventory";

export const dynamic = "force-dynamic";

// Editar datos del insumo (nombre, unidad, mínimo, categoría, costo, activo). Las existencias se cambian con movimientos/conteo.
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(req);
  await requireOwner();
  const id = Number((await ctx.params).id);
  if (!Number.isSafeInteger(id)) throw new ApiError(400, "Insumo inválido.");
  const b = await readJson(req, 3000);
  const f: string[] = [], v: unknown[] = [];
  const set = (col: string, val: unknown) => { v.push(val); f.push(`${col} = $${v.length}`); };
  if (typeof b.name === "string" && b.name.trim().length >= 2) set("name", b.name.trim().slice(0, 80));
  if (typeof b.category === "string") set("category", b.category.trim().slice(0, 40) || "Otros");
  if (typeof b.unit === "string") set("unit", b.unit.trim().slice(0, 15) || "und");
  if (b.min_stock !== undefined && Number(b.min_stock) >= 0) set("min_stock", Number(b.min_stock));
  if (b.unit_cost !== undefined) set("unit_cost", b.unit_cost === null || b.unit_cost === "" ? null : Math.max(0, Number(b.unit_cost)));
  if (typeof b.active === "boolean") set("active", b.active);
  if (!f.length) throw new ApiError(400, "No hay cambios.");
  v.push(id);
  try {
    const r = await q(`update inventory_items set ${f.join(", ")}, updated_at = now() where id = $${v.length} returning id`, v);
    if (!r[0]) throw new ApiError(404, "Insumo no encontrado.");
  } catch (e: any) {
    if (e.code === "23505") throw new ApiError(409, "Ya existe un insumo con ese nombre.");
    throw e;
  }
  await refreshAutoAvailability();
  return json({ ok: true });
});
