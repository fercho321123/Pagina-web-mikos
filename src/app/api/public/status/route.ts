import { handle, json } from "@/lib/http";
import { getSettings, getUnavailable } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Estado público mínimo que necesita la carta para mostrar disponibilidad y domicilio. */
export const GET = handle(async () => {
  const [settings, unavailable] = await Promise.all([getSettings(), getUnavailable()]);

  return json({
    ok: true,
    open: settings.accepting_orders,
    closedMessage: settings.closed_message,
    deliveryFee: settings.delivery_fee,
    schedule: settings.schedule,
    unavailable,
  });
});
