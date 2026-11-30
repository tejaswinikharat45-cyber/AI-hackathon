// ============================================================
//  DOBARA DELIVERY PARTNER - MY ORDERS (list, tabs, detail)
//  ONE order model lives in account.ops.orderList. The Orders
//  page, the order detail page and the Home card all read it.
//  Empty by default. Demo orders load only from the dev-only
//  Demo controls. Pickup / delivery actions are NOT built yet.
// ============================================================
DP.Orders = (function () {
  const LABEL = {
    assigned: "Assigned", accepted: "Accepted", heading_pickup: "Heading to Pickup", arrived_pickup: "Arrived at Pickup",
    picked_up: "Picked Up", heading_customer: "Heading to Customer", arrived_customer: "Arrived at Customer", completed: "Completed",
  };
  const CHIP = { assigned: "light", accepted: "sage", heading_pickup: "gold", arrived_pickup: "gold", picked_up: "gold", heading_customer: "gold", arrived_customer: "gold", completed: "green" };
  // six timeline stages; several statuses can sit inside one stage
  const STAGES = [{ k: "assigned", t: "Order assigned" }, { k: "accepted", t: "Accepted" }, { k: "pickup", t: "Pickup" },
    { k: "picked_up", t: "Picked up" }, { k: "delivery", t: "Delivery" }, { k: "completed", t: "Completed" }];
  const STAGE_OF = { assigned: 0, accepted: 1, heading_pickup: 2, arrived_pickup: 2, picked_up: 3, heading_customer: 4, arrived_customer: 4, completed: 5 };
  const STATUS_STAGE_KEY = { assigned: "assigned", accepted: "accepted", heading_pickup: "pickup", arrived_pickup: "pickup", picked_up: "picked_up", heading_customer: "delivery", arrived_customer: "delivery", completed: "completed" };

  const M = 60000, H = 3600000, D = 86400000;
  // Centralised demo records. Fictional, for UI testing only.
  function mockOrders() {
    const now = Date.now();
    const base = { mock: true, actualDistance: null, actualDuration: null, earnedAmount: null, completedAt: null, pickedUpAt: null };
    return [
      { ...base, id: "ord-20481", orderId: "DB-20481", status: "accepted", restaurantName: "The Green Bowl",
        pickupAddress: "Sample Plaza, 5th Block, Koramangala, Bengaluru", pickupArea: "Koramangala, Bengaluru",
        customerDeliveryAddress: "Sample Apartments, 27th Main, HSR Layout, Bengaluru", deliveryArea: "HSR Layout, Bengaluru",
        assignedAt: now - 25 * M, acceptedAt: now - 23 * M, estimatedDistance: 4.2, estimatedDuration: 22, estimatedPayout: 48,
        itemsCount: 2, pickupInstructions: "Ask for the Dobara order at the counter.",
        statusTimeline: [{ stage: "assigned", at: now - 25 * M }, { stage: "accepted", at: now - 23 * M }] },
      { ...base, id: "ord-20465", orderId: "DB-20465", txId: "TX-1001", status: "completed", restaurantName: "Daily Crust Bakery",
        pickupAddress: "Sample Street, 100 Feet Road, Indiranagar, Bengaluru", pickupArea: "Indiranagar, Bengaluru",
        customerDeliveryAddress: "Sample Residency, Domlur, Bengaluru", deliveryArea: "Domlur, Bengaluru",
        assignedAt: now - D - 3 * H, acceptedAt: now - D - 3 * H + 2 * M, pickedUpAt: now - D - 3 * H + 14 * M, completedAt: now - D - 3 * H + 33 * M,
        estimatedDistance: 3.1, actualDistance: 3.1, estimatedDuration: 20, actualDuration: 19, estimatedPayout: 42, earnedAmount: 42, itemsCount: 3,
        statusTimeline: [{ stage: "assigned", at: now - D - 3 * H }, { stage: "accepted", at: now - D - 3 * H + 2 * M }, { stage: "pickup", at: now - D - 3 * H + 9 * M },
          { stage: "picked_up", at: now - D - 3 * H + 14 * M }, { stage: "delivery", at: now - D - 3 * H + 15 * M }, { stage: "completed", at: now - D - 3 * H + 33 * M }] },
      { ...base, id: "ord-20438", orderId: "DB-20438", txId: "TX-1003", status: "completed", restaurantName: "Example Restaurant",
        pickupAddress: "Sample Road, Whitefield, Bengaluru", pickupArea: "Whitefield, Bengaluru",
        customerDeliveryAddress: "Sample Heights, Marathahalli, Bengaluru", deliveryArea: "Marathahalli, Bengaluru",
        assignedAt: now - 3 * D - 6 * H, acceptedAt: now - 3 * D - 6 * H + 2 * M, pickedUpAt: now - 3 * D - 6 * H + 11 * M, completedAt: now - 3 * D - 6 * H + 28 * M,
        estimatedDistance: 2.8, actualDistance: 2.8, estimatedDuration: 18, actualDuration: 17, estimatedPayout: 38, earnedAmount: 38, itemsCount: 2,
        statusTimeline: [{ stage: "assigned", at: now - 3 * D - 6 * H }, { stage: "accepted", at: now - 3 * D - 6 * H + 2 * M }, { stage: "pickup", at: now - 3 * D - 6 * H + 7 * M },
          { stage: "picked_up", at: now - 3 * D - 6 * H + 11 * M }, { stage: "delivery", at: now - 3 * D - 6 * H + 12 * M }, { stage: "completed", at: now - 3 * D - 6 * H + 28 * M }] },
      { ...base, id: "ord-20450", orderId: "DB-20450", txId: "TX-1002", status: "completed", restaurantName: "Fresh Theory",
        pickupAddress: "Sample Court, 4th Block, Jayanagar, Bengaluru", pickupArea: "Jayanagar, Bengaluru",
        customerDeliveryAddress: "Sample Nest, BTM Layout, Bengaluru", deliveryArea: "BTM Layout, Bengaluru",
        assignedAt: now - 2 * D - 5 * H, acceptedAt: now - 2 * D - 5 * H + 3 * M, pickedUpAt: now - 2 * D - 5 * H + 16 * M, completedAt: now - 2 * D - 5 * H + 47 * M,
        estimatedDistance: 5.6, actualDistance: 5.6, estimatedDuration: 30, actualDuration: 31, estimatedPayout: 55, earnedAmount: 55, itemsCount: 1,
        statusTimeline: [{ stage: "assigned", at: now - 2 * D - 5 * H }, { stage: "accepted", at: now - 2 * D - 5 * H + 3 * M }, { stage: "pickup", at: now - 2 * D - 5 * H + 11 * M },
          { stage: "picked_up", at: now - 2 * D - 5 * H + 16 * M }, { stage: "delivery", at: now - 2 * D - 5 * H + 17 * M }, { stage: "completed", at: now - 2 * D - 5 * H + 47 * M }] },
    ];
  }

  const ops = () => DP.Ops.st();
  const all = (o) => (o || ops()).orderList;
  const isActive = (x) => x.status !== "completed";
  const when = (x) => x.completedAt || x.assignedAt;
  const sorted = (list) => list.slice().sort((a, b) => when(b) - when(a));
  const active = (o) => sorted(all(o).filter(isActive));
  const completed = (o) => sorted(all(o).filter((x) => !isActive(x)));
  const get = (id) => all().find((x) => x.orderId === id) || null;
  const chip = (s) => `<span class="chip chip-${CHIP[s]}">${LABEL[s]}</span>`;

  // payouts reference these orders' transactions, so they load and clear together
  function load() { ops().orderList = mockOrders(); ops().payouts = DP.Earnings.mockPayouts(); DP.Store.flush(); }
  function clear() { ops().orderList = []; ops().payouts = []; DP.Store.flush(); }
  // dev only: move a demo order to another status so every stage can be reviewed
  function setStatus(id, status) {
    const x = get(id); if (!x || !LABEL[status]) return;
    const idx = STAGE_OF[status], t0 = x.assignedAt;
    const keys = ["assigned", "accepted", "pickup", "picked_up", "delivery", "completed"];
    x.status = status;
    x.statusTimeline = keys.slice(0, idx + 1).map((k, i) => ({ stage: k, at: t0 + i * 4 * M }));
    x.acceptedAt = idx >= 1 ? t0 + 4 * M : null;
    x.pickedUpAt = idx >= 3 ? t0 + 12 * M : null;
    if (status === "completed") { x.completedAt = t0 + 20 * M + x.estimatedDuration * M; x.actualDistance = x.estimatedDistance; x.actualDuration = x.estimatedDuration; x.earnedAmount = x.estimatedPayout; }
    else { x.completedAt = null; x.actualDistance = null; x.actualDuration = null; x.earnedAmount = null; }
    DP.Store.flush();
  }
  return { LABEL, STAGES, STAGE_OF, STATUS_STAGE_KEY, all, active, completed, sorted, get, chip, load, clear, setStatus, isActive, when };
})();

