// ============================================================
//  DOBARA PARTNER PORTAL - app.js
//  Small reusable "components" (functions that return HTML),
//  a tiny hash router, and the sidebar / drawer behaviour.
//  Data lives in data/dashboard.json. Listings: js/listings.js.
// ============================================================

const $ = (selector) => document.querySelector(selector);
const appEl = $("#app");
const viewEl = $("#view");

// Filled from data/dashboard.json when the page starts (see the bottom of this file)
let RESTAURANTS, NAV_ITEMS, METRICS, ALERTS, FOOD_SAVED, QUICK_ACTIONS;
let RECENT_ORDERS, STATUS_LABELS, DELIVERY_SUMMARY;
let currentRestaurant;
let notifications;

async function loadData() {
  const response = await fetch("data/dashboard.json");
  if (!response.ok) throw new Error("Could not load data/dashboard.json");
  const data = await response.json();
  RESTAURANTS = data.restaurants;
  NAV_ITEMS = data.navItems;
  METRICS = data.metrics;
  ALERTS = data.alerts;
  FOOD_SAVED = data.foodSaved;
  QUICK_ACTIONS = data.quickActions;
  RECENT_ORDERS = data.recentOrders;
  STATUS_LABELS = data.statusLabels;
  DELIVERY_SUMMARY = data.deliverySummary;
  currentRestaurant = RESTAURANTS[0];
  notifications = data.notifications.map((n) => ({ ...n }));
}

// ---------- tiny helpers ----------

// Draws an icon from the sprite in index.html
function icon(name, extraClass = "") {
  return `<svg class="ico ${extraClass}" aria-hidden="true"><use href="#${name}"/></svg>`;
}

function rupees(amount) {
  return "₹" + amount.toLocaleString("en-IN");
}

function readSetting(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function saveSetting(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* storage may be blocked */ }
  if (typeof Cloud !== "undefined") Cloud.onSave(key, value);   // also save to Supabase (cloud.js)
}

// Shows a small message at the bottom of the screen
let toastTimer;
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

// ---------- components ----------

function restaurantSelector(extraClass = "") {
  const options = RESTAURANTS.map((r) => `
    <button type="button" role="option" class="menu-item ${r.id === currentRestaurant.id ? "selected" : ""}"
            data-action="pick-restaurant" data-id="${r.id}" aria-selected="${r.id === currentRestaurant.id}">
      ${r.name}
      ${r.id === currentRestaurant.id ? icon("i-check", "check") : ""}
    </button>`).join("");
  return `
    <div class="selector dropdown ${extraClass}">
      <button type="button" class="selector-btn" data-action="toggle-dropdown" aria-haspopup="listbox" aria-expanded="false">
        <img class="avatar sm" src="assets/bakehouse.svg" alt="">
        <span class="selector-name">${currentRestaurant.name}</span>
        ${icon("i-chevron-down", "chev")}
      </button>
      <div class="dropdown-panel" role="listbox" aria-label="Choose restaurant">${options}</div>
    </div>`;
}

function bellMenu() {
  const unread = notifications.filter((n) => n.unread).length;
  const rows = notifications.map((n) => `
    <div class="note ${n.unread ? "unread" : ""}">
      <span class="note-dot"></span>
      <div><p>${n.text}</p><small>${n.time}</small></div>
    </div>`).join("");
  return `
    <div class="dropdown bell">
      <button type="button" class="icon-btn bell-btn" data-action="toggle-dropdown" aria-haspopup="true" aria-expanded="false"
              aria-label="Notifications${unread ? `, ${unread} unread` : ""}">
        ${icon("i-bell")}
        ${unread ? `<span class="bell-badge" aria-hidden="true"></span>` : ""}
      </button>
      <div class="dropdown-panel right notes-panel">
        <div class="notes-head"><strong>Notifications</strong>
          <button type="button" class="link-btn" data-action="read-all" ${unread ? "" : "disabled"}>Mark all as read</button>
        </div>
        ${rows}
      </div>
    </div>`;
}

function metricCard(m) {
  return `
    <a class="card metric" href="#/${m.route}" aria-label="${m.label}: ${m.value}">
      <span class="metric-icon">${icon(m.icon)}</span>
      <strong class="metric-value">${m.value}</strong>
      <span class="metric-label">${m.label}</span>
    </a>`;
}

