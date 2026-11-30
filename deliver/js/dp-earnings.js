// ============================================================
//  DOBARA DELIVERY PARTNER - EARNINGS
//  There is NO separate earnings store. Earnings are derived from
//  completed orders in account.ops.orderList (the Orders model).
//  Payout records live in account.ops.payouts and reference
//  transactions by id; payout amounts are summed from them.
//  Empty by default. Demo data loads only from the dev-only controls.
//  No payout policy, schedule, fee or incentive is assumed.
// ============================================================
DP.Earnings = (function () {
  const D = 86400000, H = 3600000;
  const CATEGORY = { delivery: "Delivery Earnings", incentive: "Additional Incentives", tip: "Tips", adjustment: "Adjustments" };
  const PAYOUT_CHIP = { paid: "green", processing: "gold", pending: "light" };
  const PAYOUT_LABEL = { paid: "Paid", processing: "Processing", pending: "Pending" };
  const ops = () => DP.Ops.st();

  // ----- transactions: one per completed order that has an earned amount -----
  function txOf(x, o) {
    const id = x.txId || "TX-" + String(x.orderId).replace(/\D/g, "");
    const p = (o.payouts || []).find((q) => q.associatedTransactionIds.includes(id));
    return { id, transactionId: id, orderId: x.orderId, restaurantName: x.restaurantName, completedAt: x.completedAt,
      distance: x.actualDistance ?? x.estimatedDistance ?? null, amount: x.earnedAmount, status: "Earned",
      payoutId: p ? p.payoutId : null, category: "delivery", mock: !!x.mock };
  }
  function txs(o) {
    o = o || ops();
    return o.orderList.filter((x) => x.status === "completed" && x.earnedAmount != null && x.completedAt)
      .map((x) => txOf(x, o)).sort((a, b) => b.completedAt - a.completedAt);
  }
  const getTx = (id) => txs().find((t) => t.id === id) || null;
  const pendingEstimates = (o) => (o || ops()).orderList.filter((x) => x.status !== "completed" && x.estimatedPayout != null);

  // ----- payouts (amount is always derived from the linked transactions) -----
  function payoutView(p, o) {
    const all = txs(o), linked = p.associatedTransactionIds.map((id) => all.find((t) => t.id === id)).filter(Boolean);
    return { ...p, amount: linked.reduce((s, t) => s + t.amount, 0), linked };
  }
  const payouts = (o) => { o = o || ops(); return o.payouts.map((p) => payoutView(p, o)).sort((a, b) => b.createdAt - a.createdAt); };
  const getPayout = (id) => payouts().find((p) => p.payoutId === id) || null;
  function mockPayouts() {
    const now = Date.now();
    return [
      { id: "pay-001", payoutId: "PAY-001", status: "paid", createdAt: now - 20 * H, paidAt: now - 16 * H, paymentMethod: "Bank transfer",
        reference: "MOCK-REF-0001", associatedTransactionIds: ["TX-1001", "TX-1002"], mock: true },
      { id: "pay-002", payoutId: "PAY-002", status: "processing", createdAt: now - 2 * H, paidAt: null, paymentMethod: "Bank transfer",
        reference: null, associatedTransactionIds: ["TX-1003"], mock: true },
    ];
  }
  function resetPayouts() { const o = ops(); o.payouts = o.orderList.some((x) => x.mock && x.status === "completed") ? mockPayouts() : []; DP.Store.flush(); }
  function clearPayouts() { ops().payouts = []; DP.Store.flush(); }
  function setPayoutStatus(id, status) {
    const p = ops().payouts.find((q) => q.payoutId === id); if (!p || !PAYOUT_LABEL[status]) return;
    p.status = status; p.paidAt = status === "paid" ? Date.now() : null; DP.Store.flush();
  }

  // ----- date ranges (weeks start on Monday) -----
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const sod = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const parseISO = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const sh = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const shw = (d) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const st = () => (DP.mem.earn = DP.mem.earn || { preset: "week", panel: false, from: "", to: "", applied: null, err: "" });

  function bounds() {
    const e = st(), t = sod(new Date());
    if (e.preset === "today") return { start: t, end: addDays(t, 1), label: `Today, ${sh(t)}` };
    if (e.preset === "month") { const s = new Date(t.getFullYear(), t.getMonth(), 1), n = new Date(t.getFullYear(), t.getMonth() + 1, 1);
      return { start: s, end: n, label: s.toLocaleDateString("en-IN", { month: "long", year: "numeric" }) }; }
    if (e.preset === "custom" && e.applied) { const s = parseISO(e.applied.from), f = parseISO(e.applied.to);
      return { start: s, end: addDays(f, 1), label: `${sh(s)} ${s.getFullYear()} – ${sh(f)} ${f.getFullYear()}` }; }
    const s = addDays(t, -((t.getDay() + 6) % 7));
    return { start: s, end: addDays(s, 7), label: `${shw(s)} – ${shw(addDays(s, 6))}` };
  }
  const inRange = (list, b) => list.filter((t) => t.completedAt >= b.start.getTime() && t.completedAt < b.end.getTime());

  function summaryFor(list) {
    const total = list.reduce((s, t) => s + t.amount, 0);
    return { total, count: list.length, avg: list.length ? Math.round(total / list.length) : null };
  }
  const todaySummary = (o) => { const t = sod(new Date()); return summaryFor(inRange(txs(o), { start: t, end: addDays(t, 1) })); };

  function buckets(b) {
    const days = Math.round((b.end - b.start) / D), out = [];
    if (days === 1) { ["12a", "4a", "8a", "12p", "4p", "8p"].forEach((l, i) => out.push({ s: b.start.getTime() + i * 4 * H, e: b.start.getTime() + (i + 1) * 4 * H, label: l, full: `${l} block` })); return out; }
    if (days <= 31) {
      const step = days <= 7 ? 1 : days <= 14 ? 1 : 5;
      for (let i = 0; i < days; i++) { const s = addDays(b.start, i);
        out.push({ s: s.getTime(), e: addDays(s, 1).getTime(), label: days <= 7 ? s.toLocaleDateString("en-IN", { weekday: "short" }) + " " + s.getDate() : i % step === 0 ? String(s.getDate()) : "", full: sh(s) }); }
      return out;
    }
    for (let s = b.start; s < b.end; s = addDays(s, 7)) { const e = addDays(s, 7) > b.end ? b.end : addDays(s, 7);
      out.push({ s: s.getTime(), e: e.getTime(), label: sh(s), full: `Week of ${sh(s)}` }); }
    return out;
  }
  return { CATEGORY, PAYOUT_CHIP, PAYOUT_LABEL, txs, getTx, pendingEstimates, payouts, getPayout, mockPayouts, resetPayouts, clearPayouts,
    setPayoutStatus, st, bounds, inRange, summaryFor, todaySummary, buckets, parseISO, iso, sod, addDays };
})();

