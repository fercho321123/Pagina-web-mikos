import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { tx } from "@/lib/db";
import { moveStock, refreshAutoAvailability } from "@/lib/inventory";

export const dynamic = "force-dynamic";

// Entrada (compra) o merma (daño, vencimiento, desperdicio) de un insumo.
export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const me = await requireAdmin();
  const b = await readJson(req, 2000);
  const itemId = Number(b.itemId), qty = Number(b.qty);
  if (!Number.isSafeInteger(itemId)) throw new ApiError(400, "Insumo inválido.");
  if (!Number.isFinite(qty) || qty <= 0 || qty > 1e6) throw new ApiError(400, "La cantidad debe ser mayor que 0.");
  if (b.type !== "entrada" && b.type !== "merma") throw new ApiError(400, "Tipo inválido.");
  const note = String(b.note || "").trim().slice(0, 200);
  if (b.type === "merma" && !note) throw new ApiError(400, "Escribe el motivo de la merma (se daña, se venció, se cayó…).");
  const cost = b.unitCost === undefined || b.unitCost === "" || b.unitCost === null ? null : Number(b.unitCost);
  const stock = await tx((cl) => moveStock(cl, itemId, b.type === "entrada" ? qty : -qty, b.type, me.name, { note: note || (b.type === "entrada" ? "Compra / entrada" : undefined), unitCost: b.type === "entrada" && cost && cost > 0 ? cost : null }));
  if (stock === null) throw new ApiError(404, "Insumo no encontrado.");
  await refreshAutoAvailability();
  return json({ ok: true, stock });
});
