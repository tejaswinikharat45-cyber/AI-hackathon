// ============================================================
//  DOBARA DELIVERY PARTNER ONBOARDING - dp-status.js
//  Submission confirmation, application status dashboard,
//  approved placeholder and the Development Demo Controls.
// ============================================================

// ---------- SUBMITTED ----------
SC.submitted = function () {
  const a = DP.Store.acct(), ap = a.app;
  return `<div class="wrap narrow page"><div class="card success-card">
    <span class="big-check">${ico("i-check")}</span>
    <h1>Application Submitted!</h1>
    <p>Thank you for joining Dobara. Your application has been submitted for review.</p>
    <dl class="facts"><div><dt>Application ID</dt><dd><strong>${esc(ap.appId)}</strong></dd></div>
      <div><dt>Submitted</dt><dd>${DP.fmt.dateTime(ap.submittedAt)}</dd></div>
      <div><dt>Status</dt><dd>${appChip(ap.status)}</dd></div></dl>
    <p class="next"><strong>What happens next</strong><br>Your application and documents will be reviewed. You can track your application status here and we'll let you know if any additional information is required.</p>
    <a class="btn btn-primary btn-lg btn-block" href="#/status">Track My Application</a></div></div>`;
};

// ---------- STATUS DASHBOARD ----------
function timeline(ap) {
  const s = ap.status;
  const created = { t: "Account created", st: "done" };
  const sub = { t: "Application submitted", d: ap.submittedAt ? DP.fmt.date(ap.submittedAt) : "", st: s === "draft" ? "todo" : "done" };
  let rev = { t: "Application review", st: "todo" };
  let dec = { t: "Decision", st: "todo" };
  if (s === "pending") rev = { t: "Application review", d: "Waiting to start", st: "current" };
  if (s === "under_review") rev = { t: "Application review", d: "In progress", st: "current" };
  if (s === "info_required") rev = { t: "Application review", d: "Paused. We need more information.", st: "warn" };
  if (s === "approved" || s === "rejected") { rev = { t: "Application review", d: "Completed", st: "done" }; dec = { t: "Decision", d: (s === "approved" ? "Approved" : "Not approved") + " · " + DP.fmt.date(ap.decidedAt), st: "done" }; }
  return `<ol class="tl">${[created, sub, rev, dec].map((x) => `<li class="tl-${x.st}"><span class="tl-dot">${x.st === "done" ? ico("i-check") : ""}</span><div><strong>${x.t}</strong>${x.d ? `<small>${esc(x.d)}</small>` : ""}</div></li>`).join("")}</ol>`;
}

function statusBanner(a) {
  const ap = a.app, s = ap.status;
  const first = DP.Store.firstIncomplete(a);
  if (s === "draft") {
    const todo = [1, 2, 3, 4].filter((n) => !DP.Store.stepDone(n, a));
    return `<section class="card banner b-draft"><h2>Your application isn't complete yet.</h2>
      <div class="track"><i style="width:${(4 - todo.length) * 25}%"></i></div>
      <p class="tiny">${4 - todo.length} of 4 sections complete</p>
      ${todo.length ? `<ul class="todo-list">${todo.map((n) => `<li><button class="link-btn" data-act="goto-apply" data-step="${n}">${DP.CONFIG.steps[n - 1].long}</button></li>`).join("")}</ul>` : "<p>Everything is filled in. Review and submit when you are ready.</p>"}
      <a class="btn btn-primary" href="#/apply/${first}">Continue Application</a></section>`;
  }
  if (s === "pending") return `<section class="card banner"><h2>Your application has been submitted and is waiting for review.</h2><p>No action is needed right now. This page updates as your application moves along.</p></section>`;
  if (s === "under_review") return `<section class="card banner"><h2>Our team is reviewing your application and documents.</h2><p>Review progress is shown in the timeline below.</p></section>`;
  if (s === "info_required") return corrections(a);
  if (s === "approved") return `<section class="card banner b-approved"><span class="big-check sm">${ico("i-check")}</span><h2>You're approved! Welcome to Dobara.</h2>
      <dl class="facts"><div><dt>Application ID</dt><dd>${esc(ap.appId)}</dd></div><div><dt>Status</dt><dd>${appChip("approved")}</dd></div>
      <div><dt>Approval date (mock)</dt><dd>${DP.fmt.date(ap.decidedAt)}</dd></div></dl>
      <p><strong>Next steps</strong><br>The Dobara delivery partner app is being built. When it is ready you will set it up here and start delivering.</p>
      <a class="btn btn-primary btn-lg" href="#/app/home">Continue ${ico("i-arrow")}</a></section>`;
  if (s === "rejected") return `<section class="card banner b-rejected"><h2>We couldn't approve your application</h2>
      <p>Thank you for taking the time to apply to Dobara. After reviewing your application, we are not able to move forward with it right now.</p>
      <div class="notice notice-warn">${ico("i-info")}<div><strong>Reason</strong><p>${esc(ap.rejectReason || "No reason was provided.")}</p></div></div>
      <div class="banner-btns"><button class="btn btn-dark" data-act="support">${ico("i-headset")} Contact support</button>
      ${ap.reapplyAllowed ? `<button class="btn btn-primary" data-act="reapply">Reapply</button>` : ""}</div>
      ${ap.reapplyAllowed ? "" : '<p class="tiny">Reapplying is not available for this application.</p>'}</section>`;
  return "";
}

