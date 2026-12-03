// La carta pública (public/js/config.js, core.js, order.js) es la ÚNICA fuente de precios y reglas.
// Este script la empaqueta para que el servidor valide cada pedido con exactamente la misma lógica.
import fs from "node:fs";
const read = (f) => fs.readFileSync(`public/js/${f}`, "utf8");
const out = `// GENERADO por scripts/sync-shared.mjs — no editar a mano.
export const CONFIG_SRC = ${JSON.stringify(read("config.js"))};
export const CORE_SRC = ${JSON.stringify(read("core.js"))};
export const ORDER_SRC = ${JSON.stringify(read("order.js"))};
`;
fs.mkdirSync("src/generated", { recursive: true });
fs.writeFileSync("src/generated/legacy-sources.ts", out);
console.log("✔ legacy-sources.ts sincronizado");
