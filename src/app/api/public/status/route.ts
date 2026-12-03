import { handle, json } from "@/lib/http";
import { getSettings, getUnavailable } from "@/lib/settings";

export const dynamic = "force-dynamic";

// La carta pública consulta esto al abrir: ¿estamos recibiendo pedidos?, domicilio, agotados.
export const GET = handle(async () => {
  const [s, unavailable] = await Promise.all([getSettings(), getUnavailable()]);
  return json({
    ok: true,
    open: s.accepting_orders,
    closedMessage: s.closed_message,
    deliveryFee: s.delivery_fee === undefined ? undefined : s.delivery_fee,
    schedule: s.schedule,
    unavailable,
  });
});