function corrections(a) {
  const ap = a.app;
  const open = ap.corrections;
  const docsOk = !Object.values(ap.docs).some((d) => ["rejected", "needs_correction"].includes(d.status));
  const canResubmit = open.every((c) => c.done) && docsOk;
  const items = open.map((c) => {
    if (c.kind === "doc") {
      const cfg = DP.CONFIG.docs.find((d) => d.id === c.docId);
      const rec = ap.docs[c.docId];
      const fixed = c.done || (rec && !["rejected", "needs_correction"].includes(rec.status));
      return `<li class="corr ${fixed ? "corr-done" : ""}"><div><strong>${esc(cfg ? cfg.name : c.docId)}</strong>
        <p><b>Reason:</b> ${esc(c.reason)}</p><p><b>How to fix:</b> ${esc(c.instruction)}</p></div>
        ${fixed ? `<span class="chip chip-sage">${ico("i-check")} Replaced</span>` : `<a class="btn btn-soft btn-sm" href="#doc-${c.docId}" data-act="jump" data-doc="${c.docId}">Upload replacement</a>`}</li>`;
    }
    return `<li class="corr ${c.done ? "corr-done" : ""}"><div><strong>Update: ${DP.CONFIG.steps[c.step - 1].long}</strong>
      <p><b>Reason:</b> ${esc(c.reason)}</p><p><b>How to fix:</b> ${esc(c.instruction)}</p></div>
      ${c.done ? `<span class="chip chip-sage">${ico("i-check")} Updated</span>` : `<a class="btn btn-soft btn-sm" href="#/apply/${c.step}?fix=1">Edit details</a>`}</li>`;
  }).join("");
  return `<section class="card banner b-info" id="corrections"><h2>We need a little more information before we can continue reviewing your application.</h2>
    <h3>Information required</h3><ul class="corr-list">${items || "<li>Check the highlighted documents below.</li>"}</ul>
    <button class="btn btn-primary btn-lg" data-act="resubmit" ${canResubmit ? "" : "disabled"}>Update Application</button>
    <p class="tiny">${canResubmit ? "All updates are in. Send them to our team." : "Make each update above, then send your changes. You do not need to start again."}</p></section>`;
}

function docDashboard(a) {
  const ap = a.app, vt = ap.vehicle.type;
  const list = DP.Store.docsFor(vt).filter((d) => ap.docs[d.id] || DP.Store.docRequired(d, vt));
  if (!list.length) return "";
  const canFix = ["pending", "under_review", "info_required"].includes(ap.status);
  return `<section class="stat-sec"><h2>Document status</h2>
    <div class="docs">${list.map((d) => {
      const rec = ap.docs[d.id];
      const flagged = rec && ["rejected", "needs_correction"].includes(rec.status);
      if (flagged && canFix) return docCard(d, "status");
      return `<article class="card doc-row" id="doc-${d.id}" data-mode="status"><div><strong>${esc(d.name)}</strong>
        <span class="tiny">${rec ? esc(rec.name) : "Not uploaded"}</span>${rec && rec.reason ? `<span class="tiny">${esc(rec.reason)}</span>` : ""}</div>${docChip(rec ? rec.status : "not_uploaded")}</article>`;
    }).join("")}</div></section>`;
}
function refreshDocSummary() { // after a replacement upload on the status page
  if (location.hash.startsWith("#/status")) {
    const keep = window.scrollY;
    const a = DP.Store.acct();
    if (!a) return;
    const box = $("#corrections");
    if (box) { const t = document.createElement("div"); t.innerHTML = corrections(a); box.replaceWith(t.firstElementChild); }
    window.scrollTo(0, keep);
  }
}

