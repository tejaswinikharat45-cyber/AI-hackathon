// ============================================================
//  DOBARA DELIVERY PARTNER ONBOARDING - dp-screens.js
//  Landing, registration, OTP, sign-in lookup and the 5-step wizard.
// ============================================================
DP.screens = {};
const SC = DP.screens;

const placeholderLink = (label) => `<a href="#/" data-act="placeholder" data-label="${esc(label)}">${esc(label)}</a>`;

// ---------- 1. LANDING ----------
SC.landing = function () {
  const a = DP.Store.acct();
  let resume = "";
  if (a) {
    const s = a.app.status;
    resume = `<div class="resume-bar"><div class="wrap">
      <span>${ico("i-user")} Signed in as <strong>${esc(a.name)}</strong> (demo)</span>
      <a class="btn btn-dark btn-sm" href="${s === "draft" ? "#/apply/" + Math.max(1, a.app.step) : s === "approved" ? "#/app/home" : "#/status"}">${s === "draft" ? "Continue application" : s === "approved" ? "Open delivery app" : "View my application"}</a></div></div>`;
  }
  const benefits = [
    ["i-clock", "Flexible working hours", "Choose when you want to deliver."],
    ["i-bolt", "Delivery opportunities", "Get delivery requests from Dobara restaurant partners."],
    ["i-coin", "Transparent earnings", "See how each payout is worked out."],
    ["i-headset", "Dedicated Dobara support", "A team to help you when you need it."],
  ].map(([i, t, d]) => `<li class="card benefit"><span class="b-ico">${ico(i)}</span><div><h3>${t}</h3><p>${d}</p></div></li>`).join("");
  const steps = [
    ["Register", "Create your account and verify your mobile number."],
    ["Complete your application", "Tell us about you, your vehicle and your documents."],
    ["Get verified", "Our team reviews your application."],
    ["Start delivering", "Delivery access follows approval and setting up the Dobara delivery app, which is coming in a later phase."],
  ].map(([t, d], i) => `<li><span class="num">${i + 1}</span><div><h3>${t}</h3><p>${d}</p></div></li>`).join("");
  return `${resume}
  <section class="hero"><div class="wrap hero-in">
    <div class="hero-text">
      <h1>Deliver with Dobara</h1>
      <p class="lead">Earn on your schedule. Deliver good food. Be part of something meaningful.</p>
      <div class="hero-cta">
        <a class="btn btn-primary btn-lg" href="#/register">Join as a Delivery Partner ${ico("i-arrow")}</a>
        <a class="link-strong" href="#/lookup">Already registered? Track your application</a>
      </div>
    </div>
    ${heroArt()}
  </div></section>
  <section class="wrap sec"><h2>Why deliver with Dobara</h2><ul class="benefits">${benefits}</ul></section>
  <section class="wrap sec"><h2>How it works</h2><ol class="how">${steps}</ol></section>
  <footer class="foot"><div class="wrap foot-in">
    <span class="logo-word">dobara</span>
    <nav aria-label="Footer">${placeholderLink("About Dobara")}${placeholderLink("Delivery partner support")}${placeholderLink("Terms")}${placeholderLink("Privacy")}</nav>
    <p class="tiny">Prototype. Links marked as placeholders are not configured yet.</p>
  </div></footer>`;
};

