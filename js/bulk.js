// ============================================================
//  DOBARA PARTNER PORTAL - NGO BULK ORDERS (restaurant side) - bulk.js
//  The restaurant sees bulk requests from NGOs, answers them, prepares
//  the food, hands it over with a pickup code and gets a receipt.
//  Needs app.js, bulk-store.js and bulk-shared.js first.
//  The NGO side of the same journey is ngo.html (js/ngo.js).
// ============================================================

(() => {
  const B = BulkStore;
  const U = BulkUI;
  const { esc, icon, rupees, num } = U;

  const TABS = [
    ["all", "All"], ["requested", "New requests"], ["offer_sent", "Waiting for NGO"], ["prep", "To prepare"],
    ["ready", "Ready"], ["collected", "Collected"], ["completed", "Completed"], ["closed", "Closed"]
  ];
  const DECLINE_REASONS = [
    "We do not have enough food for this", "We cannot prepare this quantity in time",
    "The pickup time does not work for us", "This is outside what we can supply right now", "Something else"
  ];
  const view = { tab: "all", q: "", panel: null, showReceipt: false };

  const $ = (selector) => document.querySelector(selector);
  const onBulk = () => currentPath().split("/")[0] === "bulk";

  function inTab(o, tab) {
    if (tab === "all") return true;
    if (tab === "prep") return o.status === "confirmed" || o.status === "preparing";
    if (tab === "closed") return o.status === "declined" || o.status === "cancelled";
    return o.status === tab;
  }

  // ---------- the list page ----------

  function statCard(key, label, value, hint, tab) {
    return `<button type="button" class="card bk-stat ${view.tab === tab ? "on" : ""}" data-tab="${tab}">
      <span class="bk-stat-value">${value}</span><span class="bk-stat-label">${label}</span><small>${hint}</small></button>`;
  }

  function itemsPreview(o) {
    const shown = o.lines.slice(0, 2).map((l) => `<li>${num(B.lineQty(l))} × ${esc(l.name)}</li>`).join("");
    const more = o.lines.length > 2 ? `<li class="more">+ ${o.lines.length - 2} more</li>` : "";
    return `<ul class="bk-preview">${shown}${more}</ul>`;
  }

  function quickAction(o) {
    if (o.status === "requested") return `<a class="btn btn-primary" href="#/bulk/${o.id}">Review request</a>`;
    if (o.status === "confirmed") return `<button class="btn btn-primary" type="button" data-act="prep" data-id="${o.id}">Start preparing</button>`;
    if (o.status === "preparing") return `<button class="btn btn-primary" type="button" data-act="ready" data-id="${o.id}">Mark ready</button>`;
    if (o.status === "ready") return `<a class="btn btn-primary" href="#/bulk/${o.id}">Hand over food</a>`;
    return `<a class="btn btn-soft" href="#/bulk/${o.id}">View details</a>`;
  }

  function orderCard(o) {
    const meals = B.mealsOf(o);
    const urgent = o.status === "requested";
    return `<article class="card bk-card ${urgent ? "urgent" : ""}" data-open="${o.id}" tabindex="0" aria-label="Bulk order ${o.id} from ${esc(o.ngo.name)}">
      <div class="bk-card-main">
        <div class="bk-idrow"><strong>${esc(o.ngo.name)}</strong>${U.badge(o.status)}</div>
        <p class="bk-meta">${o.id} · ${U.ago(o.createdAt)} · ${esc(o.purpose)}</p>
        <p class="bk-meta">${icon("i-clock")} Pickup ${U.pickupText(o)}</p>
      </div>
      <div class="bk-card-items">${itemsPreview(o)}</div>
      <div class="bk-card-side">
        <strong class="bk-meals">${num(meals)} meals</strong>
        <small>${num(B.confirmedUnits(o))} items · ${o.pricing === "donation" ? "Free donation" : rupees(B.totalOf(o))}</small>
        <p class="bk-next">${B.STATUS[o.status].rest}</p>
      </div>
      <div class="bk-card-actions">${quickAction(o)}</div>
    </article>`;
  }

  function listHtml() {
    const q = view.q.trim().toLowerCase();
    const list = B.all().filter((o) => inTab(o, view.tab)
      && (!q || o.ngo.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q) || o.purpose.toLowerCase().includes(q)));
    if (!list.length) {
      return `<div class="card bk-empty"><h2>No bulk orders here</h2>
        <p>${B.all().length ? "Try another tab or clear the search." : "When an NGO sends a request, it will show up here."}</p></div>`;
    }
    return list.map(orderCard).join("");
  }

  function tabsHtml() {
    const c = B.counts();
    const count = (tab) => B.all().filter((o) => inTab(o, tab)).length;
    return TABS.map(([key, label]) => `<button type="button" class="bk-tab ${view.tab === key ? "on" : ""} ${key === "requested" && c.requested ? "pulse" : ""}" data-tab="${key}">
      ${label} <span class="bk-count">${count(key)}</span></button>`).join("");
  }

  function listPage() {
    const c = B.counts();
    const imp = B.impact();
    const prep = (c.confirmed || 0) + (c.preparing || 0);
    const newCount = c.requested || 0;
    return `<div class="bk-page" id="bk-page">
      <header class="bk-head">
        <div><h1>NGO Bulk Orders</h1>
          <p>Share surplus food with registered NGOs. They ask, you decide, and they collect with a pickup code.</p></div>
      </header>
      ${newCount ? `<section class="bk-attn" aria-label="Needs attention">${icon("i-alert", "bk-attn-ico")}
        <span><strong>${newCount} new ${newCount === 1 ? "request" : "requests"}</strong> from NGOs waiting for your answer.</span>
        <button class="btn btn-soft" type="button" data-tab="requested">Show them</button></section>` : ""}
      <section class="bk-stats" aria-label="Summary">
        ${statCard("new", "New requests", newCount, "Waiting for you", "requested")}
        ${statCard("prep", "To prepare", prep, "Confirmed, not ready yet", "prep")}
        ${statCard("ready", "Ready for pickup", c.ready || 0, "Waiting for the NGO", "ready")}
        ${statCard("meals", "Meals shared", num(imp.meals), `${imp.orders} completed ${imp.orders === 1 ? "order" : "orders"}`, "completed")}
      </section>
      <section class="bk-toolbar"><label class="bk-search">${icon("i-search")}
        <input type="search" id="bk-q" placeholder="Search NGO, order number or purpose" value="${esc(view.q)}" aria-label="Search bulk orders"></label></section>
      <nav class="bk-tabs" id="bk-tabs" aria-label="Filter by status">${tabsHtml()}</nav>
      <section class="bk-list" id="bk-list" aria-live="polite">${listHtml()}</section>
    </div>`;
  }

  // ---------- the detail page ----------

  function ngoBlock(o) {
    const n = o.ngo;
    return `<section class="bk-block"><h3>NGO</h3>
      <div class="bk-ngo"><span class="bk-avatar">${esc(U.initials(n.name))}</span>
        <div><strong>${esc(n.name)}</strong><small>Reg. no. ${esc(n.regNo)}</small></div></div>
      <dl class="bk-facts">
        <div><dt>Contact</dt><dd>${esc(n.person)}</dd></div>
        <div><dt>Phone</dt><dd><a href="tel:${esc(n.phone)}">${esc(n.phone)}</a></dd></div>
        <div><dt>Email</dt><dd>${esc(n.email)}</dd></div>
        <div><dt>Address</dt><dd>${esc(n.address)}</dd></div>
      </dl></section>
    <section class="bk-block"><h3>Request</h3>
      <dl class="bk-facts">
        <div><dt>Purpose</dt><dd>${esc(o.purpose)}</dd></div>
        <div><dt>People to feed</dt><dd>${num(o.beneficiaries)}</dd></div>
        <div><dt>Pickup</dt><dd>${U.pickupText(o)}</dd></div>
        <div><dt>Vehicle</dt><dd>${esc(o.vehicle)}</dd></div>
        <div><dt>They would like</dt><dd>${o.payPref === "donation" ? "A free donation" : "To pay a discounted NGO rate"}</dd></div>
      </dl>
      ${o.notes ? `<p class="bk-quote"><b>Note from the NGO</b>${esc(o.notes)}</p>` : ""}</section>`;
  }

  // The form where the restaurant answers a new request
  function respondForm(o) {
    const lines = o.lines.map((l) => {
      const have = ListingsStock.available(l.listingId);
      return `<li>${U.thumb(l)}
        <div class="bk-line-main"><strong>${esc(l.name)}</strong>
          <small>Asked for ${num(l.qtyRequested)} ${B.unitName(l.unit, l.qtyRequested)} · ${have} in stock now</small></div>
        <label class="bk-qty"><span class="sr">Quantity for ${esc(l.name)}</span>
          <input type="number" name="qty-${esc(l.listingId)}" min="0" max="999" value="${l.qtyRequested}" inputmode="numeric" data-listing="${esc(l.listingId)}"></label></li>`;
    }).join("");
    return `<form class="bk-block bk-respond" data-form="respond" data-id="${o.id}" novalidate>
      <h3>Your answer</h3>
      <p class="bk-hint">Change a quantity if you can only give part of it. Set it to 0 to leave an item out.</p>
      <ul class="bk-lines edit">${lines}</ul>
      <fieldset class="bk-radios"><legend>Price</legend>
        <label class="bk-radio"><input type="radio" name="pricing" value="donation" ${o.payPref === "donation" ? "checked" : ""}> <span><strong>Free donation</strong><small>The NGO pays nothing</small></span></label>
        <label class="bk-radio"><input type="radio" name="pricing" value="ngo-rate" ${o.payPref === "pay" ? "checked" : ""}> <span><strong>NGO rate</strong><small>${Math.round(B.NGO_RATE * 100)}% of the listed price</small></span></label>
      </fieldset>
      <div class="bk-row3">
        <label class="bk-field"><span>Pickup day</span><input type="date" name="date" value="${esc(o.pickup.date)}" min="${B.isoDate(0)}"></label>
        <label class="bk-field"><span>From</span><input type="time" name="start" value="${esc(o.pickup.start)}"></label>
        <label class="bk-field"><span>To</span><input type="time" name="end" value="${esc(o.pickup.end)}"></label>
      </div>
      <label class="bk-field"><span>Message to the NGO (optional)</span>
        <textarea name="note" rows="2" maxlength="300" placeholder="For example: please bring your own containers"></textarea></label>
      <div class="bk-live" id="bk-live" aria-live="polite"></div>
      <p class="bk-error" id="bk-error" role="alert" hidden></p>
      <div class="bk-actions">
        <button class="btn btn-primary" type="submit" id="bk-submit">Confirm order</button>
        <button class="btn btn-soft bk-danger" type="button" data-act="panel" data-panel="decline">Decline</button>
      </div></form>`;
  }

  // Decline or cancel: a reason is required
  function reasonPanel(o, kind) {
    const title = kind === "decline" ? "Decline this request" : "Cancel this order";
    const sub = kind === "decline" ? "The NGO will see your reason." : "The NGO will be told right away.";
    const reasons = (kind === "decline" ? DECLINE_REASONS : ["We cannot prepare this any more", "The NGO asked us to cancel", "Something else"]).map((r, i) =>
      `<label class="bk-radio"><input type="radio" name="reason" value="${esc(r)}" ${i === 0 ? "checked" : ""}> <span><strong>${esc(r)}</strong></span></label>`).join("");
    return `<form class="bk-block bk-reason" data-form="${kind}" data-id="${o.id}" novalidate>
      <h3>${title}</h3><p class="bk-hint">${sub}</p>
      <fieldset class="bk-radios"><legend class="sr">Reason</legend>${reasons}</fieldset>
      <label class="bk-field"><span>More detail (optional)</span><textarea name="more" rows="2" maxlength="200"></textarea></label>
      <p class="bk-error" id="bk-error" role="alert" hidden></p>
      <div class="bk-actions"><button class="btn btn-primary" type="submit">${kind === "decline" ? "Decline request" : "Cancel order"}</button>
        <button class="btn btn-soft" type="button" data-act="panel" data-panel="">Go back</button></div></form>`;
  }

  function handoverForm(o) {
    return `<form class="bk-block bk-handover" data-form="handover" data-id="${o.id}" novalidate>
      <h3>Hand over the food</h3>
      <p class="bk-hint">When the NGO arrives, ask for the 4-digit pickup code from their order. This makes sure the right person takes the food.</p>
      <div class="bk-row3">
        <label class="bk-field"><span>Pickup code</span><input type="text" name="code" inputmode="numeric" maxlength="4" pattern="[0-9]*" autocomplete="off" placeholder="4 digits" class="bk-code"></label>
        <label class="bk-field"><span>Collected by</span><input type="text" name="by" value="${esc(o.ngo.person)}" maxlength="60"></label>
        <label class="bk-field"><span>Weight in kg (optional)</span><input type="number" name="kg" min="0" step="0.1" inputmode="decimal" placeholder="e.g. 12.5"></label>
      </div>
      <p class="bk-demo">Demo only: the code in this order is <strong>${esc(o.code)}</strong>.</p>
      <p class="bk-error" id="bk-error" role="alert" hidden></p>
      <div class="bk-actions"><button class="btn btn-primary" type="submit">Hand over food</button></div></form>`;
  }

  // The big "what happens next" box at the top of the detail page
  function nextBox(o) {
    const info = {
      requested: "A new request. Check the quantities and answer the NGO.",
      offer_sent: "You changed the order. The NGO needs to accept before you start.",
      confirmed: "The order is confirmed. Start preparing when you are ready.",
      preparing: "Pack the food, then mark it ready. The NGO will get a pickup code.",
      ready: "The food is packed. Wait for the NGO and check their code at handover.",
      collected: "The food has been handed over. The NGO will confirm what they received.",
      completed: "All done. This food reached people who needed it.",
      declined: `You declined this request. Reason: ${esc(o.reason)}`,
      cancelled: esc(o.reason || "This order was cancelled.")
    }[o.status];
    return `<div class="bk-next-box t-${B.STATUS[o.status].tone}">${U.badge(o.status)}<p>${info}</p></div>`;
  }

  function actionsBlock(o) {
    if (view.panel === "decline" && o.status === "requested") return reasonPanel(o, "decline");
    if (view.panel === "cancel" && ["offer_sent", "confirmed", "preparing"].includes(o.status)) return reasonPanel(o, "cancel");
    if (o.status === "requested") return respondForm(o);
    const cancel = `<button class="btn btn-soft bk-danger" type="button" data-act="panel" data-panel="cancel">Cancel order</button>`;
    if (o.status === "offer_sent") return `<section class="bk-block"><h3>Waiting for the NGO</h3><p class="bk-hint">You will see this change as soon as they answer.</p><div class="bk-actions">${cancel}</div></section>`;
    if (o.status === "confirmed") return `<section class="bk-block"><h3>Next step</h3><div class="bk-actions"><button class="btn btn-primary" type="button" data-act="prep" data-id="${o.id}">Start preparing</button>${cancel}</div></section>`;
    if (o.status === "preparing") return `<section class="bk-block"><h3>Next step</h3><p class="bk-hint">Pack everything in the list, label it, and keep it ready at the counter.</p><div class="bk-actions"><button class="btn btn-primary" type="button" data-act="ready" data-id="${o.id}">Mark ready for pickup</button>${cancel}</div></section>`;
    if (o.status === "ready") return handoverForm(o);
    if (o.status === "collected") return `<section class="bk-block"><h3>Handed over</h3><p class="bk-hint">Collected by ${esc(o.collected.by)}${o.collected.weightKg ? `, ${o.collected.weightKg} kg` : ""}. We are waiting for the NGO to confirm.</p></section>`;
    if (o.status === "completed") return completedBlock(o);
    return "";
  }

  function stars(n) { return "★".repeat(n) + "☆".repeat(5 - n); }

  function completedBlock(o) {
    const c = o.completed;
    return `<section class="bk-block bk-thanks"><h3>From the NGO</h3>
      <p class="bk-stars" aria-label="${c.rating} out of 5">${c.rating ? stars(c.rating) : "No rating"}</p>
      <p>${c.note ? `“${esc(c.note)}”` : "No message."}</p>
      <p class="bk-hint">${num(c.served)} people were fed.</p>
      <div class="bk-actions"><button class="btn btn-primary" type="button" data-act="receipt">${view.showReceipt ? "Hide receipt" : "View donation receipt"}</button></div></section>
      ${view.showReceipt ? `<section class="bk-block">${U.receipt(o)}<div class="bk-actions no-print"><button class="btn btn-soft" type="button" data-act="print">Print receipt</button></div></section>` : ""}`;
  }

  function detailPage(id) {
    const o = B.get(id);
    if (!o) {
      return `<section class="card bk-empty"><h2>We could not find that order</h2><p>It may have been removed.</p>
        <a class="btn btn-primary" href="#/bulk">Back to bulk orders</a></section>`;
    }
    return `<div class="bk-page" id="bk-page">
      <a class="bk-back" href="#/bulk">${icon("i-back")} All bulk orders</a>
      <header class="bk-head"><div><h1>${esc(o.ngo.name)}</h1>
        <p>${o.id} · requested ${U.ago(o.createdAt)}</p></div>${U.badge(o.status)}</header>
      ${nextBox(o)}
      <div class="bk-cols">
        <div class="bk-col">
          ${actionsBlock(o)}
          <section class="bk-block"><h3>Food</h3>${U.linesHtml(o)}${U.totalsHtml(o)}</section>
          <section class="bk-block"><h3>Messages</h3>${U.thread(o, "restaurant")}${U.composer(o)}</section>
        </div>
        <div class="bk-col">
          <section class="bk-block"><h3>Progress</h3>${U.tracker(o)}</section>
          ${ngoBlock(o)}
        </div>
      </div></div>`;
  }

  // ---------- page router ----------

  function bulkPage(path) {
    const parts = path.split("/");
    return parts[0] === "view" || /^BK-/.test(parts[0]) ? detailPage(parts[0] === "view" ? parts[1] : parts[0]) : listPage();
  }
  const subPath = () => currentPath().split("/").slice(1).join("/");
  const rerender = () => { viewEl.innerHTML = bulkPage(subPath()); updateLive(); };

  // ---------- live summary inside the answer form ----------

  function readReply(form) {
    const o = B.get(form.dataset.id);
    const qty = {};
    o.lines.forEach((l) => { qty[l.listingId] = form.elements[`qty-${l.listingId}`].value === "" ? 0 : Number(form.elements[`qty-${l.listingId}`].value); });
    return {
      qty, pricing: form.elements.pricing.value,
      pickup: { date: form.elements.date.value || o.pickup.date, start: form.elements.start.value || o.pickup.start, end: form.elements.end.value || o.pickup.end },
      note: form.elements.note.value.trim()
    };
  }

  function updateLive() {
    const form = $(".bk-respond");
    const box = $("#bk-live");
    if (!form || !box) return;
    const o = B.get(form.dataset.id);
    const r = readReply(form);
    let units = 0, meals = 0, listed = 0;
    let changed = o.payPref === "donation" && r.pricing === "ngo-rate";
    const warnings = [];
    o.lines.forEach((l) => {
      const q = Math.max(0, Math.floor(r.qty[l.listingId]) || 0);
      units += q; meals += q * l.mealsPerUnit; listed += q * l.unitPrice;
      if (q !== l.qtyRequested) changed = true;
      const have = ListingsStock.available(l.listingId);
      if (q > have) warnings.push(`${l.name}: you have ${have} in stock, so you will need to prepare ${q - have} more.`);
    });
    if (JSON.stringify(r.pickup) !== JSON.stringify(o.pickup)) changed = true;
    const pay = r.pricing === "donation" ? 0 : Math.round(listed * B.NGO_RATE);
    box.innerHTML = `<div class="bk-live-row"><span><b>${num(units)}</b> items</span><span>feeds about <b>${num(meals)}</b> people</span><span>NGO pays <b>${rupees(pay)}</b></span></div>
      ${warnings.map((w) => `<p class="bk-warn">${icon("i-alert")} ${esc(w)}</p>`).join("")}
      <p class="bk-live-note">${changed ? "You changed something, so the NGO must accept your offer before you start." : "This matches the request, so it will be confirmed straight away."}</p>`;
    $("#bk-submit").textContent = changed ? "Send offer to NGO" : "Confirm order";
  }

  // ---------- actions ----------

  function showError(message) {
    const el = $("#bk-error");
    if (!el) { showToast(message); return; }
    el.textContent = message;
    el.hidden = false;
  }

  function result(res, okMessage) {
    if (!res.ok) { showError(res.error); return false; }
    view.panel = null;
    if (okMessage) showToast(okMessage);
    rerender();
    return true;
  }

  function takeStock(o) {
    o.lines.forEach((l) => { if (B.lineQty(l) > 0) ListingsStock.take(l.listingId, B.lineQty(l)); });
  }

  document.addEventListener("click", (event) => {
    if (!onBulk()) return;
    const tab = event.target.closest("[data-tab]");
    if (tab && $("#bk-page")) {
      view.tab = tab.dataset.tab;
      rerender();
      return;
    }
    const act = event.target.closest("[data-act]");
    if (act) {
      const id = act.dataset.id;
      const name = act.dataset.act;
      if (name === "prep") result(B.startPreparing(id), "Preparing started.");
      else if (name === "ready") result(B.markReady(id), "Marked ready. The NGO can now see their pickup code.");
      else if (name === "panel") { view.panel = act.dataset.panel || null; rerender(); }
      else if (name === "receipt") { view.showReceipt = !view.showReceipt; rerender(); }
      else if (name === "print") U.printReceipt();
      else if (name === "reset") { if (confirm("Reset to the three sample orders? Orders placed from the NGO page will be removed.")) { B.reset(); rerender(); showToast("Sample orders restored."); } }
      return;
    }
    const card = event.target.closest("[data-open]");
    if (card && !event.target.closest("a, button")) location.hash = `#/bulk/${card.dataset.open}`;
  });

  document.addEventListener("keydown", (event) => {
    if (!onBulk()) return;
    const card = event.target.closest?.("[data-open]");
    if (card && event.key === "Enter" && event.target === card) location.hash = `#/bulk/${card.dataset.open}`;
  });

  document.addEventListener("input", (event) => {
    if (!onBulk()) return;
    if (event.target.id === "bk-q") {
      view.q = event.target.value;
      $("#bk-list").innerHTML = listHtml();
    } else if (event.target.closest(".bk-respond")) {
      updateLive();
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target.closest("form[data-form]");
    if (!form || !onBulk()) return;
    event.preventDefault();
    const id = form.dataset.id;
    const kind = form.dataset.form;
    if (kind === "respond") {
      const reply = readReply(form);
      const res = B.respond(id, reply);
      if (result(res)) showToast(res.order.status === "confirmed" ? `Order ${id} confirmed.` : "Offer sent. The NGO will review it.");
    } else if (kind === "decline" || kind === "cancel") {
      const more = form.elements.more.value.trim();
      const reason = form.elements.reason.value + (more ? `. ${more}` : "");
      result(kind === "decline" ? B.decline(id, reason) : B.cancel(id, "restaurant", reason), kind === "decline" ? "Request declined." : "Order cancelled.");
    } else if (kind === "handover") {
      const res = B.handover(id, { code: form.elements.code.value, collectedBy: form.elements.by.value, weightKg: form.elements.kg.value });
      if (res.ok) takeStock(res.order);
      result(res, "Food handed over. Your listing stock was updated.");
    } else if (kind === "message") {
      const res = B.message(id, "restaurant", form.elements.text.value);
      result(res, "");
    }
  });

  // Something changed (here or in the NGO tab): redraw, but never while someone is typing
  document.addEventListener("dobara:bulk-change", () => {
    paintBadge();
    if (!onBulk() || !$("#bk-page")) return;
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#bk-page form");
    if (!typing) rerender();
  });

  window.addEventListener("hashchange", () => { if (onBulk()) { view.panel = null; view.showReceipt = false; updateLive(); } });

  // ---------- the number on the sidebar link ----------

  function paintBadge() {
    const link = document.querySelector('.nav-link[href="#/bulk"]');
    if (!link) return;
    link.querySelectorAll(".bk-nav-badge").forEach((el) => el.remove());
    const n = (B.counts().requested || 0);
    if (n) link.insertAdjacentHTML("beforeend", `<span class="bk-nav-badge" aria-label="${n} new requests">${n}</span>`);
  }
  new MutationObserver(() => {
    const link = document.querySelector('.nav-link[href="#/bulk"]');
    if (link && !link.querySelector(".bk-nav-badge") && (B.counts().requested || 0)) paintBadge();
  }).observe(document.getElementById("nav"), { childList: true, subtree: true });

  // ---------- register ----------

  PAGE_RENDERERS.bulk = (path) => { const html = bulkPage(path); setTimeout(updateLive, 0); return html; };
})();
