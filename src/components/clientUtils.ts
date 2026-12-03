"use client";

/** Imprime la tirilla en una página oculta (sin abrir pestañas). Con Chrome en modo --kiosk-printing sale directo a la impresora. */
export function printTicket(
  id: string,
  mode: "packing" | "kitchen" = "packing"
) {
  const paper =
    (typeof localStorage !== "undefined" &&
      localStorage.getItem("mikos-paper")) ||
    "80";

  const f = document.createElement("iframe");

  f.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";

  f.src = `/admin/ticket/${id}?print=1&w=${paper}&mode=${mode}`;

  document.body.appendChild(f);

  setTimeout(() => f.remove(), 90_000);
}

export const jsonHeaders = { "content-type": "application/json" };

export async function api<T = any>(url: string, init?: RequestInit & { timeout?: number }): Promise<{ status: number; data: T }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init?.timeout ?? 10_000);
  try {
    const r = await fetch(url, { cache: "no-store", ...init, signal: ctrl.signal });
    if (r.status === 401 && !url.includes("/login")) { location.href = "/admin/login"; }
    return { status: r.status, data: (await r.json().catch(() => ({}))) as T };
  } finally {
    clearTimeout(t);
  }
}

export function ring(ctx: AudioContext) {
  const t0 = ctx.currentTime;
  [0, 0.25, 0.5, 0.95, 1.2, 1.45].forEach((dt, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "square"; o.frequency.value = i % 2 ? 880 : 1175;
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.2);
    o.connect(g).connect(ctx.destination);
    o.start(t0 + dt); o.stop(t0 + dt + 0.22);
  });
}

export function ago(iso: string, now: number) {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  return `hace ${h} h ${m % 60} min`;
}
