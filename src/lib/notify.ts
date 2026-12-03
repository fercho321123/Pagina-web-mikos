import type { Order } from "./orders";
import { money, fmtTime } from "./format";

/** Aviso opcional por Telegram (segundo canal por si el panel está cerrado). Nunca rompe el pedido si falla. */
export async function notifyNewOrder(o: Order) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  const n = o.items.reduce((s: number, i: any) => s + i.qty, 0);
  const text = `🌯 NUEVO PEDIDO ${o.code} (#${o.dailyNo})\n${o.customerName} · ${o.customerPhone}\n${o.address}, ${o.neighborhood}\n${n} producto(s) · ${money(o.total)} · ${o.paymentMethod}\n${fmtTime(o.createdAt)}`;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text }),
      signal: AbortSignal.timeout(4000),
    });
  } catch (e) {
    console.error("[telegram]", (e as Error).message);
  }
}
