/* Muestra los productos de un pedido (tarjeta del panel y tirilla). */
const G: Record<string, string> = { prot: "Proteína", veg: "Vegetal", top: "Topping", esp: "Especial", salsa: "Salsa" };

export default function OrderItems({ items }: { items: any[] }) {
  return (
    <div className="oi">
      {items.map((i, k) =>
        i.kind === "tenders" ? (
          <div className="oi-item" key={k}>
            <div className="oi-h">
              <b>{i.label}</b>
              {i.qty > 1 && <span className="oi-q">{i.qty} IGUALES</span>}
            </div>
            <div className="oi-sub">{i.pkgName} · {i.pieces} piezas</div>
            <ul>
              <li><span>Papas:</span> {i.fries}</li>
              <li><span>Salsas:</span> {i.sauces.join(", ")}</li>
              {i.cups?.length > 0 && (
                <li className="oi-extra">EXTRA vaso 9 oz: {i.cups.map((c: any) => `${c.n}${c.q > 1 ? ` x${c.q}` : ""}`).join(", ")}</li>
              )}
            </ul>
            {i.note && <div className="oi-note">⚠ {i.note}</div>}
          </div>
        ) : (
          <div className="oi-item" key={k}>
            <div className="oi-h">
              <b>{i.label}</b>
              {i.qty > 1 && <span className="oi-q">{i.qty} IGUALES</span>}
            </div>
            <div className="oi-sub">{i.size} · {i.combo ? "COMBO" : "SOLO"}</div>
            <ul>
              {Object.keys(G).map((g) =>
                i.picks?.[g]?.length ? <li key={g}><span>{G[g]}:</span> {i.picks[g].join(", ")}</li> : null,
              )}
              {i.extras?.length > 0 && (
                <li className="oi-extra">EXTRA: {i.extras.map((e: any) => `${e.n}${e.q > 1 ? ` x${e.q}` : ""}`).join(", ")}</li>
              )}
              {i.combo && <li><span>Bebida:</span> {i.drink || "Gaseosa"}</li>}
            </ul>
            {i.note && <div className="oi-note">⚠ {i.note}</div>}
          </div>
        ),
      )}
    </div>
  );
}