// Alerts from NGO bulk orders (new requests, food waiting for pickup). Empty if the section is not loaded.
function ngoAlerts() {
  if (typeof BulkStore === "undefined") return [];
  const c = BulkStore.counts();
  const list = [];
  if (c.requested) list.push({ icon: "i-ngo", text: `${c.requested} NGO bulk ${c.requested === 1 ? "request is" : "requests are"} waiting for your answer`, action: "Review", route: "bulk" });
  if (c.ready) list.push({ icon: "i-ngo", text: `${c.ready} NGO bulk ${c.ready === 1 ? "order is" : "orders are"} ready for pickup`, action: "View", route: "bulk" });
  return list;
}

function alertRow(a) {
  return `
    <li class="alert-row">
      <span class="alert-icon">${icon(a.icon)}</span>
      <span class="alert-text">${a.text}</span>
      <a class="alert-link" href="#/${a.route}">${a.action} ${icon("i-arrow")}</a>
    </li>`;
}

function quickAction(q) {
  const cls = `quick ${q.primary ? "quick-primary" : ""}`;
  const inner = `${icon(q.icon)}<span>${q.label}</span>`;
  return q.route
    ? `<a class="${cls}" href="#/${q.route}">${inner}</a>`
    : `<button type="button" class="${cls}" data-action="${q.action}">${inner}</button>`;
}

function statusBadge(status) {
  return `<span class="badge badge-${status}">${STATUS_LABELS[status]}</span>`;
}

function orderRow(o) {
  return `
    <li class="order-row">
      <span class="order-emoji" aria-hidden="true">${o.emoji}</span>
      <div class="order-main">
        <strong class="order-id">Order #${o.id}</strong>
        <span class="order-item">${o.qty} × ${o.item}</span>
      </div>
      <span class="order-value">${rupees(o.value)}</span>
      <span class="order-pickup"><small>Pickup</small>${o.pickup}</span>
      ${statusBadge(o.status)}
    </li>`;
}

// Simple street-map style picture. A real map will replace it later.
function mapPreview() {
  return `
    <svg class="map" viewBox="0 0 320 170" role="img" aria-label="Map preview of active deliveries" preserveAspectRatio="xMidYMid slice">
      <rect width="320" height="170" fill="#FBE0B0"/>
      <rect x="196" y="14" width="88" height="46" rx="10" fill="#DDE7B9"/>
      <rect x="20" y="100" width="64" height="52" rx="10" fill="#DDE7B9"/>
      <g stroke="#FDF6EB" stroke-width="12" fill="none" stroke-linecap="round">
        <path d="M-10 60 C80 70 140 30 340 52"/><path d="M110 -10 C120 60 100 110 130 180"/>
        <path d="M-10 128 C100 120 200 150 340 118"/><path d="M240 -10 C230 50 250 110 236 180"/>
      </g>
      <path d="M60 128 C100 118 120 90 150 80 C185 66 215 70 244 52" stroke="#F56806" stroke-width="3.5" stroke-dasharray="2 7" stroke-linecap="round" fill="none"/>
      <g class="map-pin"><circle cx="244" cy="52" r="15" fill="#F56806" opacity=".18"/><circle cx="244" cy="52" r="8" fill="#F56806" stroke="#FDF6EB" stroke-width="3"/></g>
      <circle cx="150" cy="80" r="6" fill="#F9B04F" stroke="#FDF6EB" stroke-width="2.500"/>
      <circle cx="60" cy="128" r="6" fill="#F9B04F" stroke="#FDF6EB" stroke-width="2.500"/>
      <circle cx="268" cy="120" r="6" fill="#5A8D3A" stroke="#FDF6EB" stroke-width="2.500"/>
    </svg>`;
}

