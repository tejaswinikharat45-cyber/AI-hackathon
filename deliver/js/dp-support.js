// ============================================================
//  DOBARA DELIVERY PARTNER - HELP & SUPPORT
//  Static help content (categories, FAQs) lives in DP.Support.
//  Tickets and FAQ feedback live in account.ops.support, per partner,
//  empty by default. Sample tickets load only from the dev-only
//  controls. No real support backend, email, phone or hotline exists
//  yet: contact details below are placeholders to be filled in.
//  Routes: support, help (FAQ library), helpcat/<cat>, newticket/<cat>~<orderId>,
//          tickets, ticket/<id>, ticketdone/<id>
// ============================================================
DP.Support = (function () {
  // ---- OFFICIAL CONTACT DETAILS: fill these in when Dobara provides them ----
  const CONTACT = { email: "", phone: "" };   // e.g. email: "partners@example.com", phone: "+91 ..."

  const CATS = [
    { id: "orders", title: "Orders & Deliveries", icon: "i-clipboard", cls: "sc-a", desc: "Pickup, customer and delivery problems.",
      topics: ["Issues accepting orders", "Restaurant pickup problems", "Customer unavailable", "Delivery delays", "Incorrect order details"] },
    { id: "earnings", title: "Earnings & Payments", icon: "i-coin", cls: "sc-b", desc: "Earnings, payouts and transactions.",
      topics: ["Missing earnings", "Incorrect delivery payout", "Payment or payout question", "Transaction discrepancy"] },
    { id: "account", title: "Account & Profile", icon: "i-user", cls: "sc-c", desc: "Profile, documents and account status.",
      topics: ["Profile update", "Documents", "Account access", "Application or account status"] },
    { id: "tech", title: "App & Technical Issues", icon: "i-settings", cls: "sc-d", desc: "Location, notifications and app problems.",
      topics: ["App not working", "Location problem", "Notifications not appearing", "Technical glitch"] },
    { id: "safety", title: "Safety & Emergencies", icon: "i-alert", cls: "sc-safe", desc: "Unsafe situations, accidents and urgent help.",
      topics: ["Unsafe delivery situation", "Accident", "Emergency assistance"] },
    { id: "other", title: "Other Issues", icon: "i-help", cls: "sc-e", desc: "Anything that doesn't fit above.",
      topics: ["General question", "Feedback", "Something else"] },
  ];

  const C = "This answer depends on Dobara's operational policy, which hasn't been confirmed yet.";
  const FAQS = [
    { id: "f1", cat: "orders", q: "How do I accept a delivery request?", a: "When requests are available, they appear on your Home screen while you're online. Open the request, review the details and choose Accept. Delivery requests aren't live in this version of the app yet.", c: true },
    { id: "f2", cat: "orders", q: "What if the restaurant is not ready with my order?", a: "Stay safe and wait at the pickup point for a short while, then raise a support ticket with the order ID so the team can help. How long to wait and any compensation are policy matters.", c: true },
    { id: "f3", cat: "orders", q: "What should I do if the customer is unavailable?", a: "Try the contact options available in the delivery workflow, then raise a support ticket with the order ID. Dobara's rules for unavailable customers haven't been set up in this app yet.", c: true },
    { id: "f4", cat: "orders", q: "What happens if I cannot complete a delivery?", a: "Raise a support ticket as soon as possible and include the order ID and what happened. What happens to the order and to any payout is decided by Dobara's policy.", c: true },
    { id: "f5", cat: "orders", q: "What if the order details are incorrect?", a: "Don't guess. Raise a support ticket with the order ID and describe what looks wrong, for example the address or the items." },
    { id: "f6", cat: "earnings", q: "How are my delivery earnings calculated?", a: "Dobara hasn't published its earnings formula in this app. Each completed delivery shows the amount earned on its transaction page. No fees or deductions are shown here.", c: true },
    { id: "f7", cat: "earnings", q: "Where can I see my completed delivery earnings?", a: "Open Earnings from the bottom menu or from View Earnings on Home. Pick a date range to see each completed delivery and tap one to see its details." },
    { id: "f8", cat: "earnings", q: "Why is an order payout different from what I expected?", a: "Open the transaction in Earnings to check the amount recorded. If it still looks wrong, raise a ticket under Earnings & Payments and include the order ID." },
    { id: "f9", cat: "earnings", q: "How do payouts work?", a: "Payout records appear in Earnings under Payouts, with a status such as Paid, Processing or Pending. Dobara's payout schedule hasn't been set up in this app.", c: true },
    { id: "f10", cat: "account", q: "How can I update my profile?", a: "Open Profile and choose Edit Profile to change your email, address, locality, city and PIN code. Some details can't be edited after approval." },
    { id: "f11", cat: "account", q: "How can I update my documents?", a: "Documents are managed through your application status page. If a document needs correction, you'll see it listed there. Rules for changing documents after approval haven't been confirmed.", c: true },
    { id: "f12", cat: "account", q: "Why is my account still pending approval?", a: "Applications are reviewed before approval. Check your application status page for the current stage and any requested corrections. Review times haven't been confirmed.", c: true },
    { id: "f13", cat: "account", q: "How do I change my registered phone number?", a: "Phone number changes aren't available in the app. Raise a ticket under Account & Profile. How Dobara verifies a change hasn't been confirmed.", c: true },
    { id: "f14", cat: "tech", q: "Why is my location not updating?", a: "Check that location access is allowed for your browser or device and that you have a network connection. Then reload the app. If it keeps happening, raise a ticket under App & Technical Issues." },
    { id: "f15", cat: "tech", q: "Why am I not receiving delivery requests?", a: "Make sure you're online on the Home screen. Delivery requests aren't live in this version of the app yet, so none will appear for now." },
    { id: "f16", cat: "tech", q: "What should I do if the app crashes?", a: "Reload the page and sign in again. Your account details stay saved. If it keeps crashing, raise a ticket and describe what you were doing." },
    { id: "f17", cat: "tech", q: "Why can't I go online?", a: "Only approved partners can use the delivery app. If you're signed in and approved but the toggle doesn't respond, reload the app and try again, then raise a ticket if it continues." },
    { id: "f18", cat: "safety", q: "What should I do if I face an unsafe situation?", a: "Your safety comes first. Move to a safe place and contact local emergency services if you are in danger. When you're safe, report it using Report a safety issue." },
    { id: "f19", cat: "safety", q: "What should I do if I have an accident during a delivery?", a: "Get to safety and seek medical help if anyone is hurt. Contact local emergency services if needed. Then report the accident through a safety ticket. Dobara's accident procedure hasn't been confirmed.", c: true },
  ];

  const ST = { submitted: "Submitted", in_review: "In Review", awaiting: "Awaiting Partner Response", resolved: "Resolved", closed: "Closed" };
  const CHIP = { submitted: "light", in_review: "gold", awaiting: "peach", resolved: "green", closed: "olive" };

  const H = 3600000, D = 86400000;
  function mockTickets() {
    const now = Date.now(), base = { mock: true, attachment: null };
    return [
      { ...base, id: "TKT-20261128-1003", title: "App location not updating", category: "tech", issueType: "Location problem", orderId: "",
        description: "My location on the Home screen is stuck on the same place even after I move. I tried reloading the app.",
        createdAt: now - 3 * H, status: "submitted", replies: [], timeline: [{ status: "submitted", at: now - 3 * H }] },
      { ...base, id: "TKT-20261127-1002", title: "Missing earnings", category: "earnings", issueType: "Missing earnings", orderId: "DB-20465",
        description: "I completed delivery DB-20465 but I can't find the earnings for it in my list.",
        createdAt: now - D - 2 * H, status: "in_review",
        replies: [{ from: "support", text: "Thanks for reporting this. We're reviewing the order and will update this ticket. (Sample reply)", at: now - D + H }],
        timeline: [{ status: "submitted", at: now - D - 2 * H }, { status: "in_review", at: now - D + H }] },
      { ...base, id: "TKT-20261125-1001", title: "Restaurant pickup delay", category: "orders", issueType: "Restaurant pickup problems", orderId: "DB-20450",
        description: "The restaurant kept me waiting at the pickup counter for a long time before handing over the order.",
        createdAt: now - 3 * D, status: "resolved",
        replies: [{ from: "support", text: "We've noted the delay with the restaurant. This ticket is now resolved. (Sample reply)", at: now - 2 * D }],
        timeline: [{ status: "submitted", at: now - 3 * D }, { status: "in_review", at: now - 3 * D + 2 * H }, { status: "resolved", at: now - 2 * D }] },
      { ...base, id: "TKT-20261126-1004", title: "Document question", category: "account", issueType: "Documents", orderId: "",
        description: "I'm not sure which document photo needs to be uploaded again.",
        createdAt: now - 2 * D, status: "awaiting",
        replies: [{ from: "support", text: "Could you tell us which document you're referring to? (Sample reply)", at: now - D - 5 * H }],
        timeline: [{ status: "submitted", at: now - 2 * D }, { status: "in_review", at: now - 2 * D + H }, { status: "awaiting", at: now - D - 5 * H }] },
    ];
  }

  const st = () => { const o = DP.Ops.st(); o.support = o.support || { tickets: [], fb: {}, seq: 1000 }; return o.support; };
  const tickets = () => st().tickets.slice().sort((a, b) => b.createdAt - a.createdAt);
  const getTicket = (id) => st().tickets.find((t) => t.id === id) || null;
  const cat = (id) => CATS.find((c) => c.id === id);
  function nextId() {
    const s = st(), d = new Date(), ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    let id; do { s.seq += 1; id = `TKT-${ymd}-${s.seq}`; } while (s.tickets.some((t) => t.id === id));
    return id;
  }
  function submit(f) {
    const t = { id: nextId(), title: f.subject.trim(), category: f.cat, issueType: f.type, orderId: f.order.trim().toUpperCase(),
      description: f.desc.trim(), createdAt: Date.now(), status: "submitted", replies: [], attachment: f.file ? { name: f.file.name, size: f.file.size } : null, mock: false,
      timeline: [{ status: "submitted", at: Date.now() }] };
    st().tickets.push(t); DP.Store.flush(); return t;
  }
  function setStatus(id, status) {
    const t = getTicket(id); if (!t || !ST[status] || t.status === status) return;
    t.status = status; t.timeline.push({ status, at: Date.now() }); DP.Store.flush();
  }
  function reply(id, text) {
    const t = getTicket(id); if (!t || t.status !== "awaiting") return false;
    t.replies.push({ from: "partner", text, at: Date.now() }); setStatus(id, "in_review"); DP.Store.flush(); return true;
  }
  const loadMock = () => { const s = st(); s.tickets = mockTickets(); s.seq = Math.max(s.seq, 1004); DP.Store.flush(); };
  const clearTickets = () => { st().tickets = []; DP.Store.flush(); };

  function search(q, catId) {
    const words = (q || "").toLowerCase().split(/\s+/).filter(Boolean);
    return FAQS.filter((f) => (!catId || f.cat === catId) && words.every((w) => (f.q + " " + f.a + " " + cat(f.cat).title).toLowerCase().includes(w)));
  }
  return { CONTACT, CATS, FAQS, ST, CHIP, C, st, tickets, getTicket, cat, submit, setStatus, reply, loadMock, clearTickets, search };
})();