SC.status = function () {
  const a = DP.Store.acct(), ap = a.app;
  return `<div class="wrap status page">
    <h1>Your Application</h1>
    <section class="card head-card"><dl class="facts">
      <div><dt>Applicant</dt><dd><strong>${esc(a.name)}</strong></dd></div>
      <div><dt>Application ID</dt><dd>${esc(ap.appId || "Not submitted yet")}</dd></div>
      <div><dt>Submitted</dt><dd>${ap.submittedAt ? DP.fmt.dateTime(ap.submittedAt) : "—"}</dd></div>
      <div><dt>Status</dt><dd>${appChip(ap.status)}</dd></div></dl></section>
    <div class="status-grid">
      <div>${statusBanner(a)}${docDashboard(a)}</div>
      <aside>
        <section class="card"><h2>Progress</h2>${timeline(ap)}</section>
        <section class="card support"><h2>Need help?</h2><p>Questions about your application? Our team can help.</p>
          <button class="btn btn-soft btn-block" data-act="support">${ico("i-headset")} Contact Dobara support</button></section>
      </aside>
    </div></div>`;
};

SC.coming = function () {
  return `<div class="wrap narrow page"><div class="card success-card">
    <span class="big-check">${ico("i-bolt")}</span>
    <h1>Your Delivery Partner App is coming next.</h1>
    <p>You're approved, ${esc(DP.Store.acct().name.split(" ")[0])}. The Dobara delivery app is being built. We'll bring you back here when it's ready.</p>
    <a class="btn btn-soft btn-block" href="#/status">Back to my application</a></div></div>`;
};