function deliveryWidget() {
  const rows = DELIVERY_SUMMARY.rows.map((r) => `
    <li><span class="dot dot-${r.tone}"></span><strong>${r.count}</strong> ${r.label}</li>`).join("");
  return `
    <section class="card delivery" aria-labelledby="delivery-title">
      <div class="section-head">
        <h2 id="delivery-title">Delivery overview</h2>
        <span class="pill">${DELIVERY_SUMMARY.active} active</span>
      </div>
      <div class="map-box">${mapPreview()}<span class="map-label">${icon("i-pin")} Live map coming soon</span></div>
      <ul class="delivery-list">${rows}</ul>
      <a class="btn btn-primary btn-block" href="#/deliveries">View Deliveries</a>
    </section>`;
}

function foodSavedCard() {
  return `
    <section class="card saved" aria-labelledby="saved-title">
      <div class="saved-text">
        <h2 id="saved-title">${icon("i-leaf", "leaf-sm")} Food Saved Today</h2>
        <p class="saved-kg">${FOOD_SAVED.kg} kg</p>
        <p class="saved-meals">That's about ${FOOD_SAVED.meals} meals!</p>
      </div>
      <svg class="saved-art" viewBox="0 0 120 120" aria-hidden="true">
        <path d="M28 98c-4-34 10-62 46-76 6 40-8 66-46 76z" fill="#A7BE70"/>
        <path d="M30 96c10-22 22-40 38-58" stroke="#DDE7B9" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M70 100c-2-24 8-42 32-52 4 28-6 46-32 52z" fill="#A7BE70"/>
        <path d="M72 98c6-14 14-26 24-36" stroke="#DDE7B9" stroke-width="2.500" fill="none" stroke-linecap="round"/>
      </svg>
    </section>`;
}

// A small illustration of a shop front for the greeting
function shopArt() {
  return `
    <svg class="shop-art" viewBox="0 0 220 120" aria-hidden="true">
      <ellipse cx="110" cy="112" rx="104" ry="6" fill="#FBE0B0"/>
      <rect x="40" y="52" width="108" height="58" rx="4" fill="#FBE0B0"/>
      <path d="M32 54 62 22h68l30 32z" fill="#F56806"/>
      <path d="M32 54h128v8c-8 7-18 7-26.600 0-8.600 7-18.400 7-26.600 0-8.600 7-18.400 7-26.600 0-8.600 7-18.400 7-26.600 0-4 3-8.600 4.600-14 4.600z" fill="#F9B04F"/>
      <rect x="66" y="74" width="26" height="36" rx="3" fill="#163A23"/>
      <rect x="104" y="72" width="34" height="22" rx="3" fill="#FFF3DC" stroke="#F56806" stroke-width="2"/>
      <rect x="150" y="62" width="48" height="48" rx="4" fill="#FBE0B0"/>
      <rect x="158" y="72" width="32" height="20" rx="3" fill="#FFF3DC" stroke="#F6C77A" stroke-width="2"/>
      <circle cx="30" cy="94" r="10" fill="#A7BE70"/><rect x="27" y="98" width="6" height="12" rx="2" fill="#163A23"/>
      <circle cx="206" cy="90" r="8" fill="#A7BE70"/><rect x="203" y="94" width="6" height="16" rx="2" fill="#163A23"/>
    </svg>`;
}

// ---------- views ----------

// Fixed for the demo. Later this can follow the time of day.
function greeting() {
  return "Good afternoon!";
}

function dashboardView() {
  return `
    <section class="hero">
      <div class="hero-text">
        <h1>${greeting()}</h1>
        <p>Here's what's happening with your restaurant today.</p>
        ${restaurantSelector("selector-mobile")}
      </div>
      ${shopArt()}
    </section>

    <section class="metrics" aria-label="Today at a glance">${METRICS.map(metricCard).join("")}</section>

    <div class="row-two">
      <section class="card attention" aria-labelledby="attention-title">
        <h2 id="attention-title">${icon("i-alert", "alert-big")} Needs your attention</h2>
        <ul class="alert-list">${ngoAlerts().concat(ALERTS).map(alertRow).join("")}</ul>
      </section>
      ${foodSavedCard()}
    </div>

    <section aria-labelledby="quick-title">
      <h2 id="quick-title" class="plain-title">Quick Actions</h2>
      <div class="quick-bar">${QUICK_ACTIONS.map(quickAction).join("")}</div>
    </section>

    <div class="row-bottom">
      <section class="card orders" aria-labelledby="orders-title">
        <div class="section-head">
          <h2 id="orders-title">Recent Orders</h2>
          <a class="link-btn" href="#/orders">View All Orders ${icon("i-arrow")}</a>
        </div>
        <ul class="order-list">${RECENT_ORDERS.map(orderRow).join("")}</ul>
      </section>
      ${deliveryWidget()}
    </div>`;
}