// ---------- pieces ----------
const sBack = (href, label) => `<a class="back o-back" href="${href}">${ico("i-back")} ${label}</a>`;
const sTag = (x) => (DP.isDev && x.mock ? `<span class="chip chip-olive demo-tag">Demo data</span>` : "");
const sChip = (s) => `<span class="chip chip-${DP.Support.CHIP[s]}">${DP.Support.ST[s]}</span>`;
const sErr = (m) => (m ? `<p class="err show" role="alert">${ico("i-alert")}<span>${esc(m)}</span></p>` : "");
const sEmpty = (icon, t, d, btn) => `<div class="o-card empty"><span class="e-ico">${ico(icon)}</span><strong>${t}</strong><p>${d}</p>${btn || ""}</div>`;
const ticketBtn = (cat, label) => `<a class="btn btn-primary btn-block" href="#/app/newticket/${cat || ""}">${ico("i-headset")} ${label || "Raise a support ticket"}</a>`;

function fbBlock(f) {
  const v = DP.Support.st().fb[f.id];
  return v ? `<span class="fb-done">${ico("i-check")} Thanks for your feedback.</span>`
    : `<span>Was this helpful?</span><button type="button" class="btn btn-soft fb-b" data-act="s-fb" data-id="${f.id}" data-v="yes">Yes</button><button type="button" class="btn btn-soft fb-b" data-act="s-fb" data-id="${f.id}" data-v="no">No</button>`;
}
function faqItem(f, showCat) {
  return `<details class="o-card acc faq"><summary><span>${esc(f.q)}</span>${ico("i-chev", "acc-chev")}</summary>
    <p>${esc(f.a)}</p>${f.c ? `<p class="faq-conf">${ico("i-info")}<span>Needs confirmation. ${DP.Support.C}</span></p>` : ""}
    ${showCat ? `<small class="faq-cat">${esc(DP.Support.cat(f.cat).title)}</small>` : ""}
    <div class="faq-fb" data-faq="${f.id}">${fbBlock(f)}</div></details>`;
}
function faqList(list, showCat) {
  return list.length ? `<div class="stack">${list.map((f) => faqItem(f, showCat)).join("")}</div>`
    : sEmpty("i-help", "No matching help articles", "Try different keywords, or raise a support ticket and we'll help.", ticketBtn("", "Raise a support ticket"));
}
const searchBox = (id, val) => `<div class="s-search"><label class="sr-only" for="${id}">Search help</label>${ico("i-help")}<input type="search" id="${id}" data-s="${id}" placeholder="Search FAQs and help articles" value="${esc(val || "")}" autocomplete="off"></div>`;