// ============================================================
//  DEVELOPMENT DEMO CONTROLS (prototype only, not real review tools)
// ============================================================
DP.dev = {
  render() {
    const root = $("#dev-root");
    if (!DP.isDev || !DP.ui.devOpen) { root.innerHTML = ""; return; }
    const a = DP.Store.acct();
    const st = DP.Store.state();
    const people = st.accounts.map((x) => `<option value="${x.id}" ${a && a.id === x.id ? "selected" : ""}>${esc(x.name)} · ${DP.CONFIG.appStatus[x.app.status]}</option>`).join("");
    let body = `<label class="dl">Switch demo applicant<select data-dev="who"><option value="">None (signed out)</option>${people}</select></label>`;
    if (a) {
      const ap = a.app, vt = ap.vehicle.type;
      const docs = DP.Store.docsFor(vt);
      body += `<h3>Application status</h3><div class="dev-btns">${Object.keys(DP.CONFIG.appStatus).map((k) =>
        `<button type="button" class="${ap.status === k ? "on" : ""}" data-act="dev-status" data-v="${k}">${DP.CONFIG.appStatus[k]}</button>`).join("")}</div>
      <h3>Rejection</h3>
      <label class="dl">Reason<select data-dev="rej-preset"><option value="">Choose a sample reason…</option>${DP.CONFIG.rejectionPresets.map((r) => `<option>${esc(r)}</option>`).join("")}</select></label>
      <textarea data-dev="rej" rows="2" placeholder="Or type your own reason">${esc(ap.rejectReason)}</textarea>
      <button type="button" class="dev-act" data-act="dev-reject">Reject with this reason</button>
      <label class="dev-check"><input type="checkbox" data-dev="reapply" ${ap.reapplyAllowed ? "checked" : ""}> Reapplication allowed</label>
      <h3>Request a correction</h3>
      ${docs.length ? `<label class="dl">Document<select data-dev="corr-doc">${docs.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label>
        <textarea data-dev="corr" rows="2" placeholder="Reason / instructions">${esc(DP.CONFIG.correctionPresets[0])}</textarea>
        <button type="button" class="dev-act" data-act="dev-correct">Request correction</button>` : '<p class="tiny">Choose a vehicle in the application first.</p>'}
      <button type="button" class="dev-act" data-act="dev-info">Ask for address update (non-document)</button>
      <h3>Approval</h3><button type="button" class="dev-act" data-act="dev-status" data-v="approved">Approve application</button>
      <h3>Document statuses</h3>
      ${docs.length ? docs.map((d) => `<label class="dl">${esc(d.name)}<select data-dev="doc" data-doc="${d.id}">
        ${["not_uploaded", "uploaded", "pending", "verified", "rejected", "needs_correction"].map((k) => `<option value="${k}" ${(ap.docs[d.id] ? ap.docs[d.id].status : "not_uploaded") === k ? "selected" : ""}>${DP.CONFIG.docStatus[k]}</option>`).join("")}</select></label>`).join("") : '<p class="tiny">No documents for this vehicle yet.</p>'}`;
      const ords = a.ops ? a.ops.orderList : [];
      const first = ords.find((x) => x.orderId === "DB-20481");
      body += `<h3>Orders demo data</h3><p class="tiny">Approved partners only. Orders are empty unless you load demo data.</p>
        <div class="dev-btns"><button type="button" data-act="dev-orders-load">Load demo orders</button><button type="button" data-act="dev-orders-clear">Clear (empty state)</button></div>
        ${first ? `<label class="dl">Status of ${first.orderId}<select data-dev="order-status">${Object.keys(DP.Orders.LABEL).map((k) => `<option value="${k}" ${first.status === k ? "selected" : ""}>${DP.Orders.LABEL[k]}</option>`).join("")}</select></label>` : ""}`;
      const pays = a.ops ? a.ops.payouts || [] : [];
      body += `<h3>Earnings demo data</h3><p class="tiny">Earnings come from completed orders. Enabling loads the demo orders and payouts together.</p>
        <div class="dev-btns"><button type="button" data-act="dev-earn-enable">Enable / reset mock earnings</button><button type="button" data-act="dev-earn-disable">Disable (empty state)</button>
        <button type="button" data-act="dev-earn-payouts-reset">Reset mock payouts</button><button type="button" data-act="dev-earn-payouts-clear">Remove payouts</button></div>
        ${pays.map((p) => `<label class="dl">Status of ${p.payoutId}<select data-dev="payout-status" data-id="${p.payoutId}">${["paid", "processing", "pending"].map((k) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${DP.Earnings.PAYOUT_LABEL[k]}</option>`).join("")}</select></label>`).join("")}`;
      if (DP.Demo && DP.Demo.isDemo(a)) body += `<h3>Farhan showcase</h3><p class="tiny">Order history, earnings and incoming requests for presentations.</p>
        <div class="dev-btns"><button type="button" data-act="dev-demo-reseed">Reset showcase data</button></div>`;
      const tks = a.ops && a.ops.support ? a.ops.support.tickets : [];
      body += `<h3>Support demo data</h3><p class="tiny">Tickets are empty unless you load samples.</p>
        <div class="dev-btns"><button type="button" data-act="dev-sup-load">Load sample tickets</button><button type="button" data-act="dev-sup-clear">Clear (empty state)</button><button type="button" data-act="dev-sup-fb">Reset FAQ feedback</button></div>
        ${tks.map((t) => `<label class="dl">${t.id.slice(-4)} ${esc(t.title)}<select data-dev="ticket-status" data-id="${t.id}">${Object.keys(DP.Support.ST).map((k) => `<option value="${k}" ${t.status === k ? "selected" : ""}>${DP.Support.ST[k]}</option>`).join("")}</select></label>`).join("")}`;
    } else body += '<p class="tiny">Sign in as a demo applicant to change their application.</p>';
    if (DP.Cloud) body += DP.Cloud.panel();
    body += `<button type="button" class="dev-act danger" data-act="dev-reset">Reset all demo data</button>`;
    root.innerHTML = `<div class="dev-scrim" data-act="dev-toggle"></div>
      <aside class="dev" role="dialog" aria-label="Development Demo Controls">
        <div class="dev-head"><div><strong>Development Demo Controls</strong><small>Prototype tools. This is not real application review.</small></div>
          <button class="icon-btn" data-act="dev-toggle" aria-label="Close demo controls">${ico("i-close")}</button></div>
        <div class="dev-body">${body}</div></aside>`;
  },
  setStatus(k) {
    const a = DP.Store.acct(), ap = a.app, vt = ap.vehicle.type;
    const now = Date.now();
    if (k !== "draft" && !ap.appId) { ap.appId = DP.Store.newAppId(); ap.submittedAt = now; }
    if (k === "draft") { ap.appId = null; ap.submittedAt = null; ap.corrections = []; ap.decidedAt = null; ap.maxStep = Math.max(ap.maxStep, 4); ap.step = DP.Store.firstIncomplete(a); }
    ap.status = k;
    if (k === "approved" || k === "rejected") { ap.decidedAt = now; ap.corrections = []; if (k === "rejected" && !ap.rejectReason) ap.rejectReason = DP.CONFIG.rejectionPresets[1]; }
    if (k === "info_required" && !ap.corrections.length) this.addCorrection(DP.Store.docsFor(vt)[0], DP.CONFIG.correctionPresets[0]);
    if (k === "pending" || k === "under_review") ap.corrections = [];
    if (k !== "draft") Object.keys(ap.docs).forEach((d) => { if (ap.docs[d].status === "uploaded") ap.docs[d].status = "pending"; });
    DP.Store.flush();
  },
  addCorrection(cfg, reason) {
    if (!cfg) return;
    const ap = DP.Store.acct().app;
    const rec = ap.docs[cfg.id] || (ap.docs[cfg.id] = { name: `mock-${cfg.id}.pdf`, type: "application/pdf", size: 120000, status: "pending", at: Date.now() });
    rec.status = "needs_correction"; rec.reason = reason;
    ap.corrections = ap.corrections.filter((c) => !(c.kind === "doc" && c.docId === cfg.id));
    ap.corrections.push({ id: "c" + Date.now(), kind: "doc", docId: cfg.id, reason, instruction: "Upload a clear, complete photo or scan of this document.", done: false });
    ap.status = "info_required";
  },
};
