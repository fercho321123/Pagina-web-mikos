// Arranque de la carta: consulta al servidor (¿abierto?, domicilio, agotados) y luego carga el resto.
// Si el servidor no responde en 2,5 s, la carta funciona igual con los datos de config.js.
(function () {
  var SCRIPTS = ["js/core.js?v=7", "js/order.js?v=7", "js/api.js?v=7", "js/app.js?v=7"];

  function load() {
    SCRIPTS.forEach(function (src) {
      var s = document.createElement("script");
      s.src = src; s.async = false; // async=false conserva el orden de ejecución
      document.body.appendChild(s);
    });
  }

  function apply(st) {
    if (!st || st.ok !== true) return;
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