// ---------- hub ----------
OPS.support = function (a) {
  const S = DP.Support, tk = S.tickets(), openN = tk.filter((t) => !["resolved", "closed"].includes(t.status)).length;
  const urgent = `<section class="o-card s-urgent" aria-labelledby="su-t">${ico("i-alert")}<div><h2 id="su-t">Need urgent help?</h2>
    <p>If you or someone else is in immediate danger, contact your local emergency services right away. Dobara has not set up an emergency hotline in this app.</p>
    <div class="s-urgent-btns"><a class="btn btn-primary" href="#/app/newticket/safety">Report a safety issue</a><a class="btn btn-soft" href="#/app/helpcat/safety">Safety help</a></div></div></section>`;
  const cats = S.CATS.map((c) => `<a class="o-card s-cat ${c.cls}" href="#/app/helpcat/${c.id}"><span class="s-ico">${ico(c.icon)}</span><strong>${c.title}</strong><small>${c.desc}</small></a>`).join("");
  const contactRow = (ico_, label, val, href) => val ? `<a class="list-row" href="${href}">${ico(ico_)}<span><strong>${label}</strong><small>${esc(val)}</small></span>${ico("i-chev")}</a>`
    : `<div class="list-row off">${ico(ico_)}<span><strong>${label}</strong><small>Not set up yet. Official details will appear here.</small></span></div>`;
  return `<section class="o-greet"><h2 class="greet-h">Help &amp; Support</h2><p>We're here to help you get back on the road.</p></section>
    ${searchBox("sup-q", DP.mem.supQ)}
    <div id="sup-res" ${DP.mem.supQ ? "" : "hidden"}>${DP.mem.supQ ? faqList(S.search(DP.mem.supQ), true) : ""}</div>
    <div id="sup-main">${urgent}
      <section class="o-sec"><h3>Quick help</h3><div class="s-cats">${cats}</div></section>
      <section class="o-sec"><h3>My Support Requests</h3><a class="o-card s-req" href="#/app/tickets"><span>${ico("i-clipboard")}<strong>${tk.length ? `${tk.length} ${tk.length === 1 ? "request" : "requests"}` : "No requests yet"}</strong>
        <small>${tk.length ? `${openN} open` : "Tickets you raise will be listed here."}</small></span>${ico("i-chev")}</a></section>
      <section class="o-sec"><h3>Contact Dobara</h3><div class="o-card list">
        ${contactRow("i-bell", "Email support", S.CONTACT.email, `mailto:${esc(S.CONTACT.email)}`)}
        ${contactRow("i-headset", "Phone support", S.CONTACT.phone, `tel:${esc(S.CONTACT.phone.replace(/\s+/g, ""))}`)}
        <a class="list-row" href="#/app/newticket/">${ico("i-edit")}<span><strong>In-app support ticket</strong><small>Describe your issue and track the reply here.</small></span>${ico("i-chev")}</a></div></section>
      <section class="o-sec"><a class="btn btn-soft btn-block" href="#/app/help">${ico("i-help")} Browse all FAQs</a></section></div>`;
};

