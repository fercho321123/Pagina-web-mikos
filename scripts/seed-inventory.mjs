// Carga los insumos de tu hoja de inventario (columna 3 = último conteo) y las recetas que ya conocemos.
// Es seguro ejecutarlo varias veces: NO pisa existencias ni recetas que ya editaste.   Uso: npm run db:seed-inventory
import "./env.mjs";
import pg from "pg";

// [nombre, categoría, unidad, existencias]
const ITEMS = [
  ["Carne de res", "Carnes y proteínas", "lb", 56], ["Carne de cerdo", "Carnes y proteínas", "lb", 34], ["Pollo", "Carnes y proteínas", "lb", 31],
  ["Tenders pollo", "Carnes y proteínas", "und", 6], ["Chicharrón", "Carnes y proteínas", "und", 12], ["Tocineta", "Carnes y proteínas", "lonja", 30],
  ["Chorizo", "Carnes y proteínas", "und", 7], ["Huevos", "Carnes y proteínas", "und", 14],
  ["Plátano maduro", "Verduras y frutas", "und", 40], ["Cebolla blanca", "Verduras y frutas", "und", 4], ["Cebolla morada", "Verduras y frutas", "und", 20],
  ["Tomate", "Verduras y frutas", "und", 50], ["Pimentones", "Verduras y frutas", "und", 15], ["Lechuga", "Verduras y frutas", "und", 1],
  ["Perejil", "Verduras y frutas", "und", 1], ["Cilantro", "Verduras y frutas", "und", 0], ["Piña", "Verduras y frutas", "und", 1],
  ["Aguacate", "Verduras y frutas", "und", 2], ["Maíz", "Verduras y frutas", "und", 22], ["Jalapeños", "Verduras y frutas", "und", 0], ["Pepinillos", "Verduras y frutas", "und", 0],
  ["Tortillas", "Granos y harinas", "und", 30], ["Arroz", "Granos y harinas", "lb", 1], ["Nachos", "Granos y harinas", "und", 2], ["Papa francesa", "Granos y harinas", "bolsa", 40],
  ["Queso", "Lácteos", "und", 1], ["Leche", "Lácteos", "und", 1], ["Crema de leche", "Lácteos", "und", 0],
  ["Miel", "Salsas y condimentos", "und", 2], ["Zumo de limón", "Salsas y condimentos", "und", 1], ["Paprika", "Salsas y condimentos", "und", 1],
  ["Pimienta", "Salsas y condimentos", "und", 1], ["Pimienta cayena", "Salsas y condimentos", "und", 0], ["Cebolla en polvo", "Salsas y condimentos", "und", 0],
  ["Ajo en polvo", "Salsas y condimentos", "und", 0], ["Ají en polvo", "Salsas y condimentos", "und", 0], ["Sal", "Salsas y condimentos", "und", 1],
  ["Azúcar", "Salsas y condimentos", "und", 0], ["Galón de aceite", "Salsas y condimentos", "galón", 1], ["Vinagre de manzana", "Salsas y condimentos", "und", 0],
  ["Vinagre blanco", "Salsas y condimentos", "und", 0], ["Sirachá", "Salsas y condimentos", "und", 0], ["Bolsa de tomate", "Salsas y condimentos", "bolsa", 1],
  ["Bolsa de mayonesa", "Salsas y condimentos", "bolsa", 1], ["Bolsa de mostaza", "Salsas y condimentos", "bolsa", 1],
  ["Coca-Colas", "Bebidas", "und", 7],
  ["Tapas de salsas", "Empaques y desechables", "und", 0], ["Copas de salsas", "Empaques y desechables", "und", 0], ["Bolsas de papel", "Empaques y desechables", "und", 0],
  ["Bolsas de porcionar", "Empaques y desechables", "und", 0], ["Vinipel", "Empaques y desechables", "und", 0], ["Papel aluminio", "Empaques y desechables", "und", 1],
  ["Servilletas", "Empaques y desechables", "und", 1],
  ["Jabón en polvo", "Aseo", "und", 0], ["Servilletas de cocina", "Aseo", "und", 0],
];

const G_LB = 453.6;
// [disparador, tamaño|null, insumo, cantidad]  — solo lo que ya conocemos; el resto se completa en la pestaña "Recetas".
const RULES = [
  ["burrito", "Mediano", "Tortillas", 1],
  ["burrito", "XL", "Tortillas", 2],                       // XL = doble tortilla
  ["combo", null, "Coca-Colas", 1],                        // el combo trae gaseosa
  ["pick:Huevo frito", null, "Huevos", 1],
  ...["Carne de res:Carne de res", "Carne de cerdo:Carne de cerdo", "Pollo salsa:Pollo"].flatMap((s) => {
    const [pick, item] = s.split(":");
    return [[`pick:${pick}`, "Mediano", item, +(85 / G_LB).toFixed(4)], [`pick:${pick}`, "XL", item, +(130 / G_LB).toFixed(4)]];
  }),
];

const url = process.env.DATABASE_URL;
if (!url) { console.error("Falta DATABASE_URL"); process.exit(1); }
const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  await c.query("begin");
  let added = 0;
  for (const [name, cat, unit, stock] of ITEMS) {
    const r = await c.query(`insert into inventory_items (name, category, unit) values ($1,$2,$3) on conflict (name) do nothing returning id`, [name, cat, unit]);
    if (r.rows[0]) {
      added++;
      if (stock > 0) {
        await c.query(`update inventory_items set stock = $2 where id = $1`, [r.rows[0].id, stock]);
        await c.query(`insert into inventory_movements (item_id, actor, type, qty, stock_after, note) values ($1,'Sistema','inicial',$2,$2,'Existencias iniciales (hoja de inventario)')`, [r.rows[0].id, stock]);
      }
    }
  }
  let rules = 0;
  for (const [trigger, size, item, qty] of RULES) {
    const it = await c.query(`select id from inventory_items where name = $1`, [item]);
    if (!it.rows[0]) continue;
    const r = await c.query(`insert into recipe_rules (trigger, size, item_id, qty) values ($1,$2,$3,$4) on conflict do nothing returning id`, [trigger, size, it.rows[0].id, qty]);
    if (r.rows[0]) rules++;
  }
  await c.query("commit");
  console.log(`✔ Inventario cargado: ${added} insumos nuevos, ${rules} reglas de receta nuevas.`);
} catch (e) { await c.query("rollback"); throw e; } finally { await c.end(); }