// ---------- 2. REGISTER ----------
DP.regSchema = () => {
  const V = DP.V;
  const r = () => DP.mem.reg || {};
  return [
    { path: "reg.name", fn: V.name },
    { path: "reg.mobile", fn: (v) => V.phoneFor(r().cc || "+91", v) },
    { path: "reg.email", fn: V.email },
    { path: "reg.password", fn: V.password },
    { path: "reg.confirm", fn: (v) => (!v ? "Enter the password again." : v === r().password ? "" : "The passwords do not match.") },
  ];
};
SC.register = function () {
  DP.mem.reg = DP.mem.reg || Object.assign({ cc: "+91" }, DP.Store.state().pendingReg || {});
  DP.ui.schema = DP.regSchema();
  const ex = DP.ui.existing;
  const existing = ex ? `<div class="notice notice-warn" role="alert">${ico("i-alert")}<div>
      <strong>You already have an account</strong>
      <p>${ex.by === "mobile" ? "This mobile number" : "This email"} is already registered${ex.by === "mobile" ? "" : ""}. We will not create a second account.</p>
      <button type="button" class="btn btn-dark btn-sm" data-act="existing-signin" data-id="${ex.id}">Sign in and continue</button></div></div>` : "";
  return `<div class="wrap narrow page">
    <a class="back" href="#/">${ico("i-back")} Back</a>
    <h1>Create your account</h1>
    <p class="sub">It takes a couple of minutes. You can finish your application later.</p>
    ${existing}
    <form class="card form" data-form="register" novalidate>
      ${field({ path: "reg.name", label: "Full name", ac: "name", cap: "words", ph: "As on your ID" })}
      ${phoneField({ path: "reg.mobile", ccPath: "reg.cc", label: "Mobile number" })}
      ${field({ path: "reg.email", label: "Email address", type: "email", mode: "email", ac: "email", ph: "name@example.com" })}
      ${field({ path: "reg.password", label: "Password", pw: true, ac: "new-password", hint: "At least 8 characters, with a letter and a number." })}
      ${field({ path: "reg.confirm", label: "Confirm password", pw: true, ac: "new-password" })}
      ${notice("info", "Demo only. There is no real sign-in or security in this prototype, and your password is never saved.")}
      <button class="btn btn-primary btn-block btn-lg" type="submit">Continue</button>
    </form>
    <p class="center">Already registered? <a class="link-strong" href="#/lookup">Track your application</a></p>
  </div>`;
};

// ---------- 3. VERIFY MOBILE ----------
SC.verify = function () {
  const v = DP.Store.state().verify;
  if (DP.mem.verified) {
    return `<div class="wrap narrow page"><div class="card success-card">
      <span class="big-check">${ico("i-check")}</span><h1>Mobile number verified</h1>
      <p>${DP.mem.verified === "register" ? "Your account is ready. Next, we will set up your delivery partner profile." : "Welcome back."}</p>
      <button class="btn btn-primary btn-lg btn-block" data-act="after-verify">Continue ${ico("i-arrow")}</button></div></div>`;
  }
  const target = v.mode === "register" ? DP.Store.state().pendingReg : DP.Store.state().accounts.find((a) => a.id === v.accountId);
  const err = DP.ui.errors["mem.otp"] || "";
  return `<div class="wrap narrow page">
    <a class="back" href="#/${v.mode === "register" ? "register" : "lookup"}" data-act="change-phone">${ico("i-back")} Change phone number</a>
    <h1>Verify your mobile number</h1>
    <p class="sub">We sent a 6-digit code to <strong>${esc(DP.fmt.phone(target.cc || "+91", target.mobile))}</strong>.</p>
    <form class="card form" data-form="verify" novalidate>
      <div class="notice notice-info" role="note">${ico("i-info")}<div><strong>Demo mode</strong><p>No SMS is sent. Use the test OTP <b class="otp-demo">${DP.CONFIG.testOtp}</b>.</p></div></div>
      <div class="field ${err ? "has-err" : ""}">
        <label for="f-otp">Enter OTP</label>
        <input id="f-otp" class="otp" data-f="mem.otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" value="${esc(DP.mem.otp || "")}" ${err ? 'aria-invalid="true"' : ""}>
        <p class="err" data-err="mem.otp" role="alert">${err ? ico("i-alert") + esc(err) : ""}</p>
      </div>
      <button class="btn btn-primary btn-block btn-lg" type="submit">Verify</button>
      <div class="resend"><span id="resend-info"></span>
        <button type="button" class="link-btn" id="resend-btn" data-act="resend" disabled>Resend OTP</button></div>
    </form></div>`;
};

