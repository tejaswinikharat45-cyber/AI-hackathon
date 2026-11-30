// ============================================================
//  DOBARA PARTNER PORTAL - orders.js
//  The Orders section (#/orders): summary cards, filters, the
//  order list, the order detail drawer and the order workflow.
//  All order data lives in the shared store (js/store.js), which is
//  also used by Deliveries and Earnings and saved in localStorage.
//  Needs app.js first (icon, rupees, showToast, PAGE_RENDERERS...).
//
//  Delivery partners, tracking and logistics belong to Dobara.
//  The restaurant only sees delivery progress; it never assigns
//  partners or manages routes.
// ============================================================
(function () {
  const MIN = 60000;

  // The shared store holds every order (see store.js). This page only reads it
  // and changes it through the Store functions, so Deliveries and Earnings stay in step.
  const orders = Store.orders;

  // What the page is currently showing
  const view = { status: "all", date: "today", from: "", to: "", q: "", openId: null };

  const STATUSES = [
    { key: "new", badge: "New Order", tab: "New" },
    { key: "accepted", badge: "Accepted", tab: "Accepted" },
    { key: "preparing", badge: "Preparing", tab: "Preparing" },
    { key: "ready", badge: "Ready for Pickup", tab: "Ready for Pickup" },
    { key: "pickedup", badge: "Picked Up", tab: "Picked Up" },
    { key: "completed", badge: "Completed", tab: "Completed" },
    { key: "cancelled", badge: "Cancelled", tab: "Cancelled" },
  ];
  const badgeText = (key) => STATUSES.find((s) => s.key === key).badge;
  const DECLINE_REASONS = ["Item unavailable", "Unable to prepare on time", "Restaurant too busy", "Other"];
  const DELIVERY_STAGES = ["Partner Assigned", "Partner Arriving", "Picked Up", "Out for Delivery", "Delivered"];

  const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };

  // ---------- small helpers ----------

  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const findOrder = (id) => orders.find((o) => o.id === id);
  const minsSince = (ts) => Math.floor((Date.now() - ts) / MIN);
  const partnerOf = (o) => (o.delivery ? Store.partner(o.delivery.partnerId) : null);
  const completedAt = (o) => o.events.delivered || o.events.completed || null;

  function fmtClock(ts) {
    const d = new Date(ts);
    const h = d.getHours();
    return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }
  function fmtDay(ts) {
    const today0 = startOfDay(Date.now());
    if (ts >= today0) return "Today";
    if (ts >= today0 - 86400000) return "Yesterday";
    return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }
  const fmtStamp = (ts) => `${fmtDay(ts)}, ${fmtClock(ts)}`;
  function agoText(ts) {
    const m = minsSince(ts);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    return h < 24 ? `${h} h ${m % 60 ? `${m % 60} min ` : ""}ago` : fmtDay(ts);
  }

  // Phone numbers stay hidden in the list, and in details until the order needs fulfilling
  function maskPhone(phone) {
    const d = String(phone).replace(/\D/g, "").slice(-10);
    return `+91 ${d.slice(0, 2)}••• ••${d.slice(-3)}`;
  }
  const showFullPhone = (o) => ["accepted", "preparing", "ready", "pickedup"].includes(o.status);
  const phoneLabel = (o) => (showFullPhone(o) ? `+91 ${o.phone}` : maskPhone(o.phone));

  function totals(o) {
    const original = o.items.reduce((sum, i) => sum + i.original * i.qty, 0);
    const total = o.items.reduce((sum, i) => sum + i.price * i.qty, 0);
    return { original, total, discount: original - total };
  }

  function paymentText(o) {
    const p = o.payment;
    if (p.refunded) return `Refunded (${p.method})`;
    if (p.paid) return `Paid · ${p.method}`;
    return `Pay at pickup · ${p.method}`;
  }

  // ---------- what needs attention ----------

  // Returns { level: "warn" | "info", text } or null
  function attention(o) {
    const now = Date.now();
    if (o.status === "new") {
      const wait = minsSince(o.events.placed);
      return wait >= 5
        ? { level: "warn", text: `Waiting ${wait} min. Please accept or decline.` }
        : { level: "info", text: "New order. Needs your response." };
    }
    if (o.status === "accepted") {
      const wait = minsSince(o.events.accepted);
      return wait >= 20
        ? { level: "warn", text: `Accepted ${wait} min ago. Start preparing.` }
        : { level: "info", text: `Estimated prep time: ${o.prepMinutes} min` };
    }
    if (o.status === "preparing") {
      const spent = minsSince(o.events.preparing);
      return spent > o.prepMinutes
        ? { level: "warn", text: `Taking longer than expected (${spent} of ${o.prepMinutes} min)` }
        : { level: "info", text: `${Math.max(0, o.prepMinutes - spent)} min left of ${o.prepMinutes} min prep` };
    }
    if (o.status === "ready") {
      if (o.type === "pickup") {
        const wait = minsSince(o.events.ready);
        return wait >= 10
          ? { level: "warn", text: `Customer pickup waiting ${wait} min` }
          : { level: "info", text: "Customer is coming to collect" };
      }
      const d = o.delivery;
      if (!d || d.stage === "awaiting") return { level: "info", text: "Dobara is finding a delivery partner…" };
      if (d.issue && d.issue.state !== "resolved") return { level: "warn", text: `${d.issue.type}. Dobara is handling it.` };
      if (d.stage === "handover") return { level: "warn", text: "Partner has arrived. Confirm handover." };
      const eta = Math.max(1, Math.ceil((d.partnerEtaAt - now) / MIN));
      return { level: d.stage === "arriving" ? "warn" : "info", text: `Partner ${d.stage === "arriving" ? "arriving" : "assigned"} · about ${eta} min away` };
    }
    if (o.status === "pickedup") {
      const d = o.delivery;
      if (d.issue && d.issue.state !== "resolved") return { level: "warn", text: `${d.issue.type}. Dobara is handling it.` };
      const eta = Math.max(1, Math.ceil((d.deliveryEtaAt - now) / MIN));
      return { level: "info", text: d.stage === "outfor" ? `Out for delivery · about ${eta} min away` : `Picked up · about ${eta} min to deliver` };
    }
    return null;
  }

  const needsAction = (o) => o.status === "new" || attention(o)?.level === "warn";

  // ---------- filtering ----------

  function normalise(text) { return text.toLowerCase().replace(/[^a-z0-9]/g, ""); }

  function matchesSearch(o) {
    const q = view.q.trim();
    if (!q) return true;
    return normalise(o.id).includes(normalise(q)) || o.customer.toLowerCase().includes(q.toLowerCase());
  }

  function matchesDate(o) {
    const placed = o.events.placed;
    const today0 = startOfDay(Date.now());
    if (view.date === "today") return placed >= today0;
    if (view.date === "yesterday") return placed >= today0 - 86400000 && placed < today0;
    if (view.date === "week") return placed >= today0 - 6 * 86400000;
    const from = view.from ? new Date(view.from + "T00:00:00").getTime() : -Infinity;
    const to = view.to ? new Date(view.to + "T23:59:59").getTime() : Infinity;
    return placed >= from && placed <= to;
  }

  const scoped = () => orders.filter((o) => matchesSearch(o) && matchesDate(o));

  function visibleOrders() {
    const list = scoped().filter((o) => view.status === "all" || o.status === view.status);
    const queue = ["new", "accepted", "preparing", "ready"];
    const fifo = (o) => queue.includes(o.status);
    list.sort((a, b) => {
      // new orders first (oldest waiting first), then everything else newest first
      if (view.status === "all") {
        if ((a.status === "new") !== (b.status === "new")) return a.status === "new" ? -1 : 1;
        if (a.status === "new") return a.events.placed - b.events.placed;
        return b.events.placed - a.events.placed;
      }
      return fifo(a) ? a.events.placed - b.events.placed : b.events.placed - a.events.placed;
    });
    return list;
  }

  // ============================================================
  //  PAGE PIECES
  // ============================================================

  function statsHtml() {
    const today0 = startOfDay(Date.now());
    const count = (status) => orders.filter((o) => o.status === status).length;
    const doneToday = orders.filter((o) => o.status === "completed" && completedAt(o) >= today0).length;
    const cards = [
      { status: "new", label: "New Orders", value: count("new"), icon: "i-bell" },
      { status: "preparing", label: "Preparing", value: count("preparing"), icon: "i-clock" },
      { status: "ready", label: "Ready for Pickup", value: count("ready"), icon: "i-bag" },
      { status: "completed", label: "Completed Today", value: doneToday, icon: "i-check" },
    ];
    return cards.map((c) => `
      <button type="button" class="card metric od-stat ${view.status === c.status ? "on" : ""}" data-o="stat" data-status="${c.status}"
              aria-label="${c.label}: ${c.value}. Show these orders">
        <span class="metric-icon">${icon(c.icon)}</span>
        <strong class="metric-value">${c.value}</strong>
        <span class="metric-label">${c.label}</span>
      </button>`).join("");
  }

  // One line of small chips: only what really needs the restaurant
  function attentionHtml() {
    const chips = [];
    const newCount = orders.filter((o) => o.status === "new").length;
    const late = orders.filter((o) => o.status === "preparing" && attention(o).level === "warn").length;
    const arriving = orders.filter((o) => o.status === "ready" && o.type === "delivery" && o.delivery && ["arriving", "handover"].includes(o.delivery.stage) && attention(o).level === "warn").length;
    const waiting = orders.filter((o) => o.status === "ready" && o.type === "pickup" && attention(o).level === "warn").length;
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    if (newCount) chips.push({ status: "new", text: `${plural(newCount, "new order", "new orders")} to review` });
    if (late) chips.push({ status: "preparing", text: `${plural(late, "order", "orders")} taking longer than expected` });
    if (arriving) chips.push({ status: "ready", text: `${plural(arriving, "delivery partner", "delivery partners")} arriving soon` });
    if (waiting) chips.push({ status: "ready", text: `${plural(waiting, "ready order", "ready orders")} waiting for pickup` });
    if (!chips.length) return "";
    return `<div class="od-attn" role="status"><span class="od-attn-title">${icon("i-alert")} Needs your attention</span>
      ${chips.map((c) => `<button type="button" class="od-chip" data-o="stat" data-status="${c.status}">${c.text}</button>`).join("")}</div>`;
  }

  function tabsHtml() {
    const base = scoped();
    const tabs = [{ key: "all", tab: "All Orders" }, ...STATUSES];
    return tabs.map((t) => {
      const count = t.key === "all" ? base.length : base.filter((o) => o.status === t.key).length;
      const pulse = t.key === "new" && count > 0 ? " pulse" : "";
      return `<button type="button" role="tab" class="od-tab ${view.status === t.key ? "on" : ""}${pulse}" aria-selected="${view.status === t.key}"
        data-o="tab" data-status="${t.key}">${t.tab}<span class="od-count">${count}</span></button>`;
    }).join("");
  }

  function typeBadge(o) {
    return o.type === "delivery"
      ? `<span class="od-type">${icon("i-truck")} Delivery</span>`
      : `<span class="od-type pickup">${icon("i-bag")} Customer Pickup</span>`;
  }

  // The buttons that make sense for this order right now
  function actionsFor(o, where) {
    const inCard = where === "card";
    const A = (action, label, kind = "btn-primary") => ({ action, label, kind });
    switch (o.status) {
      case "new": return [A("accept", "Accept Order"), A("decline", "Decline Order", "od-danger")];
      case "accepted": return [A("start", "Start Preparing")];
      case "preparing": return [A("ready", "Mark Ready for Pickup")];
      case "ready":
        if (o.type === "pickup") return [A("collect", "Confirm Customer Pickup")];
        return o.delivery && o.delivery.stage === "handover" ? [A("handover", "Confirm Handover")] : [];
      case "pickedup": return inCard ? [A("viewdelivery", "View Delivery Status", "btn-soft")] : [];
      case "completed": return inCard ? [A("details", "View Order Details", "btn-soft")] : [];
      case "cancelled": return inCard ? [A("details", "View Cancellation Details", "btn-soft")] : [];
      default: return [];
    }
  }

  function buttonsHtml(o, where) {
    return actionsFor(o, where)
      .map((a) => `<button type="button" class="btn ${a.kind}" data-o="${a.action}" data-id="${o.id}">${a.label}</button>`).join("");
  }

  // One line of delivery info (shared with the Deliveries tab through the store)
  const STAGE_TEXT = { awaiting: "Awaiting delivery partner", assigned: "Partner assigned", arriving: "Partner arriving", handover: "Ready for handover", pickedup: "Picked up", outfor: "Out for delivery", delivered: "Delivered" };
  function deliveryLine(o) {
    if (!o.delivery || o.status === "cancelled") return "";
    const p = partnerOf(o);
    return `<p class="od-dline">${icon("i-truck")} ${p ? `${esc(p.name)} · ` : ""}${STAGE_TEXT[o.delivery.stage]}</p>`;
  }

  function cardHtml(o) {
    const shown = o.items.slice(0, 3);
    const more = o.items.length - shown.length;
    const note = attention(o);
    return `
      <article class="card od-card st-${o.status} ${needsAction(o) ? "urgent" : ""} ${view.openId === o.id ? "selected" : ""}"
               data-open="${o.id}" tabindex="0" aria-label="Order ${o.id} from ${esc(o.customer)}, ${badgeText(o.status)}">
        <div class="od-main">
          <div class="od-idrow">
            <strong class="od-id">#${o.id}</strong>
            <span class="od-badge b-${o.status}">${badgeText(o.status)}</span>
            ${typeBadge(o)}
          </div>
          <p class="od-cust">${esc(o.customer)} <span>· ${maskPhone(o.phone)}</span></p>
          <p class="od-time">Placed ${fmtClock(o.events.placed)} · ${agoText(o.events.placed)}</p>
        </div>
        <ul class="od-items">
          ${shown.map((i) => `<li><span aria-hidden="true">${i.emoji}</span> ${i.qty} × ${esc(i.name)}</li>`).join("")}
          ${more > 0 ? `<li class="more">+ ${more} more</li>` : ""}
        </ul>
        <div class="od-side">
          <strong class="od-total">${rupees(totals(o).total)}</strong>
          ${note ? `<p class="od-note ${note.level}">${note.text}</p>` : o.status === "cancelled" ? `<p class="od-note info">${esc(o.cancel?.reason || "Cancelled")}</p>` : `<p class="od-note info">Completed ${completedAt(o) ? fmtClock(completedAt(o)) : ""}</p>`}
          ${deliveryLine(o)}
        </div>
        <div class="od-actions">${buttonsHtml(o, "card")}</div>
      </article>`;
  }

  function listHtml() {
    const list = visibleOrders();
    if (!list.length) {
      return `
        <div class="card od-empty">
          <span class="placeholder-icon">${icon("i-clipboard")}</span>
          <h2>No orders found.</h2>
          <p>Try changing your search or filters.</p>
          <button type="button" class="btn btn-soft" data-o="showall">Show all orders</button>
        </div>`;
    }
    return list.map(cardHtml).join("");
  }

  // ============================================================
  //  DETAIL DRAWER
  // ============================================================

  function timelineSteps(o) {
    const e = o.events;
    let steps;
    if (o.status === "cancelled") {
      steps = [["placed", "Order Placed"]];
      if (e.accepted) steps.push(["accepted", "Accepted"]);
      steps.push(["cancelled", "Order Cancelled"]);
    } else {
      steps = [["placed", "Order Placed"], ["accepted", "Accepted"], ["preparing", "Preparing"], ["ready", "Ready for Pickup"]];
      steps = o.type === "delivery"
        ? steps.concat([["assigned", "Partner Assigned"], ["pickedUp", "Picked Up"], ["delivered", "Delivered"]])
        : steps.concat([["completed", "Collected by Customer"]]);
    }
    let currentFound = o.status === "cancelled";
    return steps.map(([key, label]) => {
      const at = e[key];
      let state = "todo";
      if (at) state = "done";
      else if (!currentFound) { state = "current"; currentFound = true; }
      return { label, at, state };
    });
  }

  function timelineHtml(o) {
    return `<ol class="od-tl">${timelineSteps(o).map((s) => `
      <li class="${s.state}">
        <span class="od-dot">${s.state === "done" ? icon("i-check") : ""}</span>
        <div><strong>${s.label}</strong><small>${s.at ? fmtStamp(s.at) : s.state === "current" ? "In progress" : "Upcoming"}</small></div>
      </li>`).join("")}</ol>`;
  }

  // How far the delivery has got (informational only, managed by Dobara)
  function deliveryReached(o) {
    const stage = o.delivery ? o.delivery.stage : "awaiting";
    return { awaiting: -1, assigned: 0, arriving: 1, handover: 1, pickedup: 2, outfor: 3, delivered: 4 }[stage];
  }

  function deliveryHtml(o) {
    if (o.type !== "delivery") {
      return `<section class="od-block" id="od-delivery"><h3>Pickup details</h3>
        <p class="od-plain">The customer will collect this order from your counter. Ask for the order ID <strong>#${o.id}</strong>.</p></section>`;
    }
    if (o.status === "cancelled") return "";
    if (["new", "accepted", "preparing"].includes(o.status)) {
      return `<section class="od-block" id="od-delivery"><h3>Delivery details</h3>
        <p class="od-plain">Dobara assigns a delivery partner once the food is ready. You don't need to arrange anything.</p></section>`;
    }
    const reached = deliveryReached(o);
    const p = partnerOf(o);
    const d = o.delivery;
    const eta = o.status === "ready" && p ? Math.ceil((d.partnerEtaAt - Date.now()) / MIN)
      : o.status === "pickedup" ? Math.max(0, Math.ceil((d.deliveryEtaAt - Date.now()) / MIN)) : null;
    const etaLabel = o.status === "ready" && p ? (d.stage === "handover" || eta <= 0 ? "Partner has arrived" : `Partner arrives in about ${eta} min`)
      : o.status === "pickedup" ? `Delivery in about ${eta} min` : "";
    return `
      <section class="od-block" id="od-delivery">
        <h3>Delivery details</h3>
        <ol class="od-stages">${DELIVERY_STAGES.map((s, i) => `<li class="${i < reached ? "done" : i === reached ? "now" : ""}"><span></span><em>${s}</em></li>`).join("")}</ol>
        ${p ? `
          <div class="od-partner">
            <span class="od-avatar">${esc(p.name[0])}</span>
            <div><strong>${esc(p.name)}</strong><small>${esc(p.vehicleType)} · ${esc(p.vehicleNumber)}</small>
              ${o.status !== "completed" ? `<a href="tel:${p.phone.replace(/\s/g, "")}" class="od-call">${icon("i-phone")} ${esc(p.phone)}</a>` : ""}</div>
          </div>` : `<p class="od-plain">${o.status === "completed" ? "Delivered." : "Dobara is finding a delivery partner…"}</p>`}
        ${etaLabel ? `<p class="od-eta">${icon("i-clock")} ${etaLabel}</p>` : ""}
        <p class="od-hint">Dobara manages delivery partners, tracking and customer delivery updates.</p>
        <a class="od-link" href="#/deliveries/${o.id}">${icon("i-truck")} View in Deliveries</a>
        ${o.status === "ready" && d.stage !== "handover" || o.status === "pickedup" ? `<button type="button" class="od-demo" data-o="advance" data-id="${o.id}">Demo: simulate the next Dobara delivery update</button>` : ""}
      </section>`;
  }

  // A completed order is now a financial record in Earnings
  function earningsBlock(o) {
    const f = Store.finance(o);
    const s = Store.txnStatus(o);
    return `
      <section class="od-block">
        <h3>Your earnings</h3>
        <dl class="od-sum">
          <div><dt>Platform fee (mock)</dt><dd>−${rupees(f.fee)}</dd></div>
          ${f.adjustments && !f.refunded ? `<div><dt>Adjustment</dt><dd>−${rupees(f.adjustments)}</dd></div>` : ""}
          <div class="final"><dt>Net earnings</dt><dd>${rupees(f.net)}</dd></div>
          <div><dt>Payout status</dt><dd>${s.label}</dd></div>
        </dl>
        <a class="od-link" href="#/earnings/${o.id}">${icon("i-rupee")} View in Earnings</a>
      </section>`;
  }

  function drawerHtml(o) {
    const t = totals(o);
    const note = attention(o);
    const buttons = buttonsHtml(o, "drawer");
    const canceled = o.status === "cancelled";
    return `
      <header class="od-dhead">
        <button type="button" class="icon-btn od-close" data-o="close" aria-label="Close order details">
          <span class="od-ic-back">${icon("i-back")}</span><span class="od-ic-x">${icon("i-close")}</span>
        </button>
        <div><h2>Order #${o.id}</h2><small>${fmtStamp(o.events.placed)}</small></div>
        <span class="od-badge b-${o.status}">${badgeText(o.status)}</span>
      </header>
      <div class="od-dbody" id="od-dbody">
        ${note ? `<p class="od-note big ${note.level}">${note.text}</p>` : ""}

        <section class="od-block">
          <h3>Order information</h3>
          <dl class="od-dl">
            <div><dt>Order ID</dt><dd>#${o.id}</dd></div>
            <div><dt>Placed</dt><dd>${fmtStamp(o.events.placed)}</dd></div>
            <div><dt>Customer</dt><dd>${esc(o.customer)}</dd></div>
            <div><dt>Order type</dt><dd>${o.type === "delivery" ? "Delivery" : "Customer Pickup"}</dd></div>
            <div><dt>Status</dt><dd>${badgeText(o.status)}</dd></div>
            ${o.status === "preparing" || o.status === "accepted" ? `<div><dt>Prep time</dt><dd>${o.prepMinutes} min</dd></div>` : ""}
          </dl>
          <p class="od-quote"><b>Customer instructions</b>${o.instructions ? esc(o.instructions) : "None"}</p>
        </section>

        ${canceled ? `
        <section class="od-block cancel">
          <h3>Cancellation details</h3>
          <dl class="od-dl">
            <div><dt>Cancelled by</dt><dd>${o.cancel?.by === "customer" ? "Customer" : "Restaurant"}</dd></div>
            <div><dt>Reason</dt><dd>${esc(o.cancel?.reason || "Not given")}</dd></div>
            <div><dt>Time</dt><dd>${o.events.cancelled ? fmtStamp(o.events.cancelled) : "—"}</dd></div>
            ${o.payment.refunded ? `<div><dt>Payment</dt><dd>Refunded to customer</dd></div>` : ""}
          </dl>
        </section>` : ""}

        <section class="od-block">
          <h3>Food items</h3>
          <ul class="od-its">${o.items.map((i) => `
            <li>
              <span class="od-it-img" aria-hidden="true">${i.emoji}</span>
              <div><strong>${esc(i.name)}</strong><small>${i.qty} × ${rupees(i.price)} <s>${rupees(i.original)}</s></small></div>
              <b>${rupees(i.price * i.qty)}</b>
            </li>`).join("")}</ul>
        </section>

        <section class="od-block">
          <h3>Payment summary</h3>
          <dl class="od-sum">
            <div><dt>Item total</dt><dd>${rupees(t.original)}</dd></div>
            <div><dt>Dobara discount</dt><dd class="save">−${rupees(t.discount)}</dd></div>
            <div class="final"><dt>Final amount</dt><dd>${rupees(t.total)}</dd></div>
            <div><dt>Payment</dt><dd>${paymentText(o)}</dd></div>
          </dl>
        </section>

        ${o.status === "completed" ? earningsBlock(o) : ""}

        ${deliveryHtml(o)}

        <section class="od-block">
          <h3>Order timeline</h3>
          ${timelineHtml(o)}
        </section>

        <section class="od-block">
          <h3>Customer details</h3>
          <dl class="od-dl">
            <div><dt>Name</dt><dd>${esc(o.customer)}</dd></div>
            <div><dt>Phone</dt><dd>${showFullPhone(o) ? `<a class="od-call plain" href="tel:${o.phone.replace(/\s/g, "")}">${phoneLabel(o)}</a>` : `${phoneLabel(o)}`}</dd></div>
          </dl>
          <p class="od-hint">${showFullPhone(o) ? "Shown for fulfilment only. Please don't save or share it." : "The full number is shown once you accept the order."}</p>
        </section>
      </div>
      ${buttons ? `<footer class="od-dfoot">${buttons}</footer>` : ""}`;
  }

  // ============================================================
  //  RENDERING
  // ============================================================

  const page = () => $("#od-page");

  function renderDrawer() {
    const drawer = $("#od-drawer");
    if (!drawer) return;
    const o = view.openId ? findOrder(view.openId) : null;
    if (!o) {
      drawer.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      drawer.innerHTML = "";
      return;
    }
    const oldScroll = $("#od-dbody")?.scrollTop || 0;
    drawer.innerHTML = drawerHtml(o);
    if ($("#od-dbody")) $("#od-dbody").scrollTop = oldScroll;
  }

  function renderAll() {
    if (!page()) return;
    $("#o-stats").innerHTML = statsHtml();
    $("#o-attn").innerHTML = attentionHtml();
    $("#o-tabs").innerHTML = tabsHtml();
    $("#o-list").innerHTML = listHtml();
    const statusSelect = document.querySelector('[data-ov="status"]');
    if (statusSelect) statusSelect.value = view.status;
    renderDrawer();
  }

  // Only the parts that depend on search / filters (keeps focus in the search box)
  function renderResults() {
    $("#o-stats").innerHTML = statsHtml();
    $("#o-tabs").innerHTML = tabsHtml();
    $("#o-list").innerHTML = listHtml();
    const statusSelect = document.querySelector('[data-ov="status"]');
    if (statusSelect) statusSelect.value = view.status;
  }

  function setDrawerState(open) {
    const drawer = $("#od-drawer");
    const wide = window.innerWidth >= 1280;
    drawer.classList.toggle("open", open);
    drawer.setAttribute("aria-hidden", String(!open));
    page().classList.toggle("has-drawer", open && wide);
    $("#od-scrim").hidden = !(open && !wide);
    document.body.classList.toggle("od-lock", open && !wide);
  }

  function openOrder(id, scrollToId) {
    view.openId = id;
    renderDrawer();
    setDrawerState(true);
    $("#o-list").innerHTML = listHtml();   // highlights the open card
    if (scrollToId) $("#" + scrollToId)?.scrollIntoView({ block: "start" });
    else if ($("#od-dbody")) $("#od-dbody").scrollTop = 0;
    $("#od-drawer .od-close")?.focus({ preventScroll: true });
  }

  function closeOrder() {
    view.openId = null;
    setDrawerState(false);
    $("#od-drawer").innerHTML = "";
    $("#o-list").innerHTML = listHtml();
  }

  // path is empty, or an order ID (for links like #/orders/DB-1048 from other sections)
  function ordersPage(path) {
    view.openId = null;
    document.body.classList.remove("od-lock");
    if (path && findOrder(path)) setTimeout(() => { if (page()) openOrder(path); }, 0);
    const dateOptions = [["today", "Today"], ["yesterday", "Yesterday"], ["week", "Last 7 Days"], ["custom", "Custom"]]
      .map(([v, l]) => `<option value="${v}" ${view.date === v ? "selected" : ""}>${l}</option>`).join("");
    const statusOptions = [`<option value="all">All statuses</option>`]
      .concat(STATUSES.map((s) => `<option value="${s.key}" ${view.status === s.key ? "selected" : ""}>${s.tab}</option>`)).join("");
    return `
      <div class="od-page" id="od-page">
        <header class="od-head">
          <div>
            <h1>Orders</h1>
            <p>Manage incoming orders, food preparation and pickups.</p>
          </div>
          <button type="button" class="btn btn-soft od-refresh" data-o="refresh">${icon("i-refresh")} Refresh orders</button>
        </header>

        <section class="od-toolbar" aria-label="Search and filters">
          <label class="od-search">${icon("i-search")}
            <input type="search" placeholder="Search by order ID or customer" value="${esc(view.q)}" aria-label="Search orders" data-ov="q">
          </label>
          <select class="od-select" aria-label="Date" data-ov="date">${dateOptions}</select>
          <select class="od-select" aria-label="Order status" data-ov="status">${statusOptions}</select>
        </section>
        <div class="od-custom ${view.date === "custom" ? "" : "od-hide"}" id="od-custom">
          <label>From <input type="date" class="od-select" value="${view.from}" data-ov="from"></label>
          <label>To <input type="date" class="od-select" value="${view.to}" data-ov="to"></label>
        </div>

        <section class="metrics od-stats" id="o-stats" aria-label="Order summary">${statsHtml()}</section>
        <div id="o-attn">${attentionHtml()}</div>
        <div class="od-tabs" id="o-tabs" role="tablist" aria-label="Filter by status">${tabsHtml()}</div>
        <section class="od-list" id="o-list" aria-live="polite">${listHtml()}</section>
        <p class="od-foot"><button type="button" class="link-btn" data-o="reset">Reset demo orders</button></p>

        <div class="od-scrim" id="od-scrim" hidden></div>
        <aside class="od-drawer" id="od-drawer" aria-label="Order details" aria-hidden="true"></aside>
      </div>`;
  }

  // ============================================================
  //  DIALOGS
  // ============================================================

  function makeDialog(html) {
    const dialog = document.createElement("dialog");
    dialog.className = "od-modal";
    dialog.innerHTML = html;
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close("cancel"); });
    document.body.appendChild(dialog);
    return dialog;
  }

  function confirmDialog({ title, text, confirmLabel, cancelLabel = "Not yet" }) {
    return new Promise((resolve) => {
      const dialog = makeDialog(`
        <form method="dialog">
          <h2>${esc(title)}</h2>
          <p>${esc(text)}</p>
          <div class="od-modal-actions">
            <button class="btn btn-soft" value="cancel">${esc(cancelLabel)}</button>
            <button class="btn btn-primary" value="ok">${esc(confirmLabel)}</button>
          </div>
        </form>`);
      dialog.addEventListener("close", () => { resolve(dialog.returnValue === "ok"); dialog.remove(); });
      dialog.showModal();
    });
  }

  // Asks for a reason. Resolves with the reason text, or null if cancelled.
  function declineDialog(o) {
    return new Promise((resolve) => {
      const dialog = makeDialog(`
        <form method="dialog">
          <h2>Decline order #${o.id}?</h2>
          <p>The customer will be told. Please choose a reason.</p>
          <div class="od-reasons">${DECLINE_REASONS.map((r) => `
            <label class="od-reason"><input type="radio" name="reason" value="${r}"><span>${r}</span></label>`).join("")}</div>
          <textarea class="od-input od-hide" id="od-other" rows="2" maxlength="120" placeholder="Tell the customer why" aria-label="Other reason"></textarea>
          <div class="od-modal-actions">
            <button class="btn btn-soft" value="cancel">Keep order</button>
            <button class="btn od-danger" value="ok" disabled>Decline order</button>
          </div>
        </form>`);
      const confirm = dialog.querySelector('button[value="ok"]');
      const other = dialog.querySelector("#od-other");
      let chosen = "";
      const update = () => { confirm.disabled = !chosen || (chosen === "Other" && !other.value.trim()); };
      dialog.addEventListener("change", (e) => {
        if (e.target.name !== "reason") return;
        chosen = e.target.value;
        other.classList.toggle("od-hide", chosen !== "Other");
        if (chosen === "Other") other.focus();
        update();
      });
      other.addEventListener("input", update);
      dialog.addEventListener("close", () => {
        resolve(dialog.returnValue === "ok" ? (chosen === "Other" ? other.value.trim() : chosen) : null);
        dialog.remove();
      });
      dialog.showModal();
    });
  }

  // ============================================================
  //  ORDER WORKFLOW (every change goes through the shared store,
  //  so Deliveries and Earnings see it straight away)
  // ============================================================

  async function runAction(action, o) {
    if (action === "accept") { Store.accept(o.id); return showToast(`Order #${o.id} accepted.`); }
    if (action === "start") { Store.start(o.id); return showToast(`Preparing #${o.id}.`); }
    if (action === "ready") {
      Store.ready(o.id);
      return showToast(o.type === "delivery"
        ? `#${o.id} is ready. It's now in Deliveries, and Dobara is finding a delivery partner.`
        : `#${o.id} is ready. The customer is coming to collect.`);
    }
    if (action === "decline") {
      const reason = await declineDialog(o);
      if (!reason) return;
      Store.decline(o.id, reason);
      return showToast(`Order #${o.id} declined.`);
    }
    if (action === "handover") {
      const p = partnerOf(o);
      const yes = await confirmDialog({
        title: "Confirm handover?",
        text: `Hand order #${o.id} to ${p ? p.name : "the delivery partner"}. Dobara tracks the delivery from here.`,
        confirmLabel: "Yes, handed over",
      });
      if (!yes) return;
      Store.handover(o.id);
      return showToast(`#${o.id} handed to ${p ? p.name : "the partner"}.`);
    }
    if (action === "collect") {
      const cash = !o.payment.paid;
      const yes = await confirmDialog({
        title: "Confirm customer pickup?",
        text: `${o.customer} has collected order #${o.id}.${cash ? ` Remember to take ${rupees(totals(o).total)} (${o.payment.method.toLowerCase()}).` : ""}`,
        confirmLabel: "Yes, collected",
      });
      if (!yes) return;
      Store.collect(o.id);
      return showToast(`Order #${o.id} completed. It's now in Earnings.`);
    }
    if (action === "advance") {
      const result = Store.dobaraUpdate(o.id);
      if (!result) return;
      return showToast(result.hadIssue ? "Demo: Dobara updated the delivery issue." : `Demo: ${STAGE_TEXT[result.stage]}.`);
    }
    if (action === "viewdelivery") return openOrder(o.id, "od-delivery");
    if (action === "details") return openOrder(o.id);
  }

  // Adds the next pretend incoming order
  function refreshOrders() {
    const o = Store.addIncoming();
    Object.assign(view, { date: "today", status: "all", q: "" });
    const search = document.querySelector('[data-ov="q"]');
    if (search) search.value = "";
    const date = document.querySelector('[data-ov="date"]');
    if (date) date.value = "today";
    $("#od-custom").classList.add("od-hide");
    renderAll();
    showToast(`New order #${o.id} from ${o.customer}`);
  }

  // Keeps "5 min ago" style times fresh
  function tick() {
    if (page()) renderAll();
  }

  // Any change in the shared store (here, in Deliveries, or by time) refreshes this page
  document.addEventListener("dobara:change", () => { if (page()) renderAll(); });

  // ============================================================
  //  EVENTS
  // ============================================================

  document.addEventListener("click", async (event) => {
    if (!page()) return;
    if (event.target.id === "od-scrim") return closeOrder();

    const control = event.target.closest("[data-o]");
    if (control) {
      const action = control.dataset.o;
      if (action === "tab" || action === "stat") {
        view.status = control.dataset.status;
        if (action === "stat") { view.date = "today"; const d = document.querySelector('[data-ov="date"]'); if (d) d.value = "today"; $("#od-custom").classList.add("od-hide"); }
        return renderResults();
      }
      if (action === "showall") {
        Object.assign(view, { status: "all", q: "", date: "week" });
        document.querySelector('[data-ov="q"]').value = "";
        document.querySelector('[data-ov="date"]').value = "week";
        $("#od-custom").classList.add("od-hide");
        return renderResults();
      }
      if (action === "close") return closeOrder();
      if (action === "refresh") return refreshOrders();
      if (action === "reset") {
        const yes = await confirmDialog({ title: "Reset demo orders?", text: "All orders go back to the starting sample data.", confirmLabel: "Reset", cancelLabel: "Cancel" });
        if (!yes) return;
        Store.reset();
        Object.assign(view, { status: "all", date: "today", from: "", to: "", q: "", openId: null });
        viewEl.innerHTML = ordersPage();
        return showToast("Demo orders reset.");
      }
      const order = findOrder(control.dataset.id);
      if (order) return runAction(action, order, control);
    }

    const card = event.target.closest("[data-open]");
    if (card) openOrder(card.dataset.open);
  });

  document.addEventListener("keydown", (event) => {
    if (!page()) return;
    if (event.key === "Escape" && view.openId && !document.querySelector("dialog[open]")) return closeOrder();
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".od-card")) {
      event.preventDefault();
      openOrder(event.target.dataset.open);
    }
  });

  // Search box and the dropdowns
  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("[data-ov]");
    if (!el || !page()) return;
    const name = el.dataset.ov;
    view[name === "q" ? "q" : name === "date" ? "date" : name === "status" ? "status" : name] = el.value;
    if (name === "date") $("#od-custom").classList.toggle("od-hide", el.value !== "custom");
    renderResults();
  });

  window.addEventListener("hashchange", () => {
    if (!location.hash.startsWith("#/orders")) document.body.classList.remove("od-lock");
  });

  setInterval(tick, 15000);

  // ---------- register with the router ----------

  PAGE_RENDERERS.orders = ordersPage;
})();
