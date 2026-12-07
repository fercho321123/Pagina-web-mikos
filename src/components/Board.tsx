
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import OrderItems from "./OrderItems";
import { api, ago, jsonHeaders, printTicket, ring } from "./clientUtils";
import { STATUS_LABEL, fmtTime, money } from "@/lib/format";
import type { Order } from "@/lib/orders";

const NEXT: Record<string, { to: string; label: string } | undefined> = {
  NUEVO: { to: "CONFIRMADO", label: "✔ Aceptar pedido" },
  CONFIRMADO: { to: "EN_PREPARACION", label: " Empezar a preparar" },
  EN_PREPARACION: { to: "LISTO", label: "Marcar listo" },
  LISTO: { to: "DESPACHADO", label: "Salió a domicilio" },
  DESPACHADO: { to: "ENTREGADO", label: "Entregado" },
};

const PREV: Record<string, string> = {
  CONFIRMADO: "NUEVO",
  EN_PREPARACION: "CONFIRMADO",
  LISTO: "EN_PREPARACION",
  DESPACHADO: "LISTO",
  ENTREGADO: "DESPACHADO"
};

const COLUMNS: { id: string; title: string; statuses: string[] }[] = [
  { id: "nuevos", title: "Nuevos", statuses: ["NUEVO"] },
  { id: "cocina", title: "En cocina", statuses: ["CONFIRMADO", "EN_PREPARACION"] },
  { id: "listos", title: "Listos", statuses: ["LISTO"] },
  { id: "camino", title: "En camino", statuses: ["DESPACHADO"] },
];

