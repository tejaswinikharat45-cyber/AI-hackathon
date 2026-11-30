// ============================================================
//  DOBARA DELIVERY PARTNER - OPERATIONAL APP (post-approval)
//  Routes: #/app/home  orders  earnings  profile  support
//          settings  help  notifications
//  Only approved applicants get in (guard in dp-app.js).
//  State lives in account.ops (non-sensitive, mock only).
//  Not built yet: delivery requests, pickup, delivery, payouts.
// ============================================================

// Demo controls only show in local development (or with ?dev=1)
DP.isDev = ["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname) || /[?&]dev=1/.test(location.search);
if (DP.isDev) document.querySelectorAll("[data-dev-only]").forEach((el) => (el.hidden = false));

// ---------- central mock state ----------
DP.Ops = (function () {
  const dayKey = () => new Date().toDateString();
  function st(a) {
    a = a || DP.Store.acct();
    if (!a.ops) {
      a.ops = { online: false, since: null, ms: 0, day: dayKey(), settings: { notif: true, sound: true },
        notes: [{ id: "welcome", title: "You're approved", text: "Welcome to Dobara. Your delivery partner account is ready.", at: a.app.decidedAt || Date.now(), read: false }],
        // placeholders for later phases, always empty for now
        today: { deliveries: 0, earnings: 0 }, week: { deliveries: 0, earnings: 0 }, orderList: [] };
    }
    const o = a.ops;
    if (!Array.isArray(o.orderList)) o.orderList = [];   // older saved state
    if (!Array.isArray(o.payouts)) o.payouts = [];
    if (DP.Demo) DP.Demo.ensure(a, o);   // showcase data for the demo partner only
    if (o.day !== dayKey()) { o.day = dayKey(); o.ms = 0; o.since = o.online ? Date.now() : null; o.today = { deliveries: 0, earnings: 0 }; }
    return o;
  }
  const onlineMs = (o) => o.ms + (o.online && o.since ? Date.now() - o.since : 0);
  function setOnline(v) {
    const o = st();
    if (v === o.online) return;
    if (v) { o.online = true; o.since = Date.now(); }
    else { o.ms = onlineMs(o); o.online = false; o.since = null; }
    if (DP.Demo) DP.Demo.onOnline(o, v);
    DP.Store.flush();
  }
  const fmtTime = (ms) => { const m = Math.floor(ms / 60000); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };
  const rupees = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
  const unread = (o) => o.notes.filter((n) => !n.read).length;
  return { st, onlineMs, setOnline, fmtTime, rupees, unread };
})();

// ---------- shell ----------
const NAV = [
  { r: "home", label: "Home", icon: "i-home" },
  { r: "orders", label: "Orders", icon: "i-clipboard" },
  { r: "earnings", label: "Earnings", icon: "i-coin" },
  { r: "profile", label: "Profile", icon: "i-user" },
];
const DRAWER = [
  { r: "home", label: "Home", icon: "i-home" }, { r: "orders", label: "My Orders", icon: "i-clipboard" },
  { r: "earnings", label: "Earnings", icon: "i-coin" }, { r: "support", label: "Help & Support", icon: "i-headset" },
  { r: "profile", label: "Profile", icon: "i-user" }, { r: "settings", label: "Settings", icon: "i-settings" },
  { r: "help", label: "Help & FAQs", icon: "i-help" },
];
const partnerName = (a) => (a.app.personal.fullName || a.name || "").trim();
const initials = (n) => (n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const greet = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

function avatarHtml(a, cls = "") {
  const url = DP.mem.photoUrl;
  return `<span class="o-avatar ${cls}">${url ? `<img src="${url}" alt="">` : esc(initials(partnerName(a)))}</span>`;
}

function opsShell(page, title, inner) {
  const a = DP.Store.acct(), o = DP.Ops.st(a);
  const un = DP.Ops.unread(o);
  const side = NAV.map((n) => `<a class="o-link ${n.r === page ? "on" : ""}" href="#/app/${n.r}" ${n.r === page ? 'aria-current="page"' : ""}>${ico(n.icon)}<span>${n.label}</span></a>`).join("");
  const bottom = NAV.map((n) => `<a class="o-tab ${n.r === page ? "on" : ""}" href="#/app/${n.r}" ${n.r === page ? 'aria-current="page"' : ""}>${ico(n.icon)}<span>${n.label}</span></a>`).join("");
  const drawer = DRAWER.map((n) => `<a class="o-d-link ${n.r === page ? "on" : ""}" href="#/app/${n.r}">${ico(n.icon)}<span>${n.label}</span>${ico("i-chev", "d-chev")}</a>`).join("");
  return `<div class="ops" id="ops">
    <header class="o-top"><div class="o-top-in">
      <a class="o-logo" href="#/app/home" aria-label="Dobara delivery partner home"><span class="logo-word">dobara</span><span class="logo-tag">Delivery Partner</span></a>
      <div class="o-top-r">
        ${DP.isDev ? '<button class="demo-btn" type="button" data-act="dev-toggle">Demo</button>' : ""}
        <a class="o-icon" href="#/app/notifications" aria-label="Notifications${un ? `, ${un} unread` : ""}">${ico("i-bell")}${un ? `<i class="o-badge">${un}</i>` : ""}</a>
        <button class="o-icon" type="button" data-act="o-drawer" aria-label="Open menu" aria-expanded="false">${ico("i-menu")}</button>
      </div></div></header>
    <div class="o-body">
      <nav class="o-side" aria-label="Main">${side}</nav>
      <main class="o-main"><h1 class="sr">${esc(title)}</h1>${inner}</main>
    </div>
    <nav class="o-bottom" aria-label="Main">${bottom}</nav>
    <div class="o-scrim" data-act="o-drawer-close" hidden></div>
    <aside class="o-drawer" id="o-drawer" aria-label="Menu" aria-hidden="true">
      <div class="o-d-head">
        <button class="o-icon o-d-x" type="button" data-act="o-drawer-close" aria-label="Close menu">${ico("i-close")}</button>
        <span class="logo-word">dobara</span><span class="logo-tag">Delivery Partner</span>
        <div class="o-d-who">${avatarHtml(a, "lg")}<div><strong>${esc(partnerName(a) || "Delivery partner")}</strong>
          ${a.app.appId ? `<small>Application ID ${esc(a.app.appId)}</small>` : ""}</div></div>
      </div>
      <nav class="o-d-nav">${drawer}</nav>
      <div class="o-d-foot"><button class="o-d-link" type="button" data-act="o-logout-ask">${ico("i-logout")}<span>Logout</span></button></div>
    </aside></div>`;
}

// ---------- pages ----------
const OPS = {};

OPS.home = function (a) {
  const o = DP.Ops.st(a), name = (partnerName(a).split(/\s+/)[0]) || "";
  const on = o.online, tdy = DP.Earnings.todaySummary(o);
  const avail = `<section class="o-card avail ${on ? "is-on" : "is-off"}" aria-labelledby="av-t">
    <div class="av-row"><span class="status-dot ${on ? "on" : ""}" aria-hidden="true"></span><span class="av-state">${on ? "Online" : "Offline"}</span></div>
    <h2 id="av-t">${on ? "You're available for delivery requests." : "You're Offline"}</h2>
    <p>${on ? "Stay online and we'll show requests here when they're available." : "Go online when you're ready to receive delivery requests."}</p>
    <button class="btn ${on ? "btn-dark" : "btn-primary"} btn-block btn-lg" type="button" data-act="o-toggle" aria-pressed="${on}">${on ? "Go Offline" : "Go Online"}</button>
  </section>`;
  const summary = `<section class="o-sec" aria-labelledby="sum-t"><div class="o-sec-head"><h2 id="sum-t">Today's Summary</h2><a class="o-more" href="#/app/earnings">View Earnings ${ico("i-chev")}</a></div>
    <div class="sum-grid">
      <div class="o-card sum"><strong>${tdy.count}</strong><span>Deliveries</span></div>
      <div class="o-card sum"><strong>${DP.Ops.rupees(tdy.total)}</strong><span>Earnings</span></div>
      <div class="o-card sum"><strong data-online-time>${DP.Ops.fmtTime(DP.Ops.onlineMs(o))}</strong><span>Online Time</span></div></div>
    ${DP.isDev && o.orderList.some((x) => x.mock) ? '<p class="o-note">Includes demo data.</p>' : ""}</section>`;
  const acts = DP.Orders.active(o).slice().reverse();   // oldest accepted first
  const activity = acts.length ? `<section class="o-card activity" id="activity" aria-labelledby="act-t">
    <h2 id="act-t">${acts.length > 1 ? "Active deliveries" : "Active delivery"}</h2>
    ${acts.map((act) => `<div class="act-order"><div class="act-top"><strong>${esc(act.orderId)}</strong>${DP.Orders.chip(act.status)}</div>
      <p class="act-rest">${esc(act.restaurantName)}</p>
      <p class="act-route">${esc(act.pickupArea)} ${ico("i-arrow")} ${esc(act.deliveryArea)}</p>
      <div class="act-btns"><a class="btn btn-primary" href="#/app/navigate/${esc(act.orderId)}">${act.status === "accepted" ? "Start delivery" : "Continue delivery"}</a><a class="btn btn-soft" href="#/app/order/${esc(act.orderId)}">View Order</a></div></div>`).join("")}</section>` :`<section class="o-card activity" id="activity" aria-labelledby="act-t">
    <h2 id="act-t">Current activity</h2>
    <div class="empty-mini"><span class="e-ico">${ico(on ? "i-bolt" : "i-clock")}</span><div>
      <strong>${on ? "You're ready to go!" : "You're currently offline."}</strong>
      <p>${on ? "Delivery requests will appear here when available." : "Go online to become available for deliveries."}</p></div></div></section>`;
  const q = [["orders", "My Orders", "i-clipboard"], ["earnings", "Earnings", "i-coin"], ["support", "Support", "i-headset"], ["profile", "Profile", "i-user"]]
    .map(([r, l, i]) => `<a class="quick-i" href="#/app/${r}">${ico(i)}<span>${l}</span></a>`).join("");
  return `<section class="o-greet"><h2 class="greet-h">${greet()}${name ? ", " + esc(name) : ""}</h2><p>Ready to deliver good food?</p></section>
    ${avail}${on && DP.Demo ? DP.Demo.offerCard(o) : ""}${activity}${summary}
    <section class="o-sec" aria-labelledby="q-t"><h2 id="q-t">Quick Access</h2><div class="quick">${q}</div></section>
    <section class="brand-msg">${ico("i-leaf")}<div><strong>Good food. Second chances.</strong><p>You're helping good food find a new home.</p></div></section>`;
};

const emptyBox = (icon, t, d) => `<div class="o-card empty"><span class="e-ico">${ico(icon)}</span><strong>${t}</strong><p>${d}</p></div>`;

// (My Orders page: see OPS.orders / OPS.order in the "My Orders" section at the bottom of this file)

// (Earnings, transaction and payout pages: see js/dp-earnings.js)

const profRow = (k, v) => `<div><dt>${k}</dt><dd>${v ? esc(v) : '<span class="missing">Not provided</span>'}</dd></div>`;
const PROFILE_EDIT = ["personal.email", "personal.address", "personal.locality", "personal.city", "personal.pin"];
OPS.profile = function (a) {
  const p = a.app.personal, v = a.app.vehicle;
  const vlabel = (DP.CONFIG.vehicles.find((x) => x.id === v.type) || {}).label;
  if (DP.mem.profileEdit) {
    DP.ui.schema = DP.Store.schema(1, a).filter((s) => PROFILE_EDIT.includes(s.path));
    return `<h2 class="o-h">Edit profile</h2>
      <div class="o-card form">
        <p class="tiny">Your name, mobile number and documents can't be changed here.</p>
        ${field({ path: "personal.email", label: "Email", type: "email", mode: "email", ac: "email" })}
        ${field({ path: "personal.address", label: "Residential address", type: "textarea", rows: 2 })}
        ${field({ path: "personal.locality", label: "Area / locality" })}
        <div class="two">${field({ path: "personal.city", label: "City" })}${field({ path: "personal.pin", label: "PIN code", mode: "numeric", max: 6 })}</div>
        <div class="actions"><button class="btn btn-soft" type="button" data-act="o-edit-cancel">Cancel</button><button class="btn btn-primary" type="button" data-act="o-edit-save">Save</button></div>
      </div>`;
  }
  const addr = [p.locality, p.city, p.pin].filter(Boolean).join(", ");
  return `<h2 class="o-h">Profile</h2>
    <section class="o-card prof-head">${avatarHtml(a, "lg")}<div><strong>${esc(partnerName(a) || "Delivery partner")}</strong><span class="chip chip-green">${ico("i-check")} Approved partner</span></div></section>
    <section class="o-card"><dl class="o-dl">
      ${profRow("Full name", partnerName(a))}${profRow("Phone", DP.fmt.phone(a.cc, a.mobile))}${profRow("Email", p.email || a.email)}
      ${profRow("Vehicle", vlabel)}${profRow("Area", addr)}${profRow("Application ID", a.app.appId)}
      ${a.app.payment.set ? profRow("Payout account", "•••• " + a.app.payment.last4) : ""}</dl></section>
    <button class="btn btn-soft btn-block" type="button" data-act="o-edit">${ico("i-edit")} Edit Profile</button>`;
};

// (Help & Support pages: see js/dp-support.js)

const toggleRow = (key, label, desc, on) => `<div class="set-row"><div><strong>${label}</strong><small>${desc}</small></div>
  <button type="button" class="sw ${on ? "on" : ""}" role="switch" aria-checked="${on}" aria-label="${label}" data-act="o-setting" data-key="${key}"><i></i></button></div>`;
OPS.settings = function (a) {
  const s = DP.Ops.st(a).settings;
  return `<h2 class="o-h">Settings</h2>
    <section class="o-card">${toggleRow("notif", "Notifications", "Show alerts inside the app (demo setting).", s.notif)}${toggleRow("sound", "Sound", "Play a sound for alerts (demo setting).", s.sound)}</section>
    <section class="o-card list">
      <a class="list-row" href="#/app/profile"><span>${ico("i-user")} Account settings</span>${ico("i-chev")}</a>
      <details class="list-acc"><summary><span>${ico("i-lock")} Privacy</span>${ico("i-chev", "acc-chev")}</summary>
        <p>Dobara's privacy policy has not been set up yet. This prototype keeps only mock data on this device and never saves your password or document files.</p></details>
    </section>
    <button class="btn btn-soft btn-block" type="button" data-act="o-logout-ask">${ico("i-logout")} Logout</button>`;
};


OPS.notifications = function (a) {
  const o = DP.Ops.st(a);
  const list = o.notes.map((n) => `<li class="o-card note ${n.read ? "" : "unread"}"><span class="n-dot" aria-hidden="true"></span><div><strong>${esc(n.title)}</strong><p>${esc(n.text)}</p><small>${DP.fmt.dateTime(n.at)}</small></div>
    ${n.read ? "" : `<button class="link-btn" type="button" data-act="o-read" data-id="${n.id}">Mark as read</button>`}</li>`).join("");
  return `<h2 class="o-h">Notifications</h2>
    ${o.notes.length ? `<div class="n-tools"><button class="link-btn" type="button" data-act="o-read-all" ${DP.Ops.unread(o) ? "" : "disabled"}>Mark all as read</button><button class="link-btn" type="button" data-act="o-clear">Clear all</button></div><ul class="stack">${list}</ul>`
      : emptyBox("i-bell", "No notifications.", "Updates from Dobara will show up here.")}`;
};

SC.opsTitles = { home: "Home", orders: "My Orders", order: "Order details", earnings: "Earnings", transaction: "Transaction details", payout: "Payout details", profile: "Profile", support: "Help & Support", settings: "Settings", help: "Help & FAQs", notifications: "Notifications",
  navigate: "Delivery navigation", helpcat: "Help category", newticket: "Raise a ticket", ticketdone: "Ticket submitted", tickets: "My Support Requests", ticket: "Ticket details" };
const SUPPORT_PAGES = ["helpcat", "newticket", "ticketdone", "tickets", "ticket"];
SC.ops = function (page, arg) {
  const a = DP.Store.acct();
  const main = ["home", "orders", "earnings", "profile"];
  const shellPage = page === "order" ? "orders" : ["transaction", "payout"].includes(page) ? "earnings" : SUPPORT_PAGES.includes(page) ? "support" : page === "navigate" ? "orders" : page;
  const back = main.includes(page) || ["order", "transaction", "payout", "help", "navigate", ...SUPPORT_PAGES].includes(page) ? "" : `<a class="back o-back" href="#/app/home">${ico("i-back")} Home</a>`;
  return opsShell(shellPage, SC.opsTitles[page] || "Home", back + (OPS[page] || OPS.home)(a, arg));
};

// keeps the online-time counter live without re-rendering
setInterval(() => {
  const els = document.querySelectorAll("[data-online-time]");
  if (!els.length || !DP.Store.acct() || !DP.Store.acct().ops) return;
  els.forEach((e) => (e.textContent = DP.Ops.fmtTime(DP.Ops.onlineMs(DP.Ops.st()))));
}, 15000);

// ---------- modal ----------
function openModal(html) { const r = $("#modal-root"); r.innerHTML = `<div class="modal-scrim"></div><div class="modal" role="dialog" aria-modal="true">${html}</div>`; const b = r.querySelector("button"); if (b) b.focus(); }
function closeModal() { $("#modal-root").innerHTML = ""; }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeModal(); document.getElementById("ops")?.classList.remove("drawer-open"); } });

