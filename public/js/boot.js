// Arranque de la carta: consulta al servidor (¿abierto?, domicilio, agotados) y luego carga el resto.
// Si el servidor no responde en 2,5 s, la carta funciona igual con los datos de config.js.
(function () {
  var FILES = ["js/core.js", "js/order.js", "js/api.js", "js/app.js"];
  var VERSION = "8"; // se reemplaza por el identificador del despliegue cuando el servidor lo informa
  var KEEP = ["mikos-outbox"];                       // pedidos pendientes de reenviar: nunca se borran

  // ---------- Auto-rescate: si algo se rompe, el cliente no tiene que borrar el caché ----------
  function clearSaved() {
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf("mikos-") === 0 && KEEP.indexOf(k) < 0) localStorage.removeItem(k); });
    } catch (e) {}
  }
  var banner = null;
  var Rescue = window.MKRescue = {
    show: function (msg) {
      if (banner || !document.body) return;
      banner = document.createElement("div");
      banner.className = "rescue"; banner.setAttribute("role", "alert");
      banner.innerHTML = "<span></span><button type=\"button\">Reiniciar y continuar</button>";
      banner.firstChild.textContent = msg || "Algo no salió bien en la carta.";
      banner.lastChild.onclick = function () { clearSaved(); location.reload(); };
      document.body.appendChild(banner);
    }
  };
  function fromOurCode(src) { return /\/js\/|boot\.js|app\.js|core\.js|order\.js|api\.js/.test(String(src || "")); }
  function onFail(src) {
    if (!fromOurCode(src)) return;
    // Falló al arrancar (datos guardados viejos o dañados): se limpia solo y se recarga UNA vez.
    var tried = false; try { tried = sessionStorage.getItem("mikos-healed") === "1"; } catch (e) {}
    if (!window.__mkReady && !tried) {
      try { sessionStorage.setItem("mikos-healed", "1"); } catch (e) {}
      clearSaved(); location.reload(); return;
    }
    Rescue.show();
  }
  window.addEventListener("error", function (ev) { onFail(ev.filename); });
  window.addEventListener("unhandledrejection", function (ev) { onFail(ev.reason && ev.reason.stack); });

  function load() {
    FILES.forEach(function (f) {
      var s = document.createElement("script");
      s.src = f + "?v=" + VERSION; s.async = false; // async=false conserva el orden de ejecución
      s.onerror = function () { Rescue.show("No pudimos cargar la carta. Revisa tu conexión."); };
      document.body.appendChild(s);
    });
  }

  function apply(st) {
    if (!st || st.ok !== true) return;
    if (st.build) VERSION = String(st.build);
    MIKOS.open = st.open !== false;
    MIKOS.closedMessage = st.closedMessage || "Por ahora no estamos recibiendo pedidos.";
    if (st.deliveryFee !== undefined) MIKOS.delivery = { fee: st.deliveryFee };
    if (st.schedule) MIKOS.schedule = st.schedule;
    var gone = {}; (st.unavailable || []).forEach(function (n) { gone[n] = 1; });
    // Filtra lo agotado, pero NUNCA deja una lista vacía (si todo estuviera agotado, la carta se rompería).
    function keep(list, test) { var f = list.filter(test); return f.length ? f : list; }
    Object.keys(MIKOS.groups).forEach(function (g) {
      MIKOS.groups[g].items = keep(MIKOS.groups[g].items, function (i) { return !gone[i.n]; });
    });
    MIKOS.extras = (MIKOS.extras || []).filter(function (e) { return !gone[e.n]; });
    MIKOS.tenders.sauces = keep(MIKOS.tenders.sauces, function (n) { return !gone[n]; });
    MIKOS.tenders.packages = keep(MIKOS.tenders.packages, function (p) { return !gone[p.name]; });
    if (MIKOS.open === false) {
      var b = document.createElement("div");
      b.className = "closed-banner"; b.setAttribute("role", "status");
      b.textContent = MIKOS.closedMessage;
      document.body.insertBefore(b, document.body.firstChild);
    }
  }

  var done = false;
  function go(st) { if (done) return; done = true; try { apply(st); } catch (e) { console.error(e); } load(); }

  var ctrl = ("AbortController" in window) ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); go(null); }, 2500);
  fetch("/api/public/status", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) { return r.json(); })
    .then(function (st) { clearTimeout(timer); go(st); })
    .catch(function () { clearTimeout(timer); go(null); });
})();