// ---------- FAQ library ----------
OPS.help = function () {
  const S = DP.Support, c = DP.mem.faqCat || "", q = DP.mem.faqQ || "";
  const chips = [["", "All"]].concat(S.CATS.map((x) => [x.id, x.title])).map(([id, l]) => `<button type="button" class="s-chip ${id === c ? "on" : ""}" aria-pressed="${id === c}" data-act="s-cat" data-c="${id}">${l}</button>`).join("");
  return `${sBack("#/app/support", "Help & Support")}<h2 class="o-h">Help &amp; FAQs</h2>${searchBox("faq-q", q)}
    <div class="s-chips" role="group" aria-label="FAQ categories">${chips}</div><div id="faq-list">${faqList(S.search(q, c), !c)}</div>`;
};

// ---------- category ----------
OPS.helpcat = function (a, id) {
  const S = DP.Support, c = S.cat(id);
  if (!c) return `${sBack("#/app/support", "Help & Support")}${sEmpty("i-alert", "Category not found", "Choose a category from Help & Support.", '<a class="btn btn-primary" href="#/app/support">Back to Help & Support</a>')}`;
  const list = S.FAQS.filter((f) => f.cat === id);
  const safe = id === "safety" ? `<section class="o-card s-urgent">${ico("i-alert")}<div><h2>Need urgent help?</h2>
    <p>If you or someone else is in immediate danger, contact your local emergency services right away.</p>
    <p>Dobara has not set up an emergency hotline in this app. Official emergency contact details will appear here once they're available. A support ticket is not a substitute for emergency help.</p></div></section>` : "";
  return `${sBack("#/app/support", "Help & Support")}<section class="o-card s-head ${c.cls}"><span class="s-ico">${ico(c.icon)}</span><div><h2>${c.title}</h2><p>${c.desc}</p></div></section>
    ${safe}<section class="o-card"><h3 class="od-h">Common topics</h3><ul class="s-topics">${c.topics.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>
    <section class="o-sec"><h3>Frequently asked</h3>${list.length ? faqList(list, false) : sEmpty("i-help", "No FAQs for this category yet", "You can still raise a support ticket and we'll help.")}</section>
    <section class="o-card s-still"><h3>Still need help?</h3><p>${id === "safety" ? "Report what happened once you are safe." : "Tell us what happened and we'll look into it."}</p>${ticketBtn(id, id === "safety" ? "Report a safety issue" : "Raise a support ticket")}</section>`;
};

