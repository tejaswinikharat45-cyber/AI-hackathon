// ============================================================
//  DOBARA DELIVERY PARTNER ONBOARDING - dp-app.js
//  Hash router with route guards, and one set of event handlers.
//  Routes: #/  #/register  #/verify  #/lookup  #/apply/1..5
//          #/submitted  #/status  #/app-coming
// ============================================================
let ticker = null;

function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

function routeAfterSignIn(a) {
  if (a.app.status === "approved") return "#/app/home";   // approved partners go straight to the operational app
  if (a.app.status === "draft") return "#/apply/" + Math.min(5, Math.max(1, a.app.step));
  return "#/status";
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path, query] = raw.split("?");
  return { parts: path.split("/").filter(Boolean), fix: /(^|&)fix=1/.test(query || "") };
}

let keepErrors = false;   // set just before render() when the errors should stay on screen
function render() {
  clearInterval(ticker);
  if (!keepErrors) DP.ui.errors = {};
  keepErrors = false; DP.ui.schema = [];
  const { parts, fix } = parseHash();
  const name = parts[0] || "";
  const a = DP.Store.acct();
  const main = $("#main");
  let html = "", title = "Deliver with Dobara";
  const redirect = (h) => { history.replaceState(null, "", h); render(); };

  if (name === "" ) { html = SC.landing(); }
  else if (name === "register") { if (a && a.app.status !== "draft") return redirect("#/status"); html = SC.register(); title = "Create your account – Dobara"; }
  else if (name === "lookup") { html = SC.lookup(); title = "Track your application – Dobara"; }
  else if (name === "verify") {
    if (!DP.Store.state().verify && !DP.mem.verified) return redirect("#/register");
    html = SC.verify(); title = "Verify your mobile – Dobara";
  }
  else if (name === "apply") {
    if (!a) return redirect("#/lookup");
    const step = Math.min(5, Math.max(1, parseInt(parts[1], 10) || 1));
    if (a.app.status === "info_required" && fix) { /* correction mode */ }
    else if (a.app.status !== "draft") return redirect("#/status");
    else if (step > a.app.maxStep) return redirect("#/apply/" + a.app.maxStep);
    if (fix && step === 5) return redirect("#/status");
    html = SC.wizard(step, fix); title = `${DP.CONFIG.steps[step - 1].long} – Dobara`;
  }
  else if (name === "submitted") { if (!a || !a.app.submittedAt) return redirect("#/"); html = SC.submitted(); title = "Application submitted – Dobara"; }
  else if (name === "status") { if (!a) return redirect("#/lookup"); html = SC.status(); title = "Your application – Dobara"; }
  else if (name === "app-coming") { return redirect("#/app/home"); }   // old Phase 1 placeholder now leads to the real app
  else if (name === "app") {
    // Operational app: approved partners only. Nobody else gets in.
    if (!a) return redirect("#/lookup");
    if (a.app.status !== "approved") { toast("The delivery app opens after your application is approved."); return redirect("#/status"); }
    const page = parts[1] || "home";
    if (!SC.opsTitles[page]) return redirect("#/app/home");
    html = SC.ops(page, parts[2]); title = `${SC.opsTitles[page]} – Dobara Delivery Partner`;
  }
  else { return redirect("#/"); }

  document.body.classList.toggle("ops-mode", name === "app");
  if (name !== "app") { DP.mem.profileEdit = false; DP.mem.reportDone = false; }
  main.innerHTML = html;
  document.title = title;
  topUser();
  DP.dev.render();
  if (name === "verify" && !DP.mem.verified) startResend();
  window.scrollTo(0, 0);
}

function topUser() {
  const a = DP.Store.acct();
  $("#top-user").innerHTML = a ? `<button class="link-btn" data-act="signout">Sign out</button>` : "";
}

// ---------- resend countdown ----------
function startResend() {
  const tick = () => {
    const left = Math.max(0, Math.ceil((DP.mem.resendAt - Date.now()) / 1000));
    const info = $("#resend-info"), btn = $("#resend-btn");
    if (!info) return clearInterval(ticker);
    info.textContent = left > 0 ? `You can request a new code in ${left}s.` : "Didn't get a code?";
    btn.disabled = left > 0;
  };
  if (!DP.mem.resendAt) DP.mem.resendAt = Date.now() + DP.CONFIG.resendSeconds * 1000;
  tick(); ticker = setInterval(tick, 500);
}

