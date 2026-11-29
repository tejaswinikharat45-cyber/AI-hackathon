// ============================================================
//  DOBARA PARTNER PORTAL - profile.js
//  The Profile section (#/profile): restaurant information,
//  location, operating hours, contact details, pickup preferences
//  and account settings, plus the profile completion indicator.
//
//  There is ONE restaurant profile: Store.profile() (js/store.js,
//  saved in localStorage). This file edits it, and also keeps the
//  rest of the portal in step with it: applyProfileData() and
//  applyProfileDom() (called from app.js renderChrome) copy the
//  restaurant name and logo into the sidebar and the restaurant
//  selector. Nothing is duplicated.
//  Phone / email verification and password change are simulated.
//  Needs app.js and store.js first.
// ============================================================
const DEMO_VERIFICATION_CODE = "123456";

// ---------- shared profile -> rest of the portal ----------

function applyProfileData() {
  if (typeof Store === "undefined" || !Store.profile() || typeof RESTAURANTS === "undefined" || !RESTAURANTS) return;
  RESTAURANTS[0].name = Store.profile().name;     // currentRestaurant is this same object
}

function applyProfileDom() {
  if (typeof Store === "undefined" || !Store.profile()) return;
  const p = Store.profile();
  const strong = document.querySelector(".identity-text strong");
  if (strong) strong.textContent = p.name;
  const span = document.querySelector(".identity-text span");
  if (span) span.textContent = `Partner since ${new Date(p.account.memberSince).getFullYear()}`;
  const identity = document.querySelector(".identity");
  if (identity) identity.dataset.tip = p.name;
  document.querySelectorAll(".identity img.avatar").forEach((img) => { img.src = p.logo || "assets/bakehouse.svg"; });
  // the restaurant selector shows the logo only for the restaurant this profile belongs to
  const isMain = typeof currentRestaurant === "undefined" || !currentRestaurant || currentRestaurant.id === RESTAURANTS[0].id;
  document.querySelectorAll(".selector-btn img.avatar").forEach((img) => { img.src = isMain && p.logo ? p.logo : "assets/bakehouse.svg"; });
}