// ---------- new ticket ----------
const MAXF = 5 * 1048576;
OPS.newticket = function (a, arg) {
  const S = DP.Support, [pc, po] = decodeURIComponent(arg || "").split("~");
  const key = (pc || "") + "~" + (po || "");
  if (DP.mem.tkKey !== key) { DP.mem.tkKey = key; DP.mem.tform = { cat: S.cat(pc) ? pc : "", type: "", order: po || "", subject: "", desc: "", file: null }; DP.mem.terr = {}; }
  const f = DP.mem.tform, e = DP.mem.terr || {};
  const c = S.cat(f.cat);
  const fld = (k, label, ctl, hint) => `<div class="field ${e[k] ? "has-err" : ""}"><label for="tk-${k}">${label}</label>${ctl}${hint ? `<span class="hint">${hint}</span>` : ""}${sErr(e[k])}</div>`;
  const catSel = `<select id="tk-cat" data-t="cat"><option value="">Select a category…</option>${S.CATS.map((x) => `<option value="${x.id}" ${x.id === f.cat ? "selected" : ""}>${x.title}</option>`).join("")}</select>`;
  const typeSel = `<select id="tk-type" data-t="type" ${c ? "" : "disabled"}><option value="">${c ? "Select an issue type…" : "Choose a category first"}</option>${c ? c.topics.map((t) => `<option ${t === f.type ? "selected" : ""}>${esc(t)}</option>`).join("") : ""}</select>`;
  const file = f.file ? `<div class="s-file">${ico("i-check")}<span>${esc(f.file.name)} (${DP.fmt.size(f.file.size)})</span><button type="button" class="link-btn" data-act="s-file-x">Remove</button></div>` : "";
  return `${sBack("#/app/support", "Help & Support")}<h2 class="o-h">Raise a support ticket</h2>
    ${f.cat === "safety" ? `<div class="notice notice-warn">${ico("i-alert")}<div><p>If you are in immediate danger, contact local emergency services first.</p></div></div>` : ""}
    <form class="o-card form s-form" id="tk-form" novalidate>
      ${fld("cat", "Issue category", catSel)}${fld("type", "Issue type", typeSel)}
      ${fld("order", "Related order ID (optional)", `<input type="text" id="tk-order" data-t="order" value="${esc(f.order)}" placeholder="e.g. DB-20465" maxlength="24" autocomplete="off">`)}
      ${fld("subject", "Subject", `<input type="text" id="tk-subject" data-t="subject" value="${esc(f.subject)}" maxlength="80" placeholder="Short summary of the problem">`)}
      ${fld("desc", "What happened?", `<textarea id="tk-desc" data-t="desc" rows="5" maxlength="1000" placeholder="Describe the issue in detail">${esc(f.desc)}</textarea>`, "At least 20 characters.")}
      <div class="field ${e.file ? "has-err" : ""}"><label for="tk-file">Screenshot (optional)</label>${file}
        <input type="file" id="tk-file" accept="image/*" data-t="file" ${f.file ? "hidden" : ""}><span class="hint">Image up to 5 MB. Only the file name is kept in this prototype.</span>${sErr(e.file)}</div>
      <button class="btn btn-primary btn-block btn-lg" type="submit">Submit ticket</button></form>`;
};