// ---------- 4. LOOKUP (returning applicants) ----------
SC.lookup = function () {
  DP.mem.look = DP.mem.look || { cc: "+91", mobile: "" };
  DP.ui.schema = [{ path: "look.mobile", fn: (x) => DP.V.phoneFor(DP.mem.look.cc, x) }];
  const demo = DP.Store.state().accounts.filter((a) => a.id.startsWith("acc-10")).map((a) => `
    <li><button type="button" class="demo-row" data-act="demo-signin" data-id="${a.id}">
      <span><strong>${esc(a.name)}</strong><small>${esc(DP.fmt.phone(a.cc, a.mobile))}</small></span>${appChip(a.app.status)}</button></li>`).join("");
  return `<div class="wrap narrow page">
    <a class="back" href="#/">${ico("i-back")} Back</a>
    <h1>Track your application</h1>
    <p class="sub">Enter the mobile number you registered with.</p>
    <form class="card form" data-form="lookup" novalidate>
      ${phoneField({ path: "look.mobile", ccPath: "look.cc", label: "Registered mobile number" })}
      <button class="btn btn-primary btn-block btn-lg" type="submit">Find my application</button>
      ${notice("info", "Demo only. You will verify with the test OTP. This is not real authentication.")}
    </form>
    <section class="card demo-list"><h2>Demo applicants</h2>
      <p class="tiny">Fictional people for testing every stage. Tapping one skips the OTP.</p><ul>${demo}</ul></section>
    <p class="center">New here? <a class="link-strong" href="#/register">Join as a Delivery Partner</a></p>
  </div>`;
};
// the lookup uses its own mini state; teach the value helper about it
(function () {
  const g = DP.val.get, s = DP.val.set;
  DP.val.get = (p) => (p.startsWith("look.") ? (DP.mem.look || {})[p.slice(5)] : g(p));
  DP.val.set = (p, v) => { if (p.startsWith("look.")) { DP.mem.look = DP.mem.look || {}; DP.mem.look[p.slice(5)] = v; } else s(p, v); };
})();

// ---------- WIZARD ----------
function stepper(a, cur, fix) {
  const items = DP.CONFIG.steps.map((s) => {
    const n = s.n;
    let st = "locked";
    if (n === cur) st = "current";
    else if (n < a.app.maxStep) st = n < 5 && !DP.Store.stepDone(n, a) ? "warn" : "done";
    else if (n === a.app.maxStep) st = "open";
    const can = !fix && n <= a.app.maxStep && n !== cur;
    const inner = `<span class="dot">${st === "done" ? ico("i-check") : n}</span><span class="lbl">${s.label}</span>`;
    return `<li class="st st-${st}" ${n === cur ? 'aria-current="step"' : ""}>${can ? `<button type="button" data-act="goto" data-step="${n}">${inner}</button>` : `<span class="st-in">${inner}</span>`}</li>`;
  }).join("");
  const pct = Math.round(((cur - 1) / 4) * 100);
  return `<nav class="stepper" aria-label="Application progress">
    <p class="step-count">Step ${cur} of 5 · <strong>${DP.CONFIG.steps[cur - 1].long}</strong></p>
    <div class="track" role="progressbar" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${cur}"><i style="width:${pct}%"></i></div>
    <ol>${items}</ol>
    <p class="saved" id="saved-ind">${ico("i-check")} <span>Progress saves automatically</span></p>
  </nav>`;
}

function photoWidget(a) {
  const url = DP.mem.photoUrl;
  const name = a.app.photoName;
  const initials = (a.app.personal.fullName || a.name).split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const err = DP.mem.photoErr || "";
  return `<div class="photo" id="photo-box">
    <div class="avatar">${url ? `<img src="${url}" alt="Your profile photo preview">` : `<span>${esc(initials)}</span>`}</div>
    <div class="photo-text"><strong>Profile photo <span class="opt">(optional)</span></strong>
      <span class="tiny">${name ? esc(name) + (url ? "" : " · preview not kept after a refresh") : "JPG or PNG, up to " + DP.CONFIG.maxFileMB + " MB. Mock upload."}</span>
      <div class="photo-btns">
        <label class="btn btn-soft btn-sm" for="photo-input">${ico("i-camera")} ${name ? "Replace" : "Choose photo"}</label>
        ${name ? `<button type="button" class="btn btn-ghost btn-sm" data-act="photo-remove">${ico("i-trash")} Remove</button>` : ""}
      </div>
      <input class="sr" type="file" id="photo-input" accept="image/jpeg,image/png,image/webp">
      ${err ? `<p class="err" role="alert">${ico("i-alert")}${esc(err)}</p>` : ""}
    </div></div>`;
}