export default function Board() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [fails, setFails] = useState(0);
  const [settings, setSettings] = useState({ accepting_orders: true, auto_print: false });
  const [now, setNow] = useState(() => Date.now());
  const [soundPref, setSoundPref] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [toast, setToast] = useState("");
  const [showDone, setShowDone] = useState(false);

  const [couriers, setCouriers] = useState<
    { id: number; name: string; phone: string }[]
  >([]);

  const [payMethods, setPayMethods] = useState<string[]>([
    "Efectivo",
    "Nequi",
    "Daviplata",
    "Transferencia",
    "Datáfono"
  ]);

  const audio = useRef<AudioContext | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const lastRing = useRef(0);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 4000);
  };

  const load = useCallback(async () => {
    try {
      const { data } = await api<any>("/api/admin/orders", {
        timeout: 8000
      });

      if (!data.ok) throw new Error("bad");

      const list: Order[] = data.orders;

      if (seen.current === null) {
        seen.current = new Set(list.map((o) => o.id));
      } else if (
        list.some(
          (o) => o.status === "NUEVO" && !seen.current!.has(o.id)
        )
      ) {
        lastRing.current = 0;
      }

      list.forEach((o) => seen.current!.add(o.id));

      setOrders(list);
      setSettings(data.settings);
      setFails(0);
      setLoaded(true);
    } catch {
      setFails((f) => f + 1);
    }
  }, []);

  // Consulta periódica de pedidos.
  useEffect(() => {
    load();

    const a = setInterval(load, 4000);
    const b = setInterval(() => setNow(Date.now()), 15000);

    const vis = () =>
      document.visibilityState === "visible" && load();

    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", load);

    return () => {
      clearInterval(a);
      clearInterval(b);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("online", load);
    };
  }, [load]);

  // Cargar domiciliarios, incluyendo sus teléfonos.
  useEffect(() => {
    api<any>("/api/admin/delivery")
      .then(({ data }) => {
        if (data.ok) {
          setCouriers(
            data.couriers
              .filter((c: any) => c.active)
              .map((c: any) => ({
                id: Number(c.id),
                name: String(c.name),
                phone: String(c.phone || "")
              }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const pay = async (o: Order, method: string) => {
    const { data } = await api<any>("/api/admin/cash", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        action: "pay",
        orderId: o.id,
        method
      })
    });

    if (data.ok) {
      flash("Cobro registrado ✔");
      load();
    } else {
      flash(data.error || "No se pudo registrar el cobro.");
    }
  };

  // Asignar domiciliario.
  const assign = async (o: Order, courierId: string) => {
    const { data } = await api<any>("/api/admin/delivery", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        action: "assign",
        orderId: o.id,
        courierId: courierId || null
      })
    });

    if (data.ok) {
      load();
    } else {
      flash(data.error || "No se pudo asignar.");
    }
  };

  // Enviar los datos del domicilio al domiciliario por WhatsApp.
  const sendCourierWhatsApp = (
    o: Order,
    courierId: number | null
  ) => {
    const courier = couriers.find((c) => c.id === courierId);

    if (!courier) {
      flash("Primero asigna un domiciliario.");
      return;
    }

    const rawPhone = courier.phone.replace(/\D/g, "");

    const phone = rawPhone.startsWith("57")
      ? rawPhone
      : rawPhone.startsWith("0")
        ? `57${rawPhone.slice(1)}`
        : `57${rawPhone}`;

    if (rawPhone.length < 10 || rawPhone.length > 12) {
      flash(
        `El domiciliario ${courier.name} no tiene un teléfono válido registrado.`
      );
      return;
    }

    const address = [
      o.address,
      o.neighborhood && `Barrio: ${o.neighborhood}`,
      o.reference && `Referencia: ${o.reference}`,
    ]
      .filter(Boolean)
      .join("\n");

    const paid = o.paymentStatus === "PAGADO";

    const cashChange =
      o.payWith && Number(o.payWith) > Number(o.total)
        ? Number(o.payWith) - Number(o.total)
        : 0;

    const paymentLines = paid
      ? ` ESTADO: PEDIDO PAGADO
💳 Recibido por: ${o.paidMethod || o.paymentMethod}
No cobrar al cliente.`
      : [
          " ESTADO: PENDIENTE DE PAGO",
          ` VALOR A COBRAR: ${money(o.total)}`,
          o.payWith && Number(o.payWith) > 0
            ? `Cliente paga con: ${money(o.payWith)}`
            : "",
          cashChange > 0
            ? `DEVOLVER: ${money(cashChange)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n");

    const message = [
      " *DOMICILIO MIKOS*",
      `Pedido: ${o.code} · #${o.dailyNo}`,
      "",
      ` Cliente: ${o.customerName}`,
      ` Teléfono: ${o.customerPhone}`,
      ` Dirección: ${address}`,
      "",
      ` TOTAL DEL PEDIDO: ${money(o.total)}`,
      paymentLines,
      "",
      "Por favor confirma la entrega. ¡Gracias!",
    ].join("\n");

    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  // Mantener la pantalla encendida.
  useEffect(() => {
    let lock: any;

    const get = async () => {
      try {
        lock = await (navigator as any).wakeLock?.request("screen");
      } catch {}
    };

    get();

    const re = () =>
      document.visibilityState === "visible" && get();

    document.addEventListener("visibilitychange", re);

    return () => {
      document.removeEventListener("visibilitychange", re);
      lock?.release?.();
    };
  }, []);

  // Sonido.
  useEffect(() => {
    const pref = localStorage.getItem("mikos-sound") === "1";
    setSoundPref(pref);

    const unlock = () => {
      if (localStorage.getItem("mikos-sound") !== "1") return;

      audio.current ||= new AudioContext();

      audio.current
        .resume()
        .then(() =>
          setAudioReady(audio.current!.state === "running")
        );
    };

    window.addEventListener("pointerdown", unlock);

    return () =>
      window.removeEventListener("pointerdown", unlock);
  }, []);

  const toggleSound = () => {
    const next = !soundPref;

    localStorage.setItem("mikos-sound", next ? "1" : "0");
    setSoundPref(next);

    if (next) {
      audio.current ||= new AudioContext();

      audio.current.resume().then(() => {
        setAudioReady(true);
        ring(audio.current!);
      });
    }
  };

  const pending = useMemo(
    () => orders.filter((o) => o.status === "NUEVO"),
    [orders]
  );

  // Timbre repetido.
  useEffect(() => {
    const t = setInterval(() => {
      if (
        pending.length &&
        soundPref &&
        audio.current?.state === "running" &&
        Date.now() - lastRing.current > 15000
      ) {
        lastRing.current = Date.now();
        ring(audio.current);
      }
    }, 1000);

    return () => clearInterval(t);
  }, [pending.length, soundPref]);

  // Título parpadeante.
  useEffect(() => {
    if (!pending.length) {
      document.title = "MIKOS · Pedidos";
      return;
    }

    let on = true;

    const t = setInterval(() => {
      document.title = on
        ? ` (${pending.length}) NUEVO PEDIDO`
        : "MIKOS · Pedidos";

      on = !on;
    }, 1000);

    return () => clearInterval(t);
  }, [pending.length]);

  const move = async (
    o: Order,
    to: string,
    reason?: string
  ) => {
    const { status, data } = await api<any>(
      `/api/admin/orders/${o.id}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({
          status: to,
          expectedFrom: o.status,
          reason
        }),
      }
    ).catch(() => ({
      status: 0,
      data: {
        ok: false,
        error: "Sin conexión. Intenta de nuevo."
      } as any
    }));

    if (data.ok) {
      setOrders((p) =>
        p.map((x) => (x.id === o.id ? data.order : x))
      );
    } else {
      flash(data.error || "No se pudo actualizar.");

      if (status === 409) load();
    }
  };

  const cancel = (o: Order) => {
    const reason = window.prompt(
      `¿Por qué cancelas ${o.code}? (queda registrado)`,
      ""
    );

    if (reason === null) return;

    move(o, "CANCELADO", reason || "Sin motivo");
  };

  const print = (
    o: Order,
    mode: "packing" | "kitchen" = "packing"
  ) => {
    printTicket(o.id, mode);
    setTimeout(load, 2500);
  };

  const setAccepting = async (v: boolean) => {
    if (
      !v &&
      !confirm("¿Dejar de recibir pedidos desde la carta web?")
    ) return;

    setSettings((s) => ({
      ...s,
      accepting_orders: v
    }));

    await api("/api/admin/settings", {
      method: "PUT",
      headers: jsonHeaders,
      body: JSON.stringify({
        accepting_orders: v
      })
    });
  };

  const done = orders
    .filter(
      (o) =>
        o.status === "ENTREGADO" ||
        o.status === "CANCELADO"
    )
    .sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );

  return (
    <div className="board">
      <div className="b-bar">
        <label
          className={`b-switch ${
            settings.accepting_orders ? "on" : "off"
          }`}
        >
          <input
            type="checkbox"
            checked={settings.accepting_orders}
            onChange={(e) => setAccepting(e.target.checked)}
          />
          <span>
            {settings.accepting_orders
              ? "Recibiendo pedidos"
              : "PEDIDOS PAUSADOS"}
          </span>
        </label>

        <button
          className={`chip ${soundPref ? "chip-on" : ""}`}
          onClick={toggleSound}
        >
          {soundPref
            ? audioReady
              ? " Sonido activo"
              : " Toca para activar sonido"
            : " Activar sonido"}
        </button>

        <a className="btn btn-primary" href="/admin/nuevo">
          + Nuevo pedido
        </a>
      </div>

      {fails >= 2 && (
        <div className="alert alert-red">
          ⚠ Sin conexión con el servidor. Los pedidos nuevos
          pueden no aparecer. Reintentando…
        </div>
      )}

      {!settings.accepting_orders && (
        <div className="alert alert-amber">
          La carta web está en pausa: los clientes no pueden
          enviar pedidos.
        </div>
      )}

      {pending.length > 0 && (
        <div className="alert alert-ring">
           {pending.length} pedido
          {pending.length > 1 ? "s" : ""} por atender
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}

      {!loaded ? (
        <p className="muted pad">Cargando pedidos…</p>
      ) : (
        <div className="b-cols">
          {COLUMNS.map((c) => {
            const list = orders.filter((o) =>
              c.statuses.includes(o.status)
            );

            return (
              <section key={c.id} className="b-col">
                <h2>
                  {c.title} <span className="count">{list.length}</span>
                </h2>

                {list.length === 0 && (
                  <p className="muted empty">Sin pedidos</p>
                )}

                {list.map((o) => (
                  <Card
                    key={o.id}
                    o={o}
                    now={now}
                    onMove={move}
                    onCancel={cancel}
                    onPrint={print}
                    couriers={couriers}
                    payMethods={payMethods}
                    onPay={pay}
                    onAssign={assign}
                    onSendCourierWhatsApp={sendCourierWhatsApp}
                  />
                ))}
              </section>
            );
          })}
        </div>
      )}

      <div className="b-done">
        <button
          className="chip"
          onClick={() => setShowDone((v) => !v)}
        >
          {showDone ? "▾" : "▸"} Finalizados recientes ({done.length})
        </button>

        {showDone && (
          <div className="b-donelist">
            {done.map((o) => (
              <div
                key={o.id}
                className={`done-row st-${o.status}`}
              >
                <b>{o.code}</b>
                <span>#{o.dailyNo}</span>
                <span>{o.customerName}</span>
                <span>{money(o.total)}</span>
                <em>
                  {STATUS_LABEL[o.status]} {fmtTime(o.updatedAt)}
                </em>

                <button
                  className="link"
                  onClick={() =>
                    move(
                      o,
                      o.status === "CANCELADO"
                        ? "NUEVO"
                        : "DESPACHADO"
                    )
                  }
                >
                  {o.status === "CANCELADO" ? "Reabrir" : "Deshacer"}
                </button>

                <button
                  className="link"
                  onClick={() => print(o, "packing")}
                >
                  Empaque
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Card({
  o,
  now,
  onMove,
  onCancel,
  onPrint,
  couriers,
  payMethods,
  onPay,
  onAssign,
  onSendCourierWhatsApp
}: {
  o: Order;
  now: number;
  couriers: { id: number; name: string; phone: string }[];
  payMethods: string[];
  onPay: (o: Order, m: string) => void;
  onAssign: (o: Order, c: string) => void;
  onSendCourierWhatsApp: (
    o: Order,
    courierId: number | null
  ) => void;
  onMove: (o: Order, to: string) => void;
  onCancel: (o: Order) => void;
  onPrint: (
    o: Order,
    mode?: "packing" | "kitchen"
  ) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);

  const next = NEXT[o.status];
  const mins = Math.floor(
    (now - new Date(o.createdAt).getTime()) / 60000
  );

  const late =
    (o.status === "NUEVO" && mins >= 3) ||
    (["CONFIRMADO", "EN_PREPARACION"].includes(o.status) &&
      mins >= 40);

  const change =
    o.payWith && /efectivo/i.test(o.paymentMethod)
      ? o.payWith - o.total
      : null;

  const wa = `https://wa.me/57${o.customerPhone}?text=${encodeURIComponent(
    `Hola ${o.customerName.split(" ")[0]}, recibimos tu pedido ${o.code} 🌯 `
  )}`;

  const run = async (fn: () => void | Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      className={`b-card st-${o.status} ${late ? "late" : ""}`}
    >
      <header>
        <div>
          <b className="code">{o.code}</b>
          <span className="no">#{o.dailyNo}</span>
          {o.source === "manual" && (
            <span className="tag">Manual</span>
          )}
        </div>

        <div className="time">
          {fmtTime(o.createdAt)} ·{" "}
          <span className={late ? "red" : ""}>
            {ago(o.createdAt, now)}
          </span>
        </div>
      </header>

      <div className="who">
        <strong>{o.customerName}</strong>
        <a href={`tel:${o.customerPhone}`}>
          {o.customerPhone.replace(
            /(\d{3})(\d{3})(\d{4})/,
            "$1 $2 $3"
          )}
        </a>
      </div>

      <div className="addr">
        📍 {o.address}, {o.neighborhood}
        {o.reference ? ` · ${o.reference}` : ""}
      </div>

      <button
        className="link toggle"
        onClick={() => setOpen((v) => !v)}
      >
        {open
          ? "Ocultar detalle"
          : `Ver detalle (${o.items.reduce(
              (s: number, i: any) => s + i.qty,
              0
            )} productos)`}
      </button>

      {open && <OrderItems items={o.items} />}

      {o.orderNote && (
        <div className="oi-note big"> {o.orderNote}</div>
      )}

      <div className="pay">
        <span>
          {o.paymentMethod}
          {change !== null && change > 0
            ? ` · paga con ${money(o.payWith)} → devolver ${money(change)}`
            : ""}
        </span>
        <b>{money(o.total)}</b>
      </div>

      {o.discount > 0 && (
        <div className="muted">
          Cupón {o.couponCode}: −{money(o.discount)}
        </div>
      )}

      {!["NUEVO", "CANCELADO"].includes(o.status) && (
        <div className="cobro">
          {o.paymentStatus === "PAGADO" ? (
            <span className="ok">
               Cobrado · {o.paidMethod}
            </span>
          ) : (
            <span className="red"> Por cobrar</span>
          )}

          <select
            value=""
            onChange={(e) =>
              e.target.value && onPay(o, e.target.value)
            }
            aria-label="Registrar cobro"
          >
            <option value="">
              {o.paymentStatus === "PAGADO"
                ? "Cambiar medio…"
                : "Registrar cobro…"}
            </option>
            {payMethods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
      )}

      {o.status !== "CANCELADO" && couriers.length > 0 && (
        <div className="cobro">
          <select
            value={o.courierId ?? ""}
            onChange={(e) => onAssign(o, e.target.value)}
            aria-label="Asignar domiciliario"
          >
            <option value="">🛵 Seleccionar domiciliario</option>
            {couriers.map((c) => (
              <option key={c.id} value={c.id}>
                🛵 {c.name}
              </option>
            ))}
          </select>

          {o.courierId != null && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                onSendCourierWhatsApp(o, o.courierId)
              }
            >
               Enviar domicilio por WhatsApp
            </button>
          )}
        </div>
      )}

      {o.status === "CANCELADO" && (
        <div className="oi-note">
          Cancelado{o.cancelReason ? `: ${o.cancelReason}` : ""}
        </div>
      )}

      <div className="acts">
        {next && (
          <button
            disabled={busy}
            className="btn btn-primary"
            onClick={() => run(() => onMove(o, next.to))}
          >
            {next.label}
          </button>
        )}

        <button
          className="btn"
          onClick={() => onPrint(o, "kitchen")}
        >
          Imprimir cocina
        </button>

        <button
          className="btn"
          onClick={() => onPrint(o, "packing")}
        >
           Imprimir empaque
          {o.printCount ? ` (${o.printCount})` : ""}
        </button>

        <a className="btn" href={wa} target="_blank" rel="noopener">
          WhatsApp cliente
        </a>
      </div>

      <div className="acts small">
        {PREV[o.status] && (
          <button
            className="link"
            disabled={busy}
            onClick={() => run(() => onMove(o, PREV[o.status]))}
          >
            ↩ Regresar
          </button>
        )}

        {o.status !== "ENTREGADO" &&
          o.status !== "CANCELADO" && (
            <button
              className="link danger"
              onClick={() => onCancel(o)}
            >
              Cancelar
            </button>
          )}
      </div>
    </article>
  );
}