// ---------- submitted ----------
OPS.ticketdone = function (a, id) {
  const t = DP.Support.getTicket(decodeURIComponent(id || ""));
  if (!t) return `${sBack("#/app/support", "Help & Support")}${sEmpty("i-alert", "Ticket not found", "This ticket isn't in your requests.")}`;
  return `<section class="o-card s-done"><span class="e-ico ok">${ico("i-check")}</span><h2>Ticket submitted</h2><p>We've received your request.</p>
    <div class="s-tid"><small>Your ticket ID</small><strong>${esc(t.id)}</strong></div>
    <p class="tiny">Status: ${DP.Support.ST[t.status]}. You can track it in My Support Requests.</p>
    <a class="btn btn-primary btn-block" href="#/app/ticket/${esc(t.id)}">View ticket</a><a class="btn btn-soft btn-block" href="#/app/support">Back to Help &amp; Support</a></section>`;
};

// ---------- my requests ----------
OPS.tickets = function () {
  const tk = DP.Support.tickets();
  const card = (t) => `<a class="o-card tx tk" href="#/app/ticket/${esc(t.id)}"><div class="tx-l"><strong>${esc(t.title)} ${sTag(t)}</strong><span>${esc(t.id)}</span>
    <small>${esc(DP.Support.cat(t.category).title)} · ${DP.fmt.date(t.createdAt)}${t.orderId ? " · Order " + esc(t.orderId) : ""}</small></div><div class="tx-r">${sChip(t.status)}</div></a>`;
  return `${sBack("#/app/support", "Help & Support")}<section class="o-greet"><h2 class="greet-h">My Support Requests</h2><p>Track the tickets you've raised.</p></section>
    ${tk.length ? `<div class="stack">${tk.map(card).join("")}</div>` : sEmpty("i-clipboard", "No support requests yet", "Tickets you raise will appear here.", ticketBtn("", "Raise a support ticket"))}`;
};