// ---------- validation helpers ----------
function showErr(path, msg) {
  const el = document.querySelector(`[data-err="${path}"]`);
  if (!el) return;
  el.innerHTML = msg ? ico("i-alert") + esc(msg) : "";
  const input = document.querySelector(`[data-f="${path}"]`);
  if (input) { input.setAttribute("aria-invalid", msg ? "true" : "false"); input.closest(".field")?.classList.toggle("has-err", Boolean(msg)); }
}
function validateAll(schema) {
  const errs = {};
  schema.forEach((s) => { const m = s.fn(DP.val.get(s.path)); if (m) errs[s.path] = m; });
  DP.ui.errors = errs;
  return errs;
}
function focusFirstError() {
  const first = document.querySelector(".has-err input, .has-err select, .has-err textarea, .doc-err, .decl.doc-err");
  if (first) { first.scrollIntoView({ block: "center", behavior: "smooth" }); if (first.focus) first.focus({ preventScroll: true }); }
}
function rerenderKeepScroll() { const y = window.scrollY; keepErrors = true; render(); window.scrollTo(0, y); }

// ---------- wizard navigation ----------
function wizStep() { return parseHash().parts[1] ? parseInt(parseHash().parts[1], 10) : 1; }

function completeStep(step) {
  const a = DP.Store.acct();
  const errs = DP.Store.stepErrors(step, a);
  if (Object.keys(errs).length) {
    DP.ui.errors = errs;
    rerenderKeepScroll();
    focusFirstError();
    toast("Please fix the highlighted fields.");
    return false;
  }
  if (step === 4) { // keep only the last four digits of the account number
    if (!a.app.payment.set || DP.mem.changeAcct) {
      const n = String(DP.mem.acct).replace(/\s/g, "");
      a.app.payment.last4 = n.slice(-4); a.app.payment.set = true;
    }
    DP.mem.acct = ""; DP.mem.acct2 = ""; DP.mem.changeAcct = false;
    a.app.payment.ifsc = a.app.payment.ifsc.toUpperCase();
  }
  return true;
}

async function doSubmit(btn) {
  const a = DP.Store.acct();
  if (DP.mem.submitting || a.app.submittedAt) return;           // no double submit
  if (!a.app.declared) { DP.ui.errors["app.declared"] = "Tick the box to confirm."; return rerenderKeepScroll(); }
  DP.mem.submitting = true;
  btn.disabled = true; btn.textContent = "Submitting…";
  await new Promise((r) => setTimeout(r, 900));
  const ap = DP.Store.submit();
  DP.mem.submitting = false;
  if (!ap) { toast("Please finish the remaining items first."); return render(); }
  go("#/submitted");
}