function stepPersonal(a) {
  const p = a.app.personal;
  return `<h1>Tell us about yourself</h1>
  <p class="sub">We need a few details to set up your delivery partner profile.</p>
  <div class="card form">
    ${photoWidget(a)}
    ${field({ path: "personal.fullName", label: "Full legal name", ac: "name", cap: "words" })}
    ${field({ path: "personal.dob", label: "Date of birth", type: "date", ac: "bday", maxDate: DP.V.todayISO(), hint: `You must be at least ${DP.CONFIG.minAge} years old. This age is a prototype setting.` })}
    ${field({ path: "personal.gender", label: "Gender", type: "select", opt: true, options: ["Female", "Male", "Non-binary", "Prefer not to say"] })}
    <div class="field"><label>Verified mobile number</label>
      <div class="ro">${esc(DP.fmt.phone(a.cc, a.mobile))} <span class="chip chip-green">${ico("i-check")} Verified</span></div></div>
    ${field({ path: "personal.email", label: "Email", type: "email", mode: "email", ac: "email" })}
    ${field({ path: "personal.address", label: "Residential address", type: "textarea", ac: "street-address", rows: 2 })}
    ${field({ path: "personal.locality", label: "Area / locality", ac: "address-level3" })}
    <div class="two">
      ${field({ path: "personal.city", label: "City", ac: "address-level2" })}
      ${field({ path: "personal.pin", label: "PIN code", mode: "numeric", ac: "postal-code", max: 6 })}
    </div>
    ${field({ path: "personal.state", label: "State", type: "select", ac: "address-level1", options: DP.CONFIG.states })}
    <h2 class="sub-h">Emergency contact</h2>
    ${field({ path: "personal.ecName", label: "Contact name", ac: "off", cap: "words" })}
    ${field({ path: "personal.ecPhone", label: "Contact phone number", type: "tel", mode: "numeric", max: 14, ph: "10-digit number" })}
  </div>`;
}

function stepVehicle(a) {
  const vt = a.app.vehicle.type;
  const cards = DP.CONFIG.vehicles.map((v) => `
    <button type="button" class="vcard ${v.id === vt ? "sel" : ""}" data-act="pick-vehicle" data-v="${v.id}" role="radio" aria-checked="${v.id === vt}">
      ${ico(v.icon)}<span>${v.label}</span>${v.id === vt ? `<i class="vtick">${ico("i-check")}</i>` : ""}</button>`).join("");
  const err = DP.ui.errors["vehicle.type"];
  const fields = (DP.CONFIG.vehicleFields[vt] || []).map((f) => field({
    path: "vehicle." + f.key, label: f.label, opt: !f.req, type: f.type, options: f.options, hint: f.hint, ph: f.ph, mode: f.mode, upper: f.upper, max: f.kind === "number" ? 3 : undefined, cap: "words",
  })).join("");
  const licence = DP.CONFIG.licenceDetailsFor.includes(vt)
    ? `<h2 class="sub-h">Driving licence details</h2>
       ${field({ path: "vehicle.licenceNumber", label: "Licence number", upper: true, hint: "Check the number against your licence." })}
       ${field({ path: "vehicle.licenceExpiry", label: "Licence expiry date", type: "date", minDate: DP.V.todayISO() })}` : "";
  const note = vt === "bicycle" ? notice("info", "No driving licence or vehicle registration is needed for a bicycle.") : "";
  return `<h1>How will you deliver?</h1>
  <p class="sub">Choose your vehicle and provide the relevant details.</p>
  <div class="card form">
    <div class="vgrid" role="radiogroup" aria-label="Vehicle type">${cards}</div>
    ${err ? `<p class="err show" role="alert">${ico("i-alert")}${esc(err)}</p>` : ""}
    ${vt ? `<h2 class="sub-h">${DP.CONFIG.vehicles.find((v) => v.id === vt).label} details</h2>${note}${fields}${licence}` : ""}
  </div>`;
}

