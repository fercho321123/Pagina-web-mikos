import { handle, json } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { q } from "@/lib/db";
import { recipeCatalog } from "@/lib/inventory";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Todo lo que necesita la pantalla de inventario en una sola consulta.
export const GET = handle(async () => {
  const me = await requireAdmin();
  const [items, rules, moves, s] = await Promise.all([
    q(`select id, name, category, unit, stock::float8 as stock, min_stock::float8 as min_stock, unit_cost::float8 as unit_cost, active
       from inventory_items order by category, name`),
    q(`select id, trigger, size, item_id, qty::float8 as qty from recipe_rules order by trigger, item_id`),
    q(`select m.id, m.at, m.actor, m.type, m.qty::float8 as qty, m.stock_after::float8 as stock_after, m.note, i.name as item, i.unit, o.code as order_code
       from inventory_movements m join inventory_items i on i.id = m.item_id left join orders o on o.id = m.order_id
       order by m.at desc, m.id desc limit 150`),
    getSettings(),
  ]);
  const cat = recipeCatalog();
  const withRule = new Set(rules.map((r: any) => r.trigger));
  const uncovered = cat.triggers.filter((t) => /^(pick|addon|tenders):/.test(t.value) && !withRule.has(t.value));
  return json({ ok: true, role: me.role, items, rules, movements: moves, catalog: cat, uncovered, auto_unavailable: s.auto_unavailable });
});