// Pages that are not built yet share this placeholder
function placeholderView(item) {
  return `
    <section class="card placeholder">
      <span class="placeholder-icon">${icon(item.icon)}</span>
      <h1>${item.label}</h1>
      <p>This section is coming soon. It will plug into this same layout.</p>
      <a class="btn btn-primary" href="#/dashboard">${icon("i-arrow", "flip")} Back to Dashboard</a>
    </section>`;
}

// ---------- router ----------

// Each section registers its own page here (dashboard below, listings in listings.js).
// A page function gets the part of the URL after the section name, e.g. "new" or "edit/l3".
const PAGE_RENDERERS = { dashboard: () => dashboardView() };
// Sections that need their own data push a loader here (listings.js does).
const EXTRA_LOADERS = [];

function currentPath() {
  return location.hash.replace("#/", "") || "dashboard";
}

function currentRoute() {
  const name = currentPath().split("/")[0];
  // A menu item can also own other pages (Earnings & Impact owns #/impact)
  return NAV_ITEMS.find((item) => item.route === name)
    || NAV_ITEMS.find((item) => (item.also || []).includes(name))
    || NAV_ITEMS[0];
}

// The switch shown at the top of Earnings and Impact (they share one menu item)
function moneyTabs(active) {
  const tab = (route, label, ic) => `<a class="money-tab ${active === route ? "on" : ""}" href="#/${route}" ${active === route ? 'aria-current="page"' : ""}>${icon(ic)} ${label}</a>`;
  return `<nav class="money-tabs" aria-label="Earnings and Impact">${tab("earnings", "Earnings", "i-rupee")}${tab("impact", "Impact", "i-impact")}</nav>`;
}

function renderNav(activeRoute) {
  $("#nav").innerHTML = NAV_ITEMS.map((item) => `
    <a class="nav-link ${item.route === activeRoute ? "active" : ""}" href="#/${item.route}"
       data-tip="${item.label}" ${item.route === activeRoute ? 'aria-current="page"' : ""}>
      ${icon(item.icon)}<span class="nav-label">${item.label}</span>
    </a>`).join("");
}

function renderPage() {
  const item = currentRoute();
  renderNav(item.route);
  const subPath = currentPath().split("/").slice(1).join("/");
  const render = PAGE_RENDERERS[currentPath().split("/")[0]] || PAGE_RENDERERS[item.route];
  viewEl.innerHTML = render ? render(subPath) : placeholderView(item);
  document.title = `${item.label} – Dobara Partner Portal`;
  closeDrawer();
  if (appEl.dataset.mode === "tablet") setCollapsed(true, false); // floating menu closes after a tap
  window.scrollTo(0, 0);
}

function renderChrome() {
  // The restaurant name and logo come from the shared profile (see profile.js)
  if (typeof applyProfileData === "function") applyProfileData();
  $("#selector-top").innerHTML = restaurantSelector();
  $("#bell-wrap").innerHTML = bellMenu();
  if (typeof applyProfileDom === "function") applyProfileDom();
}

// ---------- sidebar and drawer ----------

const mobileQuery = window.matchMedia("(max-width: 767px)");
const tabletQuery = window.matchMedia("(max-width: 1099px)");

function isMobile() { return mobileQuery.matches; }

// Desktop remembers the choice. Tablet starts as a slim icon rail.
function applyLayoutMode() {
  const mode = isMobile() ? "mobile" : tabletQuery.matches ? "tablet" : "desktop";
  appEl.dataset.mode = mode;
  const collapsed = mode === "tablet" ? true : mode === "desktop" ? readSetting("dobara-collapsed") === "1" : false;
  setCollapsed(collapsed, false);
  closeDrawer();
}