// ---------- clicks ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  const act = t.dataset.act;
  const a = DP.Store.acct();
  const S = DP.Store.state();

  if (act === "placeholder") { e.preventDefault(); toast(`${t.dataset.label} isn't set up yet in this prototype.`); }
  else if (act === "support") toast("Support contact details aren't configured in this prototype yet.");
  else if (act === "toggle-pw") {
    const inp = document.getElementById(t.dataset.target);
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    t.innerHTML = ico(show ? "i-eyeoff" : "i-eye");
  }
  else if (act === "signout") { DP.Store.signOut(); DP.mem.verified = null; toast("Signed out of the demo."); go("#/"); }
  else if (act === "existing-signin") { DP.ui.existing = null; S.verify = { mode: "signin", accountId: t.dataset.id }; DP.Store.persist(); DP.mem.otp = ""; DP.mem.resendAt = 0; go("#/verify"); }
  else if (act === "demo-signin") { DP.Store.signIn(t.dataset.id); const x = DP.Store.acct(); toast(`Signed in as ${x.name} (demo)`); go(routeAfterSignIn(x)); }
  else if (act === "after-verify") {
    const mode = DP.mem.verified; DP.mem.verified = null; DP.mem.otp = "";
    const x = DP.Store.acct();
    go(mode === "register" ? "#/apply/1" : routeAfterSignIn(x));
  }
  else if (act === "change-phone") { S.verify = null; DP.mem.otp = ""; DP.mem.resendAt = 0; DP.Store.persist(); }
  else if (act === "resend") { DP.mem.resendAt = Date.now() + DP.CONFIG.resendSeconds * 1000; DP.mem.otp = ""; toast(`A new code was "sent". Demo OTP: ${DP.CONFIG.testOtp}`); startResend(); const i = $("#f-otp"); if (i) { i.value = ""; i.focus(); } }
  // wizard
  else if (act === "next") { const s = wizStep(); if (completeStep(s)) { a.app.maxStep = Math.max(a.app.maxStep, s + 1); a.app.step = s + 1; DP.Store.flush(); go("#/apply/" + (s + 1)); } }
  else if (act === "back") { DP.Store.flush(); go("#/apply/" + Math.max(1, wizStep() - 1)); }
  else if (act === "goto") { DP.Store.flush(); const s = parseInt(t.dataset.step, 10); go("#/apply/" + s); }
  else if (act === "goto-apply") { go("#/apply/" + t.dataset.step); }
  else if (act === "save-exit") { DP.Store.flush(); toast("Progress saved. You can continue any time."); go("#/"); }
  else if (act === "fix-save") {
    const s = wizStep();
    if (!completeStep(s)) return;
    a.app.corrections.forEach((c) => { if (c.kind === "info" && c.step === s) c.done = true; });
    DP.Store.flush(); toast("Changes saved."); go("#/status");
  }
  else if (act === "pick-vehicle") {
    const v = a.app.vehicle; if (v.type !== t.dataset.v) { a.app.vehicle = { type: t.dataset.v }; DP.Store.save(); }
    DP.ui.errors = {};
    rerenderKeepScroll();
  }
  else if (act === "doc-remove") {
    const id = t.dataset.doc; delete a.app.docs[id]; DP.mem.docErr[id] = "";
    if (DP.mem.files[id]) URL.revokeObjectURL(DP.mem.files[id]); delete DP.mem.files[id];
    DP.Store.save(); refreshDoc(id); toast("Document removed.");
  }
  else if (act === "photo-remove") { a.app.photoName = ""; if (DP.mem.photoUrl) URL.revokeObjectURL(DP.mem.photoUrl); DP.mem.photoUrl = ""; DP.Store.save(); $("#photo-box").outerHTML = photoWidget(a); }
  else if (act === "change-acct") { DP.mem.changeAcct = true; DP.mem.acct = ""; DP.mem.acct2 = ""; rerenderKeepScroll(); }
  else if (act === "submit") doSubmit(t);
  // status page
  else if (act === "jump") { e.preventDefault(); const el = $("#doc-" + t.dataset.doc); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }
  else if (act === "resubmit") { if (DP.Store.resubmit()) { toast("Thanks. Your updates were sent for review."); render(); } else toast("Finish each update first."); }
  else if (act === "reapply") { if (DP.Store.reapply()) { toast("Starting a new application with your saved details."); go("#/apply/1"); } }
  // demo controls
  else if (act === "dev-toggle") { DP.ui.devOpen = !DP.ui.devOpen; DP.dev.render(); }
  else if (act === "dev-status") { if (!a) return; DP.dev.setStatus(t.dataset.v); render(); toast(`Demo: status set to ${DP.CONFIG.appStatus[t.dataset.v]}`); }
  else if (act === "dev-reject") {
    if (!a) return;
    const txt = $('[data-dev="rej"]').value.trim();
    if (!txt) { toast("Add or choose a rejection reason first."); return; }
    a.app.rejectReason = txt; DP.dev.setStatus("rejected"); render(); toast("Demo: application rejected");
  }
  else if (act === "dev-correct") {
    if (!a) return;
    const cfg = DP.CONFIG.docs.find((d) => d.id === $('[data-dev="corr-doc"]').value);
    const reason = $('[data-dev="corr"]').value.trim() || DP.CONFIG.correctionPresets[0];
    if (!a.app.appId) { a.app.appId = DP.Store.newAppId(); a.app.submittedAt = Date.now(); }
    DP.dev.addCorrection(cfg, reason); DP.Store.flush(); render(); toast("Demo: correction requested");
  }
  else if (act === "dev-info") {
    if (!a) return;
    if (!a.app.appId) { a.app.appId = DP.Store.newAppId(); a.app.submittedAt = Date.now(); }
    a.app.corrections = a.app.corrections.filter((c) => c.kind !== "info");
    a.app.corrections.push({ id: "c" + Date.now(), kind: "info", step: 1, reason: "We could not confirm your address.", instruction: "Check your address, area and PIN code, then save.", done: false });
    a.app.status = "info_required"; DP.Store.flush(); render(); toast("Demo: address update requested");
  }
  else if (act === "dev-reset") { DP.Store.resetAll(); DP.mem.reg = null; DP.mem.verified = null; DP.ui.existing = null; toast("Demo data reset."); go("#/"); render(); }
});