// ---------- ticket detail ----------
OPS.ticket = function (a, id) {
  const S = DP.Support, t = S.getTicket(decodeURIComponent(id || ""));
  const back = sBack("#/app/tickets", "My Support Requests");
  if (!t) return `${back}${sEmpty("i-alert", "Ticket not found", "This ticket isn't in your requests.", '<a class="btn btn-primary" href="#/app/tickets">Back to My Support Requests</a>')}`;
  const final = ["resolved", "closed"].includes(t.status);
  const tl = `<ol class="tl">${t.timeline.map((s, i) => `<li class="tl-${i === t.timeline.length - 1 && !final ? "current" : "done"}"><span class="tl-dot">${i === t.timeline.length - 1 && !final ? "" : ico("i-check")}</span>
    <div><strong>${S.ST[s.status]}</strong><small>${DP.fmt.dateTime(s.at)}${t.mock && DP.isDev ? " (demo time)" : ""}</small></div></li>`).join("")}</ol>`;
  const msgs = t.replies.length ? `<ul class="s-msgs">${t.replies.map((r) => `<li class="s-msg ${r.from}"><small>${r.from === "support" ? "Dobara Support" : "You"} · ${DP.fmt.dateTime(r.at)}</small><p>${esc(r.text)}</p></li>`).join("")}</ul>`
    : '<p class="tiny">No response yet. Replies from Dobara support will appear here.</p>';
  const compose = t.status === "awaiting" ? `<div class="field ${DP.mem.rerr ? "has-err" : ""}"><label for="tk-reply">Your reply</label><textarea id="tk-reply" rows="3" maxlength="1000" placeholder="Type your reply">${esc(DP.mem.rdraft || "")}</textarea>${sErr(DP.mem.rerr)}</div>
    <button class="btn btn-primary btn-block" type="button" data-act="s-reply" data-id="${esc(t.id)}">Send reply</button>`
    : `<p class="tiny">${final ? "This ticket is " + S.ST[t.status].toLowerCase() + ". Raise a new ticket if you still need help." : "You can reply here when support asks you for more information."}</p>`;
  return `${back}<section class="o-card od-head"><div><h2 class="od-id">${esc(t.title)}</h2><p class="tiny">${esc(t.id)}</p></div><div class="od-chips">${sChip(t.status)}${sTag(t)}</div></section>
    <section class="o-card"><h3 class="od-h">Ticket details</h3><dl class="o-dl">
      ${eMeta("Category", esc(S.cat(t.category).title))}${eMeta("Issue type", esc(t.issueType))}
      ${t.orderId ? eMeta("Related order", DP.Orders.get(t.orderId) ? `<a class="inline-link" href="#/app/order/${esc(t.orderId)}">${esc(t.orderId)}</a>` : esc(t.orderId)) : ""}
      ${eMeta("Submitted", DP.fmt.dateTime(t.createdAt))}${t.attachment ? eMeta("Attachment", esc(t.attachment.name)) : ""}</dl></section>
    <section class="o-card"><h3 class="od-h">Description</h3><p class="s-desc">${esc(t.description)}</p></section>
    <section class="o-card"><h3 class="od-h">Status timeline</h3>${tl}</section>
    <section class="o-card"><h3 class="od-h">Support response</h3>${msgs}${compose}</section>`;
};

