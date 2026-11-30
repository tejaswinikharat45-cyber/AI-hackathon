// ============================================================
//  DOBARA DELIVERY PARTNER ONBOARDING - dp-ui.js
//  Small reusable pieces that return HTML: icons, form fields,
//  status chips, document cards, the hero illustration, toasts.
// ============================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ico = (n, c = "") => `<svg class="ico ${c}" aria-hidden="true"><use href="#${n}"/></svg>`;

DP.fmt = {
  date: (ts) => (ts ? new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"),
  dateTime: (ts) => (ts ? new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—"),
  phone: (cc, m) => `${cc} ${String(m).slice(0, 5)} ${String(m).slice(5)}`.trim(),
  size: (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB"),
};

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
}

// ---------- path based values for form fields ----------
// Paths: personal.x / vehicle.x / payment.x (saved), mem.x and reg.x (memory only), dev.x
DP.val = {
  get(path) {
    const [root, key] = path.split(".");
    if (root === "mem") return DP.mem[key];
    if (root === "reg") return (DP.mem.reg || {})[key];
    const a = DP.Store.acct();
    return a && a.app[root] ? a.app[root][key] : undefined;
  },
  set(path, v) {
    const [root, key] = path.split(".");
    if (root === "mem") { DP.mem[key] = v; return; }
    if (root === "reg") {
      DP.mem.reg = DP.mem.reg || {}; DP.mem.reg[key] = v;
      // persist everything except the password so a refresh does not lose the form
      const { password, confirm, ...safe } = DP.mem.reg;
      DP.Store.state().pendingReg = safe;
      DP.Store.save();
      return;
    }
    const a = DP.Store.acct();
    if (!a) return;
    if (root === "app") a.app[key] = v; else a.app[root][key] = v;
    DP.Store.save();
  },
};

// ---------- form field ----------
// o: path, label, type(text|select|textarea|date), mode, ac, ph, hint, opt, options, max, pw, readonly, upper
function field(o) {
  const v = DP.val.get(o.path) ?? "";
  const err = DP.ui.errors[o.path] || "";
  const id = "f-" + o.path.replace(/\./g, "-");
  const common = `id="${id}" data-f="${o.path}" ${o.readonly ? "readonly" : ""} ${err ? 'aria-invalid="true"' : ""} aria-describedby="${id}-e"`;
  let ctl;
  if (o.type === "select") {
    const opts = (o.options || []).map((x) => { const val = x.v ?? x; return `<option value="${esc(val)}" ${val === v ? "selected" : ""}>${esc(x.l ?? x)}</option>`; }).join("");
    ctl = `<select ${common} ${o.ac ? `autocomplete="${o.ac}"` : ""}><option value="">Select…</option>${opts}</select>`;
  } else if (o.type === "textarea") {
    ctl = `<textarea ${common} rows="${o.rows || 3}" placeholder="${esc(o.ph || "")}" maxlength="300">${esc(v)}</textarea>`;
  } else {
    const type = o.pw ? "password" : o.type || "text";
    ctl = `<input ${common} type="${type}" value="${esc(v)}" ${o.mode ? `inputmode="${o.mode}"` : ""} ${o.ac ? `autocomplete="${o.ac}"` : 'autocomplete="off"'}
      ${o.ph ? `placeholder="${esc(o.ph)}"` : ""} ${o.max ? `maxlength="${o.max}"` : ""} ${o.maxDate ? `max="${o.maxDate}"` : ""} ${o.minDate ? `min="${o.minDate}"` : ""}
      ${o.upper ? 'data-upper="1" style="text-transform:uppercase"' : ""} autocapitalize="${o.upper ? "characters" : o.cap || "off"}" spellcheck="false">`;
    if (o.pw) ctl = `<div class="pw">${ctl}<button type="button" class="pw-btn" data-act="toggle-pw" data-target="${id}" aria-label="Show or hide ${esc(o.label.toLowerCase())}">${ico("i-eye")}</button></div>`;
  }
  return `<div class="field ${err ? "has-err" : ""}">
    <label for="${id}">${esc(o.label)}${o.opt ? ' <span class="opt">(optional)</span>' : ""}</label>
    ${ctl}
    ${o.hint ? `<p class="hint">${esc(o.hint)}</p>` : ""}
    <p class="err" id="${id}-e" data-err="${o.path}" role="alert">${err ? ico("i-alert") + esc(err) : ""}</p>
  </div>`;
}

function phoneField(o) { // country code + number
  const cc = DP.val.get(o.ccPath) || "+91";
  const id = "f-" + o.path.replace(/\./g, "-");
  const err = DP.ui.errors[o.path] || "";
  const opts = DP.CONFIG.countryCodes.map((c) => `<option value="${c.code}" ${c.code === cc ? "selected" : ""}>${c.label}</option>`).join("");
  return `<div class="field ${err ? "has-err" : ""}">
    <label for="${id}">${esc(o.label)}</label>
    <div class="phone">
      <select data-f="${o.ccPath}" aria-label="Country code" autocomplete="tel-country-code">${opts}</select>
      <input id="${id}" data-f="${o.path}" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="14" placeholder="10-digit number" value="${esc(DP.val.get(o.path) || "")}" ${err ? 'aria-invalid="true"' : ""} aria-describedby="${id}-e">
    </div>
    <p class="err" id="${id}-e" data-err="${o.path}" role="alert">${err ? ico("i-alert") + esc(err) : ""}</p>
  </div>`;
}

// ---------- chips ----------
const APP_CHIP = { draft: "olive", pending: "light", under_review: "sage", info_required: "gold", approved: "green", rejected: "peach" };
const DOC_CHIP = { not_uploaded: "olive", uploading: "light", uploaded: "sage", pending: "light", verified: "green", rejected: "peach", needs_correction: "gold" };
const appChip = (s) => `<span class="chip chip-${APP_CHIP[s]}">${DP.CONFIG.appStatus[s]}</span>`;
const docChip = (s) => `<span class="chip chip-${DOC_CHIP[s]}">${s === "verified" ? ico("i-check") : ""}${DP.CONFIG.docStatus[s]}</span>`;

// ---------- document card (used in the wizard and on the status page) ----------
// mode "wizard": replace + remove. mode "status": replace only when a correction is needed.
function docCard(cfg, mode) {
  const a = DP.Store.acct();
  const vt = a.app.vehicle.type;
  const rec = a.app.docs[cfg.id];
  const status = rec ? rec.status : "not_uploaded";
  const required = DP.Store.docRequired(cfg, vt);
  const flagged = ["rejected", "needs_correction"].includes(status);
  const err = DP.ui.errors["doc." + cfg.id] || DP.mem.docErr[cfg.id] || "";
  const url = DP.mem.files[cfg.id];
  const isPdf = rec && rec.type === "application/pdf";
  const canChange = mode === "wizard" ? status !== "uploading" : flagged;
  const inputId = `file-${cfg.id}-${mode}`;
  let preview;
  if (rec && url && !isPdf) preview = `<img class="doc-thumb" src="${url}" alt="Preview of ${esc(rec.name)}">`;
  else if (rec && isPdf) preview = `<span class="doc-thumb doc-icon">${ico("i-pdf")}<small>PDF</small></span>`;
  else if (rec) preview = `<span class="doc-thumb doc-icon">${ico("i-file")}<small>No preview</small></span>`;
  else preview = "";
  const uploading = status === "uploading";
  const body = rec
    ? `<div class="doc-file">${preview}<div class="doc-meta"><strong class="fname">${esc(rec.name)}</strong>
         <span>${rec.size ? DP.fmt.size(rec.size) : ""}${rec.at ? " · " + DP.fmt.date(rec.at) : ""}</span>
         ${rec && !url && !isPdf ? '<span class="tiny">Preview is not kept after a refresh in this prototype.</span>' : ""}
         ${uploading ? '<div class="bar"><i></i></div><span class="tiny">Uploading (simulated)…</span>' : ""}</div></div>`
    : `<label class="drop" for="${inputId}">${ico("i-upload")}<strong>Tap to choose a file</strong><span>${esc(cfg.typeHint)} · up to ${DP.CONFIG.maxFileMB} MB</span></label>`;
  const input = `<input class="sr" type="file" id="${inputId}" data-doc="${cfg.id}" accept="${cfg.types.join(",")}">`;
  const actions = rec && canChange
    ? `<div class="doc-actions"><label class="btn btn-soft btn-sm" for="${inputId}">${ico("i-refresh")} ${flagged ? "Upload replacement" : "Replace"}</label>
        ${mode === "wizard" ? `<button type="button" class="btn btn-ghost btn-sm" data-act="doc-remove" data-doc="${cfg.id}">${ico("i-trash")} Remove</button>` : ""}</div>`
    : "";
  const reason = rec && flagged && rec.reason
    ? `<div class="notice notice-warn" role="note">${ico("i-alert")}<div><strong>${status === "rejected" ? "Why this was rejected" : "What to fix"}</strong><p>${esc(rec.reason)}</p></div></div>` : "";
  return `<article class="card doc ${flagged ? "doc-flag" : ""} ${err ? "doc-err" : ""}" id="doc-${cfg.id}" data-mode="${mode}">
    <div class="doc-head"><h3>${esc(cfg.name)}</h3><span class="req ${required ? "req-yes" : ""}">${required ? "Required" : "Optional"}</span></div>
    <p class="doc-desc">${esc(cfg.desc)}</p>
    ${reason}
    ${body}
    ${canChange || !rec ? input : ""}
    ${actions}
    <div class="doc-foot">${docChip(status)}<span class="tiny">${status === "verified" ? "Marked verified (demo, not a real check)" : ""}</span></div>
    <p class="err" role="alert">${err ? ico("i-alert") + esc(err) : ""}</p>
  </article>`;
}

function refreshDoc(id) {
  const el = $("#doc-" + id);
  if (!el) return;
  const cfg = DP.CONFIG.docs.find((d) => d.id === id);
  const tmp = document.createElement("div");
  tmp.innerHTML = docCard(cfg, el.dataset.mode);
  el.replaceWith(tmp.firstElementChild);
  if (typeof refreshDocSummary === "function") refreshDocSummary();
}

// Pretend upload: checks the file, shows progress, then succeeds or fails. File contents are never saved.
function pickDocument(id, file) {
  const a = DP.Store.acct();
  const cfg = DP.CONFIG.docs.find((d) => d.id === id);
  const prev = a.app.docs[id];
  delete DP.ui.errors["doc." + id];
  let problem = "";
  if (!cfg.types.includes(file.type)) problem = `That file type is not accepted. Please choose ${cfg.typeHint}.`;
  else if (file.size > DP.CONFIG.maxFileMB * 1048576) problem = `That file is too big. Please keep it under ${DP.CONFIG.maxFileMB} MB.`;
  else if (/fail/i.test(file.name)) problem = "The upload did not finish (simulated failure because the file name contains “fail”). Please try again.";
  if (problem && !/fail/i.test(file.name)) { DP.mem.docErr[id] = problem; refreshDoc(id); toast("Upload failed. " + problem); return; }
  DP.mem.docErr[id] = "";
  a.app.docs[id] = { name: file.name, type: file.type, size: file.size, status: "uploading", at: Date.now() };
  const url = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
  const prevUrl = DP.mem.files[id];
  refreshDoc(id);
  setTimeout(() => {
    if (problem) {
      if (prev) a.app.docs[id] = prev; else delete a.app.docs[id];
      DP.mem.docErr[id] = problem;
      if (url) URL.revokeObjectURL(url);
      toast("Upload failed. Your previous file was kept.");
    } else {
      a.app.docs[id].status = "uploaded";
      delete a.app.docs[id].reason;
      a.app.corrections.forEach((c) => { if (c.kind === "doc" && c.docId === id) c.done = true; });
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      DP.mem.files[id] = url;
      toast(`${cfg.name} uploaded (mock upload)`);
    }
    DP.Store.save();
    refreshDoc(id);
  }, 900);
}

// ---------- hero illustration (official palette only) ----------
function heroArt() {
  return `<svg class="hero-art" viewBox="0 0 380 280" role="img" aria-label="A Dobara delivery partner on a scooter carrying food">
    <circle cx="200" cy="130" r="118" fill="#FBE0B0"/>
    <path d="M40 70c10-14 28-14 36-2 10-8 26-4 28 10H34c-6-2-6-6 6-8z" fill="#FFF3DC"/>
    <path d="M286 52c8-10 22-10 28-1 8-5 20-1 22 8h-58c-4-2-4-5 8-7z" fill="#FFF3DC"/>
    <ellipse cx="190" cy="246" rx="170" ry="9" fill="#D0C8AB"/>
    <path d="M10 232c40-18 90-22 150-12 60 10 140 8 210-14v40H10z" fill="#DDE7B9"/>
    <g transform="translate(20 0)">
      <circle cx="96" cy="218" r="28" fill="#163A23"/><circle cx="96" cy="218" r="12" fill="#FDF6EB"/><circle cx="96" cy="218" r="4.500" fill="#163A23"/>
      <circle cx="266" cy="218" r="28" fill="#163A23"/><circle cx="266" cy="218" r="12" fill="#FDF6EB"/><circle cx="266" cy="218" r="4.500" fill="#163A23"/>
      <path d="M96 218h92c8 0 14-6 16-14l8-40h-30l-10 40" fill="none" stroke="#163A23" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M118 206c0-14 10-22 26-22h60c10 0 16 8 14 18l-2 14h-98z" fill="#F56806"/>
      <path d="M204 164l18-72" stroke="#163A23" stroke-width="9" stroke-linecap="round"/>
      <path d="M204 164c10 0 44 6 62 54" stroke="#163A23" stroke-width="9" stroke-linecap="round" fill="none"/>
      <path d="M206 88h34" stroke="#163A23" stroke-width="10" stroke-linecap="round"/>
      <rect x="116" y="158" width="64" height="22" rx="10" fill="#163A23"/>
      <rect x="60" y="102" width="74" height="64" rx="12" fill="#F56806"/>
      <rect x="60" y="102" width="74" height="16" rx="8" fill="#F9B04F"/>
      <path d="M78 136h38M78 148h24" stroke="#FDF6EB" stroke-width="5" stroke-linecap="round"/>
      <path d="M136 164c0-26 6-46 18-62l30 4-8 58z" fill="#5A8D3A"/>
      <path d="M180 108c4-14 14-22 26-22l8 20-14 14z" fill="#5A8D3A"/>
      <path d="M205 100l30 10" stroke="#5A8D3A" stroke-width="12" stroke-linecap="round"/>
      <circle cx="244" cy="112" r="6" fill="#F8A986"/>
      <circle cx="164" cy="82" r="21" fill="#F8A986"/>
      <path d="M143 80c-2-20 12-30 28-28 14 2 20 14 16 28z" fill="#163A23"/>
      <rect x="170" y="78" width="22" height="9" rx="4.500" fill="#FDF6EB"/>
    </g>
    <g transform="translate(300 40)"><path d="M20 4c-13 0-20 8-20 18 0 6 3 11 8 14 1-8 5-14 12-18-4 5-7 10-8 18 8 2 18-4 22-14 3-8 1-18-14-18z" fill="#5A8D3A"/></g>
    <g transform="translate(28 120)"><circle cx="22" cy="22" r="22" fill="#F9B04F"/><path d="M12 20h20c0 8-4 14-10 14s-10-6-10-14z" fill="#FFF3DC"/><path d="M14 16h16" stroke="#163A23" stroke-width="3" stroke-linecap="round"/></g>
  </svg>`;
}

function notice(kind, text, extra = "") {
  return `<div class="notice notice-${kind}" role="note">${ico(kind === "warn" ? "i-alert" : "i-info")}<div><p>${text}</p>${extra}</div></div>`;
}
