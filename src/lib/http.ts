import { NextResponse } from "next/server";

export class ApiError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

export function handle<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A): Promise<Response> => {
    try {
      return await fn(...a);
    } catch (e) {
      if (e instanceof ApiError) return json({ ok: false, error: e.message, ...e.extra }, e.status);
      console.error("[api]", e);
      return json({ ok: false, error: "Error interno. Intenta de nuevo." }, 500);
    }
  };
}

export async function readJson(req: Request, maxBytes = 200_000): Promise<any> {
  const text = await req.text();
  if (text.length > maxBytes) throw new ApiError(413, "Solicitud demasiado grande.");
  try { return JSON.parse(text || "{}"); } catch { throw new ApiError(400, "JSON inválido."); }
}

/** Defensa CSRF extra para acciones del panel: el Origin debe ser el mismo sitio. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new Error("x");
  } catch {
    throw new ApiError(403, "Origen no permitido.");
  }
}

export async function ipHash(req: Request): Promise<string> {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
  const data = new TextEncoder().encode(ip + (process.env.SESSION_SECRET || ""));
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Buffer.from(buf).toString("hex").slice(0, 32);
}