function stepDocs(a) {
  const vt = a.app.vehicle.type;
  const list = DP.Store.docsFor(vt);
  if (!vt) return `<h1>Upload your documents</h1><div class="card form">${notice("warn", "Choose your vehicle first so we can show the right documents.")}<button class="btn btn-primary" data-act="goto" data-step="2">Go to vehicle step</button></div>`;
  return `<h1>Upload your documents</h1>
  <p class="sub">Upload clear photos or files so we can review your application.</p>
  ${notice("info", "Prototype only. Files are not sent anywhere and their contents are not saved. Only the file name is remembered, and “Verified” is a demo label, not a real check.")}
  <div class="docs">${list.map((d) => docCard(d, "wizard")).join("")}</div>`;
}

function stepPayment(a) {
  const pay = a.app.payment;
  const showSaved = pay.set && !DP.mem.changeAcct;
  const acct = showSaved
    ? `<div class="field"><label>Account number</label><div class="ro mask">•••• •••• ${esc(pay.last4)} <button type="button" class="link-btn" data-act="change-acct">Change</button></div>
        <p class="hint">Only the last 4 digits are kept in this prototype.</p></div>`
    : `${field({ path: "mem.acct", label: "Account number", pw: true, mode: "numeric", max: 18, ac: "off", hint: "Hidden as you type. Tap the eye to check it." })}
       ${field({ path: "mem.acct2", label: "Confirm account number", mode: "numeric", max: 18, ac: "off", pw: true })}`;
  return `<h1>Where should we send your earnings?</h1>
  <p class="sub">Add your payout details. These will be used for delivery partner payouts once you are approved and payout functionality is available.</p>
  <div class="card form">
    ${notice("info", "Use mock details only. No money moves in this prototype.")}
    ${field({ path: "payment.holder", label: "Account holder name", cap: "words", ac: "off" })}
    ${field({ path: "payment.bank", label: "Bank name", ac: "off", cap: "words" })}
    ${acct}
    ${field({ path: "payment.ifsc", label: "IFSC code", upper: true, max: 11, hint: "11 characters, for example ABCD0123456.", ac: "off" })}
    ${field({ path: "payment.upi", label: "UPI ID", opt: true, ph: "name@bank", mode: "email", ac: "off", hint: "If you want payouts by UPI too." })}
  </div>`;
}