// ---------- inputs ----------
document.addEventListener("input", (e) => {
  const t = e.target;
  if (!t.dataset || !t.dataset.f) return;
  let v = t.type === "checkbox" ? t.checked : t.value;
  if (t.dataset.upper) v = v.toUpperCase();
  if (t.dataset.f === "mem.otp" || t.dataset.f.endsWith("mobile") || t.dataset.f.endsWith("pin") || t.dataset.f.startsWith("mem.acct") || t.dataset.f.endsWith("ecPhone")) {
    if (t.dataset.f.startsWith("mem.acct")) v = v.replace(/[^\d\s]/g, "");
    else if (!t.dataset.f.endsWith("ecPhone")) v = v.replace(/[^\d\s-]/g, "");
    if (t.value !== v && t.type !== "date") t.value = v;
  }
  DP.val.set(t.dataset.f, v);
  if (DP.ui.errors[t.dataset.f]) { delete DP.ui.errors[t.dataset.f]; showErr(t.dataset.f, ""); }
  if (t.dataset.f === "app.declared") { delete DP.ui.errors["app.declared"]; $(".decl")?.classList.remove("doc-err"); $(".decl .err")?.remove(); updateSubmitState(); }
  const ind = $("#saved-ind span"); if (ind) ind.textContent = "Saving…";
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.f && t.tagName === "SELECT") { DP.val.set(t.dataset.f, t.value); if (DP.ui.errors[t.dataset.f]) { delete DP.ui.errors[t.dataset.f]; showErr(t.dataset.f, ""); } }
  if (t.dataset && t.dataset.f === "app.declared") updateSubmitState();
  if (t.dataset && t.dataset.f === "personal.dob") { const m = DP.V.dob(t.value); showErr("personal.dob", m); }
  if (t.dataset && t.dataset.doc && t.files && t.files[0]) { pickDocument(t.dataset.doc, t.files[0]); t.value = ""; }
  if (t.id === "photo-input" && t.files && t.files[0]) pickPhoto(t.files[0]);
  if (t.dataset && t.dataset.dev === "who") { if (t.value) { DP.Store.signIn(t.value); } else DP.Store.signOut(); render(); }
  if (t.dataset && t.dataset.dev === "rej-preset" && t.value) $('[data-dev="rej"]').value = t.value;
  if (t.dataset && t.dataset.dev === "reapply") { const a = DP.Store.acct(); if (a) { a.app.reapplyAllowed = t.checked; DP.Store.flush(); if (location.hash.startsWith("#/status")) render(); toast(`Demo: reapplication ${t.checked ? "allowed" : "not allowed"}`); } }
  if (t.dataset && t.dataset.dev === "doc") {
    const a = DP.Store.acct(), id = t.dataset.doc, k = t.value;
    if (!a) return;
    if (k === "not_uploaded") delete a.app.docs[id];
    else {
      const rec = a.app.docs[id] || (a.app.docs[id] = { name: `mock-${id}.pdf`, type: "application/pdf", size: 120000, at: Date.now() });
      rec.status = k;
      if (k === "rejected" || k === "needs_correction") rec.reason = rec.reason || DP.CONFIG.correctionPresets[0]; else delete rec.reason;
    }
    DP.Store.flush(); render(); toast("Demo: document status updated");
  }
});
document.addEventListener("focusout", (e) => {
  const t = e.target;
  if (!t.dataset || !t.dataset.f || t.type === "checkbox" || !DP.ui.schema) return;
  const s = DP.ui.schema.find((x) => x.path === t.dataset.f);
  if (!s) return;
  const touched = t.value !== "" || DP.ui.errors[s.path];
  if (!touched) return;
  const m = s.fn(DP.val.get(s.path));
  if (m) DP.ui.errors[s.path] = m; else delete DP.ui.errors[s.path];
  showErr(s.path, m);
});

function updateSubmitState() {
  const a = DP.Store.acct(); if (!a) return;
  const todo = reviewStatus(a);
  const btn = $("#submit-btn"); if (btn) btn.disabled = todo.length > 0;
  const box = $("#todo");
  if (box) { box.hidden = todo.length === 0; $("ul", box).innerHTML = todo.map((x) => `<li><button type="button" class="link-btn" data-act="goto" data-step="${x.n}">${esc(x.m)}</button></li>`).join(""); }
}

