// ============================================================
//  DOBARA PARTNER PORTAL - deliveries.js
//  The Deliveries section (#/deliveries): summary cards, filters,
//  delivery list, issues panel, the detail drawer with a simulated
//  map, and the handover step.
//
//  There is no separate delivery data. A delivery is the
//  "delivery" part of an order in the shared store (js/store.js),
//  created when the restaurant marks a delivery order ready.
//  Orders and Earnings read the same records.
//  Needs app.js and store.js first.
//
//  The core rule of this page:
//    Restaurants prepare food and hand it over.
//    Dobara handles everything that happens during delivery.
//  So the restaurant can only VIEW delivery progress and CONFIRM
//  HANDOVER. It cannot assign partners, plan routes or fix issues.
// ============================================================
(function () {
  const MIN = 60000;

  const view = { status: "all", date: "today", from: "", to: "", q: "", openId: null, showResolved: false };

  const STAGES = [
    { key: "awaiting", badge: "Awaiting Partner", tab: "Awaiting Partner" },
    { key: "assigned", badge: "Partner Assigned", tab: "Partner Assigned" },
    { key: "arriving", badge: "Partner Arriving", tab: "Partner Arriving" },
    { key: "handover", badge: "Ready for Handover", tab: "Ready for Handover" },
    { key: "pickedup", badge: "Picked Up", tab: "Picked Up" },
    { key: "outfor", badge: "Out for Delivery", tab: "Out for Delivery" },
    { key: "delivered", badge: "Delivered", tab: "Delivered" },
  ];
  const stageIndex = (key) => STAGES.findIndex((s) => s.key === key);
  const badgeText = (key) => STAGES[stageIndex(key)].badge;
  const ISSUE_STATE = { monitoring: "Monitoring", handling: "Dobara Team Handling", resolved: "Resolved" };

  // ---------- reading the shared store ----------

  // The page works with a flat "delivery" view of each delivery order
  function toView(o) {
    const d = o.delivery;
    return {
      id: o.id, customer: o.customer, address: o.address, distanceKm: o.distanceKm || 0, partnerKm: d.partnerKm || 0,
      items: o.items, prepMinutes: o.prepMinutes, stage: d.stage, events: o.events, issue: d.issue,
      partnerId: d.partnerId, partnerEtaAt: d.partnerEtaAt, deliveryEtaAt: d.deliveryEtaAt, lastUpdatedAt: d.lastUpdatedAt,
    };
  }
  const allDeliveries = () => Store.orders.filter(Store.isDeliveryOrder).map(toView);
  const findDelivery = (id) => allDeliveries().find((d) => d.id === id);

  // ---------- small helpers ----------

  const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const minsSince = (ts) => Math.floor((Date.now() - ts) / MIN);
  const minsUntil = (ts) => Math.ceil((ts - Date.now()) / MIN);
  const partnerOf = (d) => Store.partner(d.partnerId);
  const amountOf = (d) => d.items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const itemCount = (d) => d.items.reduce((sum, i) => sum + i.qty, 0);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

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

  const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const AVATAR_TINTS = ["#FBE0B0", "#F6C77A", "#DDE7B9", "#D0C8AB", "#F8A986"];   // palette colours only
  function avatar(p, big = false) {
    return `<span class="dl-avatar ${big ? "big" : ""}" style="background:${AVATAR_TINTS[hash(p.id) % AVATAR_TINTS.length]}" aria-hidden="true">${esc(p.name[0])}</span>`;
  }

  // ---------- issues and attention ----------

  const activeIssue = (d) => Boolean(d.issue && d.issue.state !== "resolved");
  const issueBadge = (d) => (/delay/i.test(d.issue.type) ? "Delayed" : "Issue");

  // How far a delay has gone (minutes past the estimate), or 0
  function lateBy(d) {
    if (d.stage === "arriving" && d.partnerEtaAt) return Math.max(0, -minsUntil(d.partnerEtaAt));
    if (d.stage === "outfor" && d.deliveryEtaAt) return Math.max(0, -minsUntil(d.deliveryEtaAt));
    return 0;
  }

  // Returns { level: "warn" | "info", text }
  function attention(d) {
    if (activeIssue(d)) {
      return { level: "warn", text: `${d.issue.type}. ${d.issue.state === "monitoring" ? "Dobara is monitoring." : "Dobara is handling it."}` };
    }
    switch (d.stage) {
      case "awaiting": {
        const waited = minsSince(d.events.ready);
        return waited >= 10
          ? { level: "warn", text: `No partner yet (${waited} min). Dobara is on it.` }
          : { level: "info", text: "Dobara is finding a delivery partner for this order." };
      }
      case "assigned": return { level: "info", text: `Partner assigned · arrives in about ${Math.max(1, minsUntil(d.partnerEtaAt))} min` };
      case "arriving":
        return lateBy(d) >= 3
          ? { level: "warn", text: "Partner is taking longer than expected." }
          : { level: "info", text: `Arriving in about ${Math.max(1, minsUntil(d.partnerEtaAt))} min` };
      case "handover": return { level: "warn", text: "Partner is here. Please hand over the food." };
      case "pickedup": return { level: "info", text: `Picked up ${agoText(d.events.pickedUp)}` };
      case "outfor":
        return lateBy(d) >= 3
          ? { level: "warn", text: "Delivery is taking longer than expected." }
          : { level: "info", text: `Reaching the customer in about ${Math.max(1, minsUntil(d.deliveryEtaAt))} min` };
      default: return { level: "info", text: `Delivered ${fmtClock(d.events.delivered)}` };
    }
  }

  const needsAttention = (d) => d.stage !== "delivered" && attention(d).level === "warn";
  const isNew = (d) => d.stage === "awaiting" && minsSince(d.events.ready) < 10;

  // ---------- filtering ----------

  const normalise = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

  function matchesSearch(d) {
    const q = view.q.trim();
    if (!q) return true;
    return normalise(d.id).includes(normalise(q)) || d.customer.toLowerCase().includes(q.toLowerCase());
  }

  function matchesDate(d) {
    const placed = d.events.placed;
    const today0 = startOfDay(Date.now());
    if (view.date === "today") return placed >= today0;
    if (view.date === "yesterday") return placed >= today0 - 86400000 && placed < today0;
    if (view.date === "week") return placed >= today0 - 6 * 86400000;
    const from = view.from ? new Date(view.from + "T00:00:00").getTime() : -Infinity;
    const to = view.to ? new Date(view.to + "T23:59:59").getTime() : Infinity;
    return placed >= from && placed <= to;
  }

  const scoped = () => allDeliveries().filter((d) => matchesSearch(d) && matchesDate(d));
  const matchesStatus = (d) => view.status === "all" || (view.status === "issues" ? activeIssue(d) : d.stage === view.status);

  function visibleDeliveries() {
    const rank = { handover: 0, awaiting: 1, arriving: 2, assigned: 3, pickedup: 4, outfor: 5, delivered: 9 };
    return scoped().filter(matchesStatus).sort((a, b) => {
      if (rank[a.stage] !== rank[b.stage]) return rank[a.stage] - rank[b.stage];
      return a.stage === "delivered" ? b.events.placed - a.events.placed : a.events.placed - b.events.placed;
    });
  }

  // ============================================================
  //  PAGE PIECES
  // ============================================================

  function statsHtml() {
    const all = allDeliveries();
    const today0 = startOfDay(Date.now());
    const count = (stage) => all.filter((d) => d.stage === stage).length;
    const doneToday = all.filter((d) => d.stage === "delivered" && d.events.delivered >= today0).length;
    const cards = [
      { status: "awaiting", label: "Awaiting Partner", value: count("awaiting"), icon: "i-clock" },
      { status: "assigned", label: "Partner Assigned", value: count("assigned"), icon: "i-profile" },
      { status: "arriving", label: "Arriving at Restaurant", value: count("arriving"), icon: "i-pin" },
      { status: "outfor", label: "Out for Delivery", value: count("outfor"), icon: "i-truck-solid" },
      { status: "delivered", label: "Delivered Today", value: doneToday, icon: "i-check" },
    ];
    return cards.map((c) => `
      <button type="button" class="card metric dl-stat ${view.status === c.status ? "on" : ""}" data-d="stat" data-status="${c.status}"
              aria-label="${c.label}: ${c.value}. Show these deliveries">
        <span class="metric-icon">${icon(c.icon)}</span>
        <strong class="metric-value">${c.value}</strong>
        <span class="metric-label">${c.label}</span>
      </button>`).join("");
  }

  function tabsHtml() {
    const base = scoped();
    const tabs = [{ key: "all", tab: "All Deliveries" }, ...STAGES, { key: "issues", tab: "Delayed / Issues" }];
    return tabs.map((t) => {
      const count = t.key === "all" ? base.length : t.key === "issues" ? base.filter(activeIssue).length : base.filter((d) => d.stage === t.key).length;
      const pulse = (t.key === "handover" || t.key === "issues") && count > 0 ? " pulse" : "";
      return `<button type="button" role="tab" class="dl-tab ${view.status === t.key ? "on" : ""}${pulse}" aria-selected="${view.status === t.key}"
        data-d="tab" data-status="${t.key}">${t.tab}<span class="dl-count">${count}</span></button>`;
    }).join("");
  }

  function issuesHtml() {
    const withIssue = scoped().filter((d) => d.issue);
    if (!withIssue.length) return "";
    const active = withIssue.filter(activeIssue).sort((a, b) => b.issue.reportedAt - a.issue.reportedAt);
    const resolved = withIssue.filter((d) => !activeIssue(d));
    const showResolved = view.showResolved || !active.length;
    const rows = active.concat(showResolved ? resolved : []);
    const card = (d) => `
      <article class="dl-issue ${d.issue.state}">
        <div class="dl-issue-top">
          <strong>#${d.id}</strong>
          <span class="dl-issue-type">${esc(d.issue.type)}</span>
          <span class="dl-istate s-${d.issue.state}">${ISSUE_STATE[d.issue.state]}</span>
        </div>
        <p class="dl-issue-update">${esc(d.issue.update)}</p>
        <small>Reported ${agoText(d.issue.reportedAt)} · Updated ${agoText(d.issue.updatedAt)}</small>
        <div class="dl-issue-actions">
          <button type="button" class="btn btn-soft" data-d="open" data-id="${d.id}">View details</button>
          ${d.issue.state !== "resolved" ? `<button type="button" class="btn btn-ghost" data-d="contact" data-id="${d.id}">Contact Dobara</button>` : ""}
        </div>
      </article>`;
    return `
      <section class="card dl-issues" aria-labelledby="dl-issues-title">
        <header>
          <h2 id="dl-issues-title">${icon("i-alert")} Delivery updates &amp; issues</h2>
          <p>${active.length
            ? "Dobara is handling these deliveries. No action is required from your restaurant right now."
            : "All delivery issues have been resolved by Dobara."}</p>
        </header>
        <div class="dl-issue-list">${rows.map(card).join("")}</div>
        ${active.length && resolved.length
          ? `<button type="button" class="link-btn" data-d="toggleresolved">${view.showResolved ? "Hide" : "Show"} resolved (${resolved.length})</button>` : ""}
      </section>`;
  }

  // ---------- map (a stylised illustration, NOT live tracking) ----------

  const REST_POINT = [70, 130];
  const MAP_LAYOUTS = [
    { cust: [272, 40], bend: [-10, 46], start: [18, 32], startBend: [34, -10] },
    { cust: [268, 152], bend: [20, -40], start: [24, 176], startBend: [-4, -48] },
    { cust: [236, 24], bend: [-30, 34], start: [150, 176], startBend: [46, 8] },
    { cust: [286, 98], bend: [10, 42], start: [20, 90], startBend: [18, -42] },
    { cust: [210, 168], bend: [-14, -46], start: [128, 14], startBend: [-34, 22] },
  ];

  const bezier = (a, c, b, t) => {
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  };
  const mid = (a, b, bend) => [(a[0] + b[0]) / 2 + bend[0], (a[1] + b[1]) / 2 + bend[1]];

  // How far along the delivery route the partner is (0 to 1)
  function routeProgress(d) {
    if (d.stage === "delivered") return 1;
    if (d.stage === "pickedup") return 0.04;
    if (d.stage === "outfor" && d.events.pickedUp && d.deliveryEtaAt) {
      return clamp((Date.now() - d.events.pickedUp) / (d.deliveryEtaAt - d.events.pickedUp), 0.1, 0.92);
    }
    return 0;
  }

  function mapHtml(d) {
    const L = MAP_LAYOUTS[hash(d.id) % MAP_LAYOUTS.length];
    const R = REST_POINT, C = L.cust;
    const routeCtrl = mid(R, C, L.bend);
    const approachCtrl = mid(L.start, R, L.startBend);
    const p = partnerOf(d);
    const approaching = ["assigned", "arriving", "handover"].includes(d.stage);
    let partnerAt = null;
    if (p) {
      if (approaching) {
        const t = d.stage === "handover" ? 1 : clamp(1 - minsUntil(d.partnerEtaAt) / 14, 0.1, 0.95);
        partnerAt = bezier(L.start, approachCtrl, R, t);
      } else partnerAt = bezier(R, routeCtrl, C, routeProgress(d));
    }
    const delivering = ["pickedup", "outfor", "delivered"].includes(d.stage);
    const marker = (at, emoji, fill, label) => `
      <g transform="translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})">
        <circle r="17" fill="${fill}" opacity=".2"/>
        <circle r="12" fill="${fill}" stroke="#FDF6EB" stroke-width="3"/>
        <text y="4.5" text-anchor="middle" font-size="12" aria-label="${label}">${emoji}</text>
      </g>`;
    return `
      <div class="dl-mapbox">
        <svg class="dl-map" viewBox="0 0 320 190" role="img" aria-label="Simulated map showing the restaurant, customer and delivery partner">
          <rect width="320" height="190" fill="#FBE0B0"/>
          <rect x="196" y="12" width="84" height="40" rx="10" fill="#DDE7B9"/>
          <rect x="108" y="146" width="70" height="34" rx="10" fill="#DDE7B9"/>
          <g stroke="#FDF6EB" stroke-width="11" fill="none" stroke-linecap="round">
            <path d="M-10 60 C70 76 150 36 340 56"/><path d="M118 -10 C128 60 106 120 134 200"/>
            <path d="M-10 142 C100 130 200 160 340 126"/><path d="M236 -10 C226 60 252 120 238 200"/>
          </g>
          ${p && approaching ? `<path d="M${L.start[0]} ${L.start[1]} Q${approachCtrl[0]} ${approachCtrl[1]} ${R[0]} ${R[1]}" stroke="#F6C77A" stroke-width="3.5" stroke-dasharray="2 7" stroke-linecap="round" fill="none"/>` : ""}
          <path d="M${R[0]} ${R[1]} Q${routeCtrl[0]} ${routeCtrl[1]} ${C[0]} ${C[1]}" stroke="${delivering ? "#F56806" : "#F6C77A"}" stroke-width="${delivering ? 4 : 3.5}" ${delivering ? "" : 'stroke-dasharray="2 7"'} stroke-linecap="round" fill="none"/>
          ${marker(R, "🏪", "#F56806", "Restaurant")}
          ${marker(C, "🏠", "#163A23", "Customer")}
          ${partnerAt ? marker(partnerAt, p.vehicleType === "Bicycle" ? "🚲" : "🛵", "#F9B04F", "Delivery partner") : ""}
        </svg>
        <span class="dl-sim">Simulated tracking</span>
      </div>
      <ul class="dl-legend">
        <li><i style="background:#F56806"></i> Restaurant</li>
        <li><i style="background:#163A23"></i> Customer</li>
        ${p ? `<li><i style="background:#F9B04F"></i> Delivery partner</li>` : ""}
        <li><i class="line"></i> Route</li>
      </ul>
      <p class="dl-hint">Locations and movement are illustrative. This prototype has no live GPS.</p>`;
  }

  // ---------- list cards ----------

  function partnerColumn(d) {
    const p = partnerOf(d);
    if (!p) {
      return `<div class="dl-partner none"><span class="dl-avatar ghost" aria-hidden="true">?</span>
        <div><strong>No partner yet</strong><small>Dobara is finding a delivery partner for this order.</small></div></div>`;
    }
    let line = "";
    if (d.stage === "assigned" || d.stage === "arriving") line = `ETA at restaurant: ${minsUntil(d.partnerEtaAt) <= 0 ? "any moment" : `${minsUntil(d.partnerEtaAt)} min`}${d.partnerKm ? ` · ${d.partnerKm} km away` : ""}`;
    else if (d.stage === "handover") line = "Arrived at your restaurant";
    else if (d.stage === "pickedup" || d.stage === "outfor") line = `Delivery in about ${Math.max(1, minsUntil(d.deliveryEtaAt))} min · ${(d.distanceKm * (1 - routeProgress(d))).toFixed(1)} km to go`;
    else line = `Delivered ${fmtClock(d.events.delivered)}${d.events.pickedUp ? ` · ${Math.max(1, Math.round((d.events.delivered - d.events.pickedUp) / MIN))} min trip` : ""}`;
    return `<div class="dl-partner">${avatar(p)}
      <div><strong>${esc(p.name)}</strong><small>★ ${p.rating} · ${esc(p.vehicleType)}</small><small class="dl-eta">${line}</small></div></div>`;
  }

  function cardHtml(d) {
    const note = attention(d);
    const urgent = needsAttention(d);
    const names = d.items.map((i) => `${i.qty} × ${esc(i.name)}`);
    return `
      <article class="card dl-card st-${d.stage} ${urgent ? "urgent" : ""} ${isNew(d) ? "fresh" : ""} ${view.openId === d.id ? "selected" : ""}"
               data-open="${d.id}" tabindex="0" aria-label="Delivery for order ${d.id}, ${badgeText(d.stage)}">
        <div class="dl-main">
          <div class="dl-idrow">
            <strong class="dl-id">#${d.id}</strong>
            <span class="dl-badge b-${d.stage}">${badgeText(d.stage)}</span>
            ${activeIssue(d) ? `<span class="dl-badge b-issue">${issueBadge(d)}</span>` : ""}
            ${isNew(d) ? `<span class="dl-badge b-newtag">New</span>` : ""}
          </div>
          <p class="dl-cust">${esc(d.customer)}</p>
          <p class="dl-time">Placed ${fmtClock(d.events.placed)} · ${agoText(d.events.placed)}</p>
          <p class="dl-items">${plural(itemCount(d), "item", "items")}: ${names.slice(0, 2).join(", ")}${names.length > 2 ? ` +${names.length - 2} more` : ""}</p>
        </div>
        ${partnerColumn(d)}
        <div class="dl-side">
          <strong class="dl-total">${rupees(amountOf(d))}</strong>
          <p class="dl-note ${note.level}">${note.text}</p>
        </div>
        <div class="dl-actions">
          ${d.stage === "handover" ? `<button type="button" class="btn btn-primary" data-d="handover" data-id="${d.id}">Confirm Handover</button>` : ""}
          <button type="button" class="btn btn-soft" data-d="open" data-id="${d.id}">View Details</button>
        </div>
      </article>`;
  }

  function listHtml() {
    const list = visibleDeliveries();
    if (!list.length) {
      return `
        <div class="card dl-empty">
          <span class="placeholder-icon">${icon("i-truck")}</span>
          <h2>No deliveries found.</h2>
          <p>Try changing your search or filters.</p>
          <button type="button" class="btn btn-soft" data-d="showall">Show all deliveries</button>
        </div>`;
    }
    return list.map(cardHtml).join("");
  }

  // ============================================================
  //  DETAIL DRAWER
  // ============================================================

  const TIMELINE = [
    ["placed", "Order Placed"], ["accepted", "Restaurant Accepted"], ["preparing", "Preparing"], ["ready", "Ready for Pickup"],
    ["assigned", "Partner Assigned"], ["arriving", "Partner Arriving"], ["pickedUp", "Picked Up"],
    ["outForDelivery", "Out for Delivery"], ["delivered", "Delivered"],
  ];

  function timelineHtml(d) {
    let currentFound = false;
    const hint = { assigned: "Dobara is finding a partner", pickedUp: d.stage === "handover" ? "Waiting for your handover" : "Upcoming" };
    return `<ol class="dl-tl">${TIMELINE.map(([key, label]) => {
      const at = d.events[key];
      let state = "todo";
      if (at) state = "done";
      else if (!currentFound) { state = "current"; currentFound = true; }
      const sub = at ? fmtStamp(at) : state === "current" ? (hint[key] || "In progress") : "Upcoming";
      return `<li class="${state}"><span class="dl-dot">${state === "done" ? icon("i-check") : ""}</span>
        <div><strong>${label}</strong><small>${sub}</small></div></li>`;
    }).join("")}</ol>`;
  }

  function issueBlock(d) {
    if (!d.issue) return "";
    const i = d.issue;
    return `
      <section class="dl-block issue ${i.state}">
        <h3>${i.state === "resolved" ? "Resolved issue" : "Delivery issue"} <span class="dl-istate s-${i.state}">${ISSUE_STATE[i.state]}</span></h3>
        <dl class="dl-dl">
          <div><dt>Issue</dt><dd>${esc(i.type)}</dd></div>
          <div><dt>Reported</dt><dd>${fmtStamp(i.reportedAt)}</dd></div>
          <div><dt>Last update</dt><dd>${fmtStamp(i.updatedAt)}</dd></div>
          ${i.state !== "resolved" && i.expectedAt ? `<div><dt>Next update</dt><dd>${minsUntil(i.expectedAt) > 0 ? `in about ${minsUntil(i.expectedAt)} min` : "any moment"}</dd></div>` : ""}
        </dl>
        <p class="dl-quote"><b>What happened</b>${esc(i.description)}</p>
        <p class="dl-quote"><b>Latest update from Dobara</b>${esc(i.update)}</p>
        <p class="dl-reassure">${icon("i-check")} ${i.state === "resolved"
          ? "Dobara resolved this issue. Nothing more is needed."
          : "Dobara is handling this delivery issue. No action is required from your restaurant right now."}</p>
        ${i.state !== "resolved" ? `<button type="button" class="btn btn-soft" data-d="contact" data-id="${d.id}">${icon("i-headset")} Contact Dobara</button>` : ""}
      </section>`;
  }

  function partnerBlock(d) {
    const p = partnerOf(d);
    if (!p) {
      return `<section class="dl-block"><h3>Delivery partner</h3>
        <p class="dl-plain">Dobara is finding a delivery partner for this order. You'll see their details here as soon as one is assigned. You don't need to arrange anything.</p></section>`;
    }
    return `
      <section class="dl-block">
        <h3>Delivery partner</h3>
        <div class="dl-pcard">${avatar(p, true)}
          <div><strong>${esc(p.name)}</strong><small>★ ${p.rating} · ${p.trips.toLocaleString("en-IN")} deliveries</small></div>
        </div>
        <dl class="dl-dl">
          <div><dt>Vehicle</dt><dd>${esc(p.vehicleType)} · ${esc(p.vehicleModel)}</dd></div>
          <div><dt>Vehicle number</dt><dd>${esc(p.vehicleNumber)}</dd></div>
          <div><dt>Assigned</dt><dd>${d.events.assigned ? fmtStamp(d.events.assigned) : "—"}</dd></div>
        </dl>
        ${d.stage !== "delivered" ? `<button type="button" class="btn btn-soft dl-callbtn" data-d="call" data-id="${d.id}">${icon("i-phone")} Contact partner</button>` : ""}
      </section>`;
  }

  function deliveryInfoBlock(d) {
    const late = lateBy(d);
    let eta = "—";
    if (["assigned", "arriving"].includes(d.stage) && d.partnerEtaAt) eta = `${fmtClock(d.partnerEtaAt)} at your restaurant`;
    else if (d.stage === "handover") eta = "Partner is at your restaurant";
    else if (["pickedup", "outfor"].includes(d.stage) && d.deliveryEtaAt) eta = `${fmtClock(d.deliveryEtaAt)} at the customer`;
    else if (d.stage === "delivered") eta = `Delivered ${fmtClock(d.events.delivered)}`;
    const distance = ["pickedup", "outfor"].includes(d.stage)
      ? `${(d.distanceKm * (1 - routeProgress(d))).toFixed(1)} km to customer (of ${d.distanceKm} km)`
      : ["assigned", "arriving"].includes(d.stage) && d.partnerKm ? `Partner ${d.partnerKm} km from you · customer ${d.distanceKm} km away` : `${d.distanceKm} km from your restaurant`;
    return `
      <section class="dl-block">
        <h3>Delivery information</h3>
        <dl class="dl-dl">
          <div><dt>Delivery address</dt><dd>${esc(d.address)}</dd></div>
          <div><dt>Estimated arrival</dt><dd>${eta}</dd></div>
          <div><dt>Distance</dt><dd>${distance}</dd></div>
          <div><dt>Status</dt><dd>${badgeText(d.stage)}</dd></div>
          <div><dt>Last updated</dt><dd>${fmtStamp(d.lastUpdatedAt)}</dd></div>
          <div><dt>Delay</dt><dd>${late >= 3 ? `About ${late} min behind` : activeIssue(d) ? "Being handled by Dobara" : "On time"}</dd></div>
        </dl>
      </section>`;
  }

  function drawerHtml(d) {
    const note = attention(d);
    const prep = d.events.ready && d.events.preparing ? `${Math.max(1, Math.round((d.events.ready - d.events.preparing) / MIN))} min` : `${d.prepMinutes} min (estimated)`;
    const duration = d.stage === "delivered" && d.events.pickedUp ? Math.max(1, Math.round((d.events.delivered - d.events.pickedUp) / MIN)) : null;
    const canSimulate = d.stage !== "delivered" && d.stage !== "handover";
    return `
      <header class="dl-dhead">
        <button type="button" class="icon-btn dl-close" data-d="close" aria-label="Close delivery details">
          <span class="dl-ic-back">${icon("i-back")}</span><span class="dl-ic-x">${icon("i-close")}</span>
        </button>
        <div><h2>Order #${d.id}</h2><small>${esc(d.customer)} · ${fmtStamp(d.events.placed)}</small></div>
        <span class="dl-badge b-${d.stage}">${badgeText(d.stage)}</span>
      </header>
      <div class="dl-dbody" id="dl-dbody">
        ${d.stage !== "delivered" || activeIssue(d) ? `<p class="dl-note big ${note.level}">${note.text}</p>` : ""}

        <section class="dl-block">
          <h3>Tracking</h3>
          ${mapHtml(d)}
        </section>

        ${issueBlock(d)}

        <section class="dl-block">
          <h3>Order details</h3>
          <ul class="dl-its">${d.items.map((i) => `<li><span>${i.qty} × ${esc(i.name)}</span><b>${rupees(i.price * i.qty)}</b></li>`).join("")}</ul>
          <dl class="dl-dl">
            <div><dt>Order value</dt><dd class="strong">${rupees(amountOf(d))}</dd></div>
            <div><dt>Customer</dt><dd>${esc(d.customer)}</dd></div>
            <div><dt>Order type</dt><dd>Delivery by Dobara</dd></div>
            <div><dt>Order placed</dt><dd>${fmtStamp(d.events.placed)}</dd></div>
            <div><dt>Preparation time</dt><dd>${prep}</dd></div>
            <div><dt>Pickup time</dt><dd>${d.events.pickedUp ? fmtStamp(d.events.pickedUp) : "Not picked up yet"}</dd></div>
            ${duration ? `<div><dt>Delivery duration</dt><dd>${duration} min</dd></div>` : ""}
          </dl>
          <a class="dl-link" href="#/orders/${d.id}">${icon("i-orders")} View order in Orders</a>
          ${d.stage === "delivered" ? `<a class="dl-link" href="#/earnings/${d.id}">${icon("i-rupee")} View in Earnings</a>` : ""}
        </section>

        ${partnerBlock(d)}
        ${deliveryInfoBlock(d)}

        <section class="dl-block">
          <h3>Delivery timeline</h3>
          ${timelineHtml(d)}
        </section>

        <p class="dl-hint centered">Dobara manages delivery partners, routes, tracking and customer updates. You only prepare the food and hand it over.</p>
        ${canSimulate ? `<button type="button" class="dl-demo" data-d="simulate" data-id="${d.id}">Demo: simulate the next Dobara update</button>` : ""}
      </div>
      ${d.stage === "handover" ? `<footer class="dl-dfoot"><button type="button" class="btn btn-primary" data-d="handover" data-id="${d.id}">Confirm Handover</button></footer>` : ""}`;
  }

  // ============================================================
  //  RENDERING
  // ============================================================

  const page = () => $("#dl-page");

  function renderDrawer() {
    const drawer = $("#dl-drawer");
    if (!drawer) return;
    const d = view.openId ? findDelivery(view.openId) : null;
    if (!d) {
      drawer.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      drawer.innerHTML = "";
      return;
    }
    const oldScroll = $("#dl-dbody")?.scrollTop || 0;
    drawer.innerHTML = drawerHtml(d);
    if ($("#dl-dbody")) $("#dl-dbody").scrollTop = oldScroll;
  }

  function renderResults() {
    $("#d-stats").innerHTML = statsHtml();
    $("#d-issues").innerHTML = issuesHtml();
    $("#d-tabs").innerHTML = tabsHtml();
    $("#d-list").innerHTML = listHtml();
  }

  function renderAll() {
    if (!page()) return;
    renderResults();
    renderDrawer();
  }

  function setDrawerState(open) {
    const wide = window.innerWidth >= 1280;
    $("#dl-drawer").classList.toggle("open", open);
    $("#dl-drawer").setAttribute("aria-hidden", String(!open));
    page().classList.toggle("has-drawer", open && wide);
    $("#dl-scrim").hidden = !(open && !wide);
    document.body.classList.toggle("dl-lock", open && !wide);
  }

  function openDelivery(id) {
    view.openId = id;
    renderDrawer();
    setDrawerState(true);
    $("#d-list").innerHTML = listHtml();
    if ($("#dl-dbody")) $("#dl-dbody").scrollTop = 0;
    $("#dl-drawer .dl-close")?.focus({ preventScroll: true });
  }

  function closeDelivery() {
    view.openId = null;
    setDrawerState(false);
    $("#dl-drawer").innerHTML = "";
    $("#d-list").innerHTML = listHtml();
  }

  // path is empty, or an order ID (for links like #/deliveries/DB-1048 from other sections)
  function deliveriesPage(path) {
    view.openId = null;
    document.body.classList.remove("dl-lock");
    if (path && findDelivery(path)) setTimeout(() => { if (page()) openDelivery(path); }, 0);
    const dateOptions = [["today", "Today"], ["yesterday", "Yesterday"], ["week", "Last 7 Days"], ["custom", "Custom"]]
      .map(([v, l]) => `<option value="${v}" ${view.date === v ? "selected" : ""}>${l}</option>`).join("");
    return `
      <div class="dl-page" id="dl-page">
        <header class="dl-head">
          <div>
            <h1>Deliveries</h1>
            <p>Track pickups, delivery partners and completed deliveries.</p>
          </div>
          <button type="button" class="btn btn-soft dl-refresh" data-d="refresh">${icon("i-refresh")} Refresh deliveries</button>
        </header>

        <section class="dl-toolbar" aria-label="Search and filters">
          <label class="dl-search">${icon("i-search")}
            <input type="search" placeholder="Search by order ID or customer" value="${esc(view.q)}" aria-label="Search deliveries" data-dv="q">
          </label>
          <select class="dl-select" aria-label="Date" data-dv="date">${dateOptions}</select>
        </section>
        <div class="dl-custom ${view.date === "custom" ? "" : "dl-hide"}" id="dl-custom">
          <label>From <input type="date" class="dl-select" value="${view.from}" data-dv="from"></label>
          <label>To <input type="date" class="dl-select" value="${view.to}" data-dv="to"></label>
        </div>

        <section class="metrics dl-stats" id="d-stats" aria-label="Delivery summary">${statsHtml()}</section>
        <div id="d-issues">${issuesHtml()}</div>
        <div class="dl-tabs" id="d-tabs" role="tablist" aria-label="Filter by delivery status">${tabsHtml()}</div>
        <section class="dl-list" id="d-list" aria-live="polite">${listHtml()}</section>
        <p class="dl-foot"><button type="button" class="link-btn" data-d="reset">Reset demo data</button></p>

        <div class="dl-scrim" id="dl-scrim" hidden></div>
        <aside class="dl-drawer" id="dl-drawer" aria-label="Delivery details" aria-hidden="true"></aside>
      </div>`;
  }

  // ============================================================
  //  DIALOGS
  // ============================================================

  function makeDialog(html) {
    const dialog = document.createElement("dialog");
    dialog.className = "dl-modal";
    dialog.innerHTML = html;
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close("cancel"); });
    document.body.appendChild(dialog);
    return dialog;
  }

  function confirmDialog({ title, text, confirmLabel, cancelLabel }) {
    return new Promise((resolve) => {
      const dialog = makeDialog(`
        <form method="dialog">
          <h2>${esc(title)}</h2>
          <p>${esc(text)}</p>
          <div class="dl-modal-actions">
            <button class="btn btn-soft" value="cancel">${esc(cancelLabel)}</button>
            <button class="btn btn-primary" value="ok">${esc(confirmLabel)}</button>
          </div>
        </form>`);
      dialog.addEventListener("close", () => { resolve(dialog.returnValue === "ok"); dialog.remove(); });
      dialog.showModal();
    });
  }

  // A pretend support panel. It does not open a real chat.
  function contactDialog(d) {
    return new Promise((resolve) => {
      const dialog = makeDialog(`
        <form method="dialog">
          <h2>Contact Dobara Support</h2>
          <p>${d ? `About order #${d.id} (${esc(d.issue ? d.issue.type : badgeText(d.stage))}).` : "Ask the Dobara delivery team a question."} Your restaurant doesn't need to fix anything. This is just to ask or share information.</p>
          <textarea class="dl-input" id="dl-msg" rows="3" maxlength="300" placeholder="Write your message to the Dobara team" aria-label="Message to Dobara"></textarea>
          <div class="dl-modal-actions">
            <button class="btn btn-soft" value="cancel">Close</button>
            <button class="btn btn-primary" value="ok" disabled>Send message</button>
          </div>
        </form>`);
      const send = dialog.querySelector('button[value="ok"]');
      const box = dialog.querySelector("#dl-msg");
      box.addEventListener("input", () => { send.disabled = !box.value.trim(); });
      dialog.addEventListener("close", () => { resolve(dialog.returnValue === "ok"); dialog.remove(); });
      dialog.showModal();
      box.focus();
    });
  }

  // ============================================================
  //  DELIVERY PROGRESS (Dobara moves it, except the handover)
  //  Every real change happens in the shared store (store.js),
  //  so Orders and Earnings see it too.
  // ============================================================

  // Pretends Dobara sent some updates
  function refreshDeliveries() {
    const changes = Store.dobaraRefresh();
    Object.assign(view, { date: "today", q: "" });
    const search = document.querySelector('[data-dv="q"]');
    if (search) search.value = "";
    const date = document.querySelector('[data-dv="date"]');
    if (date) date.value = "today";
    $("#dl-custom").classList.add("dl-hide");
    renderAll();
    showToast(changes ? `${plural(changes, "update", "updates")} from Dobara.` : "No new updates from Dobara right now.");
  }

  async function handleAction(action, d) {
    if (action === "open") return openDelivery(d.id);
    if (action === "call") return showToast(`Calling ${partnerOf(d).name}… (demo: calls are simulated)`);
    if (action === "contact") {
      const sent = await contactDialog(d);
      if (sent) showToast("Message sent to Dobara. The team will reply soon (demo).");
      return;
    }
    if (action === "handover") {
      const yes = await confirmDialog({
        title: "Confirm handover",
        text: "Have you handed over the order to the delivery partner?",
        confirmLabel: "Confirm Pickup", cancelLabel: "Go Back",
      });
      if (!yes) return;
      Store.handover(d.id);             // delivery: handover -> picked up, order: ready -> picked up
      return showToast(`Order #${d.id} handed over. Dobara tracks the delivery from here.`);
    }
    if (action === "simulate") {
      const result = Store.dobaraUpdate(d.id);
      if (!result) return;
      return showToast(result.hadIssue ? "Demo: Dobara updated the issue." : `Demo: ${badgeText(result.stage)}.`);
    }
  }

  // Keeps "5 min ago" style times fresh
  function tick() {
    if (page()) renderAll();
  }

  // Any change in the shared store (here, in Orders, or by time) refreshes this page
  document.addEventListener("dobara:change", () => { if (page()) renderAll(); });

  // ============================================================
  //  EVENTS
  // ============================================================

  document.addEventListener("click", async (event) => {
    if (!page()) return;
    if (event.target.id === "dl-scrim") return closeDelivery();

    const control = event.target.closest("[data-d]");
    if (control) {
      const action = control.dataset.d;
      if (action === "tab" || action === "stat") {
        view.status = control.dataset.status;
        if (action === "stat") {
          view.date = "today";
          const date = document.querySelector('[data-dv="date"]');
          if (date) date.value = "today";
          $("#dl-custom").classList.add("dl-hide");
        }
        return renderResults();
      }
      if (action === "showall") {
        Object.assign(view, { status: "all", q: "", date: "week" });
        document.querySelector('[data-dv="q"]').value = "";
        document.querySelector('[data-dv="date"]').value = "week";
        $("#dl-custom").classList.add("dl-hide");
        return renderResults();
      }
      if (action === "close") return closeDelivery();
      if (action === "refresh") return refreshDeliveries();
      if (action === "toggleresolved") { view.showResolved = !view.showResolved; return renderResults(); }
      if (action === "reset") {
        const yes = await confirmDialog({ title: "Reset demo data?", text: "Orders, deliveries and earnings all go back to the starting sample data.", confirmLabel: "Reset", cancelLabel: "Cancel" });
        if (!yes) return;
        Store.reset();
        Object.assign(view, { status: "all", date: "today", from: "", to: "", q: "", openId: null, showResolved: false });
        viewEl.innerHTML = deliveriesPage();
        return showToast("Demo data reset.");
      }
      const delivery = findDelivery(control.dataset.id);
      if (delivery) return handleAction(action, delivery);
    }

    const card = event.target.closest("[data-open]");
    if (card) openDelivery(card.dataset.open);
  });

  document.addEventListener("keydown", (event) => {
    if (!page()) return;
    if (event.key === "Escape" && view.openId && !document.querySelector("dialog[open]")) return closeDelivery();
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".dl-card")) {
      event.preventDefault();
      openDelivery(event.target.dataset.open);
    }
  });

  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("[data-dv]");
    if (!el || !page()) return;
    view[el.dataset.dv] = el.value;
    if (el.dataset.dv === "date") $("#dl-custom").classList.toggle("dl-hide", el.value !== "custom");
    renderResults();
  });

  window.addEventListener("hashchange", () => {
    if (!location.hash.startsWith("#/deliveries")) document.body.classList.remove("dl-lock");
  });

  setInterval(tick, 15000);

  // ---------- register with the router ----------

  PAGE_RENDERERS.deliveries = deliveriesPage;
})();
