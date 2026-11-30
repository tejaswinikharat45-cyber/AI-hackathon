// ============================================================
//  DOBARA DELIVERY PARTNER - DELIVERY NAVIGATION FLOW
//  Route: #/app/navigate/<orderId>
//  A self-drawn route map (no map service, no API key, works offline)
//  plus a step-by-step flow:
//   accepted -> heading to restaurant -> at restaurant -> picked up
//   -> heading to customer -> at customer -> completed
//  The drive is SIMULATED. Routes, streets and distances are fictional.
//  Completing a delivery updates the shared order model, so My Orders,
//  Earnings and the Home summary change automatically.
// ============================================================
DP.Flow = (function () {
  const LEG_MS = [9000, 11000];                       // simulated drive time per leg
  const LAYOUTS = [
    { s: [40, 260], r: [200, 140], c: [320, 60] }, { s: [320, 260], r: [160, 180], c: [40, 60] },
    { s: [40, 60], r: [160, 140], c: [320, 220] }, { s: [280, 40], r: [120, 100], c: [240, 240] },
  ];
  const STREETS = ["Garden Road", "Temple Street", "Lake View Road", "Market Road", "Station Road", "Park Avenue", "Mill Lane", "Orchard Road", "Church Street"];
  const seedOf = (id) => String(id).replace(/\D/g, "").split("").reduce((s, d) => s + +d, 0);

  // ---- geometry (pure, cached per order) ----
  const cache = {};
  function leg(a, b, km, min, seed, destName) {
    const my = Math.round((a[1] + b[1]) / 2 / 40) * 40;
    let pts = [a, [a[0], my], [b[0], my], b].filter((p, i, arr) => i === 0 || p[0] !== arr[i - 1][0] || p[1] !== arr[i - 1][1]);
    const segs = [];
    for (let i = 1; i < pts.length; i++) segs.push(Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]));
    const len = segs.reduce((s, v) => s + v, 0);
    const steps = segs.map((l, i) => {
      const dx = Math.sign(pts[i + 1][0] - pts[i][0]), dy = Math.sign(pts[i + 1][1] - pts[i][1]);
      const vertical = dx === 0, road = STREETS[((vertical ? pts[i][0] : pts[i][1]) / 40 + seed + (vertical ? 0 : 3)) % STREETS.length];
      let text;
      if (i === 0) text = `Head ${dy < 0 ? "north" : dy > 0 ? "south" : dx > 0 ? "east" : "west"} on ${road}`;
      else { const px = Math.sign(pts[i][0] - pts[i - 1][0]), py = Math.sign(pts[i][1] - pts[i - 1][1]); text = `Turn ${px * dy - py * dx > 0 ? "right" : "left"} onto ${road}`; }
      return { text, angle: Math.atan2(dy, dx) * 180 / Math.PI, meters: Math.max(10, Math.round(l / len * km * 100) * 10), len: l };
    });
    steps.push({ text: `Arrive at ${destName}`, angle: -90, meters: 0, len: 0, end: true });
    return { pts, segs, len, steps, km, min };
  }
  function geo(x) {
    if (cache[x.orderId]) return cache[x.orderId];
    const seed = seedOf(x.orderId), L = LAYOUTS[seed % 4];
    const km1 = 1.1 + (seed % 5) / 10, min1 = 6 + (seed % 4);
    return (cache[x.orderId] = { s: L.s, r: L.r, c: L.c,
      legs: [leg(L.s, L.r, km1, min1, seed, x.restaurantName), leg(L.r, L.c, x.estimatedDistance, x.estimatedDuration, seed + 1, "the delivery address")] });
  }
  function pointAt(L, p) {
    let d = p * L.len;
    for (let i = 0; i < L.segs.length; i++) {
      if (d <= L.segs[i] || i === L.segs.length - 1) { const t = L.segs[i] ? Math.min(1, d / L.segs[i]) : 1;
        return { x: L.pts[i][0] + (L.pts[i + 1][0] - L.pts[i][0]) * t, y: L.pts[i][1] + (L.pts[i + 1][1] - L.pts[i][1]) * t, seg: i, left: Math.max(0, L.segs[i] - d) }; }
      d -= L.segs[i];
    }
  }
  const prog = (x) => (x.nav ? Math.min(1, (Date.now() - x.nav.startedAt) / x.nav.dur) : 0);
  function stateOf(x) {
    const s = x.status;
    if (s === "accepted") return { leg: 0, p: 0 }; if (s === "heading_pickup") return { leg: 0, p: prog(x) }; if (s === "arrived_pickup") return { leg: 0, p: 1 };
    if (s === "picked_up") return { leg: 1, p: 0 }; if (s === "heading_customer") return { leg: 1, p: prog(x) }; return { leg: 1, p: 1 };
  }
  const moving = (x) => x.status === "heading_pickup" || x.status === "heading_customer";

  // ---- actions ----
  const NEXT = { accepted: "heading_pickup", heading_pickup: "arrived_pickup", arrived_pickup: "picked_up", picked_up: "heading_customer", heading_customer: "arrived_customer", arrived_customer: "completed" };
  function advance(id) {
    const x = DP.Orders.get(id); if (!x || !NEXT[x.status]) return;
    const o = DP.Ops.st(), now = Date.now(), from = x.status, to = NEXT[from];
    x.status = to;
    const k = DP.Orders.STATUS_STAGE_KEY[to];
    if (!x.statusTimeline.some((s) => s.stage === k)) x.statusTimeline.push({ stage: k, at: now });
    if (to === "heading_pickup") x.nav = { startedAt: now, dur: LEG_MS[0] };
    if (to === "heading_customer") x.nav = { startedAt: now, dur: LEG_MS[1] };
    if (to === "picked_up") x.pickedUpAt = now;
    if (to === "completed") {
      x.completedAt = now; x.actualDistance = x.estimatedDistance; x.actualDuration = x.estimatedDuration; x.earnedAmount = x.estimatedPayout; x.nav = null;
      o.notes.unshift({ id: "done-" + x.orderId, title: "Delivery completed", text: `${x.orderId} delivered. ${DP.Ops.rupees(x.earnedAmount)} added to your earnings.`, at: now, read: false });
      toast(`Delivery completed. ${DP.Ops.rupees(x.earnedAmount)} earned.`);
    }
    DP.Store.flush(); rerenderKeepScroll();
  }

  // ---- map ----
  const path = (pts) => "M" + pts.map((p) => p.join(" ")).join(" L");
  function mapSvg(x) {
    const g = geo(x), st = stateOf(x), L = g.legs[st.leg], pos = pointAt(L, st.p);
    let bg = "";
    for (let i = 0; i <= 360; i += 40) bg += `<line class="mp-road" x1="${i}" y1="0" x2="${i}" y2="300"/>`;
    for (let j = 0; j <= 300; j += 40) bg += `<line class="mp-road" x1="0" y1="${j}" x2="360" y2="${j}"/>`;
    const lab = (t, a, b, rot) => `<text class="mp-lab" x="${a}" y="${b}" ${rot ? `transform="rotate(-90 ${a} ${b})"` : ""}>${t}</text>`;
    const pin = (p, cls, name) => `<g transform="translate(${p[0]} ${p[1]})"><circle class="mp-pin ${cls}" r="13"/><path class="mp-glyph" d="M-5 2h10M-4 2v-5h8v5M-5 -3l5-4 5 4"/></g><text class="mp-tag" x="${p[0]}" y="${p[1] + 28}" text-anchor="middle">${name}</text>`;
    return `<svg id="fl-map" data-id="${esc(x.orderId)}" viewBox="0 0 360 300" role="img" aria-label="Route map from your location to the restaurant and then to the delivery address">
      <rect class="mp-bg" width="360" height="300"/>
      <rect class="mp-park" x="84" y="164" width="72" height="72" rx="10"/><rect class="mp-park" x="204" y="44" width="72" height="32" rx="8"/>
      <circle class="mp-tree" cx="100" cy="184" r="5"/><circle class="mp-tree" cx="124" cy="206" r="6"/><circle class="mp-tree" cx="140" cy="182" r="4"/>
      ${bg}<line class="mp-main" x1="0" y1="140" x2="360" y2="140"/><line class="mp-main" x1="200" y1="0" x2="200" y2="300"/>
      ${lab(STREETS[(seedOf(x.orderId)) % STREETS.length], 12, 134)}${lab(STREETS[(seedOf(x.orderId) + 2) % STREETS.length], 194, 290, true)}
      <path class="rt-old" d="${path(g.legs[0].pts)}" ${st.leg === 1 ? "" : 'style="display:none"'}/>
      <path class="rt-base" d="${path(L.pts)}"/>
      <path id="fl-trav" class="rt-trav" pathLength="100" stroke-dasharray="${(st.p * 100).toFixed(1)} 100" d="${path(L.pts)}"/>
      ${st.leg === 0 ? `<path class="rt-next" d="${path(g.legs[1].pts)}"/>` : ""}
      <circle class="mp-start" cx="${g.s[0]}" cy="${g.s[1]}" r="6"/>
      ${pin(g.r, "shop", "Restaurant")}${pin(g.c, "home", "Customer")}
      <g id="fl-rider" transform="translate(${pos.x} ${pos.y})"><circle class="mp-halo" r="16"/><circle class="mp-rider" r="9"/><circle class="mp-dot" r="3.500"/></g></svg>`;
  }
  const arrow = (a) => `<span class="fl-arrow" style="transform:rotate(${a}deg)">${ico("i-arrow")}</span>`;
  const fm = (m) => (m >= 1000 ? (m / 1000).toFixed(1) + " km" : m + " m");
  function instr(L, idx, left, done) {
    if (done) return `${arrow(-90)}<div><strong>You have arrived</strong><small>Tap the button below to continue.</small></div>`;
    const nx = L.steps[idx + 1];
    return `${arrow(nx.angle)}<div><strong>${esc(nx.text)}</strong><small>in ${fm(Math.max(10, Math.round(left / L.len * L.steps[idx].meters / 10) * 10))}</small></div>`;
  }

  // ---- page ----
  const STEPS = [["accepted", "Accepted"], ["arrived_pickup", "At restaurant"], ["picked_up", "Picked up"], ["completed", "Delivered"]];
  const ORDER_OF = { accepted: 0, heading_pickup: 0, arrived_pickup: 1, picked_up: 2, heading_customer: 2, arrived_customer: 3, completed: 4 };
  const BTN = { accepted: "Start navigation to restaurant", heading_pickup: "I've arrived at the restaurant", arrived_pickup: "Confirm order picked up",
    picked_up: "Start navigation to customer", heading_customer: "I've arrived at the delivery location", arrived_customer: "Complete delivery" };

  OPS.navigate = function (a, id) {
    const x = DP.Orders.get(decodeURIComponent(id || ""));
    const back = `<a class="back o-back" href="#/app/home">${ico("i-back")} Home</a>`;
    if (!x) return `${back}<div class="o-card empty"><span class="e-ico">${ico("i-alert")}</span><strong>Order not found</strong><p>This order isn't in your list.</p><a class="btn btn-primary" href="#/app/orders">Back to My Orders</a></div>`;
    if (x.status === "completed") return success(x);
    const g = geo(x), st = stateOf(x), L = g.legs[st.leg], s = x.status, done = ORDER_OF[s];
    const stepper = `<ol class="fl-steps">${STEPS.map(([k, l], i) => `<li class="${i < done ? "done" : i === done ? "cur" : ""}"><span>${i < done ? ico("i-check") : i + 1}</span>${l}</li>`).join("")}</ol>`;
    const toShop = st.leg === 0;
    let info;
    if (s === "accepted") info = `<h2>Order accepted</h2><p>Head to <strong>${esc(x.restaurantName)}</strong> to pick up the order.</p>${addr("Pickup", x.pickupAddress)}`;
    else if (s === "arrived_pickup") info = `<h2>You're at the restaurant</h2><p>Collect ${x.itemsCount || 1} ${(x.itemsCount || 1) === 1 ? "item" : "items"} for order ${esc(x.orderId)}.</p>${addr("Pickup", x.pickupAddress)}${x.pickupInstructions ? `<div class="notice">${ico("i-info")}<div><strong>Pickup instructions</strong><p>${esc(x.pickupInstructions)}</p></div></div>` : ""}`;
    else if (s === "picked_up") info = `<h2>Order picked up</h2><p>Now head to the delivery address.</p>${addr("Delivery", x.customerDeliveryAddress)}`;
    else if (s === "arrived_customer") info = `<h2>You're at the delivery location</h2><p>Hand over the order and complete the delivery.</p>${addr("Delivery", x.customerDeliveryAddress)}<p class="tiny">Customer contact details aren't shown here.</p>`;
    else {
      const pp = pointAt(L, st.p), idx = pp.seg;
      info = `<div class="fl-instr" id="fl-instr">${instr(L, idx, pp.left, st.p >= 1)}</div>
        <div class="fl-meta"><div><small>Distance left</small><strong id="fl-dist">${(L.km * (1 - st.p)).toFixed(1)} km</strong></div><div><small>ETA</small><strong id="fl-eta">${Math.max(1, Math.ceil(L.min * (1 - st.p)))} min</strong></div>
        <div><small>${toShop ? "To restaurant" : "To customer"}</small><strong>${esc(toShop ? x.restaurantName : x.deliveryArea)}</strong></div></div>`;
    }
    const dirs = ["accepted", "heading_pickup", "picked_up", "heading_customer"].includes(s)
      ? `<details class="o-card acc fl-dir" open><summary><span>${ico("i-arrow")} Directions · ${L.km.toFixed(1)} km · ${L.min} min</span>${ico("i-chev", "acc-chev")}</summary>
         <ol id="fl-list">${L.steps.map((p, i) => `<li data-i="${i}" class="${moving(x) && i === pointAt(L, st.p).seg ? "cur" : ""}">${arrow(p.angle)}<span>${esc(p.text)}</span><small>${p.end ? "" : fm(p.meters)}</small></li>`).join("")}</ol></details>` : "";
    return `${back}<section class="fl-wrap"><div class="fl-head"><div><h2>${esc(x.orderId)}</h2><p class="tiny">${esc(x.restaurantName)} to ${esc(x.deliveryArea)}</p></div>${DP.Orders.chip(s)}</div>
      ${stepper}<div class="o-card fl-map">${mapSvg(x)}<span class="fl-sim">Simulated route</span></div>
      <section class="o-card fl-sheet">${info}<button class="btn btn-primary btn-block btn-lg" id="fl-act" type="button" data-act="f-next" data-id="${esc(x.orderId)}">${BTN[s]}</button></section>${dirs}
      <a class="link-btn" href="#/app/order/${esc(x.orderId)}">View order details</a></section>`;
  };
  const addr = (k, v) => `<p class="fl-addr"><small>${k}</small>${esc(v)}</p>`;
  function success(x) {
    return `<section class="o-card s-done fl-done"><span class="e-ico ok">${ico("i-check")}</span><h2>Delivery completed</h2><p>${esc(x.orderId)} from ${esc(x.restaurantName)} was delivered.</p>
      <div class="s-tid"><small>You earned</small><strong>${DP.Ops.rupees(x.earnedAmount)}</strong></div>
      <p class="tiny">Added to your earnings. Distance ${x.actualDistance} km.</p>
      <a class="btn btn-primary btn-block" href="#/app/earnings">View earnings</a><a class="btn btn-soft btn-block" href="#/app/orders">My Orders</a><a class="btn btn-soft btn-block" href="#/app/home">Back to Home</a></section>`;
  }

  // ---- live updates (simulated drive) ----
  function frame() {
    const el = document.getElementById("fl-map");
    try {
      const x = el && DP.Store.acct() ? DP.Orders.get(el.dataset.id) : null;
      if (x && moving(x)) {
        const st = stateOf(x), L = geo(x).legs[st.leg], pos = pointAt(L, st.p);
        el.querySelector("#fl-rider").setAttribute("transform", `translate(${pos.x} ${pos.y})`);
        el.querySelector("#fl-trav").setAttribute("stroke-dasharray", `${(st.p * 100).toFixed(1)} 100`);
        const set = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
        set("fl-dist", (L.km * (1 - st.p)).toFixed(1) + " km"); set("fl-eta", Math.max(st.p >= 1 ? 0 : 1, Math.ceil(L.min * (1 - st.p))) + " min");
        const key = st.p >= 1 ? "end" : pos.seg;
        if (el.dataset.k !== String(key)) {
          el.dataset.k = key; document.getElementById("fl-instr").innerHTML = instr(L, pos.seg, pos.left, st.p >= 1);
          document.querySelectorAll("#fl-list li").forEach((li) => li.classList.toggle("cur", +li.dataset.i === (st.p >= 1 ? L.steps.length - 1 : pos.seg)));
          if (st.p >= 1) { document.getElementById("fl-act").classList.add("pulse"); toast(x.status === "heading_pickup" ? "You've reached the restaurant." : "You've reached the delivery location."); }
        } else if (st.p < 1) document.getElementById("fl-instr").querySelector("small").textContent = "in " + fm(Math.max(10, Math.round(pos.left / L.len * L.steps[pos.seg].meters / 10) * 10));
      }
    } catch (e) { /* page changed mid-frame */ }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener("click", (e) => { const t = e.target.closest('[data-act="f-next"]'); if (t) advance(t.dataset.id); });
  return { advance, geo };
})();