function pickPhoto(file) {
  const a = DP.Store.acct();
  DP.mem.photoErr = "";
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) DP.mem.photoErr = "Please choose a JPG or PNG image.";
  else if (file.size > DP.CONFIG.maxFileMB * 1048576) DP.mem.photoErr = `Please keep the photo under ${DP.CONFIG.maxFileMB} MB.`;
  if (!DP.mem.photoErr) {
    if (DP.mem.photoUrl) URL.revokeObjectURL(DP.mem.photoUrl);
    DP.mem.photoUrl = URL.createObjectURL(file);   // preview only, never saved
    a.app.photoName = file.name; DP.Store.save();
    toast("Photo selected (mock upload)");
  }
  $("#photo-box").outerHTML = photoWidget(a);
}

// ---------- forms (Enter key / submit buttons) ----------
document.addEventListener("submit", (e) => {
  const form = e.target.closest("[data-form]");
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;
  if (kind === "register") {
    const errs = validateAll(DP.regSchema());
    if (Object.keys(errs).length) { rerenderKeepScroll(); focusFirstError(); return; }
    const r = DP.mem.reg;
    const byM = DP.Store.byMobile(r.cc, r.mobile), byE = DP.Store.byEmail(r.email);
    if (byM || byE) { DP.ui.existing = { id: (byM || byE).id, by: byM ? "mobile" : "email" }; rerenderKeepScroll(); window.scrollTo(0, 0); return; }
    DP.ui.existing = null;
    const { password, confirm, ...safe } = r;
    safe.mobile = safe.mobile.replace(/[\s-]/g, "");
    DP.Store.state().pendingReg = safe;
    DP.Store.state().verify = { mode: "register" };
    DP.Store.persist(); DP.mem.otp = ""; DP.mem.resendAt = 0; DP.mem.verified = null;
    toast(`Demo: OTP "sent". Use ${DP.CONFIG.testOtp}`);
    go("#/verify");
  }
  if (kind === "lookup") {
    const errs = validateAll(DP.ui.schema);
    if (Object.keys(errs).length) { rerenderKeepScroll(); focusFirstError(); return; }
    const acc = DP.Store.byMobile(DP.mem.look.cc, DP.mem.look.mobile);
    if (!acc) { DP.ui.errors["look.mobile"] = "We could not find an application for this number. Check it, or join as a delivery partner."; rerenderKeepScroll(); return; }
    DP.Store.state().verify = { mode: "signin", accountId: acc.id }; DP.Store.persist();
    DP.mem.otp = ""; DP.mem.resendAt = 0; DP.mem.verified = null;
    toast(`Demo: OTP "sent". Use ${DP.CONFIG.testOtp}`);
    go("#/verify");
  }
  if (kind === "verify") {
    const code = String(DP.mem.otp || "").trim();
    if (code !== DP.CONFIG.testOtp) {
      DP.ui.errors["mem.otp"] = code.length < 6 ? "Enter the 6-digit code." : `That code isn't right. For this demo, use ${DP.CONFIG.testOtp}.`;
      rerenderKeepScroll();
      const i = $("#f-otp"); if (i) i.focus();
      return;
    }
    const v = DP.Store.state().verify;
    if (v.mode === "register") { DP.Store.createAccount(DP.Store.state().pendingReg); DP.mem.reg = null; DP.mem.verified = "register"; }
    else { DP.Store.signIn(v.accountId); DP.Store.state().verify = null; DP.mem.verified = "signin"; }
    DP.mem.otp = ""; DP.mem.resendAt = 0;
    render();
  }
});

// Enter inside the wizard form moves on like the Continue button
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && DP.ui.devOpen) { DP.ui.devOpen = false; DP.dev.render(); }
  if (e.key === "Enter" && e.target.matches && e.target.matches('[data-form="wizard"] input:not([type=file]):not([type=checkbox])')) { e.preventDefault(); $('[data-act="next"], [data-act="fix-save"]')?.click(); }
});

document.addEventListener("dp:saved", () => { const s = $("#saved-ind span"); if (s) s.textContent = "Saved just now"; });
window.addEventListener("hashchange", render);
window.addEventListener("beforeunload", () => DP.Store.flush());
DP.Store.load();
render();
if (DP.Cloud) DP.Cloud.init();   // load saved partner data from Supabase (falls back to local data)
