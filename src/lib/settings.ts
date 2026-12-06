import { q } from "./db";

export interface Settings {
  accepting_orders: boolean;
  delivery_fee: number | null | undefined; // undefined = usar el de config.js
  schedule: string;
  closed_message: string;
  auto_print: boolean;
  auto_unavailable: boolean; // ocultar de la carta lo que se queda sin insumo
}

export const DEFAULTS: Settings = {
  accepting_orders: true,
  delivery_fee: undefined,
  schedule: "",
  closed_message: "Por ahora no estamos recibiendo pedidos. ¡Vuelve pronto!",
  auto_print: false,
  auto_unavailable: false,
};

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: unknown }>("select key, value from settings");
  const s: any = { ...DEFAULTS };
  for (const r of rows) if (r.key in DEFAULTS) s[r.key] = r.value;
  return s as Settings;
}

export async function saveSettings(patch: Partial<Settings>) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULTS)) continue;
    await q(
      `insert into settings (key, value, updated_at) values ($1, $2::jsonb, now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [k, JSON.stringify(v ?? null)],
    );
  }
}

export async function getUnavailable(): Promise<string[]> {
  return (await q<{ name: string }>("select name from unavailable_items order by name")).map((r) => r.name);
}