// ---------- ops clicks ----------
function setDrawer(open) {
  const ops = $("#ops"); if (!ops) return;
  ops.classList.toggle("drawer-open", open);
  $(".o-scrim", ops).hidden = !open;
  $("#o-drawer").setAttribute("aria-hidden", String(!open));
  $('[data-act="o-drawer"]', ops).setAttribute("aria-expanded", String(open));
  if (open) $(".o-d-x", ops).focus();
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act]");
  if (!t || !t.dataset.act.startsWith("o-")) {
    if (e.target.classList && e.target.classList.contains("modal-scrim")) closeModal();
    if (t && t.dataset.act === "o-x") closeModal();
    return;
  }
  const act = t.dataset.act, a = DP.Store.acct();
  if (!a) return;
  const o = DP.Ops.st(a);
  if (act === "o-drawer") setDrawer(true);
  else if (act === "o-drawer-close") setDrawer(false);
  else if (act === "o-toggle") { DP.Ops.setOnline(!o.online); rerenderKeepScroll(); toast(o.online ? "You're online." : "You're offline."); }
  else if (act === "o-logout-ask") { setDrawer(false); openModal(`<h2>Log out?</h2><p>You'll return to the sign-in screen. Your application and details stay saved.</p>
    <div class="actions"><button class="btn btn-soft" type="button" data-act="o-x">Cancel</button><button class="btn btn-dark" type="button" data-act="o-logout">Log out</button></div>`); }
  else if (act === "o-logout") { closeModal(); DP.Ops.setOnline(false); DP.Store.signOut(); DP.mem.profileEdit = false; toast("You've been logged out."); go("#/lookup"); }
  else if (act === "o-setting") { o.settings[t.dataset.key] = !o.settings[t.dataset.key]; DP.Store.flush(); rerenderKeepScroll(); }
  else if (act === "o-read") { const n = o.notes.find((x) => x.id === t.dataset.id); if (n) n.read = true; DP.Store.flush(); rerenderKeepScroll(); }
  else if (act === "o-read-all") { o.notes.forEach((n) => (n.read = true)); DP.Store.flush(); rerenderKeepScroll(); }
  else if (act === "o-clear") { o.notes = []; DP.Store.flush(); rerenderKeepScroll(); toast("Notifications cleared."); }
  else if (act === "o-contact") toast("Support contact details aren't configured yet.");
  else if (act === "o-report") {
    const v = $("#report-t").value.trim();
    if (!v) { toast("Describe the issue first."); return; }
    DP.mem.reportDone = true; rerenderKeepScroll(); toast("Saved on this device (demo).");
  }
  else if (act === "o-edit") { DP.mem.profileSnap = JSON.parse(JSON.stringify(a.app.personal)); DP.mem.profileEdit = true; DP.ui.errors = {}; rerenderKeepScroll(); }
  else if (act === "o-edit-cancel") { a.app.personal = DP.mem.profileSnap || a.app.personal; DP.mem.profileEdit = false; DP.Store.flush(); rerenderKeepScroll(); }
  else if (act === "o-edit-save") {
    const errs = {};
    DP.Store.schema(1, a).filter((s) => PROFILE_EDIT.includes(s.path)).forEach((s) => { const m = s.fn(DP.val.get(s.path)); if (m) errs[s.path] = m; });
    if (Object.keys(errs).length) { DP.ui.errors = errs; rerenderKeepScroll(); focusFirstError(); return; }
    DP.mem.profileEdit = false; DP.Store.flush(); rerenderKeepScroll(); toast("Profile updated.");
  }
});
