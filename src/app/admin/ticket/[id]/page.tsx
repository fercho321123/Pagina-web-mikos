
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getOrder } from "@/lib/orders";
import { fmtDateTime, money } from "@/lib/format";
import PrintTrigger from "@/components/PrintTrigger";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tirilla" };

const G: Record<string, string> = {
  prot: "PROTEÍNA",
  veg: "VEGETAL",
  top: "TOPPING",
  esp: "ESPECIAL",
  salsa: "SALSA"
};

// Convierte etiquetas agrupadas, como BURRITO 01-02,
// en etiquetas individuales: BURRITO 01 y BURRITO 02.
const unitLabel = (label: string, unit: number) => {
  const match = String(label ?? "").match(/^(.*?)(\d+)(?:-\d+)?$/);

  if (!match) return String(label ?? "");

  const prefix = match[1];
  const number = Number(match[2]) + unit;
  const digits = match[2].length;

  return `${prefix}${String(number).padStart(digits, "0")}`;
};

export default async function Ticket({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    print?: string;
    w?: string;
    mode?: string;
  }>;
}) {
  if (!(await getSession())) redirect("/admin/login");

  const { id } = await params;
  const sp = await searchParams;
  const o = await getOrder(id);

  if (!o) notFound();

  const w = sp.w === "58" ? 58 : 80;
  const mode = sp.mode === "kitchen" ? "kitchen" : "packing";

  const change =
    o.payWith && /efectivo/i.test(o.paymentMethod)
      ? o.payWith - o.total
      : null;

  const t = o.totals;

  // Convertir cantidades en unidades individuales para cocina.
  const units = o.items.flatMap((item: any) =>
    Array.from(
      { length: Math.max(1, Number(item.qty) || 1) },
      (_, unit) => ({ item, unit })
    )
  );

  const ItemDetails = ({ i }: { i: any }) =>
    i.kind === "tenders" ? (
      <>
        <div className="tk-b">
          {String(i.pkgName).toUpperCase()} · {i.pieces} PZ
        </div>

        <div>Papas: {i.fries}</div>

        <div>
          Salsas: {(i.sauces || []).join(", ")}
        </div>

        {i.cups?.length > 0 && (
          <div className="tk-b">
            + VASO 9oz:{" "}
            {i.cups
              .map(
                (c: any) =>
                  `${c.n}${c.q > 1 ? ` x${c.q}` : ""}`
              )
              .join(", ")}
          </div>
        )}
      </>
    ) : (
      <>
        <div className="tk-b">
          {String(i.size).toUpperCase()} ·{" "}
          {i.combo ? "COMBO" : "SOLO"}
        </div>

        {Object.keys(G).map((g) =>
          i.picks?.[g]?.length ? (
            <div key={g}>
              <span className="tk-k">{G[g]}:</span>{" "}
              {i.picks[g].join(", ")}
            </div>
          ) : null
        )}

        {i.extras?.length > 0 && (
          <div className="tk-b">
            + EXTRA:{" "}
            {i.extras
              .map(
                (e: any) =>
                  `${e.n}${e.q > 1 ? ` x${e.q}` : ""}`
              )
              .join(", ")}
          </div>
        )}

        {i.combo && (
          <div>
            <span className="tk-k">BEBIDA:</span>{" "}
            {i.drink || "Gaseosa"}
          </div>
        )}
      </>
    );

  return (
    <div className="tk-page">
      <style>{`@page{size:${w}mm auto;margin:0}`}</style>

      <PrintTrigger
        id={o.id}
        auto={sp.print === "1"}
        mode={mode}
      />

      {mode === "kitchen" ? (
        <div className="tk-kitchen-stack">
          {units.map(({ item: i, unit }, index) => (
            <section
              className={`tk w${w} tk-kitchen-ticket`}
              key={`${i.label}-${index}`}
            >
              <div className="tk-c tk-big">
                MIKOS · COCINA
              </div>

              <div className="tk-c tk-xl">
                {o.code}
              </div>

              <div className="tk-c tk-big">
                UNIDAD {index + 1} DE {units.length}
              </div>

              <div className="tk-c">
                Pedido #{o.dailyNo} ·{" "}
                {fmtDateTime(o.createdAt)}
              </div>

              <hr className="dbl" />

              <div className="tk-b tk-lg">
                CLIENTE: {o.customerName}
              </div>

              <hr className="dbl" />

              <div className="tk-c tk-xl tk-b">
                {unitLabel(i.label, unit)}
              </div>

              <ItemDetails i={i} />

              {i.note && (
                <div className="tk-obs">
                  OBSERVACIÓN: {i.note}
                </div>
              )}

              {o.orderNote && (
                <div className="tk-obs">
                  NOTA DEL PEDIDO: {o.orderNote}
                </div>
              )}

              <hr />

              <div className="tk-c tk-b">
                PREPARAR 1 UNIDAD
              </div>

              <div className="tk-c tk-sm">
                MIKOS · Territorio del sabor
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className={`tk w${w}`}>
          <div className="tk-c tk-big">MIKOS</div>

          <div className="tk-c">
            Territorio del sabor
          </div>

          <hr />

          <div className="tk-c tk-xl">
            {o.code}
          </div>

          <div className="tk-c tk-big">
            PEDIDO #{o.dailyNo}
          </div>

          <div className="tk-c">
            {fmtDateTime(o.createdAt)} · DOMICILIO
          </div>

          <hr />

          <div className="tk-b tk-lg">
            {o.customerName}
          </div>

          <div className="tk-lg">
            Tel: {o.customerPhone.replace(
              /(\d{3})(\d{3})(\d{4})/,
              "$1 $2 $3"
            )}
          </div>

          <div className="tk-lg">{o.address}</div>

          <div className="tk-lg">
            Barrio: {o.neighborhood}
          </div>

          {o.reference && (
            <div>Ref: {o.reference}</div>
          )}

          <hr className="dbl" />

          {o.items.map((i: any, k: number) => (
            <div className="tk-item" key={k}>
              <div className="tk-b tk-lg">
                {i.label}
                {i.qty > 1
                  ? ` (${i.qty} UNIDADES)`
                  : ""}
              </div>

              <ItemDetails i={i} />

              {i.note && (
                <div className="tk-obs">
                  ** {i.note} **
                </div>
              )}

              <div className="tk-r">
                {money(i.unitPrice)}
                {i.qty > 1
                  ? ` x${i.qty} = ${money(i.total)}`
                  : ""}
              </div>

              <hr />
            </div>
          ))}

          {o.orderNote && (
            <div className="tk-obs">
              NOTA: {o.orderNote}
            </div>
          )}

          <div className="tk-row">
            <span>Subtotal</span>
            <span>{money(t.base)}</span>
          </div>

          {t.extras > 0 && (
            <div className="tk-row">
              <span>Extras</span>
              <span>{money(t.extras)}</span>
            </div>
          )}

          <div className="tk-row">
            <span>Domicilio</span>
            <span>
              {t.delivery == null
                ? "POR CONFIRMAR"
                : money(t.delivery)}
            </span>
          </div>

          {o.discount > 0 && (
            <div className="tk-row">
              <span> Cupón {o.couponCode}</span>
              <span>-{money(o.discount)}</span>
            </div>
          )}

          <div className="tk-row tk-xl">
            <span>TOTAL</span>
            <span>{money(o.total)}</span>
          </div>

          <hr />

          <div className="tk-b tk-lg">
            PAGO: {o.paymentMethod.toUpperCase()}
          </div>

          {o.payWith && (
            <div className="tk-lg">
              Paga con {money(o.payWith)}
              {change !== null && change > 0
                ? ` → DEVOLVER ${money(change)}`
                : ""}
            </div>
          )}

          <hr />

          <div className="tk-c">
            ¡Gracias por pedir en MIKOS!
          </div>

          <div className="tk-c tk-sm">
            {o.source === "manual"
              ? `Creado por ${o.createdBy}`
              : "Pedido web"}
          </div>
        </div>
      )}
    </div>
  );
}
