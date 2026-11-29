// ============================================================
//  DOBARA PARTNER PORTAL - support.js
//  The Support section (#/support): help search and FAQ, quick
//  actions, Contact Dobara (demo chat, email and phone
//  placeholders), raising tickets (with order and delivery
//  linking) and tracking My Tickets.
//
//  FAQ content: data/support.json. Tickets, replies, statuses and
//  chat are saved in the shared store (js/store.js), and orders and
//  delivery issues are read from the same shared order records.
//  Nothing here is sent anywhere. All replies are clearly labelled
//  as automated demo updates.
//  Needs app.js and store.js first.
// ============================================================
(function () {
  const S = Store;
  const MIN = 60000;

  let faq = { categories: [], articles: [] };

  const TICKET_CATEGORIES = ["Order Issue", "Delivery Issue", "Listing Issue", "Earnings / Payout Issue", "Account / Profile Issue", "Technical Issue", "General Query", "Other"];
  const DELIVERY_ISSUE_TYPES = ["Partner hasn't arrived", "Partner delayed", "Handover problem", "Delivery tracking issue", "Food handling concern", "Other"];
  const STATUSES = ["Open", "In Review", "Waiting for Restaurant", "Resolved", "Closed"];
  const STATUS_CLASS = { "Open": "open", "In Review": "review", "Waiting for Restaurant": "waiting", "Resolved": "resolved", "Closed": "closed" };
  const ORDER_STATUS = { new: "New", accepted: "Accepted", preparing: "Preparing", ready: "Ready for pickup", pickedup: "Picked up", completed: "Completed", cancelled: "Cancelled" };
  const STAGE_TEXT = { awaiting: "Awaiting partner", assigned: "Partner assigned", arriving: "Partner arriving", handover: "Ready for handover", pickedup: "Picked up", outfor: "Out for delivery", delivered: "Delivered" };
  const QUICK = [
    { kind: "ticket", label: "Raise a Ticket", note: "Ask us anything", icon: "i-support" },
    { kind: "order", label: "Order Issue", note: "A problem with an order", icon: "i-orders" },
    { kind: "delivery", label: "Delivery Issue", note: "Partner or handover trouble", icon: "i-truck" },
    { kind: "earnings", label: "Earnings & Payouts", note: "Questions about money", icon: "i-rupee" },
    { kind: "account", label: "Account Help", note: "Profile and settings", icon: "i-profile" },
  ];
  const PRESETS = {
    ticket: { category: "General Query" }, order: { category: "Order Issue" }, delivery: { category: "Delivery Issue" },
    earnings: { category: "Earnings / Payout Issue" }, account: { category: "Account / Profile Issue" },
  };

  const view = { faqCat: "all", q: "", open: new Set(), tFilter: "all", tq: "", panel: null, ticketId: null, form: null, reply: "", sent: null, rendered: "" };

  // ---------- helpers ----------

  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const fmtClock = (ts) => { const d = new Date(ts); const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  const fmtLong = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const fmtStamp = (ts) => `${fmtLong(ts)}, ${fmtClock(ts)}`;
  function agoText(ts) {
    const m = Math.floor((Date.now() - ts) / MIN);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.floor(h / 24);
    return d < 7 ? `${d} day${d === 1 ? "" : "s"} ago` : fmtLong(ts);
  }
  const fmtSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
  const statusBadge = (status) => `<span class="sp-badge s-${STATUS_CLASS[status]}">${status}</span>`;

  async function loadSupportData() {
    const response = await fetch("data/support.json");
    if (!response.ok) throw new Error("Could not load data/support.json");
    faq = await response.json();
  }

  // ---------- orders and deliveries to link tickets to ----------

  const orderLabel = (o) => `#${o.id} · ${o.customer} · ${ORDER_STATUS[o.status]}`;
  const recentOrders = () => S.orders.slice().sort((a, b) => b.events.placed - a.events.placed).slice(0, 40);

  function linkableDeliveries() {
    const dayAgo = Date.now() - 86400000;
    const list = S.orders.filter(S.isDeliveryOrder);
    return {
      active: list.filter((o) => o.delivery.stage !== "delivered").sort((a, b) => a.events.placed - b.events.placed),
      recent: list.filter((o) => o.delivery.stage === "delivered" && o.events.delivered >= dayAgo).sort((a, b) => b.events.delivered - a.events.delivered),
    };
  }

  const activeIssue = (o) => Boolean(o && o.delivery && o.delivery.issue && o.delivery.issue.state !== "resolved");

  // ============================================================
  //  FAQ
  // ============================================================

  function faqMatches(a, text) {
    const catName = (faq.categories.find((c) => c.key === a.cat) || {}).name || "";
    const hay = `${a.q} ${a.a} ${catName}`.toLowerCase();
    return text.toLowerCase().split(/\s+/).filter(Boolean).every((t) => hay.includes(t));
  }

  const searched = () => faq.articles.filter((a) => !view.q.trim() || faqMatches(a, view.q.trim()));
  const visibleFaq = () => searched().filter((a) => view.faqCat === "all" || a.cat === view.faqCat);

  function faqChipsHtml() {
    const base = searched();
    const chips = [{ key: "all", name: "All" }, ...faq.categories];
    return chips.map((c) => {
      const n = c.key === "all" ? base.length : base.filter((a) => a.cat === c.key).length;
      return `<button type="button" role="tab" class="sp-chip ${view.faqCat === c.key ? "on" : ""}" aria-selected="${view.faqCat === c.key}" data-s="faqcat" data-key="${c.key}">${esc(c.name)}<span>${n}</span></button>`;
    }).join("");
  }

  function faqLinkHtml(a) {
    if (!a.link) return "";
    if (a.link.route) return `<a class="sp-link" href="#/${a.link.route}">${esc(a.link.label)} ${icon("i-arrow")}</a>`;
    return `<button type="button" class="sp-link" data-s="quick" data-kind="${a.link.action}">${esc(a.link.label)} ${icon("i-arrow")}</button>`;
  }

  function faqListHtml() {
    const list = visibleFaq();
    if (!list.length) {
      return `<div class="sp-empty"><span class="placeholder-icon">${icon("i-support")}</span><h3>No help articles found.</h3>
        <p>Try different words, or raise a ticket and we'll help.</p>
        <div class="sp-empty-actions"><button type="button" class="btn btn-soft" data-s="clearfaq">Clear search</button><button type="button" class="btn btn-primary" data-s="quick" data-kind="ticket">Raise a Ticket</button></div></div>`;
    }
    const catName = (key) => (faq.categories.find((c) => c.key === key) || {}).name;
    return list.map((a) => {
      const open = view.open.has(a.id);
      return `
        <article class="sp-faq ${open ? "open" : ""}" id="faq-${a.id}">
          <button type="button" class="sp-faq-q" data-s="faq" data-id="${a.id}" aria-expanded="${open}" aria-controls="ans-${a.id}">
            <span>${esc(a.q)}<small>${esc(catName(a.cat))}</small></span>${icon("i-chevron-down", "chev")}
          </button>
          <div class="sp-faq-a" id="ans-${a.id}" ${open ? "" : "hidden"}>
            <p>${esc(a.a)}</p>
            ${faqLinkHtml(a)}
          </div>
        </article>`;
    }).join("");
  }

  // ============================================================
  //  PAGE PIECES
  // ============================================================

  function quickHtml() {
    return QUICK.map((q) => `
      <button type="button" class="card sp-quick" data-s="quick" data-kind="${q.kind}">
        <span class="sp-quick-ico">${icon(q.icon)}</span>
        <strong>${q.label}</strong><small>${q.note}</small>
      </button>`).join("");
  }

  function contactHtml() {
    const c = S.contact();
    return `
      <div class="sp-contact">
        <button type="button" class="sp-cbtn" data-s="chat"><span>${icon("i-headset")}</span><div><strong>Support chat</strong><small>Demo conversation</small></div></button>
        <button type="button" class="sp-cbtn" data-s="email"><span>${icon("i-list")}</span><div><strong>Email</strong><small>Placeholder address</small></div></button>
        <button type="button" class="sp-cbtn" data-s="phone"><span>${icon("i-phone")}</span><div><strong>Phone</strong><small>Placeholder number</small></div></button>
      </div>
      <p class="sp-hint">${esc(c.note)}</p>`;
  }

  // ---------- tickets ----------

  function ticketFilterChips(list) {
    return ["all", ...STATUSES].map((s) => {
      const n = s === "all" ? list.length : list.filter((t) => t.status === s).length;
      return `<button type="button" role="tab" class="sp-chip ${view.tFilter === s ? "on" : ""} ${s === "Waiting for Restaurant" && n ? "pulse" : ""}" aria-selected="${view.tFilter === s}" data-s="tfilter" data-key="${s}">${s === "all" ? "All" : s}<span>${n}</span></button>`;
    }).join("");
  }

  function matchesTicketSearch(t) {
    const q = view.tq.trim().toLowerCase();
    if (!q) return true;
    const nq = q.replace(/[^a-z0-9]/g, "");
    return t.id.toLowerCase().replace(/[^a-z0-9]/g, "").includes(nq) || t.title.toLowerCase().includes(q) || (t.orderId || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes(nq);
  }

  function ticketCard(t) {
    return `
      <article class="card sp-ticket ${t.status === "Waiting for Restaurant" ? "waiting" : ""} ${view.ticketId === t.id ? "selected" : ""}" data-ticket="${t.id}" tabindex="0" aria-label="Ticket ${t.id}: ${esc(t.title)}, ${t.status}">
        <div class="sp-t-main">
          <div class="sp-t-top"><strong class="sp-t-id">${t.id}</strong>${t.priority === "Urgent" ? `<span class="sp-badge urgent">Urgent</span>` : ""}</div>
          <h3>${esc(t.title)}</h3>
          <div class="sp-t-chips"><span class="sp-pill">${esc(t.category)}</span>${t.orderId ? `<span class="sp-pill order">Order #${t.orderId}</span>` : ""}</div>
        </div>
        <div class="sp-t-side">
          ${statusBadge(t.status)}
          <small>Created ${agoText(t.createdAt)}</small>
          <small>Updated ${agoText(t.updatedAt)}</small>
        </div>
        ${t.status === "Waiting for Restaurant" ? `<p class="sp-t-note">Dobara is waiting for your reply.</p>` : ""}
      </article>`;
  }

  function ticketsHtml() {
    const all = S.tickets();
    const list = all.filter((t) => (view.tFilter === "all" || t.status === view.tFilter) && matchesTicketSearch(t));
    return `
      <div class="sp-chips" id="sp-tchips" role="tablist" aria-label="Filter tickets">${ticketFilterChips(all.filter(matchesTicketSearch))}</div>
      <div class="sp-tlist">${list.length ? list.map(ticketCard).join("") : `<div class="sp-empty"><span class="placeholder-icon">${icon("i-clipboard")}</span><h3>No tickets found.</h3><p>Try changing the filter or search, or raise a new ticket.</p>
        <button type="button" class="btn btn-soft" data-s="cleartickets">Show all tickets</button></div>`}</div>`;
  }

  function supportPage(path) {
    view.panel = null; view.ticketId = null; view.form = null;
    document.body.classList.remove("sp-lock");
    const parts = (path || "").split("/");
    if (parts[0] === "new") setTimeout(() => { if (page()) openForm(parts[1] || "ticket", parts[2]); }, 0);
    else if (parts[0] === "ticket" && S.ticket(parts[1])) setTimeout(() => { if (page()) openTicket(parts[1]); }, 0);
    return `
      <div class="sp-page" id="sp-page">
        <header class="sp-head">
          <h1>Support &amp; Help Center</h1>
          <p>We're here to help you run your restaurant smoothly.</p>
        </header>

        <div class="sp-search-wrap">
          <label class="sp-search">${icon("i-search")}
            <input type="search" id="sp-search" placeholder="Search for help, orders, payouts, deliveries..." value="${esc(view.q)}" aria-label="Search help articles" data-sv="q" autocomplete="off">
          </label>
          <p class="sp-result" id="sp-result" aria-live="polite"></p>
        </div>

        <section class="sp-quicks" aria-label="Quick actions">${quickHtml()}</section>

        <section class="card sp-card" id="sp-faq-section" aria-labelledby="sp-faq-title">
          <h2 id="sp-faq-title">Help articles</h2>
          <div class="sp-chips" id="sp-fchips" role="tablist" aria-label="Help categories">${faqChipsHtml()}</div>
          <div class="sp-faqs" id="sp-faqs">${faqListHtml()}</div>
        </section>

        <section class="card sp-card" aria-labelledby="sp-contact-title">
          <h2 id="sp-contact-title">Contact Dobara</h2>
          <p class="sp-sub">Prefer to talk to someone? These are demo options in this prototype.</p>
          ${contactHtml()}
        </section>

        <section class="card sp-card" id="sp-tickets-section" aria-labelledby="sp-tickets-title">
          <div class="sp-card-head">
            <h2 id="sp-tickets-title">My Tickets</h2>
            <div class="sp-tools">
              <label class="sp-tsearch">${icon("i-search")}<input type="search" placeholder="Search ID, title or order" value="${esc(view.tq)}" aria-label="Search tickets" data-sv="tq"></label>
              <button type="button" class="btn btn-primary" data-s="quick" data-kind="ticket">${icon("i-plus")} Raise a Ticket</button>
            </div>
          </div>
          <div id="sp-tickets">${ticketsHtml()}</div>
        </section>

        <div class="sp-scrim" id="sp-scrim" hidden></div>
        <aside class="sp-drawer" id="sp-drawer" aria-label="Support panel" aria-hidden="true"></aside>
      </div>`;
  }

  const page = () => $("#sp-page");

  function updateResult() {
    const el = $("#sp-result");
    if (!el) return;
    const q = view.q.trim();
    el.textContent = q ? `${plural(visibleFaq().length, "help article", "help articles")} for "${q}"` : "";
  }

  function renderFaq() {
    $("#sp-fchips").innerHTML = faqChipsHtml();
    $("#sp-faqs").innerHTML = faqListHtml();
    updateResult();
  }

  function renderTickets() {
    const wrap = $("#sp-tickets");
    if (wrap) wrap.innerHTML = ticketsHtml();
  }

  // ============================================================
  //  DRAWER (form, ticket detail, chat)
  // ============================================================

  function setDrawer(open) {
    const wide = window.innerWidth >= 1280;
    $("#sp-drawer").classList.toggle("open", open);
    $("#sp-drawer").setAttribute("aria-hidden", String(!open));
    $("#sp-scrim").hidden = !open || wide;
    page().classList.toggle("has-drawer", open && wide);
    document.body.classList.toggle("sp-lock", open && !wide);
  }

  function closePanel() {
    view.panel = null; view.ticketId = null; view.form = null;
    $("#sp-drawer").innerHTML = "";
    setDrawer(false);
    renderTickets();
  }

  const head = (title, sub, extra = "") => `
    <header class="sp-dhead">
      <button type="button" class="icon-btn sp-close" data-s="close" aria-label="Close"><span class="sp-ic-back">${icon("i-back")}</span><span class="sp-ic-x">${icon("i-close")}</span></button>
      <div><h2>${title}</h2>${sub ? `<small>${sub}</small>` : ""}</div>${extra}
    </header>`;

  // ---------- raise a ticket ----------

  function blankForm(kind, orderId) {
    const f = { category: PRESETS[kind] ? PRESETS[kind].category : "General Query", orderId: "", deliveryId: "", issueType: "", title: "", description: "", priority: "Normal", attachments: [], separate: false, errors: {} };
    if (kind === "delivery" && orderId && S.get(orderId)) f.deliveryId = orderId;
    else if (orderId && S.get(orderId)) f.orderId = orderId;
    return f;
  }

  function openForm(kind, orderId) {
    view.form = blankForm(kind, orderId);
    view.panel = "form"; view.ticketId = null;
    renderPanel();
    setDrawer(true);
    $("#sp-drawer .sp-close")?.focus({ preventScroll: true });
  }

  function orderInfoCard(o) {
    return `
      <div class="sp-info">
        <div><span>Order ID</span><strong>#${o.id}</strong></div>
        <div><span>Order status</span><strong>${ORDER_STATUS[o.status]}</strong></div>
        <div><span>Order type</span><strong>${o.type === "delivery" ? "Delivery by Dobara" : "Customer pickup"}</strong></div>
        ${o.delivery ? `<div><span>Delivery status</span><strong>${STAGE_TEXT[o.delivery.stage]}</strong></div>` : ""}
        ${o.delivery && S.partner(o.delivery.partnerId) ? `<div><span>Partner</span><strong>${esc(S.partner(o.delivery.partnerId).name)}</strong></div>` : ""}
      </div>`;
  }

  function deliveryBlock(f) {
    const { active, recent } = linkableDeliveries();
    const opt = (o) => `<option value="${o.id}" ${f.deliveryId === o.id ? "selected" : ""}>${esc(`#${o.id} · ${o.customer} · ${STAGE_TEXT[o.delivery.stage]}`)}</option>`;
    const o = f.deliveryId ? S.get(f.deliveryId) : null;
    let aware = "";
    if (o) {
      const issue = activeIssue(o) ? o.delivery.issue : null;
      const existing = S.openTicketsForOrder(o.id);
      if (issue) {
        aware += `<div class="sp-alert"><strong>Order #${o.id} already has an active delivery issue.</strong><p>${esc(issue.type)}. Dobara is handling it. No action is needed from your restaurant.</p>
          <div class="sp-alert-actions"><a class="btn btn-soft" href="#/deliveries/${o.id}">View delivery issue</a></div></div>`;
      }
      if (existing.length) {
        aware += `<div class="sp-alert soft"><strong>You already have an open ticket for this order.</strong><p>${existing.map((t) => `${t.id}: ${esc(t.title)}`).join("<br>")}</p>
          <div class="sp-alert-actions">${existing.map((t) => `<button type="button" class="btn btn-soft" data-s="openticket" data-id="${t.id}">View ${t.id}</button>`).join("")}</div></div>`;
      }
      if ((issue || existing.length) && !f.separate) {
        aware += `<button type="button" class="btn btn-ghost sp-continue" data-s="continue">I have a different concern. Raise a separate ticket.</button>`;
      }
    }
    return `
      <div class="sp-field"><label for="sp-delivery">Affected delivery <em>required</em></label>
        <select class="sp-input" id="sp-delivery" data-sf="deliveryId">
          <option value="">Choose a delivery</option>
          ${active.length ? `<optgroup label="In progress">${active.map(opt).join("")}</optgroup>` : ""}
          ${recent.length ? `<optgroup label="Delivered in the last 24 hours">${recent.map(opt).join("")}</optgroup>` : ""}
        </select>
        <p class="sp-err" data-err="deliveryId">${esc(f.errors.deliveryId || "")}</p>
      </div>
      ${o ? orderInfoCard(o) : ""}
      ${aware}
      <p class="sp-note">${icon("i-truck")} Dobara handles delivery partners, routes and tracking. You don't need to fix delivery problems yourself. Tell us what you've seen and we'll take it from here.</p>
      <div class="sp-field"><label for="sp-issuetype">Issue type <em>required</em></label>
        <select class="sp-input" id="sp-issuetype" data-sf="issueType">
          <option value="">Choose an issue type</option>${DELIVERY_ISSUE_TYPES.map((t) => `<option ${f.issueType === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
        </select>
        <p class="sp-err" data-err="issueType">${esc(f.errors.issueType || "")}</p>
      </div>`;
  }

  function orderBlock(f) {
    const o = f.orderId ? S.get(f.orderId) : null;
    const hint = f.category === "Order Issue" ? "Linking the order helps us help you faster." : "Optional";
    return `
      <div class="sp-field"><label for="sp-order">Related order <em>${hint}</em></label>
        <select class="sp-input" id="sp-order" data-sf="orderId">
          <option value="">No related order</option>
          ${recentOrders().map((x) => `<option value="${x.id}" ${f.orderId === x.id ? "selected" : ""}>${esc(orderLabel(x))}</option>`).join("")}
        </select>
      </div>
      ${o ? orderInfoCard(o) : ""}`;
  }

  function attachmentHtml(f) {
    return `
      <div class="sp-field"><span class="sp-label">Attachment <em>optional · demo only</em></span>
        ${f.attachments.length ? `<ul class="sp-files">${f.attachments.map((a, i) => `<li><span>${icon("i-listings")} <b>${esc(a.name)}</b> <small>${fmtSize(a.size)}</small></span><button type="button" class="sp-x" data-s="rmfile" data-i="${i}" aria-label="Remove ${esc(a.name)}">${icon("i-close")}</button></li>`).join("")}</ul>` : ""}
        ${f.attachments.length < 3 ? `<label class="sp-drop" for="sp-file" tabindex="0" role="button">${icon("i-camera")}<strong>Choose an image or PDF</strong><span>Only the file name is kept. Nothing is uploaded.</span></label>` : ""}
        <input type="file" id="sp-file" class="sr-only" accept="image/*,.pdf">
        <p class="sp-err" data-err="file">${esc(f.errors.file || "")}</p>
      </div>`;
  }

  function formHtml() {
    const f = view.form;
    const delivery = f.category === "Delivery Issue";
    const o = f.deliveryId ? S.get(f.deliveryId) : null;
    const blocked = delivery && o && (activeIssue(o) || S.openTicketsForOrder(o.id).length) && !f.separate;
    return `
      ${head("Raise a ticket", "Tell us what's happening and we'll look into it.")}
      <form class="sp-dbody" id="sp-form" novalidate autocomplete="off">
        <div class="sp-field"><label for="sp-cat">Issue category <em>required</em></label>
          <select class="sp-input" id="sp-cat" data-sf="category">${TICKET_CATEGORIES.map((c) => `<option ${f.category === c ? "selected" : ""}>${c}</option>`).join("")}</select></div>
        ${delivery ? deliveryBlock(f) : orderBlock(f)}
        ${blocked ? "" : `
        <div class="sp-field"><label for="sp-title">Issue title <em>required</em></label>
          <input class="sp-input" id="sp-title" data-sf="title" maxlength="90" placeholder="e.g. Delivery partner has not arrived" value="${esc(f.title)}">
          <p class="sp-err" data-err="title">${esc(f.errors.title || "")}</p></div>
        <div class="sp-field"><label for="sp-desc">Description <em>required</em></label>
          <textarea class="sp-input" id="sp-desc" data-sf="description" rows="4" maxlength="800" placeholder="Tell us what happened, and anything we should know.">${esc(f.description)}</textarea>
          <p class="sp-err" data-err="description">${esc(f.errors.description || "")}</p></div>
        ${attachmentHtml(f)}
        <div class="sp-field"><span class="sp-label">Priority</span>
          <div class="sp-seg" role="radiogroup" aria-label="Priority">
            <label><input type="radio" name="priority" data-sf="priority" value="Normal" ${f.priority === "Normal" ? "checked" : ""}><span>Normal</span></label>
            <label><input type="radio" name="priority" data-sf="priority" value="Urgent" ${f.priority === "Urgent" ? "checked" : ""}><span>Urgent</span></label>
          </div>
          <p class="sp-note small">Use Urgent only for critical problems, such as a delivery partner who is missing, a food safety issue, a serious order problem, or a payment or payout problem.</p>
        </div>`}
      </form>
      ${blocked ? "" : `<footer class="sp-dfoot"><button type="button" class="btn btn-soft" data-s="close">Cancel</button><button type="button" class="btn btn-primary" data-s="submit">Submit Ticket</button></footer>`}`;
  }

  function sentHtml() {
    const t = view.sent;
    return `
      ${head("Ticket submitted", "")}
      <div class="sp-dbody sp-sent">
        <span class="sp-sent-ico">${icon("i-check")}</span>
        <h3>Your support ticket has been submitted.</h3>
        <p class="sp-sent-id">Ticket ID: <strong>${t.id}</strong></p>
        <p>Someone from the Dobara team will review your request.</p>
        <p class="sp-note small">This is a demo response. Nothing was sent to a real support agent, and any replies you see are automated demo updates.</p>
        <div class="sp-sent-actions"><button type="button" class="btn btn-primary" data-s="openticket" data-id="${t.id}">View ticket</button><button type="button" class="btn btn-soft" data-s="close">Back to Support</button></div>
      </div>`;
  }

  function validateForm(f) {
    const e = {};
    if (!f.category) e.category = "Choose a category.";
    if (f.category === "Delivery Issue") {
      if (!f.deliveryId) e.deliveryId = "Choose the affected delivery.";
      if (!f.issueType) e.issueType = "Choose an issue type.";
    }
    if (f.title.trim().length < 5) e.title = "Give your issue a short title (at least 5 characters).";
    if (f.description.trim().length < 10) e.description = "Please describe the issue (at least 10 characters).";
    return e;
  }

  function submitForm() {
    const f = view.form;
    const errors = validateForm(f);
    f.errors = errors;
    if (Object.keys(errors).length) {
      renderPanel();
      const first = Object.keys(errors)[0];
      const field = { deliveryId: "#sp-delivery", issueType: "#sp-issuetype", title: "#sp-title", description: "#sp-desc" }[first];
      const el = field && document.querySelector(field);
      if (el) { el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); }
      return showToast("Please fix the highlighted fields.");
    }
    const t = S.createTicket({
      title: f.title, description: f.description, category: f.category, priority: f.priority, attachments: f.attachments,
      issueType: f.category === "Delivery Issue" ? f.issueType : null, orderId: f.category === "Delivery Issue" ? f.deliveryId : f.orderId,
    });
    view.sent = t; view.panel = "sent"; view.form = null;
    renderPanel();
    renderTickets();
    showToast(`Ticket ${t.id} submitted.`);
  }

  // ---------- ticket detail ----------

  function bubble(m) {
    if (m.from === "system") return `<div class="sp-msg system"><span>${esc(m.text)} · ${fmtStamp(m.at)}</span></div>`;
    return `<div class="sp-msg ${m.from}"><div class="sp-bubble"><b>${esc(m.name)}</b><p>${esc(m.text)}</p><small>${fmtStamp(m.at)}</small></div></div>`;
  }

  function ticketHtml(t) {
    const o = t.orderId ? S.get(t.orderId) : null;
    const lastSupport = t.messages.slice().reverse().find((m) => m.from === "support");
    const canReply = !["Resolved", "Closed"].includes(t.status);
    const banner = t.status === "Waiting for Restaurant"
      ? `<div class="sp-banner waiting"><strong>Dobara is waiting for your reply.</strong><span>Please answer the latest message below so we can keep going.</span></div>`
      : t.status === "Resolved"
        ? `<div class="sp-banner resolved"><strong>Resolved</strong><span>${lastSupport ? esc(lastSupport.text) : "This ticket has been resolved."}</span></div>`
        : t.status === "Closed" ? `<div class="sp-banner closed"><strong>Closed</strong><span>This ticket is closed. You can reopen it if you still need help.</span></div>` : "";
    return `
      ${head(t.id, esc(t.title), statusBadge(t.status))}
      <div class="sp-dbody" id="sp-tbody">
        ${banner}
        <section class="sp-block">
          <dl class="sp-dl">
            <div><dt>Category</dt><dd>${esc(t.category)}</dd></div>
            ${t.issueType ? `<div><dt>Issue type</dt><dd>${esc(t.issueType)}</dd></div>` : ""}
            <div><dt>Priority</dt><dd>${t.priority === "Urgent" ? `<span class="sp-badge urgent">Urgent</span>` : "Normal"}</dd></div>
            <div><dt>Status</dt><dd>${t.status}</dd></div>
            <div><dt>Created</dt><dd>${fmtStamp(t.createdAt)}</dd></div>
            <div><dt>Last updated</dt><dd>${fmtStamp(t.updatedAt)}</dd></div>
            <div><dt>Related order</dt><dd>${o ? `<a class="sp-ilink" href="#/orders/${o.id}">#${o.id}</a> · ${ORDER_STATUS[o.status]}` : t.orderId ? `#${t.orderId}` : "None"}</dd></div>
            ${o && o.delivery ? `<div><dt>Delivery</dt><dd><a class="sp-ilink" href="#/deliveries/${o.id}">${STAGE_TEXT[o.delivery.stage]}</a></dd></div>` : ""}
          </dl>
        </section>
        <section class="sp-block">
          <h3>Original description</h3>
          <p class="sp-plain">${esc(t.description)}</p>
          ${t.attachments.length ? `<ul class="sp-files ro">${t.attachments.map((a) => `<li><span>${icon("i-listings")} <b>${esc(a.name)}</b> <small>${fmtSize(a.size)}</small></span></li>`).join("")}</ul>` : ""}
        </section>
        <section class="sp-block">
          <h3>Conversation</h3>
          <div class="sp-thread">${t.messages.map(bubble).join("")}</div>
        </section>
      </div>
      ${canReply ? `
        <footer class="sp-dfoot reply">
          <textarea class="sp-input" id="sp-reply" rows="2" maxlength="600" placeholder="${t.status === "Waiting for Restaurant" ? "Write your reply to Dobara" : "Add a reply"}" aria-label="Your reply">${esc(view.reply)}</textarea>
          <button type="button" class="btn btn-primary" data-s="reply" data-id="${t.id}">Send reply</button>
        </footer>`
        : `<footer class="sp-dfoot"><button type="button" class="btn btn-primary" data-s="reopen" data-id="${t.id}">Reopen Ticket</button></footer>`}`;
  }

  function openTicket(id) {
    if (!S.ticket(id)) return;
    view.ticketId = id; view.panel = "ticket"; view.reply = ""; view.form = null;
    renderPanel();
    setDrawer(true);
    const body = $("#sp-tbody");
    if (body) body.scrollTop = body.scrollHeight;
    $("#sp-drawer .sp-close")?.focus({ preventScroll: true });
    renderTickets();
  }

  // ---------- chat (demo) ----------

  function chatReply(text) {
    const matches = faq.articles.filter((a) => faqMatches(a, text)).slice(0, 2);
    const alt = matches.length ? matches : faq.articles.filter((a) => text.toLowerCase().split(/\s+/).some((w) => w.length > 3 && `${a.q} ${a.a}`.toLowerCase().includes(w))).slice(0, 2);
    return alt;
  }

  function chatHtml() {
    const msgs = S.chat();
    const body = msgs.map((m) => `
      <div class="sp-msg ${m.from === "you" ? "restaurant" : "support"}"><div class="sp-bubble"><b>${m.from === "you" ? "You" : "Help assistant (demo)"}</b><p>${esc(m.text)}</p>
        ${m.links ? `<div class="sp-chat-links">${m.links.map((l) => `<button type="button" class="sp-link" data-s="faqjump" data-id="${l.id}">${esc(l.q)} ${icon("i-arrow")}</button>`).join("")}${m.ticket ? `<button type="button" class="sp-link" data-s="quick" data-kind="ticket">Raise a ticket ${icon("i-arrow")}</button>` : ""}</div>` : ""}
        <small>${fmtClock(m.at)}</small></div></div>`).join("");
    return `
      ${head("Support chat", "Demo conversation")}
      <div class="sp-dbody sp-chatbody" id="sp-chatbody">
        <div class="sp-banner closed"><strong>Demo chat</strong><span>No live agent is connected and nothing is sent. This assistant only suggests help articles.</span></div>
        <div class="sp-msg support"><div class="sp-bubble"><b>Help assistant (demo)</b><p>Hi! Ask me a question and I'll look for a matching help article.</p></div></div>
        ${body}
      </div>
      <footer class="sp-dfoot reply">
        <input class="sp-input" id="sp-chatinput" placeholder="Type your question" aria-label="Chat message" maxlength="200" autocomplete="off">
        <button type="button" class="btn btn-primary" data-s="chatsend">Send</button>
      </footer>
      ${msgs.length ? `<button type="button" class="link-btn sp-clearchat" data-s="chatclear">Clear chat</button>` : ""}`;
  }

  function openChat() {
    view.panel = "chat"; view.ticketId = null; view.form = null;
    renderPanel();
    setDrawer(true);
    const body = $("#sp-chatbody"); if (body) body.scrollTop = body.scrollHeight;
    $("#sp-chatinput")?.focus({ preventScroll: true });
  }

  function sendChat() {
    const input = $("#sp-chatinput");
    const text = input.value.trim();
    if (!text) return;
    S.addChat("you", text);
    const found = chatReply(text);
    S.addChat("bot", found.length ? "Here are some help articles that may help:" : "I couldn't find a matching help article. You can raise a ticket and we'll take a look.");
    const last = S.chat()[S.chat().length - 1];
    if (found.length) last.links = found.map((a) => ({ id: a.id, q: a.q })); else last.ticket = true;
    renderPanel();
    const body = $("#sp-chatbody"); if (body) body.scrollTop = body.scrollHeight;
    $("#sp-chatinput")?.focus({ preventScroll: true });
  }

  // ---------- email and phone placeholders ----------

  function contactDialog(kind) {
    const c = S.contact();
    const isEmail = kind === "email";
    const value = isEmail ? c.email : c.phone;
    const dialog = document.createElement("dialog");
    dialog.className = "sp-modal";
    dialog.innerHTML = `
      <form method="dialog">
        <h2>${isEmail ? "Email Dobara" : "Call Dobara"}</h2>
        <span class="sp-demo-tag">Demo placeholder</span>
        <p class="sp-big">${esc(value)}</p>
        ${isEmail ? "" : `<p class="sp-sub">${esc(c.hours)}</p>`}
        <p class="sp-note small">${esc(c.note)} No email or call is made from this prototype.</p>
        <div class="sp-modal-actions"><button class="btn btn-soft" value="close">Close</button><button type="button" class="btn btn-primary" data-copy>Copy ${isEmail ? "email" : "number"}</button></div>
      </form>`;
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    dialog.querySelector("[data-copy]").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(value); showToast("Copied. Remember it's a placeholder."); } catch (err) { showToast("Couldn't copy. Please select the text."); }
    });
    dialog.addEventListener("close", () => dialog.remove());
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  // ---------- render the open panel ----------

  function renderPanel() {
    const drawer = $("#sp-drawer");
    if (!drawer) return;
    let html = "";
    if (view.panel === "form" && view.form) html = formHtml();
    else if (view.panel === "sent" && view.sent) html = sentHtml();
    else if (view.panel === "ticket" && S.ticket(view.ticketId)) html = ticketHtml(S.ticket(view.ticketId));
    else if (view.panel === "chat") html = chatHtml();
    if (!html) { drawer.innerHTML = ""; return; }
    const body = drawer.querySelector(".sp-dbody");
    const keep = body ? body.scrollTop : 0;
    drawer.innerHTML = html;
    const nb = drawer.querySelector(".sp-dbody");
    if (nb && view.panel === "form") nb.scrollTop = keep;
    if (nb && view.panel === "ticket") nb.scrollTop = nb.scrollHeight;
    const t = view.ticketId && S.ticket(view.ticketId);
    view.rendered = t ? `${t.updatedAt}|${t.status}` : "";
  }

  // ============================================================
  //  EVENTS
  // ============================================================

  function scrollToFaq(id) {
    view.faqCat = "all"; view.q = ""; view.open.add(id);
    const input = $("#sp-search"); if (input) input.value = "";
    renderFaq();
    document.getElementById(`faq-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  document.addEventListener("click", (event) => {
    if (!page()) return;
    if (event.target.id === "sp-scrim") return closePanel();
    const control = event.target.closest("[data-s]");
    if (control) {
      const action = control.dataset.s;
      if (action === "faq") {
        const id = control.dataset.id;
        if (view.open.has(id)) view.open.delete(id); else view.open.add(id);
        const card = document.getElementById(`faq-${id}`);
        const open = view.open.has(id);
        card.classList.toggle("open", open);
        control.setAttribute("aria-expanded", String(open));
        card.querySelector(".sp-faq-a").hidden = !open;
        return;
      }
      if (action === "faqcat") { view.faqCat = control.dataset.key; return renderFaq(); }
      if (action === "clearfaq") { view.q = ""; view.faqCat = "all"; $("#sp-search").value = ""; return renderFaq(); }
      if (action === "quick") { if (view.panel) { view.panel = null; } return openForm(control.dataset.kind); }
      if (action === "faqjump") { closePanel(); return scrollToFaq(control.dataset.id); }
      if (action === "chat") return openChat();
      if (action === "chatsend") return sendChat();
      if (action === "chatclear") { S.clearChat(); return renderPanel(); }
      if (action === "email" || action === "phone") return contactDialog(action);
      if (action === "close") return closePanel();
      if (action === "tfilter") { view.tFilter = control.dataset.key; return renderTickets(); }
      if (action === "cleartickets") { view.tFilter = "all"; view.tq = ""; const s = document.querySelector('[data-sv="tq"]'); if (s) s.value = ""; return renderTickets(); }
      if (action === "openticket") return openTicket(control.dataset.id);
      if (action === "continue") { view.form.separate = true; return renderPanel(); }
      if (action === "rmfile") { view.form.attachments.splice(Number(control.dataset.i), 1); return renderPanel(); }
      if (action === "submit") return submitForm();
      if (action === "reply") {
        const text = ($("#sp-reply") || {}).value || "";
        if (!text.trim()) { showToast("Write a reply first."); return; }
        S.replyToTicket(control.dataset.id, text);
        view.reply = "";
        showToast("Reply sent to the ticket.");
        return;
      }
      if (action === "reopen") {
        S.reopenTicket(control.dataset.id);
        return showToast("Ticket reopened.");
      }
    }
    const ticket = event.target.closest("[data-ticket]");
    if (ticket) openTicket(ticket.dataset.ticket);
  });

  // typing and choosing in the form, the search boxes and the chat
  document.addEventListener("input", (event) => {
    if (!page()) return;
    const sv = event.target.closest?.("[data-sv]");
    if (sv) {
      if (sv.dataset.sv === "q") { view.q = sv.value; renderFaq(); }
      else { view.tq = sv.value; renderTickets(); }
      return;
    }
    if (event.target.id === "sp-reply") { view.reply = event.target.value; return; }
    const sf = event.target.closest?.("[data-sf]");
    if (!sf || !view.form) return;
    const key = sf.dataset.sf;
    if (sf.type === "radio" && !sf.checked) return;
    view.form[key] = sf.value;
    if (view.form.errors[key]) { delete view.form.errors[key]; const slot = document.querySelector(`[data-err="${key}"]`); if (slot) slot.textContent = ""; }
    if (["category", "orderId", "deliveryId"].includes(key)) {
      if (key === "deliveryId") view.form.separate = false;
      if (key === "category") view.form.separate = false;
      renderPanel();
    }
  });

  document.addEventListener("change", (event) => {
    if (event.target.id !== "sp-file" || !view.form) return;
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const okType = file.type.startsWith("image/") || file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    if (!okType) { view.form.errors.file = "Please choose an image or a PDF."; return renderPanel(); }
    if (file.size > 5 * 1048576) { view.form.errors.file = "That file is over 5 MB. Please choose a smaller one."; return renderPanel(); }
    delete view.form.errors.file;
    view.form.attachments.push({ name: file.name, size: file.size });
    renderPanel();
  });

  document.addEventListener("keydown", (event) => {
    if (!page()) return;
    if (event.key === "Escape" && view.panel && !document.querySelector("dialog[open]")) return closePanel();
    if (event.key === "Enter" && event.target.id === "sp-chatinput") { event.preventDefault(); return sendChat(); }
    if (event.key === "Enter" && event.target.id === "sp-search") { event.preventDefault(); return $("#sp-faq-section").scrollIntoView({ behavior: "smooth", block: "start" }); }
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".sp-ticket")) { event.preventDefault(); openTicket(event.target.dataset.ticket); }
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.("label[for='sp-file']")) { event.preventDefault(); $("#sp-file").click(); }
  });

  // Ticket updates (new demo replies) refresh the list and the open ticket
  document.addEventListener("dobara:change", () => {
    if (!page()) return;
    renderTickets();
    if (view.panel === "ticket" && S.ticket(view.ticketId)) {
      const t = S.ticket(view.ticketId);
      if (`${t.updatedAt}|${t.status}` !== view.rendered) renderPanel();
    }
    if (view.panel === "form" && view.form && view.form.category === "Delivery Issue" && view.form.deliveryId && !document.activeElement?.matches?.("input, textarea")) renderPanel();
  });

  window.addEventListener("hashchange", () => {
    if (!location.hash.startsWith("#/support")) document.body.classList.remove("sp-lock");
  });

  // ---------- register with the router ----------

  PAGE_RENDERERS.support = supportPage;
  EXTRA_LOADERS.push(loadSupportData);
})();
