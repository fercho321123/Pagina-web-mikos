// Envío del pedido al servidor (base de datos) + WhatsApp. Reintentos, sin duplicados y respaldo sin internet.
const MKAPI = (() => {
  const OUTBOX = "mikos-outbox", TOKEN = "mikos-ctoken";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rnd = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const strip = (l) => { const c = MK.clone(l); delete c.id; delete c.label; return c; };

  // Un mismo pedido (mismo borrador) siempre usa el mismo token → si se reintenta, no se duplica.
  const tokenFor = (draftId) => {
    const t = get(TOKEN);
    if (t && t.draft === draftId) return t.token;
    const n = { draft: draftId, token: rnd() }; set(TOKEN, n); return n.token;
  };

  async function post(body) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const r = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
      let data = {}; try { data = await r.json(); } catch (e) {}
      return { status: r.status, data };
    } finally { clearTimeout(timer); }
  }

  // Pedidos que no alcanzaron a registrarse (sin internet): se reintentan solos al volver la conexión.
  async function flushOutbox() {
    const box = get(OUTBOX) || [];
    if (!box.length) return;
    const left = [];
    for (const b of box) {
      try { const r = await post(b); if (!(r.data && r.data.ok) && r.status >= 500) left.push(b); } catch (e) { left.push(b); }
    }
    set(OUTBOX, left);
  }
  window.addEventListener("online", flushOutbox);
  setTimeout(flushOutbox, 3000);

  const setBusy = (on) => { const b = document.getElementById("wa"); if (b) { b.disabled = on; b.textContent = on ? "Enviando…" : "Enviar pedido"; } };
  const showErr = (m) => { const e = document.getElementById("sendErr"); if (e) { e.textContent = m || ""; if (m) e.scrollIntoView({ behavior: "smooth", block: "center" }); } };

  function showDone(order, opts) {
    ["armar", "resumen", "datos", "enviar"].forEach((x) => { const el = document.getElementById("v-" + x); if (el) el.hidden = true; });
    const v = document.getElementById("v-listo"); v.hidden = false;
    v.querySelector(".code-final").textContent = order.id;
    v.querySelector("#doneMsg").innerHTML = opts.offline
      ? "No pudimos conectar con MIKOS desde tu celular, pero <b>tu mensaje de WhatsApp ya tiene todo el pedido</b>. Envíalo y te confirmamos por ahí."
      : "MIKOS ya tiene tu pedido en pantalla. Para que lo confirmemos más rápido, envía el mensaje de WhatsApp (se abre solo).";
    const wa = v.querySelector("#waAgain"); wa.href = opts.waUrl;
    const tr = v.querySelector("#track"); tr.hidden = !opts.trackPath; if (opts.trackPath) tr.href = opts.trackPath;
    v.querySelector("#recapDone").innerHTML = document.getElementById("recap").innerHTML;
    v.scrollIntoView({ behavior: "smooth" });
  }

  async function send(order, cust, lines) {
    if (MIKOS.open === false) return showErr(MIKOS.closedMessage);
    showErr(""); setBusy(true);
    let win = null;
    try { win = window.open("", "_blank"); } catch (e) {}        // se abre ya (con el toque del cliente) para que no lo bloqueen
    const body = { clientToken: tokenFor(order.id), lines: lines.map(strip), customer: cust, hp: cust.ap_trap_0 || "" };

    let res = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = await post(body); } catch (e) { if (i < 2) await sleep(900 * (i + 1)); }
      if (res && res.status >= 500) { if (i < 2) { res = null; await sleep(900 * (i + 1)); } }
    }

    // Rechazo del servidor (carta cerrada, producto agotado, dato inválido): no se abre WhatsApp.
    if (res && res.status < 500 && !(res.data && res.data.ok)) {
      if (win) win.close();
      setBusy(false);
      return showErr((res.data && res.data.error) || "No pudimos enviar el pedido. Revisa los datos.");
    }

    if (res && res.data && res.data.ok) {
      const so = res.data.order;                                  // pedido oficial, con el código real
      const waUrl = MK.waUrl(so);
      MK.orders.save(so);
      MK.cart.clear(); MK.draftId.reset(); set(TOKEN, null);
      showDone(so, { waUrl, trackPath: res.data.trackPath, offline: false });
      if (win) win.location.href = waUrl; else window.location.href = waUrl;
      try { if (typeof paint === "function") paint(); } catch (e) {}
      setBusy(false);
      return;
    }

    // Sin conexión o servidor caído: WhatsApp igual sale (con aviso para cocina) y el pedido queda en cola.
    const box = get(OUTBOX) || []; box.push(body); set(OUTBOX, box.slice(-20));
    const text = "⚠ PEDIDO NO REGISTRADO EN EL SISTEMA (el cliente no tenía conexión). Ingresarlo a mano.\n\n" + MK.whatsapp(order);
    const waUrl = "https://wa.me/" + MIKOS.whatsapp + "?text=" + encodeURIComponent(text);
    MK.orders.save(order);
    showDone(order, { waUrl, trackPath: "", offline: true });
    if (win) win.location.href = waUrl; else window.location.href = waUrl;
    setBusy(false);
  }

  return { send, flushOutbox };
})();
