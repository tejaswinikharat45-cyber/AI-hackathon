// ============================================================
//  DOBARA - NGO BULK ORDER PAGE (NGO side) - ngo.js
//  What an NGO sees: tell us who you are, choose food, set a pickup,
//  send the request, follow it, answer the restaurant's offer, collect
//  with a pickup code, confirm what arrived, and keep a receipt.
//  The restaurant side of the same journey is the "Bulk Orders" section
//  of the partner portal (js/bulk.js).
// ============================================================

(() => {
  const B = BulkStore;
  const U = BulkUI;
  const { esc, icon, rupees, num } = U;

  const PROFILE_KEY = "dobara-ngo-v1";
  const SAMPLE_NGOS = [
    { name: "Hope Shelter Foundation", person: "Rahul Verma", phone: "9876501234", email: "rahul@hopeshelter.in", regNo: "MH/2016/0098123", address: "Near Kurla Station, Mumbai" },
    { name: "Annapurna Seva Trust", person: "Meera Nair", phone: "9812345670", email: "meera@annapurnaseva.org", regNo: "MH/2011/0045821", address: "Plot 14, Dadar East, Mumbai" },
    { name: "Little Steps Children's Home", person: "Sister Agnes", phone: "9700011122", email: "office@littlesteps.org", regNo: "MH/2009/0031276", address: "Church Road, Bandra West, Mumbai" }
  ];
  const MAX_QTY = 500;

  const root = document.getElementById("ngo-view");
  const $ = (selector) => document.querySelector(selector);

  let profile = null;
  let draft = freshDraft();
  let panel = null;          // "cancel" while the cancel box is open
  let showReceipt = false;
  let justPlaced = "";
  let catalogFilter = { q: "", cat: "All" };

  function freshDraft() {
    return { step: 1, qty: {}, purpose: "", beneficiaries: "", payPref: "donation", date: B.isoDate(1), start: "17:00", end: "18:30", vehicle: "", notes: "", agree: false };
  }

  // ---------- small helpers ----------

  function loadProfile() {
    try { profile = JSON.parse(localStorage.getItem(PROFILE_KEY)); } catch (e) { profile = null; }
  }
  function saveProfile(p) {
    profile = p;
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
    if (typeof Cloud !== "undefined") Cloud.saveNgo(p);   // the NGO is also recorded in Supabase (rp_ngos)
  }
  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove("show"), 2800);
  }
  const route = () => location.hash.replace(/^#\/?/, "");
  const go = (hash) => { location.hash = hash; };
  const draftLines = () => B.catalog().filter((c) => (draft.qty[c.id] || 0) > 0);
  const draftMeals = () => draftLines().reduce((sum, c) => sum + draft.qty[c.id] * c.mealsPerUnit, 0);
  const draftUnits = () => draftLines().reduce((sum, c) => sum + draft.qty[c.id], 0);
  const myOrders = () => (profile ? B.forNgo(profile.name) : []);

  // ---------- header ----------

  function renderHeader() {
    const active = route().split("/")[0] || "home";
    const link = (hash, key, label) => `<a href="#/${hash}" class="${active === key ? "on" : ""}">${label}</a>`;
    $("#ngo-nav").innerHTML = link("", "home", "Home") + link("new", "new", "New order") + link("orders", "orders", "My orders");
    $("#ngo-who").innerHTML = profile
      ? `<span class="ngo-avatar">${esc(U.initials(profile.name))}</span><span class="ngo-who-name">${esc(profile.name)}</span><button type="button" class="bk-link" data-act="switch">Switch</button>`
      : "";
  }

  // ---------- home ----------

  function stepsStrip() {
    const steps = [["Choose food", "Pick what you need from today's surplus."], ["Send request", "Tell the restaurant when you can collect."],
      ["Restaurant answers", "They accept, change or decline."], ["Collect with a code", "Show your 4-digit code at the counter."], ["Confirm and get a receipt", "Tell us how many people you fed."]];
    return `<ol class="ngo-steps">${steps.map(([t, d], i) => `<li><span>${i + 1}</span><div><strong>${t}</strong><small>${d}</small></div></li>`).join("")}</ol>`;
  }

  function orderRow(o) {
    const needsYou = ["offer_sent", "ready", "collected"].includes(o.status);
    return `<a class="card ngo-order ${needsYou ? "needs" : ""}" href="#/order/${o.id}">
      <div class="ngo-order-top"><strong>${o.id}</strong>${U.badge(o.status)}</div>
      <p>${o.lines.slice(0, 2).map((l) => `${num(B.lineQty(l))} × ${esc(l.name)}`).join(", ")}${o.lines.length > 2 ? ` + ${o.lines.length - 2} more` : ""}</p>
      <small>${icon("i-clock")} Pickup ${U.pickupText(o)} · feeds about ${num(B.mealsOf(o))}</small>
      <span class="ngo-order-next">${needsYou ? "Your turn: " : ""}${B.STATUS[o.status].ngo}</span></a>`;
  }

  function homePage() {
    if (!profile) return profilePage("");
    const orders = myOrders();
    const active = orders.filter(B.isActive);
    return `<section class="ngo-hero card">
        <div><h1>Food for the people you serve</h1>
          <p>Order surplus food in bulk from The Bake House. It is free or heavily discounted, and it is made fresh, so it goes to people instead of the bin.</p>
          <a class="btn btn-primary" href="#/new">${icon("i-plus")} Place a bulk order</a></div></section>
      ${active.length ? `<section><h2 class="ngo-h2">Your active orders</h2><div class="ngo-orders">${active.map(orderRow).join("")}</div></section>` : ""}
      <section><h2 class="ngo-h2">How it works</h2>${stepsStrip()}</section>`;
  }

  function ordersPage() {
    if (!profile) return profilePage("orders");
    const orders = myOrders();
    return `<h1 class="ngo-h1">My orders</h1>
      ${orders.length ? `<div class="ngo-orders">${orders.map(orderRow).join("")}</div>`
        : `<div class="card bk-empty"><h2>No orders yet</h2><p>Place your first bulk order to see it here.</p><a class="btn btn-primary" href="#/new">Place a bulk order</a></div>`}`;
  }

  // ---------- NGO details (first visit) ----------

  function profilePage(next) {
    const p = profile || {};
    return `<section class="card ngo-form-card"><h1 class="ngo-h1">Tell us about your NGO</h1>
      <p class="bk-hint">The restaurant sees these details with every request. Only registered organisations can order in bulk.</p>
      <div class="ngo-samples"><span>Quick fill for the demo:</span>
        ${SAMPLE_NGOS.map((s, i) => `<button type="button" class="bk-chip" data-act="sample" data-i="${i}">${esc(s.name)}</button>`).join("")}</div>
      <form data-form="profile" data-next="${next}" novalidate>
        <label class="bk-field"><span>NGO name</span><input name="name" value="${esc(p.name || "")}" maxlength="80" autocomplete="organization"></label>
        <div class="bk-row2">
          <label class="bk-field"><span>Contact person</span><input name="person" value="${esc(p.person || "")}" maxlength="60" autocomplete="name"></label>
          <label class="bk-field"><span>Phone (10 digits)</span><input name="phone" value="${esc(p.phone || "")}" inputmode="numeric" maxlength="10" autocomplete="tel"></label>
        </div>
        <div class="bk-row2">
          <label class="bk-field"><span>Email</span><input name="email" type="email" value="${esc(p.email || "")}" maxlength="80" autocomplete="email"></label>
          <label class="bk-field"><span>Registration number</span><input name="regNo" value="${esc(p.regNo || "")}" maxlength="40" placeholder="e.g. MH/2016/0098123"></label>
        </div>
        <label class="bk-field"><span>Address</span><input name="address" value="${esc(p.address || "")}" maxlength="140" autocomplete="street-address"></label>
        <p class="bk-error" id="bk-error" role="alert" hidden></p>
        <div class="bk-actions"><button class="btn btn-primary" type="submit">Save and continue</button></div>
      </form></section>`;
  }

  // ---------- the order wizard ----------

  function stepper() {
    const labels = ["Choose food", "Pickup and purpose", "Review and send"];
    return `<ol class="ngo-stepper" aria-label="Progress">${labels.map((l, i) => `<li class="${draft.step === i + 1 ? "on" : draft.step > i + 1 ? "done" : ""}">
      <span>${draft.step > i + 1 ? icon("i-check") : i + 1}</span><em>${l}</em></li>`).join("")}</ol>`;
  }

  function catalogCard(c) {
    const q = draft.qty[c.id] || 0;
    return `<article class="card ngo-food ${q ? "picked" : ""}">
      <div class="ngo-food-img">${c.photo ? `<img src="${esc(c.photo)}" alt="${esc(c.name)}" loading="lazy">` : `<span aria-hidden="true">${c.emoji}</span>`}</div>
      <div class="ngo-food-body"><strong>${esc(c.name)}</strong>
        <small>${esc(c.category)} · ${c.veg ? "Veg" : "Non-veg"} · ${c.available} ${B.unitName(c.unit, c.available)} ready now</small>
        <small>1 ${B.unitName(c.unit, 1)} feeds about ${c.mealsPerUnit} ${c.mealsPerUnit === 1 ? "person" : "people"}</small></div>
      <div class="ngo-qty" role="group" aria-label="Quantity of ${esc(c.name)}">
        <button type="button" class="bk-step" data-act="dec" data-id="${c.id}" aria-label="Fewer ${esc(c.name)}" ${q ? "" : "disabled"}>${icon("i-minus")}</button>
        <input type="number" min="0" max="${MAX_QTY}" value="${q}" inputmode="numeric" data-qty="${c.id}" aria-label="${esc(c.name)} quantity">
        <button type="button" class="bk-step" data-act="inc" data-id="${c.id}" aria-label="More ${esc(c.name)}">${icon("i-plus")}</button></div>
      ${q > c.available ? `<p class="bk-warn">${icon("i-alert")} More than what is ready now. The restaurant will confirm what it can prepare.</p>` : ""}
    </article>`;
  }

  function catalogList() {
    const q = catalogFilter.q.trim().toLowerCase();
    const list = B.catalog().filter((c) => (catalogFilter.cat === "All" || c.category === catalogFilter.cat) && (!q || c.name.toLowerCase().includes(q)));
    return list.length ? list.map(catalogCard).join("") : `<div class="card bk-empty"><h2>Nothing matches</h2><p>Try a different search.</p></div>`;
  }

  function summaryBar(label) {
    const units = draftUnits();
    return `<div class="ngo-bar" id="ngo-bar"><div><strong>${num(units)} ${units === 1 ? "item" : "items"}</strong><small>feeds about ${num(draftMeals())} people</small></div>
      <div class="ngo-bar-btns">${draft.step > 1 ? `<button class="btn btn-soft" type="button" data-act="back">Back</button>` : ""}
      <button class="btn btn-primary" type="button" data-act="next" ${units ? "" : "disabled"}>${label}</button></div></div>`;
  }

  function stepFood() {
    const cats = ["All", ...new Set(B.catalog().map((c) => c.category))];
    return `<h1 class="ngo-h1">What do you need?</h1>
      <p class="bk-hint">This is what The Bake House has ready today. Ask for what you need. If you ask for more, the restaurant will tell you what it can prepare.</p>
      <div class="ngo-filters"><label class="bk-search">${icon("i-search")}<input type="search" id="ngo-q" placeholder="Search food" value="${esc(catalogFilter.q)}" aria-label="Search food"></label>
        <div class="bk-tabs">${cats.map((c) => `<button type="button" class="bk-tab ${catalogFilter.cat === c ? "on" : ""}" data-act="cat" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div></div>
      <section class="ngo-grid" id="ngo-grid">${catalogList()}</section>${summaryBar("Next: pickup details")}`;
  }

  function stepDetails() {
    const d = draft;
    return `<h1 class="ngo-h1">Pickup and purpose</h1>
      <form class="card ngo-form-card" data-form="details" novalidate>
        <div class="bk-row2">
          <label class="bk-field"><span>What is the food for?</span><select name="purpose"><option value="">Choose one</option>${B.PURPOSES.map((p) => `<option ${d.purpose === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></label>
          <label class="bk-field"><span>How many people will you feed?</span><input name="beneficiaries" type="number" min="1" max="100000" inputmode="numeric" value="${esc(d.beneficiaries)}"></label>
        </div>
        <div class="bk-row3">
          <label class="bk-field"><span>Pickup day</span><input name="date" type="date" min="${B.isoDate(0)}" value="${esc(d.date)}"></label>
          <label class="bk-field"><span>From</span><input name="start" type="time" value="${esc(d.start)}"></label>
          <label class="bk-field"><span>To</span><input name="end" type="time" value="${esc(d.end)}"></label>
        </div>
        <label class="bk-field"><span>How will you collect it?</span><select name="vehicle"><option value="">Choose one</option>${B.VEHICLES.map((v) => `<option ${d.vehicle === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
        <fieldset class="bk-radios"><legend>What would you like?</legend>
          <label class="bk-radio"><input type="radio" name="payPref" value="donation" ${d.payPref === "donation" ? "checked" : ""}> <span><strong>A free donation</strong><small>The restaurant decides if it can donate</small></span></label>
          <label class="bk-radio"><input type="radio" name="payPref" value="pay" ${d.payPref === "pay" ? "checked" : ""}> <span><strong>I will pay the NGO rate</strong><small>${Math.round(B.NGO_RATE * 100)}% of the listed price</small></span></label>
        </fieldset>
        <label class="bk-field"><span>Anything the restaurant should know? (optional)</span><textarea name="notes" rows="3" maxlength="300" placeholder="For example: when you serve the food, or how you want it packed">${esc(d.notes)}</textarea></label>
        <p class="bk-error" id="bk-error" role="alert" hidden></p>
        <div class="bk-actions"><button class="btn btn-soft" type="button" data-act="back">Back</button><button class="btn btn-primary" type="submit">Next: review</button></div>
      </form>`;
  }

  function reviewLines() {
    return `<ul class="bk-lines">${draftLines().map((c) => `<li>${U.thumb({ photo: c.photo, emoji: c.emoji })}
      <div class="bk-line-main"><strong>${esc(c.name)}</strong><small>${num(draft.qty[c.id])} ${B.unitName(c.unit, draft.qty[c.id])}</small></div></li>`).join("")}</ul>`;
  }

  function stepReview() {
    const d = draft;
    return `<h1 class="ngo-h1">Review and send</h1>
      <div class="ngo-review">
        <section class="bk-block"><h3>Food</h3>${reviewLines()}
          <dl class="bk-sum"><div><dt>Total items</dt><dd>${num(draftUnits())}</dd></div><div><dt>Roughly feeds</dt><dd>${num(draftMeals())} people</dd></div></dl>
          <button type="button" class="bk-link" data-act="goto" data-step="1">Change food</button></section>
        <section class="bk-block"><h3>Pickup</h3>
          <dl class="bk-facts"><div><dt>When</dt><dd>${U.fmtDay(d.date)}, ${U.fmtHHMM(d.start)} – ${U.fmtHHMM(d.end)}</dd></div>
            <div><dt>Collecting by</dt><dd>${esc(d.vehicle)}</dd></div>
            <div><dt>Purpose</dt><dd>${esc(d.purpose)}, ${num(d.beneficiaries)} people</dd></div>
            <div><dt>You would like</dt><dd>${d.payPref === "donation" ? "A free donation" : "To pay the NGO rate"}</dd></div>
            ${d.notes ? `<div><dt>Your note</dt><dd>${esc(d.notes)}</dd></div>` : ""}</dl>
          <button type="button" class="bk-link" data-act="goto" data-step="2">Change details</button></section>
        <section class="bk-block"><h3>From</h3>
          <p><strong>${esc(profile.name)}</strong><br>${esc(profile.person)} · ${esc(profile.phone)}<br><small>Reg. no. ${esc(profile.regNo)}</small></p></section>
      </div>
      <form data-form="send" novalidate class="ngo-send">
        <label class="bk-check"><input type="checkbox" name="agree" ${d.agree ? "checked" : ""}> <span>I confirm this food is for people in need, will not be resold, and will be eaten the same day. I understand the restaurant may change or decline my request.</span></label>
        <p class="bk-error" id="bk-error" role="alert" hidden></p>
        <div class="bk-actions"><button class="btn btn-soft" type="button" data-act="back">Back</button><button class="btn btn-primary" type="submit">Send request</button></div>
      </form>`;
  }

  function newPage() {
    if (!profile) return profilePage("new");
    const body = draft.step === 1 ? stepFood() : draft.step === 2 ? stepDetails() : stepReview();
    return `${stepper()}${body}`;
  }

  // ---------- an order ----------

  function offerBlock(o) {
    const changedLines = o.lines.filter((l) => l.qtyConfirmed !== l.qtyRequested);
    const priceChanged = o.payPref === "donation" && o.pricing === "ngo-rate";
    return `<section class="bk-block ngo-offer"><h3>The restaurant changed your order</h3>
      <ul class="bk-hint-list">
        ${changedLines.map((l) => `<li>${esc(l.name)}: you asked for ${num(l.qtyRequested)}, they can give ${num(l.qtyConfirmed)}</li>`).join("")}
        ${priceChanged ? `<li>Price: they can offer the NGO rate (${Math.round(B.NGO_RATE * 100)}% of listed price) instead of a free donation. You pay ${rupees(B.totalOf(o))}.</li>` : ""}
        <li>Pickup: ${U.pickupText(o)}</li>
      </ul>
      <p class="bk-error" id="bk-error" role="alert" hidden></p>
      <div class="bk-actions"><button class="btn btn-primary" type="button" data-act="accept" data-id="${o.id}">Accept offer</button>
        <button class="btn btn-soft bk-danger" type="button" data-act="decline-offer" data-id="${o.id}">No thanks</button></div></section>`;
  }

  function codeBlock(o) {
    return `<section class="bk-block ngo-code"><h3>Your pickup code</h3>
      <p class="ngo-code-num" aria-label="Pickup code ${o.code.split("").join(" ")}">${esc(o.code)}</p>
      <p>Show this code at the counter at <strong>The Bake House</strong>.</p>
      <p class="bk-hint">${icon("i-clock")} Pickup ${U.pickupText(o)}. Please collect within this time so the food stays fresh.</p></section>`;
  }

  function receiveForm(o) {
    return `<form class="bk-block" data-form="complete" data-id="${o.id}" novalidate>
      <h3>Confirm what you received</h3>
      <p class="bk-hint">The restaurant handed over the food on ${U.fmtStamp(o.events.find((e) => e.status === "collected").at)}. Tell us how it went. This is how we measure the good it did.</p>
      <label class="bk-field"><span>How many people did you feed?</span><input name="served" type="number" min="1" inputmode="numeric" value="${esc(o.beneficiaries || "")}"></label>
      <fieldset class="bk-radios bk-rate"><legend>How was the food?</legend>
        ${[5, 4, 3, 2, 1].map((n) => `<label><input type="radio" name="rating" value="${n}" ${n === 5 ? "checked" : ""}><span>${"★".repeat(n)}</span></label>`).join("")}</fieldset>
      <label class="bk-field"><span>A message for the restaurant (optional)</span><textarea name="note" rows="2" maxlength="300"></textarea></label>
      <p class="bk-error" id="bk-error" role="alert" hidden></p>
      <div class="bk-actions"><button class="btn btn-primary" type="submit">Confirm and finish</button></div></form>`;
  }

  function cancelPanel(o) {
    return `<form class="bk-block" data-form="cancel" data-id="${o.id}" novalidate><h3>Cancel this order</h3>
      <label class="bk-field"><span>Why are you cancelling?</span><input name="reason" maxlength="120" placeholder="For example: we no longer need it"></label>
      <p class="bk-error" id="bk-error" role="alert" hidden></p>
      <div class="bk-actions"><button class="btn btn-primary" type="submit">Cancel order</button><button class="btn btn-soft" type="button" data-act="panel">Keep order</button></div></form>`;
  }

  function actionBlock(o) {
    if (panel === "cancel" && ["requested", "offer_sent", "confirmed", "preparing"].includes(o.status)) return cancelPanel(o);
    const cancel = `<button class="btn btn-soft bk-danger" type="button" data-act="panel" data-panel="cancel">Cancel order</button>`;
    switch (o.status) {
      case "requested": return `<section class="bk-block"><h3>What happens next</h3><p class="bk-hint">The restaurant will accept, change or decline your request. You will see the answer here.</p><div class="bk-actions">${cancel}</div></section>`;
      case "offer_sent": return offerBlock(o);
      case "confirmed": return `<section class="bk-block"><h3>You are confirmed</h3><p class="bk-hint">The restaurant will start packing before your pickup time. You will get your pickup code when it is ready.</p><div class="bk-actions">${cancel}</div></section>`;
      case "preparing": return `<section class="bk-block"><h3>Being prepared</h3><p class="bk-hint">Your food is being packed now. Your code will appear here when it is ready.</p><div class="bk-actions">${cancel}</div></section>`;
      case "ready": return codeBlock(o);
      case "collected": return receiveForm(o);
      case "completed": return `<section class="bk-block bk-thanks"><h3>Thank you</h3><p>You told us ${num(o.completed.served)} people were fed. The restaurant has been thanked.</p>
        <div class="bk-actions"><button class="btn btn-primary" type="button" data-act="receipt">${showReceipt ? "Hide receipt" : "View donation receipt"}</button></div></section>
        ${showReceipt ? `<section class="bk-block">${U.receipt(o)}<div class="bk-actions no-print"><button class="btn btn-soft" type="button" data-act="print">Print receipt</button></div></section>` : ""}`;
      default: return `<section class="bk-block"><h3>${B.STATUS[o.status].label}</h3><p class="bk-hint">${esc(o.reason)}</p><div class="bk-actions"><a class="btn btn-primary" href="#/new">Place a new order</a></div></section>`;
    }
  }

  function orderPage(id) {
    if (!profile) return profilePage("");
    const o = B.get(id);
    if (!o || o.ngo.name.toLowerCase() !== profile.name.toLowerCase()) {
      return `<section class="card bk-empty"><h2>We could not find that order</h2><p>Check that you are signed in as the NGO that placed it.</p><a class="btn btn-primary" href="#/orders">My orders</a></section>`;
    }
    const banner = justPlaced === o.id ? `<div class="ngo-success">${icon("i-check")}<div><strong>Request sent!</strong><small>Your order number is ${o.id}. We will show the restaurant's answer here.</small></div></div>` : "";
    return `<a class="bk-back" href="#/orders">${icon("i-back")} My orders</a>
      ${banner}
      <header class="bk-head"><div><h1 class="ngo-h1">Order ${o.id}</h1><p>Sent ${U.ago(o.createdAt)}</p></div>${U.badge(o.status)}</header>
      <div class="bk-next-box t-${B.STATUS[o.status].tone}">${U.badge(o.status)}<p>${B.STATUS[o.status].ngo}</p></div>
      <div class="bk-cols">
        <div class="bk-col">
          ${actionBlock(o)}
          <section class="bk-block"><h3>Your food</h3>${U.linesHtml(o)}${U.totalsHtml(o)}</section>
          <section class="bk-block"><h3>Messages</h3>${U.thread(o, "ngo")}${U.composer(o)}</section>
        </div>
        <div class="bk-col">
          <section class="bk-block"><h3>Progress</h3>${U.tracker(o)}</section>
          <section class="bk-block"><h3>Pickup</h3>
            <dl class="bk-facts"><div><dt>When</dt><dd>${U.pickupText(o)}</dd></div>
              <div><dt>Where</dt><dd>The Bake House<br><small>Collect from the counter</small></dd></div>
              <div><dt>Collecting by</dt><dd>${esc(o.vehicle)}</dd></div></dl></section>
        </div>
      </div>`;
  }

  // ---------- drawing ----------

  function render() {
    const parts = route().split("/");
    let html;
    if (parts[0] === "new") html = newPage();
    else if (parts[0] === "orders") html = ordersPage();
    else if (parts[0] === "order") html = orderPage(parts[1]);
    else html = homePage();
    root.innerHTML = html;
    renderHeader();
    window.scrollTo(0, 0);
  }

  // Redraw in place (keeps the scroll position)
  function refresh() {
    const y = window.scrollY;
    const parts = route().split("/");
    root.innerHTML = parts[0] === "new" ? newPage() : parts[0] === "orders" ? ordersPage() : parts[0] === "order" ? orderPage(parts[1]) : homePage();
    renderHeader();
    window.scrollTo(0, y);
  }

  function showError(message) {
    const el = $("#bk-error");
    if (!el) { toast(message); return; }
    el.textContent = message;
    el.hidden = false;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function updateBar() {
    const bar = $("#ngo-bar");
    if (!bar) return;
    const units = draftUnits();
    bar.querySelector("strong").textContent = `${num(units)} ${units === 1 ? "item" : "items"}`;
    bar.querySelector("small").textContent = `feeds about ${num(draftMeals())} people`;
    bar.querySelector('[data-act="next"]').disabled = !units;
  }

  function setQty(id, value) {
    const q = Math.max(0, Math.min(MAX_QTY, Math.floor(Number(value)) || 0));
    if (q) draft.qty[id] = q; else delete draft.qty[id];
  }

  // ---------- events ----------

  document.addEventListener("click", (event) => {
    const t = event.target.closest("[data-act]");
    if (!t) return;
    const act = t.dataset.act;
    if (act === "inc" || act === "dec") {
      setQty(t.dataset.id, (draft.qty[t.dataset.id] || 0) + (act === "inc" ? 1 : -1));
      const card = t.closest(".ngo-food");
      const c = B.catalog().find((x) => x.id === t.dataset.id);
      card.outerHTML = catalogCard(c);
      updateBar();
      document.querySelector(`[data-act="${act}"][data-id="${t.dataset.id}"]`)?.focus();
    } else if (act === "cat") { catalogFilter.cat = t.dataset.cat; refresh(); }
    else if (act === "next") { draft.step = 2; render(); }
    else if (act === "back") { draft.step = Math.max(1, draft.step - 1); render(); }
    else if (act === "goto") { draft.step = Number(t.dataset.step); render(); }
    else if (act === "sample") { saveProfile(SAMPLE_NGOS[Number(t.dataset.i)]); render(); toast(`Signed in as ${profile.name}`); }
    else if (act === "switch") { profile = null; try { localStorage.removeItem(PROFILE_KEY); } catch (e) { /* ignore */ } draft = freshDraft(); go("#/"); render(); }
    else if (act === "panel") { panel = t.dataset.panel || null; refresh(); }
    else if (act === "accept") { handle(B.ngoAccept(t.dataset.id), "Offer accepted. The restaurant will start packing."); }
    else if (act === "decline-offer") { handle(B.ngoDeclineOffer(t.dataset.id), "Offer declined. The order was cancelled."); }
    else if (act === "receipt") { showReceipt = !showReceipt; refresh(); }
    else if (act === "print") U.printReceipt();
  });

  function handle(res, okMessage) {
    if (!res.ok) { showError(res.error); return false; }
    panel = null;
    if (okMessage) toast(okMessage);
    refresh();
    return true;
  }

  document.addEventListener("input", (event) => {
    if (event.target.id === "ngo-q") {
      catalogFilter.q = event.target.value;
      $("#ngo-grid").innerHTML = catalogList();
    }
  });
  // A typed quantity is saved when the box loses focus (so typing "12" does not redraw after "1")
  document.addEventListener("change", (event) => {
    const input = event.target.closest("[data-qty]");
    if (!input) return;
    setQty(input.dataset.qty, input.value);
    const c = B.catalog().find((x) => x.id === input.dataset.qty);
    input.closest(".ngo-food").outerHTML = catalogCard(c);
    updateBar();
  });

  document.addEventListener("submit", (event) => {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault();
    const kind = form.dataset.form;
    const f = form.elements;

    if (kind === "profile") {
      const p = { name: f.name.value.trim(), person: f.person.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), regNo: f.regNo.value.trim(), address: f.address.value.trim() };
      if (!p.name) return showError("Enter your NGO's name.");
      if (!p.person) return showError("Enter the name of the contact person.");
      if (!/^\d{10}$/.test(p.phone)) return showError("Enter a phone number with 10 digits.");
      if (!/^\S+@\S+\.\S+$/.test(p.email)) return showError("Enter a valid email address.");
      if (p.regNo.length < 5) return showError("Enter your NGO's registration number.");
      if (!p.address) return showError("Enter your address.");
      saveProfile(p);
      go(`#/${form.dataset.next || ""}`);
      render();
      toast("Details saved.");
    } else if (kind === "details") {
      Object.assign(draft, { purpose: f.purpose.value, beneficiaries: f.beneficiaries.value, date: f.date.value, start: f.start.value, end: f.end.value, vehicle: f.vehicle.value, payPref: f.payPref.value, notes: f.notes.value.trim() });
      if (!draft.purpose) return showError("Choose what the food is for.");
      if (!(Number(draft.beneficiaries) > 0)) return showError("Enter how many people you will feed.");
      if (!draft.date || draft.date < B.isoDate(0)) return showError("Choose a pickup day that is today or later.");
      if (!draft.start || !draft.end || draft.end <= draft.start) return showError("The pickup end time must be after the start time.");
      if (!draft.vehicle) return showError("Tell us how you will collect the food.");
      draft.step = 3;
      render();
    } else if (kind === "send") {
      draft.agree = f.agree.checked;
      if (!draft.agree) return showError("Please tick the box to confirm before sending.");
      const lines = draftLines().map((c) => ({ listingId: c.id, name: c.name, unit: c.unit, unitPrice: c.price, photo: c.photo, emoji: c.emoji, mealsPerUnit: c.mealsPerUnit, qtyRequested: draft.qty[c.id] }));
      const res = B.create({ ngo: profile, purpose: draft.purpose, beneficiaries: draft.beneficiaries, payPref: draft.payPref,
        pickup: { date: draft.date, start: draft.start, end: draft.end }, vehicle: draft.vehicle, notes: draft.notes, lines });
      if (!res.ok) return showError(res.error);
      justPlaced = res.order.id;
      draft = freshDraft();
      go(`#/order/${res.order.id}`);
    } else if (kind === "cancel") {
      handle(B.cancel(form.dataset.id, "ngo", f.reason.value), "Order cancelled.");
    } else if (kind === "complete") {
      handle(B.complete(form.dataset.id, { served: f.served.value, rating: f.rating.value, note: f.note.value }), "Thank you! Your receipt is ready.");
    } else if (kind === "message") {
      handle(B.message(form.dataset.id, "ngo", f.text.value), "");
    }
  });

  // Go to a page. The food list is read again each time so it matches the restaurant's stock.
  async function navigate() {
    const parts = route().split("/");
    if (parts[0] !== "order" || parts[1] !== justPlaced) justPlaced = "";   // the banner belongs to its own order only
    panel = null; showReceipt = false;
    if (parts[0] === "new") { try { await B.loadCatalog(); } catch (e) { /* keep the old list */ } }
    render();
  }
  window.addEventListener("hashchange", navigate);

  // The restaurant (another tab) changed something: redraw unless someone is typing
  document.addEventListener("dobara:bulk-change", () => {
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("form, #ngo-bar");
    if (!typing) refresh();
  });

  // ---------- start ----------

  loadProfile();
  B.loadCatalog().then(() => {
    if (!location.hash) location.hash = "#/";
    navigate();
  }).catch(() => {
    root.innerHTML = `<section class="card bk-empty"><h2>Could not load the food list</h2><p>Open this page through a local web server.</p></section>`;
  });
})();