function setCollapsed(collapsed, remember = true) {
  appEl.classList.toggle("collapsed", collapsed);
  const btn = $("#collapse-btn");
  btn.setAttribute("aria-expanded", String(!collapsed));
  btn.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
  $("#scrim").hidden = !(appEl.dataset.mode === "tablet" && !collapsed);
  if (remember && appEl.dataset.mode === "desktop") saveSetting("dobara-collapsed", collapsed ? "1" : "0");
}

function openDrawer() {
  appEl.classList.add("drawer-open");
  $("#scrim").hidden = false;
  $("#menu-btn").setAttribute("aria-expanded", "true");
  $("#drawer-close").focus();
}

function closeDrawer() {
  appEl.classList.remove("drawer-open");
  $("#menu-btn").setAttribute("aria-expanded", "false");
  $("#scrim").hidden = !(appEl.dataset.mode === "tablet" && !appEl.classList.contains("collapsed"));
}

function closeDropdowns(except) {
  document.querySelectorAll(".dropdown.open").forEach((d) => {
    if (d === except) return;
    d.classList.remove("open");
    d.querySelector("[aria-expanded]")?.setAttribute("aria-expanded", "false");
  });
}

// ---------- events (one listener handles every data-action button) ----------

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) {
    if (!event.target.closest(".dropdown")) closeDropdowns();
    return;
  }
  const action = target.dataset.action;

  if (action === "toggle-dropdown") {
    const box = target.closest(".dropdown");
    closeDropdowns(box);
    const open = box.classList.toggle("open");
    target.setAttribute("aria-expanded", String(open));
  }
  if (action === "pick-restaurant") {
    currentRestaurant = RESTAURANTS.find((r) => r.id === target.dataset.id);
    renderChrome();
    renderPage();
    showToast(`Switched to ${currentRestaurant.name}`);
  }
  if (action === "read-all") {
    notifications.forEach((n) => (n.unread = false));
    renderChrome();
    $("#bell-wrap .dropdown").classList.add("open");
    showToast("All notifications marked as read");
  }
  if (action === "support") {
    closeDrawer();
    showToast("Dobara Support chat is coming soon. We'll be here to help!");
  }
});

$("#menu-btn").addEventListener("click", openDrawer);
$("#drawer-close").addEventListener("click", closeDrawer);
$("#collapse-btn").addEventListener("click", () => setCollapsed(!appEl.classList.contains("collapsed")));
$("#scrim").addEventListener("click", () => {
  if (isMobile()) closeDrawer();
  else setCollapsed(true, false);
});

// Close menus with the Escape key
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeDropdowns();
  if (appEl.classList.contains("drawer-open")) { closeDrawer(); $("#menu-btn").focus(); }
  else if (appEl.dataset.mode === "tablet" && !appEl.classList.contains("collapsed")) setCollapsed(true, false);
});

window.addEventListener("hashchange", renderPage);
mobileQuery.addEventListener("change", applyLayoutMode);
tabletQuery.addEventListener("change", applyLayoutMode);

// ---------- start ----------
// Wait until every script has loaded so sections can register themselves first.
// The small "saved to cloud" label next to the bell
const CLOUD_TEXT = { connecting: "Connecting…", saving: "Saving…", synced: "Saved to cloud", offline: "Offline: saved on this device", off: "Saved on this device" };
function paintCloudChip() {
  const chip = $("#cloud-chip");
  if (!chip || typeof Cloud === "undefined") return;
  chip.textContent = CLOUD_TEXT[Cloud.status] || "";
  chip.dataset.state = Cloud.status;
}
document.addEventListener("dobara:cloud", paintCloudChip);

document.addEventListener("DOMContentLoaded", () => {
  paintCloudChip();
  // Load the cloud copy of the data first, so every section starts from it
  const cloudReady = typeof Cloud !== "undefined" ? Cloud.hydrate() : Promise.resolve();
  cloudReady.then(() => Promise.all([loadData(), ...EXTRA_LOADERS.map((load) => load())]))
  .then(() => {
    renderChrome();
    applyLayoutMode();
    renderPage();
  })
  .catch(() => {
    viewEl.innerHTML = `<section class="card placeholder"><h1>Could not load data</h1>
      <p>Open this page through a local web server (not by double-clicking the file).</p></section>`;
  });
});