(function () {
  const S = Store;

  const TYPES = ["Restaurant", "Bakery", "Cafe", "Cloud Kitchen", "Fast Food", "Other"];
  const CUISINES = ["Indian", "South Indian", "North Indian", "Chinese", "Italian", "Bakery", "Desserts", "Cafe", "Fast Food", "Other"];
  const DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];
  const NOTIFS = [
    ["newOrders", "New order notifications", "A new order arrives"],
    ["orderUpdates", "Order status updates", "An order moves forward or is completed"],
    ["deliveryArrival", "Delivery partner arrival", "A partner is assigned or arrives"],
    ["deliveryIssues", "Delivery issues", "Dobara reports a delay or issue"],
    ["payouts", "Payout updates", "A payout changes status"],
    ["tickets", "Support ticket updates", "A ticket gets a reply"],
  ];

  // The form sections. "path" is where the value lives in the shared profile.
  const SECTIONS = {
    info: {
      title: "Restaurant Information", saved: "Restaurant information saved.",
      fields: [
        { path: "name", label: "Restaurant name", type: "text", required: true, max: 60 },
        { path: "type", label: "Restaurant type", type: "select", options: TYPES, required: true },
        { path: "description", label: "About the restaurant", type: "textarea", max: 300, hint: "A short description customers may see." },
        { path: "cuisines", label: "Cuisine type", type: "tags", required: true },
        { path: "contactPerson", label: "Contact person", type: "text", required: true, max: 60 },
        { path: "phone", label: "Primary phone number", type: "tel", required: true, placeholder: "+91 98765 43210" },
        { path: "email", label: "Email address", type: "email", required: true },
      ],
    },
    location: {
      title: "Location & Address", saved: "Address saved.",
      fields: [
        { path: "address.street", label: "Street address", type: "text", required: true, max: 100, full: true },
        { path: "address.area", label: "Area / locality", type: "text", required: true, max: 60 },
        { path: "address.city", label: "City", type: "text", required: true, max: 40 },
        { path: "address.state", label: "State", type: "text", required: true, max: 40 },
        { path: "address.pin", label: "PIN code", type: "text", required: true, inputmode: "numeric", max: 6 },
        { path: "address.landmark", label: "Landmark", type: "text", max: 80, full: true },
        { path: "address.pickupInstructions", label: "Pickup instructions", type: "textarea", max: 200, full: true, hint: "How customers find the pickup point." },
      ],
    },
    contact: {
      title: "Contact Details", saved: "Contact details saved.",
      fields: [
        { path: "contactPerson", label: "Primary contact person", type: "text", required: true, max: 60 },
        { path: "phone", label: "Phone", type: "tel", required: true, placeholder: "+91 98765 43210" },
        { path: "email", label: "Email", type: "email", required: true },
        { path: "secondary.name", label: "Secondary contact name", type: "text", max: 60, group: "Secondary contact (optional)" },
        { path: "secondary.phone", label: "Secondary phone", type: "tel" },
        { path: "secondary.email", label: "Secondary email", type: "email" },
      ],
    },
    pickup: {
      title: "Pickup Preferences", saved: "Pickup preferences saved.",
      fields: [
        { path: "pickup.partnerInstructions", label: "Pickup instructions for delivery partners", type: "textarea", required: true, max: 200, full: true, placeholder: "e.g. Pickup at the main counter. Please use the side entrance." },
        { path: "pickup.collectFrom", label: "Where food should be collected", type: "text", max: 80, placeholder: "e.g. Main counter" },
        { path: "pickup.handoverLocation", label: "Preferred handover location", type: "text", max: 80, placeholder: "e.g. Reception desk" },
      ],
    },
  };

  const editing = {};      // section key -> draft values while that section is being edited
  const hoursDraft = { on: false, data: null, same: false, errors: {} };
  const errors = {};       // section key -> { path: message }

  // ---------- helpers ----------

  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const getPath = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
  function setPath(obj, path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    const target = keys.reduce((o, k) => (o[k] = o[k] || {}), obj);
    target[last] = value;
  }
  const page = () => $("#pf-page");

  const phoneDigits = (v) => String(v || "").replace(/[\s-]/g, "").replace(/^\+91/, "").replace(/^0/, "");
  const validPhone = (v) => /^[6-9]\d{9}$/.test(phoneDigits(v));
  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());
  const formatPhone = (v) => { const d = phoneDigits(v); return `+91 ${d.slice(0, 5)} ${d.slice(5)}`; };
  const norm = (v) => String(v || "").replace(/\s/g, "").toLowerCase();

  const fmtLong = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  function fmt12(hhmm) {
    if (!hhmm) return "";
    const [h, m] = hhmm.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }

  // ---------- completion (always calculated from the profile) ----------

  function completionItems() {
    const p = S.profile();
    const filled = (v) => String(v || "").trim().length > 0;
    return [
      { label: "Restaurant name", ok: filled(p.name), section: "info" },
      { label: "Restaurant type", ok: TYPES.includes(p.type), section: "info" },
      { label: "About the restaurant", ok: filled(p.description), section: "info" },
      { label: "Cuisine type", ok: p.cuisines.length > 0, section: "info" },
      { label: "Contact person", ok: filled(p.contactPerson), section: "contact" },
      { label: "Phone number", ok: validPhone(p.phone), section: "contact" },
      { label: "Email address", ok: validEmail(p.email), section: "contact" },
      { label: "Street address", ok: filled(p.address.street), section: "location" },
      { label: "Area / locality", ok: filled(p.address.area), section: "location" },
      { label: "City", ok: filled(p.address.city), section: "location" },
      { label: "State", ok: filled(p.address.state), section: "location" },
      { label: "PIN code", ok: /^\d{6}$/.test(p.address.pin || ""), section: "location" },
      { label: "Operating hours", ok: DAYS.some(([k]) => p.hours[k] && p.hours[k].open && p.hours[k].from && p.hours[k].to), section: "hours" },
      { label: "Pickup instructions for delivery partners", ok: filled(p.pickup.partnerInstructions), section: "pickup" },
    ];
  }

  function completion() {
    const items = completionItems();
    const done = items.filter((i) => i.ok).length;
    return { items, done, total: items.length, percent: Math.round((done / items.length) * 100) };
  }

  // Is the restaurant open right now? (from the saved hours)
  function openNow() {
    const now = new Date();
    const key = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][now.getDay()];
    const h = S.profile().hours[key];
    if (!h || !h.open) return { open: false, text: "Closed today" };
    const mins = now.getHours() * 60 + now.getMinutes();
    const [fh, fm] = h.from.split(":").map(Number), [th, tm] = h.to.split(":").map(Number);
    return mins >= fh * 60 + fm && mins < th * 60 + tm ? { open: true, text: `Open now · closes ${fmt12(h.to)}` } : { open: false, text: `Closed now · ${mins < fh * 60 + fm ? `opens ${fmt12(h.from)}` : "closed for today"}` };
  }

  // ============================================================
  //  PAGE PIECES
  // ============================================================

  function headerHtml() {
    const p = S.profile();
    const o = openNow();
    return `
      <div class="pf-hero">
        <div class="pf-logo-wrap">
          <img class="pf-logo" src="${p.logo || "assets/bakehouse.svg"}" alt="${esc(p.name)} logo">
          <button type="button" class="pf-logo-btn" data-p="logo" aria-label="Change logo">${icon("i-camera")}</button>
        </div>
        <div class="pf-hero-text">
          <h1>${esc(p.name)}</h1>
          <p class="pf-type">${esc(p.type)} · ${esc(p.cuisines.join(", ") || "No cuisine yet")}</p>
          <div class="pf-chips">
            <span class="pf-chip">ID ${esc(p.id)}</span>
            <span class="pf-chip ok">${esc(p.account.status)}</span>
            <span class="pf-chip">Member since ${new Date(p.account.memberSince).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span>
            <span class="pf-chip ${o.open ? "open" : ""}">${o.text}</span>
          </div>
        </div>
        <button type="button" class="btn btn-primary pf-editbtn" data-p="edit" data-sec="info">${icon("i-edit")} Edit Profile</button>
      </div>`;
  }

  function completionHtml() {
    const c = completion();
    const missing = c.items.filter((i) => !i.ok);
    return `
      <div class="pf-comp">
        <div class="pf-comp-top">
          <div class="pf-ring" style="--p:${c.percent}"><b>${c.percent}%</b></div>
          <div><h2>Your profile is ${c.percent}% complete.</h2>
            <p>${missing.length ? `${c.done} of ${c.total} details added. ${missing.length} to go.` : "Everything is filled in. Nice work."}</p></div>
        </div>
        ${missing.length ? `<ul class="pf-missing">${missing.map((m) => `<li><span>${esc(m.label)}</span><button type="button" class="pf-add" data-p="complete" data-sec="${m.section}">Add</button></li>`).join("")}</ul>` : ""}
      </div>`;
  }

  // ---------- generic sections ----------

  function viewValue(f, p) {
    const v = getPath(p, f.path);
    if (f.type === "tags") return v.length ? v.map((c) => `<span class="pf-tag">${esc(c)}</span>`).join("") : `<span class="pf-empty">Not added</span>`;
    if (!String(v || "").trim()) return `<span class="pf-empty">Not added</span>`;
    let extra = "";
    if (f.path === "phone") extra = p.verified.phone ? ` <span class="pf-ver">Verified (demo)</span>` : ` <span class="pf-ver no">Not verified</span>`;
    if (f.path === "email") extra = p.verified.email ? ` <span class="pf-ver">Verified (demo)</span>` : ` <span class="pf-ver no">Not verified</span>`;
    return `${esc(v)}${extra}`;
  }

  function fieldEdit(sec, f, draft) {
    const id = `pf-${sec}-${f.path.replace(/\./g, "-")}`;
    const v = draft[f.path];
    const err = (errors[sec] || {})[f.path] || "";
    let control = "";
    if (f.type === "select") {
      control = `<select class="pf-input" id="${id}" data-pf="${sec}|${f.path}">${f.options.map((o) => `<option ${v === o ? "selected" : ""}>${o}</option>`).join("")}</select>`;
    } else if (f.type === "textarea") {
      control = `<textarea class="pf-input" id="${id}" data-pf="${sec}|${f.path}" rows="3" maxlength="${f.max || 300}" placeholder="${esc(f.placeholder || "")}">${esc(v)}</textarea>`;
    } else if (f.type === "tags") {
      control = `<div class="pf-tagpick" id="${id}">${CUISINES.map((c) => `<button type="button" class="pf-pick ${v.includes(c) ? "on" : ""}" data-p="cuisine" data-sec="${sec}" data-value="${c}" aria-pressed="${v.includes(c)}">${c}</button>`).join("")}</div>`;
    } else {
      control = `<input class="pf-input" id="${id}" type="${f.type === "tel" ? "tel" : f.type}" data-pf="${sec}|${f.path}" value="${esc(v)}" maxlength="${f.max || 80}" ${f.inputmode ? `inputmode="${f.inputmode}"` : ""} placeholder="${esc(f.placeholder || "")}">`;
    }
    return `
      <div class="pf-field ${f.full ? "full" : ""} ${err ? "invalid" : ""}">
        <label for="${id}">${f.label}${f.required ? "" : ` <em>optional</em>`}</label>
        ${control}
        ${f.hint ? `<p class="pf-hint">${f.hint}</p>` : ""}
        <p class="pf-error" role="alert">${esc(err)}</p>
      </div>`;
  }

  function mapPreview() {
    const a = S.profile().address;
    return `
      <div class="pf-map">
        <svg viewBox="0 0 320 130" role="img" aria-label="Illustrative map preview">
          <rect width="320" height="130" fill="#FBE0B0"/>
          <rect x="214" y="10" width="80" height="34" rx="9" fill="#DDE7B9"/><rect x="26" y="86" width="70" height="30" rx="9" fill="#DDE7B9"/>
          <g stroke="#FDF6EB" stroke-width="10" fill="none" stroke-linecap="round"><path d="M-10 46 C80 58 150 28 340 44"/><path d="M130 -10 C140 50 116 90 142 140"/><path d="M-10 100 C100 92 210 114 340 90"/></g>
          <g transform="translate(160 62)"><circle r="20" fill="#F56806" opacity=".18"/><path d="M0 -22c-9 0-16 7-16 16 0 12 16 28 16 28s16-16 16-28c0-9-7-16-16-16z" fill="#F56806"/><circle cy="-6" r="6" fill="#FDF6EB"/></g>
        </svg>
        <span class="pf-map-tag">Illustrative preview</span>
      </div>
      <p class="pf-hint">${esc([a.street, a.area, a.city, a.state, a.pin].filter(Boolean).join(", "))}. No maps service is connected, so this is not a real map.</p>`;
  }

  function sectionHtml(key) {
    const def = SECTIONS[key];
    const p = S.profile();
    const draft = editing[key];
    let lastGroup = "";
    const rows = def.fields.map((f) => {
      const group = f.group && f.group !== lastGroup ? (lastGroup = f.group, `<h4 class="pf-group ${draft ? "wide" : ""}">${f.group}</h4>`) : "";
      return draft ? group + fieldEdit(key, f, draft)
        : `${group}<div class="pf-row ${f.full || f.type === "textarea" || f.type === "tags" ? "full" : ""}"><dt>${f.label}</dt><dd>${viewValue(f, p)}</dd></div>`;
    }).join("");
    return `
      <div class="pf-card-head">
        <h2>${def.title}</h2>
        ${draft ? "" : `<button type="button" class="btn btn-soft pf-edit" data-p="edit" data-sec="${key}">${icon("i-edit")} Edit</button>`}
      </div>
      ${draft ? `<form class="pf-form" data-pform="${key}" novalidate autocomplete="off"><div class="pf-grid">${rows}</div>
          <div class="pf-actions"><button type="button" class="btn btn-soft" data-p="cancel" data-sec="${key}">Cancel</button><button type="submit" class="btn btn-primary">Save</button></div></form>`
        : `<dl class="pf-grid view">${rows}</dl>`}
      ${key === "location" && !draft ? mapPreview() : ""}`;
  }

  // ---------- operating hours ----------

  function hoursHtml() {
    const p = S.profile();
    const draft = hoursDraft.on;
    const data = draft ? hoursDraft.data : p.hours;
    const rows = DAYS.map(([k, name]) => {
      const h = data[k];
      const err = hoursDraft.errors[k] || "";
      return draft ? `
        <div class="pf-hrow ${err ? "invalid" : ""}">
          <span class="pf-hday">${name}</span>
          <label class="pf-switch" aria-label="${name} open"><input type="checkbox" data-ph="${k}|open" ${h.open ? "checked" : ""}><i></i><b>${h.open ? "Open" : "Closed"}</b></label>
          <div class="pf-htimes ${h.open ? "" : "off"}">
            <input type="time" class="pf-input" data-ph="${k}|from" value="${h.from}" aria-label="${name} opening time" ${h.open ? "" : "disabled"}>
            <span>to</span>
            <input type="time" class="pf-input" data-ph="${k}|to" value="${h.to}" aria-label="${name} closing time" ${h.open ? "" : "disabled"}>
          </div>
          <button type="button" class="pf-copy" data-p="copyhours" data-day="${k}">Copy to…</button>
          ${err ? `<p class="pf-error full">${esc(err)}</p>` : ""}
        </div>`
        : `<div class="pf-hrow view"><span class="pf-hday">${name}</span><span class="pf-hval ${h.open ? "" : "closed"}">${h.open ? `${fmt12(h.from)} – ${fmt12(h.to)}` : "Closed"}</span></div>`;
    }).join("");
    return `
      <div class="pf-card-head">
        <h2>Operating Hours</h2>
        ${draft ? "" : `<button type="button" class="btn btn-soft pf-edit" data-p="edit" data-sec="hours">${icon("i-edit")} Edit</button>`}
      </div>
      ${draft ? `<label class="pf-same"><input type="checkbox" data-p="same" ${hoursDraft.same ? "checked" : ""}> Use the same hours every day <small>Copies the first open day to all days and keeps them in step.</small></label>` : ""}
      <div class="pf-hours">${rows}</div>
      ${draft ? `<div class="pf-actions"><button type="button" class="btn btn-soft" data-p="cancelhours">Cancel</button><button type="button" class="btn btn-primary" data-p="savehours">Save hours</button></div>` : ""}`;
  }

  // ---------- account settings ----------

  function accountHtml() {
    const p = S.profile();
    const c = completion();
    return `
      <div class="pf-card-head"><h2>Account Settings</h2></div>
      <div class="pf-acc">
        <section>
          <h3>Login information</h3>
          <dl class="pf-grid view one">
            <div class="pf-row"><dt>Login email</dt><dd>${esc(p.account.loginEmail)}</dd></div>
            <div class="pf-row"><dt>Password</dt><dd>•••••••• <span class="pf-empty">${p.account.passwordChangedAt ? `Changed ${fmtLong(p.account.passwordChangedAt)}` : "Never changed in this demo"}</span></dd></div>
          </dl>
          <button type="button" class="btn btn-soft" data-p="password">Change password</button>
        </section>
        <section>
          <h3>Account status</h3>
          <dl class="pf-grid view one">
            <div class="pf-row"><dt>Account</dt><dd><span class="pf-chip ok">${esc(p.account.status)}</span></dd></div>
            <div class="pf-row"><dt>Phone and email (demo)</dt><dd>${p.verified.phone && p.verified.email ? "Both verified" : p.verified.phone ? "Phone verified, email not verified" : p.verified.email ? "Email verified, phone not verified" : "Not verified"}</dd></div>
            <div class="pf-row"><dt>Business verification</dt><dd>${esc(p.account.businessVerification)}</dd></div>
            <div class="pf-row"><dt>Profile completion</dt><dd>${c.percent}%</dd></div>
          </dl>
          <p class="pf-hint">These are sample values. No identity, payment or business verification is performed in this prototype.</p>
        </section>
        <section class="wide">
          <h3>Notifications</h3>
          <ul class="pf-notifs">${NOTIFS.map(([k, label, note]) => `
            <li><div><strong>${label}</strong><small>${note}</small></div>
              <label class="pf-switch only"><input type="checkbox" data-pn="${k}" ${p.notifications[k] !== false ? "checked" : ""} aria-label="${label}"><i></i></label></li>`).join("")}</ul>
          <p class="pf-hint">Preferences are saved straight away. They control the pop-up messages in this prototype.</p>
        </section>
      </div>`;
  }

  // ---------- the page ----------

  const NAV = [["info", "Restaurant"], ["location", "Location"], ["hours", "Hours"], ["contact", "Contact"], ["pickup", "Pickup"], ["account", "Account"]];

  function profilePage() {
    // always start with nothing in edit mode
    Object.keys(editing).forEach((k) => delete editing[k]);
    Object.keys(errors).forEach((k) => delete errors[k]);
    Object.assign(hoursDraft, { on: false, data: null, same: false, errors: {} });
    return `
      <div class="pf-page" id="pf-page">
        <section class="card pf-top" id="pf-top">
          <div id="pf-header">${headerHtml()}</div>
          <div id="pf-comp">${completionHtml()}</div>
        </section>
        <nav class="pf-nav" aria-label="Profile sections">${NAV.map(([k, l]) => `<button type="button" data-p="goto" data-sec="${k}">${l}</button>`).join("")}</nav>
        ${["info", "location", "hours", "contact", "pickup", "account"].map((k) => `<section class="card pf-card" id="pf-sec-${k}">${k === "hours" ? hoursHtml() : k === "account" ? accountHtml() : sectionHtml(k)}</section>`).join("")}
      </div>`;
  }

  function renderTop() {
    $("#pf-header").innerHTML = headerHtml();
    $("#pf-comp").innerHTML = completionHtml();
  }

  function renderSection(key) {
    const el = $(`#pf-sec-${key}`);
    if (!el) return;
    el.innerHTML = key === "hours" ? hoursHtml() : key === "account" ? accountHtml() : sectionHtml(key);
  }

  // After anything is saved: refresh this page and the rest of the portal
  function afterSave(sections) {
    applyProfileData();
    renderChrome();
    renderTop();
    sections.forEach(renderSection);
    renderSection("account");
  }

  // ============================================================
  //  EDITING
  // ============================================================

  function startEdit(key) {
    if (key === "hours") {
      Object.assign(hoursDraft, { on: true, data: clone(S.profile().hours), same: false, errors: {} });
    } else {
      const p = S.profile();
      editing[key] = {};
      SECTIONS[key].fields.forEach((f) => { editing[key][f.path] = clone(getPath(p, f.path)) ?? (f.type === "tags" ? [] : ""); });
      errors[key] = {};
    }
    renderSection(key);
  }

  function cancelEdit(key) {
    if (key === "hours") Object.assign(hoursDraft, { on: false, data: null, same: false, errors: {} });
    else { delete editing[key]; delete errors[key]; }
    renderSection(key);
  }

  function goTo(key) {
    const el = $(`#pf-sec-${key}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validate(key, draft) {
    const e = {};
    SECTIONS[key].fields.forEach((f) => {
      const v = draft[f.path];
      const text = Array.isArray(v) ? v : String(v || "").trim();
      if (f.required && (Array.isArray(text) ? !text.length : !text)) { e[f.path] = f.type === "tags" ? "Choose at least one cuisine." : "This is required."; return; }
      if (!text.length) return;
      if (f.path === "name" && text.length < 2) e[f.path] = "Enter at least 2 characters.";
      if ((f.path === "phone" || f.path === "secondary.phone") && !validPhone(text)) e[f.path] = "Enter a valid 10-digit mobile number.";
      if ((f.path === "email" || f.path === "secondary.email") && !validEmail(text)) e[f.path] = "Enter a valid email address.";
      if (f.path === "address.pin" && !/^\d{6}$/.test(text)) e[f.path] = "PIN code must be 6 digits.";
    });
    return e;
  }

  async function saveSection(key) {
    const draft = editing[key];
    const found = validate(key, draft);
    errors[key] = found;
    if (Object.keys(found).length) {
      renderSection(key);
      const first = SECTIONS[key].fields.find((f) => found[f.path]);
      const el = first && document.getElementById(`pf-${key}-${first.path.replace(/\./g, "-")}`);
      if (el) { el.scrollIntoView({ block: "center" }); el.focus?.({ preventScroll: true }); }
      return showToast("Please fix the highlighted fields.");
    }
    const p = S.profile();
    // changed phone or email: simulated verification first
    const verifyNow = [];
    if (draft.phone !== undefined && norm(formatPhone(draft.phone)) !== norm(p.phone)) verifyNow.push(["phone", formatPhone(draft.phone)]);
    if (draft.email !== undefined && norm(draft.email) !== norm(p.email)) verifyNow.push(["email", draft.email.trim()]);
    for (const [kind, value] of verifyNow) {
      if (!(await verifyDialog(kind, value))) return showToast("Verification cancelled. Your changes were not saved.");
    }
    const patch = {};
    SECTIONS[key].fields.forEach((f) => {
      let v = draft[f.path];
      if (typeof v === "string") v = v.trim();
      if (f.path === "phone" || f.path === "secondary.phone") v = v ? formatPhone(v) : "";
      const top = f.path.split(".")[0];
      if (f.path.includes(".")) { patch[top] = patch[top] || {}; setPath(patch, f.path, v); } else patch[f.path] = v;
    });
    if (verifyNow.some(([k]) => k === "phone")) patch.verified = { ...p.verified, phone: true };
    if (verifyNow.some(([k]) => k === "email")) patch.verified = { ...(patch.verified || p.verified), email: true };
    S.saveProfile(patch);
    delete editing[key]; delete errors[key];
    afterSave(["info", "location", "contact", "pickup"]);
    showToast(SECTIONS[key].saved);
  }

  // ---------- hours ----------

  function validateHours() {
    const e = {};
    DAYS.forEach(([k, name]) => {
      const h = hoursDraft.data[k];
      if (!h.open) return;
      if (!h.from || !h.to) e[k] = `${name}: set an opening and closing time.`;
      else if (h.to <= h.from) e[k] = `${name}: closing time must be after opening time.`;
    });
    return e;
  }

  function saveHours() {
    hoursDraft.errors = validateHours();
    if (Object.keys(hoursDraft.errors).length) { renderSection("hours"); return showToast("Please fix the highlighted days."); }
    if (!DAYS.some(([k]) => hoursDraft.data[k].open)) {
      if (!window.confirm("Every day is set to Closed. Save anyway?")) return;
    }
    S.saveProfile({ hours: hoursDraft.data });
    Object.assign(hoursDraft, { on: false, data: null, same: false, errors: {} });
    afterSave(["hours"]);
    showToast("Operating hours saved.");
  }

  function copyHoursDialog(fromDay) {
    const src = hoursDraft.data[fromDay];
    const dialog = document.createElement("dialog");
    dialog.className = "pf-modal";
    dialog.innerHTML = `
      <form method="dialog">
        <h2>Copy ${DAYS.find((d) => d[0] === fromDay)[1]}'s hours</h2>
        <p class="pf-sub">${src.open ? `${fmt12(src.from)} – ${fmt12(src.to)}` : "Closed"}. Choose the days to copy them to.</p>
        <div class="pf-checks">${DAYS.filter(([k]) => k !== fromDay).map(([k, n]) => `<label><input type="checkbox" value="${k}"><span>${n}</span></label>`).join("")}</div>
        <div class="pf-modal-actions"><button class="btn btn-soft" value="cancel">Cancel</button><button class="btn btn-primary" value="ok">Copy hours</button></div>
      </form>`;
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close("cancel"); });
    dialog.addEventListener("close", () => {
      if (dialog.returnValue === "ok") {
        const days = [...dialog.querySelectorAll("input:checked")].map((i) => i.value);
        days.forEach((d) => { hoursDraft.data[d] = { ...src }; });
        renderSection("hours");
        showToast(days.length ? `Hours copied to ${days.length} day${days.length === 1 ? "" : "s"}.` : "No days chosen.");
      }
      dialog.remove();
    });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  // ---------- simulated verification, password and logo ----------

  function makeDialog(html) {
    const dialog = document.createElement("dialog");
    dialog.className = "pf-modal";
    dialog.innerHTML = html;
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close("cancel"); });
    document.body.appendChild(dialog);
    return dialog;
  }

  // Pretend verification. No code is really sent.
  function verifyDialog(kind, value) {
    return new Promise((resolve) => {
      const dialog = makeDialog(`
        <form method="dialog" novalidate>
          <h2>Verify your ${kind}</h2>
          <p class="pf-sub">Verification code sent to <strong>${esc(value)}</strong>.</p>
          <span class="pf-demo-tag">Demo only</span>
          <p class="pf-hint">No code was really sent. Enter <strong>${DEMO_VERIFICATION_CODE}</strong> to continue.</p>
          <div class="pf-field"><label for="pf-code">6-digit code</label><input class="pf-input" id="pf-code" inputmode="numeric" maxlength="6" autocomplete="off"><p class="pf-error" id="pf-code-error" role="alert"></p></div>
          <div class="pf-modal-actions"><button class="btn btn-soft" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="ok">Verify</button></div>
        </form>`);
      dialog.querySelector("form").addEventListener("submit", (e) => {
        if (e.submitter && e.submitter.value === "cancel") return;
        if (dialog.querySelector("#pf-code").value.trim() !== DEMO_VERIFICATION_CODE) { e.preventDefault(); dialog.querySelector("#pf-code-error").textContent = "That code isn't right. Try the demo code."; }
      });
      dialog.addEventListener("close", () => { resolve(dialog.returnValue === "ok"); dialog.remove(); });
      dialog.showModal();
      dialog.querySelector("#pf-code").focus();
    });
  }

  // Pretend password change. The passwords are never stored or shown.
  function passwordDialog() {
    const dialog = makeDialog(`
      <form method="dialog" novalidate>
        <h2>Change password</h2>
        <span class="pf-demo-tag">Demo only</span>
        <p class="pf-hint">Nothing you type here is stored or sent.</p>
        <div class="pf-field"><label for="pf-pw0">Current password</label><input class="pf-input" id="pf-pw0" type="password" autocomplete="off"></div>
        <div class="pf-field"><label for="pf-pw1">New password</label><input class="pf-input" id="pf-pw1" type="password" autocomplete="off"><p class="pf-hint">At least 8 characters, with a letter and a number.</p></div>
        <div class="pf-field"><label for="pf-pw2">Confirm new password</label><input class="pf-input" id="pf-pw2" type="password" autocomplete="off"></div>
        <p class="pf-error" id="pf-pw-error" role="alert"></p>
        <div class="pf-modal-actions"><button class="btn btn-soft" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="ok">Update password</button></div>
      </form>`);
    dialog.querySelector("form").addEventListener("submit", (e) => {
      if (e.submitter && e.submitter.value === "cancel") return;
      const a = dialog.querySelector("#pf-pw0").value, b = dialog.querySelector("#pf-pw1").value, c = dialog.querySelector("#pf-pw2").value;
      const msg = !a ? "Enter your current password."
        : b.length < 8 || !/[A-Za-z]/.test(b) || !/\d/.test(b) ? "The new password needs 8+ characters, a letter and a number."
        : b === a ? "The new password must be different."
        : b !== c ? "The two new passwords don't match." : "";
      if (msg) { e.preventDefault(); dialog.querySelector("#pf-pw-error").textContent = msg; return; }
      S.saveProfile({ account: { passwordChangedAt: Date.now() } });
      renderSection("account");
      showToast("Password updated (demo). Nothing was stored.");
    });
    dialog.addEventListener("close", () => dialog.remove());
    dialog.showModal();
    dialog.querySelector("#pf-pw0").focus();
  }

  function readLogo(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("image"));
        img.onload = () => {
          const size = 256, scale = Math.min(1, size / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/png"));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function logoDialog() {
    let pending = S.profile().logo;
    const dialog = makeDialog(`
      <form method="dialog">
        <h2>Restaurant logo</h2>
        <div class="pf-logo-edit"><img id="pf-logo-prev" alt="Logo preview" src="${pending || "assets/bakehouse.svg"}"><p class="pf-hint" id="pf-logo-note">${pending ? "Your uploaded logo." : "The default logo is showing."}</p></div>
        <p class="pf-error" id="pf-logo-error" role="alert"></p>
        <div class="pf-logo-btns">
          <label class="btn btn-soft" for="pf-logo-file" tabindex="0" role="button">${icon("i-camera")} ${pending ? "Replace" : "Upload"} photo</label>
          <button type="button" class="btn btn-soft" id="pf-logo-remove">${icon("i-trash")} Remove</button>
        </div>
        <input type="file" id="pf-logo-file" class="sr-only" accept="image/*">
        <div class="pf-modal-actions"><button class="btn btn-soft" value="cancel">Cancel</button><button class="btn btn-primary" value="ok">Save logo</button></div>
      </form>`);
    const prev = dialog.querySelector("#pf-logo-prev"), note = dialog.querySelector("#pf-logo-note"), err = dialog.querySelector("#pf-logo-error");
    dialog.querySelector("#pf-logo-file").addEventListener("change", async (e) => {
      const file = e.target.files[0]; e.target.value = "";
      if (!file) return;
      if (!file.type.startsWith("image/")) { err.textContent = "Please choose an image file."; return; }
      if (file.size > 5 * 1048576) { err.textContent = "That image is over 5 MB. Please choose a smaller one."; return; }
      try { pending = await readLogo(file); err.textContent = ""; prev.src = pending; note.textContent = "New logo ready to save."; } catch (x) { err.textContent = "We couldn't read that image."; }
    });
    dialog.querySelector("#pf-logo-remove").addEventListener("click", () => { pending = null; prev.src = "assets/bakehouse.svg"; note.textContent = "Logo removed. The default will show."; });
    dialog.addEventListener("close", () => {
      if (dialog.returnValue === "ok") {
        S.saveProfile({ logo: pending });
        afterSave([]);
        showToast(pending ? "Logo updated." : "Logo removed.");
      }
      dialog.remove();
    });
    dialog.showModal();
  }

  // ============================================================
  //  EVENTS
  // ============================================================

  document.addEventListener("click", (event) => {
    if (!page()) return;
    const c = event.target.closest("[data-p]");
    if (!c) return;
    const action = c.dataset.p;
    const sec = c.dataset.sec;
    if (action === "edit") { startEdit(sec); return goTo(sec); }
    if (action === "cancel") return cancelEdit(sec);
    if (action === "complete") { if ((sec === "hours" && !hoursDraft.on) || (sec !== "hours" && sec !== "account" && !editing[sec])) startEdit(sec); return goTo(sec); }
    if (action === "goto") return goTo(sec);
    if (action === "logo") return logoDialog();
    if (action === "password") return passwordDialog();
    if (action === "cuisine") {
      const list = editing[sec].cuisines;
      const v = c.dataset.value;
      if (list.includes(v)) list.splice(list.indexOf(v), 1); else list.push(v);
      delete (errors[sec] || {}).cuisines;
      return renderSection(sec);
    }
    if (action === "copyhours") return copyHoursDialog(c.dataset.day);
    if (action === "cancelhours") return cancelEdit("hours");
    if (action === "savehours") return saveHours();
  });

  document.addEventListener("submit", (event) => {
    const form = event.target.closest?.("[data-pform]");
    if (!form || !page()) return;
    event.preventDefault();
    saveSection(form.dataset.pform);
  });

  document.addEventListener("input", (event) => {
    if (!page()) return;
    const pf = event.target.closest?.("[data-pf]");
    if (pf) {
      const [sec, path] = pf.dataset.pf.split("|");
      if (editing[sec]) {
        editing[sec][path] = pf.value;
        if (errors[sec] && errors[sec][path]) { delete errors[sec][path]; pf.closest(".pf-field").classList.remove("invalid"); const slot = pf.closest(".pf-field").querySelector(".pf-error"); if (slot) slot.textContent = ""; }
      }
      return;
    }
    const ph = event.target.closest?.("[data-ph]");
    if (ph && hoursDraft.on) {
      const [day, field] = ph.dataset.ph.split("|");
      const h = hoursDraft.data[day];
      if (field === "open") { h.open = ph.checked; if (h.open && !h.from) { h.from = "09:00"; h.to = "21:00"; } }
      else h[field] = ph.value;
      if (hoursDraft.same) DAYS.forEach(([k]) => { hoursDraft.data[k] = { ...h }; });
      delete hoursDraft.errors[day];
      if (field === "open" || hoursDraft.same) renderSection("hours");
    }
    const same = event.target.closest?.('[data-p="same"]');
    if (same && hoursDraft.on) {
      hoursDraft.same = same.checked;
      if (same.checked) {
        const src = DAYS.map(([k]) => hoursDraft.data[k]).find((h) => h.open) || hoursDraft.data.mon;
        DAYS.forEach(([k]) => { hoursDraft.data[k] = { ...src }; });
      }
      renderSection("hours");
    }
  });

  // notification toggles save straight away
  document.addEventListener("change", (event) => {
    const pn = event.target.closest?.("[data-pn]");
    if (!pn || !page()) return;
    S.saveProfile({ notifications: { [pn.dataset.pn]: pn.checked } });
    showToast("Notification preference saved.");
  });

  document.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.("label[for='pf-logo-file']")) { event.preventDefault(); document.getElementById("pf-logo-file").click(); }
  });

  // ---------- register with the router ----------

  PAGE_RENDERERS.profile = profilePage;
  window.DobaraProfile = { completion, completionItems, openNow, validPhone, validEmail };
})();
