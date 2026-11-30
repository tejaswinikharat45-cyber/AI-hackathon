// ============================================================
//  DOBARA PARTNER PORTAL - listings.js
//  The Listings section: the list page (#/listings), and the one
//  shared form used for both Create (#/listings/new) and Edit
//  (#/listings/edit/<id>). Uses mock data from data/listings.json
//  and remembers changes in the browser (localStorage).
//  Needs app.js first (icon, showToast, PAGE_RENDERERS, ...).
// ============================================================
(function () {
  const STORE_KEY = "dobara-listings-v1";
  const SEEDED_KEY = "dobara-listings-seeded-v1";

  let options = null;      // categories, units, tags, allergens (from JSON)
  let items = [];          // all listings
  let nextId = 100;
  let freshId = null;      // the card to highlight after saving
  let form = null;         // the form that is open: { mode, id, data, dirty }

  // What the list page is currently showing
  const view = { tab: "all", q: "", sort: "newest", cat: "all" };

  const TABS = [
    { key: "all", label: "All Listings" },
    { key: "active", label: "Active" },
    { key: "draft", label: "Drafts" },
    { key: "soldout", label: "Sold Out" },
    { key: "paused", label: "Paused" },
  ];
  const STATUS_TEXT = { active: "Active", draft: "Draft", paused: "Paused", soldout: "Sold out" };

  // ---------- loading and saving ----------

  function isoDate(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function fromSeed(s) {
    const { pickupOffsetDays, createdHoursAgo, ...rest } = s;
    return { ...rest, pickupDate: isoDate(pickupOffsetDays), createdAt: Date.now() - createdHoursAgo * 3600000 };
  }

  async function loadListingsData() {
    const response = await fetch("data/listings.json");
    if (!response.ok) throw new Error("Could not load data/listings.json");
    const json = await response.json();
    options = json.options;
    let saved = null;
    try { saved = JSON.parse(readSetting(STORE_KEY)); } catch (e) { /* ignore */ }
    items = Array.isArray(saved) ? saved : json.listings.map(fromSeed);
    // Sample listings added after the first visit are added once to saved data
    if (Array.isArray(saved)) {
      let known = [];
      try { known = JSON.parse(readSetting(SEEDED_KEY)) || []; } catch (e) { /* ignore */ }
      if (!known.length) known = ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8"];
      json.listings.forEach((s) => {
        if (!known.includes(s.id) && !items.some((l) => l.id === s.id)) items.push(fromSeed(s));
      });
    }
    // Sample listings that were removed on purpose (so older saved data drops them too)
    items = items.filter((l) => !["l10"].includes(l.id));
    saveSetting(SEEDED_KEY, JSON.stringify(json.listings.map((s) => s.id)));
    if (Array.isArray(saved)) persist();
    // Saved copies from before the photos existed get their photo from the sample data
    items.forEach((l) => {
      const seed = json.listings.find((s) => s.id === l.id);
      if (seed && seed.photo && !l.photo) l.photo = seed.photo;
    });
    nextId = items.reduce((max, l) => Math.max(max, Number(String(l.id).replace(/\D/g, "")) || 0), 100) + 1;
  }

  function persist() {
    saveSetting(STORE_KEY, JSON.stringify(items));
  }

  // ---------- small helpers ----------

  function esc(text) {
    return String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const findItem = (id) => items.find((l) => l.id === id);
  const category = (name) => options.categories.find((c) => c.name === name) || options.categories[options.categories.length - 1];
  const unitInfo = (value) => options.units.find((u) => u.value === value) || options.units[1];
  const hasNumber = (n) => n !== "" && n !== null && n !== undefined && !Number.isNaN(Number(n));

  function qtyText(n, unit) {
    const u = unitInfo(unit);
    return `${n} ${Number(n) === 1 ? u.one : u.many}`;
  }

  // Returns the discount as a whole number, or null if the prices are not valid yet
  function discountPct(original, price) {
    original = Number(original);
    price = Number(price);
    if (!(original > 0) || !(price > 0) || price > original) return null;
    return Math.round((1 - price / original) * 100);
  }

  function fmtTime(hhmm) {
    if (!hhmm) return "";
    const [h, m] = hhmm.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }

  function fmtDay(iso) {
    if (!iso) return "";
    if (iso === isoDate(0)) return "Today";
    if (iso === isoDate(1)) return "Tomorrow";
    return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  }

  function pickupText(d) {
    if (!d.pickupDate || !d.pickupStart || !d.pickupEnd) return "Pickup time not set";
    return `${fmtDay(d.pickupDate)}, ${fmtTime(d.pickupStart)} – ${fmtTime(d.pickupEnd)}`;
  }

  // ---------- food picture (uploaded photo, or a friendly emoji tile) ----------

  function foodMedia(d, badge = "") {
    const cat = category(d.category);
    const src = d.image || d.photo;
    const inner = src
      ? `<img src="${esc(src)}" alt="${esc(d.name)}" loading="lazy">`
      : `<span class="ls-emoji" aria-hidden="true">${d.emoji || cat.emoji}</span>`;
    return `<div class="ls-media">${inner}${badge}</div>`;   // the tile colour comes from the theme, not from data
  }

  function discountBadge(d) {
    const pct = discountPct(d.originalPrice, d.price);
    return pct ? `<span class="ls-off">${pct}% OFF</span>` : "";
  }

  function priceRow(d) {
    const original = hasNumber(d.originalPrice) && Number(d.originalPrice) > 0 ? rupees(Number(d.originalPrice)) : "—";
    const price = hasNumber(d.price) && Number(d.price) > 0 ? rupees(Number(d.price)) : "—";
    return `<div class="ls-price"><strong>${price}</strong><s>${original}</s></div>`;
  }

  // ============================================================
  //  LIST PAGE
  // ============================================================

  function statsHtml() {
    const active = items.filter((l) => l.status === "active");
    const stats = [
      { label: "Active Listings", value: active.length, icon: "i-bag" },
      { label: "Items Available", value: active.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0), icon: "i-listings" },
      { label: "Items Reserved Today", value: items.filter((l) => l.status !== "draft").reduce((sum, l) => sum + (l.reserved || 0), 0), icon: "i-clipboard" },
      { label: "Sold Out Today", value: items.filter((l) => l.status === "soldout").length, icon: "i-soldout" },
    ];
    return stats.map((s) => `
      <div class="card metric">
        <span class="metric-icon">${icon(s.icon)}</span>
        <strong class="metric-value">${s.value}</strong>
        <span class="metric-label">${s.label}</span>
      </div>`).join("");
  }

  function tabsHtml() {
    return TABS.map((t) => {
      const count = t.key === "all" ? items.length : items.filter((l) => l.status === t.key).length;
      return `<button type="button" role="tab" class="ls-tab ${view.tab === t.key ? "on" : ""}" aria-selected="${view.tab === t.key}"
        data-l="tab" data-tab="${t.key}">${t.label}<span class="ls-count">${count}</span></button>`;
    }).join("");
  }

  function visibleItems() {
    const q = view.q.trim().toLowerCase();
    const list = items.filter((l) =>
      (view.tab === "all" || l.status === view.tab) &&
      (view.cat === "all" || l.category === view.cat) &&
      (!q || `${l.name} ${l.category} ${l.description}`.toLowerCase().includes(q)));
    if (view.sort === "pickup") {
      const when = (l) => (l.pickupDate && l.pickupStart ? `${l.pickupDate} ${l.pickupStart}` : "9999");
      list.sort((a, b) => when(a).localeCompare(when(b)));
    } else {
      list.sort((a, b) => b.createdAt - a.createdAt);
    }
    return list;
  }

  function actionsHtml(l) {
    const btn = (action, iconName, label, extra = "") =>
      `<button type="button" class="ls-act ${extra}" data-l="${action}" data-id="${l.id}">${icon(iconName)}<span>${label}</span></button>`;
    const edit = btn("edit", "i-edit", l.status === "soldout" ? "Restock" : "Edit");
    const del = btn("delete", "i-trash", "Delete", "danger");
    if (l.status === "draft") return edit + btn("publish", "i-play", "Publish") + del;
    if (l.status === "soldout") return edit + del;
    const pause = l.status === "paused" ? btn("resume", "i-play", "Resume") : btn("pause", "i-pause", "Pause listing");
    return edit + pause + btn("soldout", "i-soldout", "Mark sold out") + del;
  }

  function cardHtml(l) {
    const total = (Number(l.quantity) || 0) + (l.reserved || 0);
    const reservedPct = total ? Math.round(((l.reserved || 0) / total) * 100) : 0;
    const canStep = l.status === "active" || l.status === "paused";
    const stepper = canStep ? `
      <span class="ls-step">
        <button type="button" data-l="qty" data-id="${l.id}" data-d="-1" aria-label="Decrease quantity">${icon("i-minus")}</button>
        <button type="button" data-l="qty" data-id="${l.id}" data-d="1" aria-label="Increase quantity">${icon("i-plus")}</button>
      </span>` : "";
    const qty = hasNumber(l.quantity) ? qtyText(l.quantity, l.unit) : "—";
    const test = l.status === "active" && l.quantity > 0
      ? `<button type="button" class="ls-test" data-l="reserve" data-id="${l.id}" title="Demo only: pretend a customer reserved one">Test reservation</button>` : "";
    return `
      <article class="card ls-card status-${l.status} ${freshId === l.id ? "fresh" : ""}" data-card="${l.id}">
        ${foodMedia(l, `${discountBadge(l)}<span class="ls-status st-${l.status}">${STATUS_TEXT[l.status]}</span>`)}
        <div class="ls-body">
          <div class="ls-top">
            <h3>${esc(l.name) || "Untitled listing"}</h3>
            <span class="pill">${esc(l.category) || "No category"}</span>
          </div>
          ${priceRow(l)}
          <div class="ls-stats">
            <div><small>Available</small><strong>${qty}</strong>${stepper}</div>
            <div><small>Reserved</small><strong>${qtyText(l.reserved || 0, l.unit)}</strong>${test}</div>
          </div>
          <div class="ls-bar" aria-hidden="true"><span style="width:${reservedPct}%"></span></div>
          <p class="ls-pickup">${icon("i-clock")} Pickup: ${pickupText(l)}</p>
          <div class="ls-actions">${actionsHtml(l)}</div>
        </div>
      </article>`;
  }

  function gridHtml() {
    const list = visibleItems();
    if (!list.length) {
      const nothingYet = !items.length;
      return `
        <div class="card ls-empty">
          <span class="placeholder-icon">${icon("i-bag")}</span>
          <h2>${nothingYet ? "No listings yet" : "No listings match"}</h2>
          <p>${nothingYet ? "Create your first listing to give surplus food a second chance." : "Try a different tab, search or category."}</p>
          ${nothingYet
            ? `<a class="btn btn-primary" href="#/listings/new">${icon("i-plus")} Create New Listing</a>`
            : `<button type="button" class="btn btn-soft" data-l="clear">Clear filters</button>`}
        </div>`;
    }
    return `<div class="ls-grid">${list.map(cardHtml).join("")}</div>`;
  }

  function refreshList() {
    const stats = $("#l-stats");
    if (!stats) return;
    stats.innerHTML = statsHtml();
    $("#l-tabs").innerHTML = tabsHtml();
    $("#l-grid").innerHTML = gridHtml();
  }

  function listPage() {
    form = null;
    const cats = options.categories.map((c) => `<option value="${c.name}" ${view.cat === c.name ? "selected" : ""}>${c.name}</option>`).join("");
    return `
      <header class="ls-head">
        <div>
          <h1>Food Listings</h1>
          <p>Manage your surplus food and give it a second chance.</p>
        </div>
        <a class="btn btn-primary" href="#/listings/new">${icon("i-plus")} Create New Listing</a>
      </header>

      <section class="metrics" id="l-stats" aria-label="Listings summary">${statsHtml()}</section>

      <section class="ls-toolbar">
        <div class="ls-tabs" id="l-tabs" role="tablist" aria-label="Filter by status">${tabsHtml()}</div>
        <div class="ls-filters">
          <label class="ls-search">${icon("i-search")}
            <input type="search" id="l-search" placeholder="Search listings" value="${esc(view.q)}" aria-label="Search listings" data-lv="q">
          </label>
          <select class="input" aria-label="Category" data-lv="cat"><option value="all">All categories</option>${cats}</select>
          <select class="input" aria-label="Sort by" data-lv="sort">
            <option value="newest" ${view.sort === "newest" ? "selected" : ""}>Newest first</option>
            <option value="pickup" ${view.sort === "pickup" ? "selected" : ""}>Pickup time</option>
          </select>
        </div>
      </section>

      <section id="l-grid" aria-live="polite">${gridHtml()}</section>`;
  }

  // ---------- confirmation dialog ----------

  function confirmDialog({ title, text, confirmLabel, danger = false }) {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "modal";
      dialog.innerHTML = `
        <form method="dialog">
          <h2>${esc(title)}</h2>
          <p>${esc(text)}</p>
          <div class="modal-actions">
            <button class="btn btn-soft" value="cancel">Keep it</button>
            <button class="btn ${danger ? "btn-danger" : "btn-primary"}" value="ok">${esc(confirmLabel)}</button>
          </div>
        </form>`;
      dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close("cancel"); });
      dialog.addEventListener("close", () => { resolve(dialog.returnValue === "ok"); dialog.remove(); });
      document.body.appendChild(dialog);
      dialog.showModal();
    });
  }

  // ---------- actions on cards ----------

  function changeStatus(l, status, message) {
    l.status = status;
    persist();
    refreshList();
    showToast(message);
  }

  async function handleCardAction(action, l, button) {
    if (action === "edit") { location.hash = `#/listings/edit/${l.id}`; return; }
    if (action === "pause") return changeStatus(l, "paused", `"${l.name}" is paused. Customers can't see it.`);
    if (action === "resume") {
      if (!(l.quantity > 0)) { showToast("Add some stock first."); location.hash = `#/listings/edit/${l.id}`; return; }
      return changeStatus(l, "active", `"${l.name}" is live again.`);
    }
    if (action === "soldout") {
      l.quantity = 0;
      return changeStatus(l, "soldout", `"${l.name}" marked as sold out.`);
    }
    if (action === "publish") {
      if (Object.keys(validate(l, true)).length) {
        showToast("Finish the details first, then publish.");
        location.hash = `#/listings/edit/${l.id}`;
        return;
      }
      return changeStatus(l, "active", `"${l.name}" is now live.`);
    }
    if (action === "qty") {
      const next = Math.max(0, (Number(l.quantity) || 0) + Number(button.dataset.d));
      l.quantity = next;
      if (next === 0) return changeStatus(l, "soldout", `"${l.name}" is sold out.`);
      persist();
      return refreshList();
    }
    if (action === "reserve") {
      l.quantity -= 1;
      l.reserved = (l.reserved || 0) + 1;
      if (l.quantity === 0) return changeStatus(l, "soldout", `Last one reserved. "${l.name}" is sold out.`);
      persist();
      return refreshList();
    }
    if (action === "delete") {
      const yes = await confirmDialog({
        title: "Delete this listing?",
        text: `"${l.name || "Untitled listing"}" will be removed for good. This can't be undone.`,
        confirmLabel: "Delete listing",
        danger: true,
      });
      if (!yes) return;
      items = items.filter((x) => x.id !== l.id);
      persist();
      refreshList();
      showToast("Listing deleted.");
    }
  }

  // ============================================================
  //  CREATE / EDIT FORM
  // ============================================================

  function blankListing() {
    return {
      name: "", category: "", image: null, description: "", tags: [], allergens: [], allergenOther: "",
      originalPrice: "", price: "", quantity: "", unit: "box", reserved: 0,
      pickupDate: isoDate(0), pickupStart: "18:00", pickupEnd: "20:00",
      readyMode: "now", readyAt: "", instructions: "",
      preparedTime: "", bestBefore: "", storage: "", allergenNotes: "", status: "draft",
    };
  }

  // Returns { fieldName: "message" }. Drafts only need a name.
  function validate(d, strict) {
    const errors = {};
    if (!String(d.name).trim()) errors.name = "Give your food a name.";
    if (!strict) return errors;
    if (!d.category) errors.category = "Choose a category.";
    const original = Number(d.originalPrice);
    const price = Number(d.price);
    if (!(original > 0)) errors.originalPrice = "Enter the original price (more than ₹0).";
    if (!(price > 0)) errors.price = "Enter the Dobara price (more than ₹0).";
    else if (original > 0 && price > original) errors.price = "Dobara price can't be higher than the original price.";
    const qty = Number(d.quantity);
    if (!(qty >= 1) || !Number.isInteger(qty)) errors.quantity = "Enter how many are available (at least 1).";
    if (!d.pickupDate) errors.pickupDate = "Choose a pickup date.";
    else if (d.pickupDate < isoDate(0)) errors.pickupDate = "Pickup date can't be in the past.";
    if (!d.pickupStart) errors.pickupStart = "Set a start time.";
    if (!d.pickupEnd) errors.pickupEnd = "Set an end time.";
    else if (d.pickupStart && d.pickupEnd <= d.pickupStart) errors.pickupEnd = "End time must be after the start time.";
    if (d.readyMode === "time" && !d.readyAt) errors.readyAt = "Pick the time it will be ready.";
    return errors;
  }

  // --- pieces of the form ---

  function field(label, name, control, { optional = false, hint = "" } = {}) {
    return `
      <div class="lf-field" data-field="${name}">
        <label class="lf-label" for="f-${name}">${label}${optional ? ' <em>optional</em>' : ""}</label>
        ${control}
        ${hint ? `<p class="lf-hint">${hint}</p>` : ""}
        <p class="lf-error" data-err="${name}" role="alert"></p>
      </div>`;
  }

  function input(name, value, attrs = "") {
    return `<input class="input" id="f-${name}" data-f="${name}" value="${esc(value)}" ${attrs}>`;
  }

  function chipGroup(group, list, selected) {
    return list.map((o) => {
      const value = o.value ?? o;
      const label = o.label ?? o;
      const on = selected.includes(value);
      return `<button type="button" class="chip ${on ? "on" : ""}" data-l="chip" data-group="${group}" data-value="${esc(value)}" aria-pressed="${on}">${esc(label)}</button>`;
    }).join("");
  }

  function photoHtml(d) {
    if (d.image) {
      return `
        <div class="lf-photo-has">
          <img src="${d.image}" alt="Photo of your food">
          <div class="lf-photo-btns">
            <label class="btn btn-soft" for="f-photo" tabindex="0" role="button">${icon("i-camera")} Replace</label>
            <button type="button" class="btn btn-soft danger" data-l="photo-remove">${icon("i-trash")} Remove</button>
          </div>
        </div>`;
    }
    return `
      <label class="lf-drop" for="f-photo" tabindex="0" role="button">
        ${icon("i-camera")}
        <strong>Add a photo</strong>
        <span>Tap to take or choose a photo</span>
      </label>`;
  }

  function qtyHint(d) {
    return hasNumber(d.quantity) && Number(d.quantity) > 0
      ? `${qtyText(Number(d.quantity), d.unit)} available`
      : "e.g. 12 boxes available";
  }

  function discountHtml(d) {
    const original = Number(d.originalPrice);
    const price = Number(d.price);
    const pct = discountPct(original, price);
    if (pct === null) return `<span class="lf-disc-empty">Discount shows here</span>`;
    if (pct === 0) return `<span class="lf-disc-zero">No discount yet</span>`;
    return `<span class="lf-disc"><b>${pct}% OFF</b><small>Customers save ${rupees(original - price)}</small></span>`;
  }

  function section(letter, title, sub, body) {
    return `
      <section class="card lf-section">
        <h2><span class="lf-letter">${letter}</span>${title}</h2>
        ${sub ? `<p class="lf-sub">${sub}</p>` : ""}
        ${body}
      </section>`;
  }

  // --- the customer preview card ---

  function previewHtml(d) {
    const tags = d.tags.map((t) => options.tags.find((o) => o.value === t)).filter(Boolean)
      .map((t) => `<span class="pv-tag tag-${t.value}">${t.label}</span>`).join("");
    const left = hasNumber(d.quantity) && Number(d.quantity) > 0 ? `${qtyText(Number(d.quantity), d.unit)} left` : "Quantity not set";
    const ready = d.readyMode === "time" && d.readyAt ? `Ready at ${fmtTime(d.readyAt)}` : "Ready for pickup now";
    return `
      <article class="pv">
        ${foodMedia(d, discountBadge(d))}
        <div class="pv-body">
          <h3>${esc(d.name.trim()) || "Your food name"}</h3>
          <p class="pv-rest">${icon("i-pin")} ${esc(currentRestaurant.name)}</p>
          ${tags ? `<div class="pv-tags">${tags}</div>` : ""}
          ${priceRow(d)}
          <p class="pv-line"><strong>${left}</strong></p>
          <p class="pv-line">${icon("i-clock")} ${pickupText(d)}</p>
          <p class="pv-ready">${ready}</p>
        </div>
      </article>`;
  }

  function formPage(path) {
    const parts = path.split("/");
    const editing = parts[0] === "edit";
    const existing = editing ? findItem(parts[1]) : null;
    if (editing && !existing) {
      form = null;
      return `<section class="card placeholder"><h1>Listing not found</h1><p>It may have been deleted.</p>
        <a class="btn btn-primary" href="#/listings">${icon("i-back")} Back to Listings</a></section>`;
    }
    const d = existing ? JSON.parse(JSON.stringify(existing)) : blankListing();
    if (!hasNumber(d.originalPrice)) d.originalPrice = "";
    if (!hasNumber(d.price)) d.price = "";
    if (!hasNumber(d.quantity)) d.quantity = "";
    form = { mode: editing ? "edit" : "new", id: existing ? existing.id : null, data: d, dirty: false };

    const isDraftish = d.status === "draft";
    const cats = options.categories.map((c) => `<option value="${c.name}" ${d.category === c.name ? "selected" : ""}>${c.name}</option>`).join("");
    const units = options.units.map((u) => `<option value="${u.value}" ${d.unit === u.value ? "selected" : ""}>${u.label}</option>`).join("");

    const secA = section("A", "Food details", "", `
      ${field("Food item name", "name", input("name", d.name, 'placeholder="e.g. Chocolate Brownie Box" maxlength="60" autocomplete="off"'))}
      ${field("Category", "category", `<select class="input" id="f-category" data-f="category"><option value="">Choose a category</option>${cats}</select>`)}
      <div class="lf-field" data-field="photo">
        <span class="lf-label">Food photo <em>optional</em></span>
        <div id="l-photo">${photoHtml(d)}</div>
        <input type="file" id="f-photo" class="sr-only" accept="image/*">
        <p class="lf-error" data-err="photo" role="alert"></p>
      </div>
      ${field("Description", "description", `<textarea class="input" id="f-description" data-f="description" rows="2" maxlength="200" placeholder="Add a short description of the food.">${esc(d.description)}</textarea>`, { optional: true })}
      <div class="lf-field">
        <span class="lf-label">Dietary tags <em>optional</em></span>
        <div class="chips" id="l-tags">${chipGroup("tags", options.tags, d.tags)}</div>
      </div>
      <div class="lf-field">
        <span class="lf-label">Allergens <em>optional</em></span>
        <div class="chips" id="l-allergens">${chipGroup("allergens", options.allergens, d.allergens)}</div>
        <div class="lf-other ${d.allergens.includes("Other") ? "" : "hidden"}" id="l-allergen-other">
          ${input("allergenOther", d.allergenOther, 'placeholder="Which other allergen?" maxlength="60" aria-label="Other allergen"')}
        </div>
      </div>`);

    const secB = section("B", "Pricing", "Your customers see both prices and the discount.", `
      <div class="lf-two">
        ${field("Original price (₹)", "originalPrice", input("originalPrice", d.originalPrice, 'type="number" inputmode="numeric" min="1" step="1" placeholder="180"'))}
        ${field("Dobara price (₹)", "price", input("price", d.price, 'type="number" inputmode="numeric" min="1" step="1" placeholder="90"'))}
      </div>
      <div class="lf-discount" id="l-discount" aria-live="polite">${discountHtml(d)}</div>`);

    const secC = section("C", "Quantity", "Quantity automatically decreases as customers reserve your food.", `
      <div class="lf-two">
        ${field("Available quantity", "quantity", input("quantity", d.quantity, 'type="number" inputmode="numeric" min="1" step="1" placeholder="12"'))}
        ${field("Unit type", "unit", `<select class="input" id="f-unit" data-f="unit">${units}</select>`)}
      </div>
      <p class="lf-qty" id="l-qty">${qtyHint(d)}</p>
      ${form.mode === "edit" ? `<p class="lf-hint">Already reserved: <strong>${qtyText(d.reserved || 0, d.unit)}</strong></p>` : ""}`);

    const secD = section("D", "Pickup information", "These are the times customers come to collect. Dobara handles delivery coordination.", `
      ${field("Pickup date", "pickupDate", input("pickupDate", d.pickupDate, `type="date" min="${isoDate(0)}"`))}
      <div class="lf-two">
        ${field("Pickup starts", "pickupStart", input("pickupStart", d.pickupStart, 'type="time"'))}
        ${field("Pickup ends", "pickupEnd", input("pickupEnd", d.pickupEnd, 'type="time"'))}
      </div>
      <div class="lf-field">
        <span class="lf-label">When will the food be ready?</span>
        <div class="seg" role="radiogroup">
          <label><input type="radio" name="readyMode" data-f="readyMode" value="now" ${d.readyMode !== "time" ? "checked" : ""}><span>Ready for pickup now</span></label>
          <label><input type="radio" name="readyMode" data-f="readyMode" value="time" ${d.readyMode === "time" ? "checked" : ""}><span>Ready at a set time</span></label>
        </div>
      </div>
      <div class="${d.readyMode === "time" ? "" : "hidden"}" id="l-ready-at">
        ${field("Ready at", "readyAt", input("readyAt", d.readyAt, 'type="time"'))}
      </div>
      ${field("Pickup instructions", "instructions", `<textarea class="input" id="f-instructions" data-f="instructions" rows="2" maxlength="160" placeholder="Collect from the counter and mention your Dobara order ID.">${esc(d.instructions)}</textarea>`, { optional: true })}`);

    const hasExtra = d.preparedTime || d.bestBefore || d.storage || d.allergenNotes;
    const secE = `
      <details class="card lf-section lf-more" ${hasExtra ? "open" : ""}>
        <summary><h2><span class="lf-letter">E</span>Food information &amp; safety <em>optional</em></h2>${icon("i-chevron-down", "chev")}</summary>
        <div class="lf-two">
          ${field("Prepared at", "preparedTime", input("preparedTime", d.preparedTime, 'type="time"'))}
          ${field("Best before / consume by", "bestBefore", input("bestBefore", d.bestBefore, 'type="time"'))}
        </div>
        ${field("Storage instructions", "storage", input("storage", d.storage, 'placeholder="e.g. Keep refrigerated" maxlength="120"'))}
        ${field("Allergen information", "allergenNotes", `<textarea class="input" id="f-allergenNotes" data-f="allergenNotes" rows="2" maxlength="200" placeholder="Anything else customers should know">${esc(d.allergenNotes)}</textarea>`)}
        <p class="lf-hint">This information comes from you. Dobara does not certify food safety.</p>
      </details>`;

    const title = form.mode === "edit" ? (d.status === "soldout" ? "Restock Listing" : "Edit Listing") : "Create New Listing";
    const actions = isDraftish
      ? `<button type="button" class="btn btn-ghost" data-l="cancel">Cancel</button>
         <button type="button" class="btn btn-soft" data-l="submit" data-kind="draft">Save as Draft</button>
         <button type="button" class="btn btn-primary" data-l="submit" data-kind="publish">Publish Listing</button>`
      : `<button type="button" class="btn btn-ghost" data-l="cancel">Cancel</button>
         <button type="button" class="btn btn-primary wide" data-l="submit" data-kind="save">Save Changes</button>`;

    return `
      <header class="lf-head">
        <a class="icon-btn lf-back" href="#/listings" data-l="cancel" aria-label="Back to listings">${icon("i-back")}</a>
        <div>
          <h1>${title}</h1>
          <p>Quick and simple. Add the basics, check the preview, then publish.</p>
        </div>
      </header>
      <div class="lf-layout">
        <form class="lf-main" id="l-form" novalidate autocomplete="off">
          <details class="card lf-mobile-preview">
            <summary><strong>Preview listing</strong>${icon("i-chevron-down", "chev")}</summary>
            <div data-preview>${previewHtml(d)}</div>
          </details>
          ${secA}${secB}${secC}${secD}${secE}
          <div class="lf-actions ${isDraftish ? "" : "two"}">${actions}</div>
        </form>
        <aside class="lf-side" aria-label="Customer preview">
          <div class="card lf-sticky">
            <h2>Customer preview</h2>
            <p class="lf-sub">This is how customers will see your listing.</p>
            <div data-preview>${previewHtml(d)}</div>
          </div>
        </aside>
      </div>`;
  }

  // --- live updates while typing ---

  function updatePreview() {
    document.querySelectorAll("[data-preview]").forEach((el) => { el.innerHTML = previewHtml(form.data); });
  }

  function setError(name, message) {
    const slot = document.querySelector(`[data-err="${name}"]`);
    if (!slot) return;
    slot.textContent = message || "";
    slot.closest(".lf-field")?.classList.toggle("invalid", Boolean(message));
  }

  function onFormInput(el) {
    const name = el.dataset.f;
    const d = form.data;
    d[name] = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
    form.dirty = true;
    setError(name, "");
    if (name === "originalPrice" || name === "price") {
      $("#l-discount").innerHTML = discountHtml(d);
      // clear the cross-field message once the prices make sense again
      if (discountPct(d.originalPrice, d.price) !== null) { setError("price", ""); setError("originalPrice", ""); }
    }
    if (name === "quantity" || name === "unit") $("#l-qty").textContent = qtyHint(d);
    if (name === "readyMode") $("#l-ready-at").classList.toggle("hidden", d.readyMode !== "time");
    if (name === "category" && !d.image) { /* preview picks up the category emoji */ }
    updatePreview();
  }

  function toggleChip(button) {
    const d = form.data;
    const group = button.dataset.group;
    const value = button.dataset.value;
    const list = d[group];
    if (list.includes(value)) list.splice(list.indexOf(value), 1);
    else {
      list.push(value);
      // vegetarian / vegan can't be non-vegetarian at the same time
      if (group === "tags" && value === "nonveg") d.tags = d.tags.filter((t) => t === "nonveg" || t === "egg");
      if (group === "tags" && (value === "vegetarian" || value === "vegan")) d.tags = d.tags.filter((t) => t !== "nonveg");
    }
    form.dirty = true;
    $("#l-tags").innerHTML = chipGroup("tags", options.tags, d.tags);
    $("#l-allergens").innerHTML = chipGroup("allergens", options.allergens, d.allergens);
    $("#l-allergen-other").classList.toggle("hidden", !d.allergens.includes("Other"));
    updatePreview();
  }

  // Shrinks a chosen photo so it stays light in the browser
  function readPhoto(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("image"));
        img.onload = () => {
          const scale = Math.min(1, 900 / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function onPhotoChosen(fileInput) {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("photo", "Please choose an image file.");
    if (file.size > 10 * 1024 * 1024) return setError("photo", "That photo is too big. Please choose one under 10 MB.");
    try {
      form.data.image = await readPhoto(file);
      form.dirty = true;
      setError("photo", "");
      $("#l-photo").innerHTML = photoHtml(form.data);
      updatePreview();
    } catch (e) {
      setError("photo", "We couldn't read that photo. Try another one.");
    }
  }

  // --- saving ---

  function showErrors(errors) {
    document.querySelectorAll("[data-err]").forEach((slot) => setError(slot.dataset.err, errors[slot.dataset.err] || ""));
    const first = Object.keys(errors)[0];
    const target = first && document.querySelector(`[data-field="${first}"]`);
    if (target) {
      const control = target.querySelector("input, select, textarea");
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      if (control) control.focus({ preventScroll: true });
    }
  }

  function submitForm(kind) {
    const d = form.data;
    const errors = validate(d, kind !== "draft");
    if (Object.keys(errors).length) {
      showErrors(errors);
      showToast(kind === "draft" ? "Give it a name to save a draft." : "Please fix the highlighted fields.");
      return;
    }
    const clean = {
      ...d,
      name: d.name.trim(),
      originalPrice: hasNumber(d.originalPrice) ? Number(d.originalPrice) : null,
      price: hasNumber(d.price) ? Number(d.price) : null,
      quantity: hasNumber(d.quantity) ? Number(d.quantity) : null,
      emoji: undefined,
    };
    let record;
    if (form.mode === "edit") {
      record = findItem(form.id);
      const emoji = record.emoji;
      Object.assign(record, clean, { emoji });
      if (kind === "publish") record.status = "active";
      if (kind === "save" && record.status === "soldout" && record.quantity > 0) record.status = "active";
    } else {
      record = { ...clean, id: `l${nextId++}`, createdAt: Date.now(), reserved: 0, status: kind === "publish" ? "active" : "draft" };
      delete record.emoji;
      items.unshift(record);
    }
    persist();
    freshId = record.id;
    setTimeout(() => { if (freshId === record.id) freshId = null; }, 4000);
    view.q = "";
    view.cat = "all";
    if (kind === "publish") view.tab = "active";
    else if (kind === "draft") view.tab = "draft";
    form.dirty = false;
    location.hash = "#/listings";
    showToast(kind === "publish" ? "Listing published! It's now live for customers."
      : kind === "draft" ? "Draft saved. Publish it whenever you're ready." : "Changes saved.");
  }

  async function cancelForm(event) {
    event?.preventDefault();
    if (form?.dirty) {
      const yes = await confirmDialog({
        title: "Discard your changes?",
        text: "You have unsaved changes. If you leave now they will be lost.",
        confirmLabel: "Discard",
        danger: true,
      });
      if (!yes) return;
    }
    if (form) form.dirty = false;
    location.hash = "#/listings";
  }

  // ============================================================
  //  EVENTS (one listener each, shared by every control)
  // ============================================================

  document.addEventListener("click", (event) => {
    const target = event.target.closest("[data-l]");
    if (!target) return;
    const action = target.dataset.l;

    if (action === "tab") { view.tab = target.dataset.tab; return refreshList(); }
    if (action === "clear") {
      Object.assign(view, { tab: "all", q: "", cat: "all" });
      $("#l-search").value = "";
      document.querySelector('[data-lv="cat"]').value = "all";
      return refreshList();
    }
    if (action === "cancel") return cancelForm(event);
    if (action === "submit") return submitForm(target.dataset.kind);
    if (action === "chip") return toggleChip(target);
    if (action === "photo-remove") {
      form.data.image = null;
      form.dirty = true;
      $("#l-photo").innerHTML = photoHtml(form.data);
      return updatePreview();
    }
    const l = findItem(target.dataset.id);
    if (l) handleCardAction(action, l, target);
  });

  // Typing in the search box or changing the dropdowns on the list page
  document.addEventListener("input", (event) => {
    const lv = event.target.closest("[data-lv]");
    if (lv) {
      view[lv.dataset.lv] = lv.value;
      return refreshList();
    }
    const f = event.target.closest("[data-f]");
    if (f && form) onFormInput(f);
  });

  document.addEventListener("change", (event) => {
    if (event.target.id === "f-photo" && form) return onPhotoChosen(event.target);
    const f = event.target.closest("[data-f]");
    if (f && form && (f.tagName === "SELECT" || f.type === "radio" || f.type === "date" || f.type === "time")) onFormInput(f);
  });

  // Space / Enter on the photo area opens the file picker
  document.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches("label[for='f-photo']")) {
      event.preventDefault();
      $("#f-photo").click();
    }
  });

  // ---------- register with the router ----------

  // Used by the NGO bulk orders section: see how much is left, and take stock when food is handed over
  window.ListingsStock = {
    available: (id) => { const l = findItem(id); return l ? Number(l.quantity) || 0 : 0; },
    take(id, qty) {
      const l = findItem(id);
      if (!l) return;
      l.quantity = Math.max(0, (Number(l.quantity) || 0) - qty);
      l.reserved = (Number(l.reserved) || 0) + qty;
      if (l.quantity === 0 && l.status === "active") l.status = "soldout";
      persist();
    }
  };

  PAGE_RENDERERS.listings = (path) => (path.startsWith("new") || path.startsWith("edit") ? formPage(path) : listPage());
  EXTRA_LOADERS.push(loadListingsData);
})();