// ---------- formatting ----------
const km = (n) => (n == null ? null : `${n} km`);
const mins = (n) => (n == null ? null : `${n} min`);
const dFull = (ts) => DP.fmt.dateTime(ts);
const demoTag = (x) => (DP.isDev && x.mock ? `<span class="chip chip-olive demo-tag">Demo data</span>` : "");
const meta = (k, v) => (v == null || v === "" ? "" : `<div><dt>${k}</dt><dd>${v}</dd></div>`);

// ---------- list ----------
function orderCard(x) {
  const done = !DP.Orders.isActive(x);
  return `<article class="o-card ord ${done ? "ord-done" : ""}" aria-label="Order ${esc(x.orderId)}">
    <div class="ord-top"><div><strong class="ord-id">${esc(x.orderId)}</strong>${demoTag(x)}</div>${DP.Orders.chip(x.status)}</div>
    <p class="ord-rest">${esc(x.restaurantName)}</p>
    <ul class="ord-route"><li><span class="rt-dot rt-a"></span><span><small>Pickup</small>${esc(x.pickupArea)}</span></li>
      <li><span class="rt-dot rt-b"></span><span><small>Delivery</small>${esc(x.deliveryArea)}</span></li></ul>
    <dl class="ord-meta">
      ${done ? meta("Completed", dFull(x.completedAt)) : meta("Assigned", dFull(x.assignedAt))}
      ${done ? meta("Distance", km(x.actualDistance ?? x.estimatedDistance)) : meta("Distance", km(x.estimatedDistance))}
      ${done ? "" : meta("Est. time", mins(x.estimatedDuration))}
      ${done ? meta("Earned", DP.Ops.rupees(x.earnedAmount)) : meta("Est. payout", x.estimatedPayout != null ? DP.Ops.rupees(x.estimatedPayout) : null)}
    </dl>
    <a class="btn ${done ? "btn-soft" : "btn-primary"} btn-block" href="#/app/order/${esc(x.orderId)}">${done ? "View Details" : "View Order"}</a>
  </article>`;
}

