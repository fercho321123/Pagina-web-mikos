// Carga la lógica de la carta (config.js + core.js + order.js) dentro del servidor.
// Así los precios, reglas y validaciones del servidor son IDÉNTICOS a los que ve el cliente.
import { CONFIG_SRC, CORE_SRC, ORDER_SRC } from "@/generated/legacy-sources";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Legacy {
  MIKOS: any;
  MK: any;
}

export function loadLegacy(opts: { deliveryFee?: number | null } = {}): Legacy {
  const factory = new Function("localStorage", `${CONFIG_SRC}\n${CORE_SRC}\n${ORDER_SRC}\nreturn { MIKOS, MK };`);
  const L = factory(undefined) as Legacy;
  if (opts.deliveryFee !== undefined) L.MIKOS.delivery = { fee: opts.deliveryFee };
  return L;
}

/** Todos los nombres "agotables" de la carta, agrupados para el panel de disponibilidad. */
export function catalogForAvailability() {
  const { MIKOS } = loadLegacy();
  const sections: { title: string; items: string[] }[] = [];
  for (const g of Object.keys(MIKOS.groups)) {
    sections.push({ title: MIKOS.groups[g].title, items: MIKOS.groups[g].items.map((i: any) => i.n) });
  }
  sections.push({ title: "Extras", items: (MIKOS.extras || []).map((e: any) => e.n) });
  sections.push({ title: "Tenders", items: MIKOS.tenders.packages.map((p: any) => p.name) });
  // Quitar repetidos entre secciones (ej. salsas de tenders ya están en "Salsa")
  const seen = new Set<string>();
  return sections
    .map((s) => ({ ...s, items: s.items.filter((n) => (seen.has(n) ? false : (seen.add(n), true))) }))
    .filter((s) => s.items.length);
}