// ---------- events ----------
function readTicketForm() {
  const f = DP.mem.tform; if (!f) return;
  const g = (id) => { const el = document.getElementById(id); return el ? el.value : ""; };
  f.cat = g("tk-cat"); f.type = g("tk-type"); f.order = g("tk-order"); f.subject = g("tk-subject"); f.desc = g("tk-desc");
}
document.addEventListener("input", (e) => {
  const t = e.target; if (!t.dataset) return;
  if (t.dataset.s === "sup-q") {
    DP.mem.supQ = t.value.trim(); const r = document.getElementById("sup-res"), m = document.getElementById("sup-main");
    r.hidden = !DP.mem.supQ; m.hidden = !!DP.mem.supQ; r.innerHTML = DP.mem.supQ ? faqList(DP.Support.search(DP.mem.supQ), true) : "";
  } else if (t.dataset.s === "faq-q") {
    DP.mem.faqQ = t.value.trim(); document.getElementById("faq-list").innerHTML = faqList(DP.Support.search(DP.mem.faqQ, DP.mem.faqCat || ""), !DP.mem.faqCat);
  }
});
document.addEventListener("change", (e) => {
  const t = e.target; if (!t.dataset) return;
  if (t.dataset.t === "cat") { readTicketForm(); DP.mem.tform.type = ""; DP.mem.terr = {}; rerenderKeepScroll(); }
  else if (t.dataset.t === "file") {
    readTicketForm(); const file = t.files && t.files[0]; if (!file) return;
    if (!/^image\//.test(file.type)) DP.mem.terr = { ...DP.mem.terr, file: "Please choose an image file." };
    else if (file.size > MAXF) DP.mem.terr = { ...DP.mem.terr, file: "That image is larger than 5 MB." };
    else { DP.mem.tform.file = { name: file.name, size: file.size }; const { file: _x, ...rest } = DP.mem.terr || {}; DP.mem.terr = rest; }
    rerenderKeepScroll();
  } else if (t.dataset.dev === "ticket-status" && DP.isDev) { DP.Support.setStatus(t.dataset.id, t.value); toast("Demo: ticket status updated."); DP.dev.render(); render(); }
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "tk-form") return;
  e.preventDefault(); readTicketForm();
  const f = DP.mem.tform, er = {};
  if (!f.cat) er.cat = "Choose an issue category.";
  if (f.cat && !f.type) er.type = "Choose an issue type.";
  if (f.order.trim() && !/^[A-Za-z0-9-]{3,24}$/.test(f.order.trim())) er.order = "Use letters, numbers and dashes only, for example DB-20465.";
  if (!f.subject.trim()) er.subject = "Enter a short subject."; else if (f.subject.trim().length < 5) er.subject = "Make the subject a little longer.";
  if (f.desc.trim().length < 20) er.desc = "Please describe the issue in at least 20 characters.";
  if (DP.mem.terr && DP.mem.terr.file && !f.file) er.file = DP.mem.terr.file;
  if (Object.keys(er).length) { DP.mem.terr = er; rerenderKeepScroll(); const el = document.querySelector(".has-err input, .has-err select, .has-err textarea"); if (el) el.focus(); return; }
  if (DP.mem.tkBusy) return; DP.mem.tkBusy = true;
  const t = DP.Support.submit(f); DP.mem.tkBusy = false; DP.mem.tkKey = null; DP.mem.tform = null; DP.mem.terr = {};
  go("#/app/ticketdone/" + t.id);
});
document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-act]"); if (!t) return; const act = t.dataset.act;
  if (act === "s-fb") { const f = DP.Support.st(); f.fb[t.dataset.id] = t.dataset.v; DP.Store.flush();
    const box = t.closest(".faq-fb"), faq = DP.Support.FAQS.find((x) => x.id === t.dataset.id); if (box && faq) box.innerHTML = fbBlock(faq); }
  else if (act === "s-cat") { DP.mem.faqCat = t.dataset.c; rerenderKeepScroll(); }
  else if (act === "s-file-x") { readTicketForm(); DP.mem.tform.file = null; rerenderKeepScroll(); }
  else if (act === "s-reply") {
    const el = document.getElementById("tk-reply"), v = el ? el.value.trim() : "";
    DP.mem.rdraft = v;
    if (v.length < 2) { DP.mem.rerr = "Type your reply first."; rerenderKeepScroll(); return; }
    DP.mem.rerr = ""; DP.mem.rdraft = ""; DP.Support.reply(t.dataset.id, v); rerenderKeepScroll(); toast("Reply sent.");
  }
  else if (DP.isDev && act.startsWith("dev-sup-")) {
    if (act === "dev-sup-load") { DP.Support.loadMock(); toast("Sample tickets loaded."); }
    else if (act === "dev-sup-clear") { DP.Support.clearTickets(); toast("Tickets cleared (empty state)."); }
    else if (act === "dev-sup-fb") { DP.Support.st().fb = {}; DP.Store.flush(); toast("FAQ feedback reset."); }
    DP.dev.render(); render();
  }
});