const EMPTY = {
  active: ["i-clipboard", "No active orders", "Your assigned deliveries will appear here when you accept an order.", true],
  completed: ["i-check", "No completed deliveries yet", "Your delivery history will appear here after you complete your first delivery.", false],
  all: ["i-clipboard", "No orders yet", "Your delivery activity will appear here once you start receiving orders.", false],
};

OPS.orders = function (a) {
  const o = DP.Ops.st(a);
  const tab = ["active", "completed", "all"].includes(DP.mem.ordersTab) ? DP.mem.ordersTab : "active";
  const act = DP.Orders.active(o), done = DP.Orders.completed(o);
  const lists = { active: act, completed: done, all: DP.Orders.sorted(DP.Orders.all(o)) };
  const tabs = [["active", "Active"], ["completed", "Completed"], ["all", "All"]].map(([k, l]) =>
    `<button type="button" role="tab" class="otab ${k === tab ? "on" : ""}" aria-selected="${k === tab}" data-act="o-tab" data-tab="${k}">${l} <span class="otab-n">${lists[k].length}</span></button>`).join("");
  const list = lists[tab];
  const e = EMPTY[tab];
  const body = list.length ? `<div class="ord-list">${list.map(orderCard).join("")}</div>`
    : `<div class="o-card empty"><span class="e-ico">${ico(e[0])}</span><strong>${e[1]}</strong><p>${e[2]}</p>${e[3] ? '<a class="btn btn-primary" href="#/app/home">Go to Home</a>' : ""}</div>`;
  return `<section class="o-greet"><h2 class="greet-h">My Orders</h2><p>Manage your delivery activity.</p></section>
    <div class="otabs" role="tablist" aria-label="Order filters">${tabs}</div>
    <div role="tabpanel">${body}</div>`;
};