// ---------- helpers ----------
const rs = (n) => DP.Ops.rupees(n);
const tShort = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const tTime = (ts) => new Date(ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const eDemo = (x) => (DP.isDev && x.mock ? `<span class="chip chip-olive demo-tag">Demo data</span>` : "");
const eMeta = (k, v) => (v == null || v === "" ? "" : `<div><dt>${k}</dt><dd>${v}</dd></div>`);
const payChip = (s) => `<span class="chip chip-${DP.Earnings.PAYOUT_CHIP[s]}">${DP.Earnings.PAYOUT_LABEL[s]}</span>`;
const eEmpty = (icon, t, d) => `<div class="o-card empty"><span class="e-ico">${ico(icon)}</span><strong>${t}</strong><p>${d}</p></div>`;

// ---------- chart ----------
function chartHtml(list, b) {
  const bk = DP.Earnings.buckets(b).map((x) => { const items = list.filter((t) => t.completedAt >= x.s && t.completedAt < x.e); return { ...x, amt: items.reduce((s, t) => s + t.amount, 0) }; });
  const max = Math.max(...bk.map((x) => x.amt), 1), few = bk.length <= 7;
  return `<div class="ech" style="--n:${bk.length}" role="img" aria-label="Earnings by period: ${bk.map((x) => `${x.full} ${rs(x.amt)}`).join(", ")}">
    ${bk.map((x) => `<div class="ech-col" title="${esc(x.full)}: ${rs(x.amt)}"><span class="ech-v">${few || x.amt ? (few || bk.length <= 14 ? rs(x.amt) : "") : ""}</span>
      <span class="ech-bar ${x.amt ? "" : "zero"}" style="height:${x.amt ? Math.max(6, Math.round((x.amt / max) * 100)) : 0}%"></span><span class="ech-l">${esc(x.label)}</span></div>`).join("")}</div>`;
}

// ---------- earnings page ----------
OPS.earnings = function (a) {
  const o = DP.Ops.st(a), E = DP.Earnings, e = E.st();
  const all = E.txs(o), b = E.bounds(), list = E.inRange(all, b), sum = E.summaryFor(list);
  const pre = [["today", "Today"], ["week", "This Week"], ["month", "This Month"]];
  const seg = pre.map(([k, l]) => `<button type="button" class="otab ${e.preset === k && !e.panel ? "on" : ""}" aria-pressed="${e.preset === k && !e.panel}" data-act="e-range" data-r="${k}">${l}</button>`).join("")
    + `<button type="button" class="otab ${e.preset === "custom" || e.panel ? "on" : ""}" aria-pressed="${e.preset === "custom" || e.panel}" data-act="e-custom">Custom</button>`;
  const todayISO = E.iso(new Date());
  const custom = e.panel ? `<div class="o-card ecustom"><div class="ec-row">
      <label>Start date<input type="date" id="e-from" max="${todayISO}" value="${esc(e.from)}" data-e="from"></label>
      <label>End date<input type="date" id="e-to" max="${todayISO}" value="${esc(e.to)}" data-e="to"></label></div>
      ${e.err ? `<p class="err show" role="alert">${ico("i-alert")}<span>${esc(e.err)}</span></p>` : ""}
      <div class="ec-act"><button type="button" class="btn btn-primary" data-act="e-apply">Apply</button><button type="button" class="btn btn-soft" data-act="e-clear">Clear</button></div></div>` : "";

  const overview = `<section class="o-card etotal" aria-labelledby="et-t"><span id="et-t">Total Earnings</span><strong>${rs(sum.total)}</strong>
    <small class="et-range">${esc(b.label)}</small>
    <div class="et-row"><div><b>${sum.count}</b><span>Completed ${sum.count === 1 ? "delivery" : "deliveries"}</span></div>
      <div><b>${sum.avg == null ? "—" : rs(sum.avg)}</b><span>Average per delivery</span></div></div></section>`;

  let middle;
  if (!all.length) middle = eEmpty("i-coin", "No earnings yet", "Your earnings will appear here after you complete deliveries.");
  else if (!list.length) middle = eEmpty("i-clock", "No earnings in this period", "Try selecting a different date range to view your earnings.");
  else {
    const cats = {}; list.forEach((t) => { (cats[t.category] = cats[t.category] || []).push(t); });
    const breakdown = Object.keys(cats).map((k) => { const amt = cats[k].reduce((s, t) => s + t.amount, 0), n = cats[k].length;
      return `<li><div class="eb-top"><span>${DP.Earnings.CATEGORY[k] || k}</span><strong>${rs(amt)}</strong></div>
        <div class="eb-track"><span style="width:${sum.total ? Math.round((amt / sum.total) * 100) : 0}%"></span></div>
        <small>${n} ${n === 1 ? "transaction" : "transactions"}</small></li>`; }).join("");
    middle = `<section class="o-sec"><h3>Earnings Over Time</h3><div class="o-card">${chartHtml(list, b)}</div></section>
      <section class="o-sec"><h3>Earnings Breakdown</h3><div class="o-card"><ul class="ebl">${breakdown}</ul></div></section>
      <section class="o-sec"><h3>Delivery Earnings</h3><div class="stack">${list.map(txRow).join("")}</div></section>`;
  }
  const est = E.pendingEstimates(o);
  const estimates = est.length ? `<section class="o-sec"><h3>In progress</h3><div class="o-card eest"><p class="tiny">Estimates only. These are not final earnings and are not counted above.</p>
    ${est.map((x) => `<a class="est-row" href="#/app/order/${esc(x.orderId)}"><span><strong>${esc(x.orderId)}</strong> ${esc(x.restaurantName)}</span><b>Est. ${rs(x.estimatedPayout)}</b></a>`).join("")}</div></section>` : "";
  const pays = E.payouts(o);
  const payouts = `<section class="o-sec"><h3>Payouts</h3>${pays.length ? `<div class="stack">${pays.map(payRow).join("")}</div>` : eEmpty("i-coin", "No payouts yet", "Your payout history will appear here once payouts are recorded.")}</section>`;
  return `<section class="o-greet"><h2 class="greet-h">My Earnings</h2><p>Track your delivery income and payouts.</p></section>
    <div class="otabs otabs4" role="group" aria-label="Date range">${seg}</div>${custom}
    <p class="tiny">Weeks run Monday to Sunday.</p>
    ${overview}${middle}${estimates}${payouts}`;
};

function txRow(t) {
  return `<a class="o-card tx" href="#/app/transaction/${esc(t.id)}"><div class="tx-l"><strong>${esc(t.orderId)} ${eDemo(t)}</strong><span>${esc(t.restaurantName)}</span>
    <small>Completed · ${tShort(t.completedAt)}, ${tTime(t.completedAt)}</small></div><div class="tx-r"><b>+${rs(t.amount)}</b><span class="chip chip-green">${esc(t.status)}</span></div></a>`;
}
function payRow(p) {
  return `<a class="o-card tx" href="#/app/payout/${esc(p.payoutId)}"><div class="tx-l"><strong>${esc(p.payoutId)} ${eDemo(p)}</strong>
    <span>${esc(p.paymentMethod || "")}</span><small>${p.status === "paid" && p.paidAt ? "Paid " + tShort(p.paidAt) : "Created " + tShort(p.createdAt)}</small></div>
    <div class="tx-r"><b>${rs(p.amount)}</b>${payChip(p.status)}</div></a>`;
}

// ---------- transaction detail ----------
OPS.transaction = function (a, id) {
  const t = DP.Earnings.getTx(decodeURIComponent(id || ""));
  const back = `<a class="back o-back" href="#/app/earnings">${ico("i-back")} Earnings</a>`;
  if (!t) return `${back}${eEmpty("i-alert", "Transaction not found", "This transaction isn't in your earnings.")}<a class="btn btn-primary" href="#/app/earnings">Back to Earnings</a>`;
  const p = t.payoutId ? DP.Earnings.getPayout(t.payoutId) : null;
  return `${back}
    <section class="o-card earn"><span>Amount earned</span><strong>+${rs(t.amount)}</strong>
      <small>${t.mock && DP.isDev ? "Demo value, not real earnings." : ""}</small></section>
    <section class="o-card"><h3 class="od-h">Transaction details</h3><dl class="o-dl">
      ${eMeta("Transaction ID", esc(t.transactionId))}
      ${eMeta("Order ID", `<a class="inline-link" href="#/app/order/${esc(t.orderId)}">${esc(t.orderId)}</a>`)}
      ${eMeta("Restaurant", esc(t.restaurantName))}
      ${eMeta("Completed", tShort(t.completedAt) + " " + new Date(t.completedAt).getFullYear())}
      ${eMeta("Time", tTime(t.completedAt))}
      ${t.distance != null ? eMeta("Distance", t.distance + " km") : ""}
      ${eMeta("Status", `<span class="chip chip-green">${esc(t.status)}</span>`)}
      ${eMeta("Payout", p ? `${payChip(p.status)} <a class="inline-link" href="#/app/payout/${esc(p.payoutId)}">${esc(p.payoutId)}</a>` : "No payout recorded yet")}
    </dl></section>`;
};

// ---------- payout detail ----------
OPS.payout = function (a, id) {
  const p = DP.Earnings.getPayout(decodeURIComponent(id || ""));
  const back = `<a class="back o-back" href="#/app/earnings">${ico("i-back")} Earnings</a>`;
  if (!p) return `${back}${eEmpty("i-alert", "Payout not found", "This payout isn't in your records.")}<a class="btn btn-primary" href="#/app/earnings">Back to Earnings</a>`;
  const msg = p.status === "paid" ? "Payment marked as completed."
    : `Your payout status is currently ${DP.Earnings.PAYOUT_LABEL[p.status]}. Any additional payout information will appear here when available.`;
  return `${back}
    <section class="o-card earn"><span>Payout amount</span><strong>${rs(p.amount)}</strong><div class="od-chips" style="justify-content:center">${payChip(p.status)}${eDemo(p)}</div></section>
    <section class="o-card next-step"><p><strong>${msg}</strong></p></section>
    <section class="o-card"><h3 class="od-h">Payout details</h3><dl class="o-dl">
      ${eMeta("Payout reference", esc(p.payoutId))}
      ${eMeta("Status", DP.Earnings.PAYOUT_LABEL[p.status])}
      ${eMeta("Date created", DP.fmt.dateTime(p.createdAt))}
      ${p.status === "paid" && p.paidAt ? eMeta("Date paid", DP.fmt.dateTime(p.paidAt)) : ""}
      ${eMeta("Payment method", esc(p.paymentMethod))}
      ${eMeta("Transaction reference", esc(p.reference))}
    </dl></section>
    <section class="o-card"><h3 class="od-h">Included earnings</h3>${p.linked.length ? `<div class="stack">${p.linked.map(txRow).join("")}</div>` : '<p class="tiny">No linked earnings found.</p>'}</section>`;
};

// ---------- clicks ----------
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.e) { const s = DP.Earnings.st(); s[t.dataset.e] = t.value; }
  if (t.dataset && t.dataset.dev === "payout-status" && DP.isDev) { DP.Earnings.setPayoutStatus(t.dataset.id, t.value); toast("Demo: payout status updated."); DP.dev.render(); render(); }
});
document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-act]"); if (!t) return;
  const act = t.dataset.act, s = DP.Earnings.st();
  if (act === "e-range") { s.preset = t.dataset.r; s.panel = false; s.err = ""; rerenderKeepScroll(); }
  else if (act === "e-custom") { s.panel = true; s.err = ""; rerenderKeepScroll(); }
  else if (act === "e-clear") { s.preset = "week"; s.panel = false; s.from = ""; s.to = ""; s.applied = null; s.err = ""; rerenderKeepScroll(); }
  else if (act === "e-apply") {
    const f = document.getElementById("e-from"), to = document.getElementById("e-to");
    s.from = f ? f.value : s.from; s.to = to ? to.value : s.to;
    const a = DP.Earnings.parseISO(s.from), b = DP.Earnings.parseISO(s.to), today = DP.Earnings.sod(new Date());
    if (!a || !b) s.err = "Choose both a start and an end date.";
    else if (b < a) s.err = "The end date can't be earlier than the start date.";
    else if (b > today) s.err = "Choose dates up to today.";
    else { s.err = ""; s.applied = { from: s.from, to: s.to }; s.preset = "custom"; s.panel = false; }
    rerenderKeepScroll();
  }
  else if (DP.isDev && act.startsWith("dev-earn-")) {
    if (act === "dev-earn-enable") { DP.Orders.load(); toast("Mock earnings and payouts enabled."); }
    else if (act === "dev-earn-disable") { DP.Orders.clear(); toast("Earnings cleared (empty state)."); }
    else if (act === "dev-earn-payouts-reset") { DP.Earnings.resetPayouts(); toast("Mock payouts reset."); }
    else if (act === "dev-earn-payouts-clear") { DP.Earnings.clearPayouts(); toast("Payouts cleared."); }
    DP.dev.render(); render();
  }
});