const mask = (l4) => `•••• •••• ${l4}`;
function rc(title, step, rows, extra = "") {
  return `<section class="card rcard"><div class="rc-head"><h2>${title}</h2>
    <button type="button" class="btn btn-soft btn-sm" data-act="goto" data-step="${step}" aria-label="Edit ${esc(title)}">${ico("i-edit")} Edit</button></div>
    <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v || '<span class="missing">Not provided</span>'}</dd></div>`).join("")}</dl>${extra}</section>`;
}
function reviewStatus(a) {
  const errs = DP.Store.allErrors(a);
  const todo = [];
  Object.keys(errs).forEach((n) => Object.values(errs[n]).forEach((m) => todo.push({ n: Number(n), m })));
  if (!a.app.declared) todo.push({ n: 5, m: "Tick the declaration below." });
  return todo;
}
function stepReview(a) {
  const p = a.app.personal, v = a.app.vehicle, pay = a.app.payment, vt = v.type;
  const vlabel = (DP.CONFIG.vehicles.find((x) => x.id === vt) || {}).label;
  const vrows = [["Vehicle type", esc(vlabel)]];
  (DP.CONFIG.vehicleFields[vt] || []).forEach((f) => { if (v[f.key] || f.req) vrows.push([f.label, esc(v[f.key])]); });
  if (DP.CONFIG.licenceDetailsFor.includes(vt)) { vrows.push(["Licence number", esc(v.licenceNumber)], ["Licence expiry", esc(v.licenceExpiry)]); }
  const docRows = DP.Store.docsFor(vt).map((d) => {
    const rec = a.app.docs[d.id];
    const req = DP.Store.docRequired(d, vt);
    return [esc(d.name) + (req ? "" : ' <span class="opt">(optional)</span>'), rec && rec.name ? `${esc(rec.name)} ${docChip(rec.status)}` : (req ? "" : '<span class="tiny">Not added</span>')];
  });
  const todo = reviewStatus(a);
  const ready = todo.length === 0;
  const flash = DP.ui.errors["app.declared"] || "";
  return `<h1>Review your application</h1>
  <p class="sub">Check your details carefully before submitting.</p>
  ${rc("Personal information", 1, [["Name", esc(p.fullName)], ["Date of birth", esc(DP.fmt.date(p.dob ? p.dob + "T00:00:00" : 0))],
    ["Mobile", esc(DP.fmt.phone(a.cc, a.mobile)) + " (verified)"], ["Email", esc(p.email)],
    ["Address", [p.address, p.locality, p.city, p.state, p.pin].filter(Boolean).map(esc).join(", ")],
    ["Emergency contact", [p.ecName, p.ecPhone].filter(Boolean).map(esc).join(" · ")]])}
  ${rc("Vehicle information", 2, vrows)}
  ${rc("Documents", 3, docRows)}
  ${rc("Payment details", 4, [["Account holder", esc(pay.holder)], ["Bank", esc(pay.bank)], ["Account number", pay.set ? mask(esc(pay.last4)) : ""], ["IFSC", esc(pay.ifsc)], ...(pay.upi ? [["UPI ID", esc(pay.upi)]] : [])])}
  <section class="card decl ${flash ? "doc-err" : ""}">
    <label class="check"><input type="checkbox" data-f="app.declared" ${a.app.declared ? "checked" : ""}><span>I confirm that the information I have provided is accurate to the best of my knowledge.</span></label>
    ${flash ? `<p class="err show" role="alert">${ico("i-alert")}${esc(flash)}</p>` : ""}
  </section>
  <section class="card todo" id="todo" ${ready ? "hidden" : ""}><h2>Still to do</h2>
    <ul>${todo.map((t) => `<li><button type="button" class="link-btn" data-act="goto" data-step="${t.n}">${esc(t.m)}</button></li>`).join("")}</ul></section>`;
}

SC.wizard = function (step, fix) {
  const a = DP.Store.acct();
  a.app.step = step;
  DP.ui.schema = DP.Store.schema(step, a);
  const body = [null, stepPersonal, stepVehicle, stepDocs, stepPayment, stepReview][step](a);
  const ready = step === 5 && reviewStatus(a).length === 0;
  let actions;
  if (fix) {
    actions = `<div class="actions"><a class="btn btn-soft" href="#/status">Cancel</a><button class="btn btn-primary" type="button" data-act="fix-save">Save changes</button></div>`;
  } else if (step === 5) {
    actions = `<div class="actions"><button class="btn btn-soft" type="button" data-act="back">${ico("i-back")} Back</button>
      <button class="btn btn-primary" type="button" id="submit-btn" data-act="submit" ${ready ? "" : "disabled"}>Submit Application</button></div>
      <button class="link-btn exit" type="button" data-act="save-exit">Save and exit</button>`;
  } else {
    actions = `<div class="actions">${step > 1 ? `<button class="btn btn-soft" type="button" data-act="back">${ico("i-back")} Back</button>` : ""}
      <button class="btn btn-primary" type="button" data-act="next">Continue ${ico("i-arrow")}</button></div>
      <button class="link-btn exit" type="button" data-act="save-exit">Save and exit</button>`;
  }
  return `<div class="wrap wiz">
    <aside class="wiz-side">${stepper(a, step, fix)}</aside>
    <div class="wiz-main">
      ${fix ? notice("warn", "You are updating a submitted application. Only change what we asked for.") : ""}
      <form data-form="wizard" novalidate onsubmit="return false">${body}</form>
      <div class="action-bar">${actions}</div>
    </div></div>`;
};