// ---------- detail ----------
function timelineHtml(x) {
  const cur = DP.Orders.STAGE_OF[x.status], isDone = x.status === "completed";
  const at = {}; (x.statusTimeline || []).forEach((s) => (at[s.stage] = s.at));
  return `<ol class="tl">${DP.Orders.STAGES.map((s, i) => {
    const st = isDone || i < cur ? "done" : i === cur ? "current" : "todo";
    const sub = i === cur && !isDone && ["pickup", "delivery"].includes(s.k) ? DP.Orders.LABEL[x.status] : "";
    return `<li class="tl-${st}"><span class="tl-dot">${st === "done" ? ico("i-check") : ""}</span><div><strong>${s.t}</strong>
      ${sub ? `<small>${sub}</small>` : ""}${at[s.k] ? `<small>${dFull(at[s.k])}${x.mock && DP.isDev ? " (demo time)" : ""}</small>` : ""}</div></li>`;
  }).join("")}</ol>`;
}

OPS.order = function (a, id) {
  const x = DP.Orders.get(decodeURIComponent(id || ""));
  const back = `<a class="back o-back" href="#/app/orders">${ico("i-back")} My Orders</a>`;
  if (!x) return `${back}<div class="o-card empty"><span class="e-ico">${ico("i-alert")}</span><strong>Order not found</strong><p>This order isn't in your list.</p><a class="btn btn-primary" href="#/app/orders">Back to My Orders</a></div>`;
  const done = !DP.Orders.isActive(x);
  return `${back}
    <section class="o-card od-head"><div><h2 class="od-id">${esc(x.orderId)}</h2><p class="tiny">${done ? "Completed" : "Assigned"} ${dFull(done ? x.completedAt : x.assignedAt)}</p></div>
      <div class="od-chips">${DP.Orders.chip(x.status)}${demoTag(x)}</div></section>
    <section class="o-card"><h3 class="od-h">Pickup</h3>
      <p class="od-name">${esc(x.restaurantName)}</p><p class="od-addr">${esc(x.pickupAddress)}</p>
      ${x.pickupInstructions ? `<div class="notice">${ico("i-info")}<div><strong>Pickup instructions</strong><p>${esc(x.pickupInstructions)}</p></div></div>` : ""}</section>
    <section class="o-card"><h3 class="od-h">Delivery</h3>
      <p class="od-name">${esc(x.deliveryArea)}</p><p class="od-addr">${esc(x.customerDeliveryAddress)}</p>
      <p class="tiny">Customer contact details aren't shown here.</p></section>
    <section class="o-card"><h3 class="od-h">Delivery summary</h3><dl class="o-dl">
      ${meta("Distance", km(done ? x.actualDistance ?? x.estimatedDistance : x.estimatedDistance))}
      ${meta(done ? "Delivery time" : "Estimated time", mins(done ? x.actualDuration ?? x.estimatedDuration : x.estimatedDuration))}
      ${x.itemsCount ? meta("Items", x.itemsCount) : ""}
      ${meta("Status", esc(DP.Orders.LABEL[x.status]))}
      ${meta("Delivery date", DP.fmt.date(done ? x.completedAt : x.assignedAt))}</dl></section>
    <section class="o-card earn"><span>${done ? "Amount earned" : "Estimated payout"}</span>
      <strong>${DP.Ops.rupees(done ? x.earnedAmount : x.estimatedPayout)}</strong>
      <small>${x.mock && DP.isDev ? "Demo value, not real earnings." : done ? "" : "This is an estimate."}</small></section>
    <section class="o-card"><h3 class="od-h">Status timeline</h3>${timelineHtml(x)}</section>
    ${done ? "" : `<section class="o-card next-step"><h3 class="od-h">What's next</h3><p><strong>Follow the route step by step.</strong></p>
      <p>Open navigation for directions to the restaurant and then to the delivery address.</p>
      <a class="btn btn-primary btn-block" href="#/app/navigate/${esc(x.orderId)}">${x.status === "accepted" ? "Start delivery" : "Continue delivery"}</a></section>`}`;
};

// ---------- tab clicks ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  if (t.dataset.act === "o-tab") { DP.mem.ordersTab = t.dataset.tab; rerenderKeepScroll(); }
  // development-only demo data controls (the panel itself is hidden outside dev mode)
  if (!DP.isDev || !t.dataset.act.startsWith("dev-orders")) return;
  if (t.dataset.act === "dev-orders-load") { DP.Orders.load(); toast("Demo orders loaded."); }
  if (t.dataset.act === "dev-orders-clear") { DP.Orders.clear(); toast("Orders cleared (empty state)."); }
  DP.dev.render(); render();
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.dev === "order-status" && DP.isDev) { DP.Orders.setStatus("DB-20481", t.value); toast("Demo: order status updated."); DP.dev.render(); render(); }
});
