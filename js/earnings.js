// ============================================================
//  DOBARA PARTNER PORTAL - earnings.js
//  The Earnings section (#/earnings): summary cards, net earnings
//  chart, breakdown, transactions, payouts, payment details and
//  the CSV statement.
//
//  Nothing here is stored separately. Every figure is calculated
//  from the shared order records in js/store.js:
//    completed order  ->  Store.finance(order)  ->  transaction
//    transactions     ->  Pending Payout until a payout includes them
//  All money values are MOCK / illustrative. They are not Dobara's
//  real commercial terms.
//  Needs app.js and store.js first.
// ============================================================
(function () {
  const S = Store;
  const DAY = 86400000;

  const view = {
    range: "month", from: "", to: "", tab: "overview", chart: "daily",
    filter: "all", q: "", limit: 25, openTxn: null, openPayout: null,
  };

  const RANGES = [["today", "Today"], ["week", "This Week"], ["month", "This Month"], ["lastmonth", "Last Month"], ["custom", "Custom Range"]];
  const FILTERS = [["all", "All Transactions"], ["pending", "Pending"], ["paid", "Paid"], ["processing", "Processing"], ["adjusted", "Adjusted"], ["refunded", "Refunded"]];
  const PAYOUT_LABEL = { scheduled: "Scheduled", processing: "Processing", paid: "Paid", failed: "Failed" };

  // ---------- helpers ----------

  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => (n < 0 ? "−" : "") + rupees(Math.abs(n));
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const completedAt = S.completedAt;
  const isoDay = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const fmtClock = (ts) => { const d = new Date(ts); const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  const fmtShort = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const fmtLong = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const fmtWeekday = (ts) => new Date(ts).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const fmtStamp = (ts) => `${fmtLong(ts)}, ${fmtClock(ts)}`;
  const findOrder = (id) => S.get(id);

  // ---------- date ranges ----------

  function rangeBounds() {
    const now = Date.now();
    const today0 = S.startOfDay(now);
    if (view.range === "today") return [today0, today0 + DAY - 1];
    if (view.range === "week") { const w = S.startOfWeek(now); return [w, w + 7 * DAY - 1]; }
    const d = new Date(now);
    if (view.range === "month") return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - 1];
    if (view.range === "lastmonth") return [new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime() - 1];
    const from = view.from ? new Date(view.from + "T00:00:00").getTime() : today0 - 29 * DAY;
    const to = view.to ? new Date(view.to + "T23:59:59").getTime() : today0 + DAY - 1;
    return [Math.min(from, to), Math.max(from, to)];
  }

  function rangeLabel() {
    const [from, to] = rangeBounds();
    return from === S.startOfDay(to) ? fmtLong(from) : `${fmtShort(from)} – ${fmtLong(to)}`;
  }

  // ---------- money, always from the shared orders ----------

  const completedOrders = () => S.orders.filter(S.isCompleted);
  const completedBetween = (from, to) => completedOrders().filter((o) => { const t = completedAt(o); return t >= from && t <= to; });

  function sum(list) {
    return list.reduce((t, o) => {
      const f = S.finance(o);
      t.gross += f.gross; t.discount += f.discount; t.customerPaid += f.customerPaid;
      t.fee += f.fee; t.adjustments += f.adjustments; t.net += f.net;
      if (f.refunded) t.refunded += 1; else t.orders += 1;
      return t;
    }, { gross: 0, discount: 0, customerPaid: 0, fee: 0, adjustments: 0, net: 0, orders: 0, refunded: 0 });
  }

  const netBetween = (from, to) => sum(completedBetween(from, to)).net;

  function balances() {
    const pendingOrders = S.orders.filter(S.isEligible);
    const pending = sum(pendingOrders);
    const inProcess = S.payouts.filter((p) => p.status === "scheduled" || p.status === "processing");
    const paid = S.payouts.filter((p) => p.status === "paid");
    return {
      pending: pending.net, pendingCount: pendingOrders.length,
      processing: inProcess.reduce((t, p) => t + S.payoutAmount(p), 0), processingCount: inProcess.reduce((t, p) => t + p.orderIds.length, 0),
      paid: paid.reduce((t, p) => t + S.payoutAmount(p), 0), paidCount: paid.reduce((t, p) => t + p.orderIds.length, 0),
    };
  }

  // ============================================================
  //  PIECES
  // ============================================================

  function summaryHtml() {
    const now = Date.now();
    const today0 = S.startOfDay(now);
    const day = sum(completedBetween(today0, today0 + DAY - 1));
    const week = sum(completedBetween(S.startOfWeek(now), now));
    const month = sum(completedBetween(S.startOfMonth(now), now));
    const b = balances();
    const cards = [
      { label: "Today's Earnings", value: day.net, note: plural(day.orders, "completed order", "completed orders"), icon: "i-rupee" },
      { label: "This Week", value: week.net, note: plural(week.orders, "completed order", "completed orders"), icon: "i-clipboard" },
      { label: "This Month", value: month.net, note: plural(month.orders, "completed order", "completed orders"), icon: "i-listings" },
      { label: "Pending Payout", value: b.pending, note: `${plural(b.pendingCount, "order", "orders")} · next payout ${fmtWeekday(S.nextPayoutDate())}`, icon: "i-clock" },
    ];
    return cards.map((c) => `
      <div class="card metric ec-stat">
        <span class="metric-icon">${icon(c.icon)}</span>
        <strong class="metric-value">${money(c.value)}</strong>
        <span class="metric-label">${c.label}</span>
        <small class="ec-stat-note">${c.note}</small>
      </div>`).join("");
  }

  // ---------- chart ----------

  function buckets() {
    const [from, to] = rangeBounds();
    const now = Date.now();
    const end = Math.min(to, S.startOfDay(now) + DAY - 1);
    const out = [];
    if (view.chart === "daily") {
      if (to - from < DAY) {
        for (let h = 8; h <= 23; h++) {
          const start = from + h * 3600000;
          out.push({ start, end: start + 3600000, label: `${h % 12 || 12}${h < 12 ? "a" : "p"}`, tip: `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}` });
        }
      } else {
        for (let t = S.startOfDay(from); t <= end; t += DAY) out.push({ start: t, end: t + DAY, label: String(new Date(t).getDate()), tip: fmtWeekday(t) });
      }
    } else if (view.chart === "weekly") {
      const endWeek = S.startOfWeek(end);
      const startWeek = Math.min(S.startOfWeek(from), endWeek - 7 * 7 * DAY);
      for (let t = startWeek; t <= endWeek; t += 7 * DAY) out.push({ start: t, end: t + 7 * DAY, label: fmtShort(t), tip: `Week of ${fmtShort(t)} – ${fmtShort(t + 6 * DAY)}` });
    } else {
      const e = new Date(end);
      for (let i = 5; i >= 0; i--) {
        const start = new Date(e.getFullYear(), e.getMonth() - i, 1).getTime();
        const next = new Date(e.getFullYear(), e.getMonth() - i + 1, 1).getTime();
        out.push({ start, end: next, label: new Date(start).toLocaleDateString("en-IN", { month: "short" }), tip: new Date(start).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) });
      }
    }
    const list = completedOrders();
    out.forEach((b) => {
      const inside = list.filter((o) => { const t = completedAt(o); return t >= b.start && t < b.end; });
      b.net = sum(inside).net;
      b.count = inside.filter((o) => !o.refund).length;
    });
    return out;
  }

  function niceMax(value) {
    if (value <= 0) return 100;
    const pow = Math.pow(10, Math.floor(Math.log10(value)));
    const f = value / pow;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  }

  function chartHtml() {
    const data = buckets();
    const max = niceMax(Math.max(...data.map((b) => b.net), 0));
    const ticks = [4, 3, 2, 1, 0].map((i) => (max / 4) * i);
    const skip = data.length > 12 ? Math.ceil(data.length / 8) : 1;
    const total = data.reduce((t, b) => t + b.net, 0);
    return `
      <div class="ec-chart" role="group" aria-label="Net earnings chart">
        <div class="ec-yaxis" aria-hidden="true">${ticks.map((t) => `<span>${t >= 1000 ? `₹${(t / 1000).toFixed(t % 1000 ? 1 : 0)}k` : `₹${Math.round(t)}`}</span>`).join("")}</div>
        <div class="ec-plot">
          <div class="ec-grid" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
          <div class="ec-cols" data-cols>
            ${data.map((b, i) => `
              <button type="button" class="ec-col ${b.net > 0 ? "" : "zero"}" data-tip="${esc(b.tip)}: ${money(b.net)} net · ${plural(b.count, "order", "orders")}" aria-label="${esc(b.tip)}: ${money(b.net)} net earnings">
                <span class="ec-bar" style="--h:${b.net > 0 ? Math.max(2, (b.net / max) * 100).toFixed(1) : 0}"></span>
                <span class="ec-x ${i % skip === 0 ? "" : "off"}">${esc(b.label)}</span>
              </button>`).join("")}
          </div>
          <div class="ec-tip" id="ec-tip" role="status" hidden></div>
        </div>
      </div>
      <p class="ec-chart-note">Net earnings after discounts and Dobara fees. Total shown: <strong>${money(total)}</strong></p>`;
  }

  // ---------- breakdown ----------

  function breakdownHtml() {
    const [from, to] = rangeBounds();
    const t = sum(completedBetween(from, to));
    const pct = Math.round(S.feeRate() * 100);
    return `
      <dl class="ec-bd">
        <div><dt>Gross Food Sales<small>Original menu price of food sold</small></dt><dd>${money(t.gross)}</dd></div>
        <div><dt>Discounts<small>Dobara price discounts given to customers</small></dt><dd class="minus">${money(-t.discount)}</dd></div>
        <div class="sub"><dt>Customer Paid<small>What customers paid for the food</small></dt><dd>${money(t.customerPaid)}</dd></div>
        <div><dt>Dobara Platform Fee<small>${pct}% of what customers paid (mock rate)</small></dt><dd class="minus">${money(-t.fee)}</dd></div>
        <div><dt>Other Adjustments<small>Refunds and goodwill credits</small></dt><dd class="minus">${money(-t.adjustments)}</dd></div>
        <div class="final"><dt>Net Restaurant Earnings<small>What your restaurant earns</small></dt><dd>${money(t.net)}</dd></div>
      </dl>
      <p class="ec-formula">Gross Food Sales − Discounts − Platform Fees − Other Adjustments = Net Restaurant Earnings<br>
        <strong>${money(t.gross)} − ${money(t.discount)} − ${money(t.fee)} − ${money(t.adjustments)} = ${money(t.net)}</strong></p>
      <p class="ec-count">${plural(t.orders, "completed order", "completed orders")}${t.refunded ? ` and ${plural(t.refunded, "refunded order", "refunded orders")}` : ""} in this range. Cancelled and unfinished orders are not included.</p>
      <p class="ec-mock">${icon("i-alert")} Illustrative mock figures. The fee and adjustments are examples for this prototype, not Dobara's real commercial terms.</p>`;
  }

  // Orders that are still in progress: not earnings yet
  function upcomingHtml() {
    const list = S.orders.filter((o) => ["accepted", "preparing", "ready", "pickedup"].includes(o.status))
      .sort((a, b) => a.events.placed - b.events.placed);
    if (!list.length) return `<p class="ec-empty-line">No orders in progress right now.</p>`;
    const labels = { accepted: "Accepted", preparing: "Preparing", ready: "Ready for pickup", pickedup: "Out for delivery" };
    const total = list.reduce((t, o) => t + S.finance(o).net, 0);
    return `
      <ul class="ec-up">${list.slice(0, 6).map((o) => `
        <li><a href="#/orders/${o.id}"><strong>#${o.id}</strong><span>${esc(o.customer)}</span><em>${labels[o.status]}</em><b>~${money(S.finance(o).net)}</b></a></li>`).join("")}
      </ul>
      ${list.length > 6 ? `<p class="ec-more">+ ${list.length - 6} more in progress</p>` : ""}
      <p class="ec-count">${plural(list.length, "order", "orders")} in progress, about ${money(total)} once completed. Not counted in your earnings until delivered or collected.</p>`;
  }

  // ---------- transactions ----------

  function txnList() {
    const [from, to] = rangeBounds();
    const q = view.q.trim().toLowerCase();
    const nq = q.replace(/[^a-z0-9]/g, "");
    return completedBetween(from, to)
      .filter((o) => !q || o.id.toLowerCase().replace(/[^a-z0-9]/g, "").includes(nq) || o.customer.toLowerCase().includes(q))
      .sort((a, b) => completedAt(b) - completedAt(a));
  }

  const matchesFilter = (o, key) => key === "all" || (key === "adjusted" ? Boolean(o.adjustment) && !o.refund : S.txnStatus(o).key === key);

  function filterCounts(list) {
    const out = {};
    FILTERS.forEach(([key]) => { out[key] = list.filter((o) => matchesFilter(o, key)).length; });
    return out;
  }

  function statusBadge(o) {
    const s = S.txnStatus(o);
    return `<span class="ec-badge s-${s.key}">${s.label}</span>${o.adjustment && !o.refund ? `<span class="ec-badge s-adjusted">Adjusted</span>` : ""}`;
  }

  function summaryLine(o) {
    const names = o.items.map((i) => `${i.qty} × ${i.name}`);
    return `${names.slice(0, 2).join(", ")}${names.length > 2 ? ` +${names.length - 2} more` : ""}`;
  }

  function rowHtml(o) {
    const f = S.finance(o);
    return `
      <article class="ec-row ${view.openTxn === o.id ? "selected" : ""}" data-txn="${o.id}" tabindex="0" aria-label="Transaction for order ${o.id}">
        <div class="ec-c id" data-label="Order"><strong>#${o.id}</strong></div>
        <div class="ec-c date" data-label="Date">${fmtShort(completedAt(o))}</div>
        <div class="ec-c who" data-label="Customer"><strong>${esc(o.customer)}</strong><small>${esc(summaryLine(o))}</small></div>
        <div class="ec-c num" data-label="Gross">${money(f.gross)}</div>
        <div class="ec-c num" data-label="Discount">${f.discount ? money(-f.discount) : "—"}</div>
        <div class="ec-c num" data-label="Platform fee">${f.fee ? money(-f.fee) : "—"}</div>
        <div class="ec-c num net" data-label="Net earnings">${money(f.net)}</div>
        <div class="ec-c status" data-label="Status">${statusBadge(o)}</div>
      </article>`;
  }

  function txnSection() {
    const base = txnList();
    const counts = filterCounts(base);
    const list = base.filter((o) => matchesFilter(o, view.filter));
    const shown = list.slice(0, view.limit);
    return `
      <div class="ec-chips" role="tablist" aria-label="Filter transactions">
        ${FILTERS.map(([key, label]) => `<button type="button" role="tab" class="ec-chip ${view.filter === key ? "on" : ""}" aria-selected="${view.filter === key}" data-e="filter" data-key="${key}">${label}<span>${counts[key]}</span></button>`).join("")}
      </div>
      <div class="ec-table" id="ec-table">
        ${list.length ? `
          <div class="ec-thead" aria-hidden="true"><span>Order</span><span>Date</span><span>Customer</span><span class="r">Gross</span><span class="r">Discount</span><span class="r">Fee</span><span class="r">Net</span><span>Status</span></div>
          ${shown.map(rowHtml).join("")}
          ${list.length > shown.length ? `<button type="button" class="btn btn-soft ec-more-btn" data-e="more">Show more (${list.length - shown.length} left)</button>` : ""}`
        : `<div class="ec-empty"><span class="placeholder-icon">${icon("i-rupee")}</span><h3>No transactions found.</h3><p>Try changing your search, filters or date range.</p>
            <button type="button" class="btn btn-soft" data-e="clear">Clear filters</button></div>`}
      </div>`;
  }

  // ---------- payouts ----------

  function payoutRow(p) {
    return `
      <article class="ec-prow" data-payout="${p.id}" tabindex="0" aria-label="Payout ${p.id}">
        <div class="ec-c" data-label="Payout"><strong>${p.id}</strong></div>
        <div class="ec-c" data-label="Date">${fmtLong(p.status === "paid" && p.paidAt ? p.paidAt : p.date)}</div>
        <div class="ec-c num net" data-label="Amount">${money(S.payoutAmount(p))}</div>
        <div class="ec-c" data-label="Orders">${plural(p.orderIds.length, "order", "orders")}</div>
        <div class="ec-c" data-label="Method">${esc(p.method)}</div>
        <div class="ec-c" data-label="Status"><span class="ec-badge p-${p.status}">${PAYOUT_LABEL[p.status]}</span></div>
      </article>`;
  }

  function paymentCard() {
    const d = S.payment();
    return `
      <div class="ec-pay">
        <dl class="ec-pd">
          <div><dt>Account holder</dt><dd>${esc(d.holder)}</dd></div>
          <div><dt>Bank</dt><dd>${esc(d.bank)}</dd></div>
          <div><dt>Account number</dt><dd>XXXX XXXX ${esc(d.last4)}</dd></div>
          <div><dt>IFSC</dt><dd>${esc(d.bankCode)}0•••••</dd></div>
          <div><dt>Payment method</dt><dd>${esc(d.method)}</dd></div>
        </dl>
        <button type="button" class="btn btn-soft" data-e="editpay">${icon("i-edit")} Edit Payment Details</button>
        <p class="ec-mock">${icon("i-alert")} Simulated. These are not real bank details, and nothing real is collected or sent in this prototype.</p>
      </div>`;
  }

  function payoutsSection() {
    const b = balances();
    const history = S.payouts.slice().sort((a, b2) => b2.date - a.date || b2.createdAt - a.createdAt);
    const cards = [
      { label: "Pending Payout", value: b.pending, note: `${plural(b.pendingCount, "order", "orders")} ready to be paid`, icon: "i-clock" },
      { label: "Processing", value: b.processing, note: `${plural(b.processingCount, "order", "orders")} being transferred`, icon: "i-refresh" },
      { label: "Paid", value: b.paid, note: `${plural(b.paidCount, "order", "orders")} paid, all time`, icon: "i-check" },
    ];
    return `
      <div class="ec-pcards">${cards.map((c) => `
        <div class="card metric ec-stat">
          <span class="metric-icon">${icon(c.icon)}</span>
          <strong class="metric-value">${money(c.value)}</strong>
          <span class="metric-label">${c.label}</span>
          <small class="ec-stat-note">${c.note}</small>
        </div>`).join("")}</div>

      <div class="card ec-card ec-request">
        <div>
          <h2>Request a payout</h2>
          <p>Pays all completed orders that are not in a payout yet. Next scheduled payout: <strong>${fmtWeekday(S.nextPayoutDate())}</strong> (mock weekly schedule, not a guarantee).</p>
        </div>
        <button type="button" class="btn btn-primary" data-e="request" ${b.pendingCount ? "" : "disabled"}>${icon("i-rupee")} Create payout${b.pendingCount ? ` · ${money(b.pending)}` : ""}</button>
      </div>

      <div class="ec-two">
        <section class="card ec-card">
          <h2>Payout history</h2>
          <div class="ec-ptable">
            <div class="ec-pthead" aria-hidden="true"><span>Payout</span><span>Date</span><span class="r">Amount</span><span>Orders</span><span>Method</span><span>Status</span></div>
            ${history.length ? history.map(payoutRow).join("") : `<p class="ec-empty-line">No payouts yet.</p>`}
          </div>
        </section>
        <section class="card ec-card">
          <h2>Payment details</h2>
          ${paymentCard()}
        </section>
      </div>`;
  }

  // ---------- page ----------

  function rangeControls() {
    return `
      <div class="ec-toolbar">
        <label class="ec-rangesel"><span class="sr-only">Date range</span>
          <select class="ec-select" data-ev="range" aria-label="Date range">${RANGES.map(([v, l]) => `<option value="${v}" ${view.range === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        </label>
        <div class="ec-custom ${view.range === "custom" ? "" : "ec-hide"}" id="ec-custom">
          <label>From <input type="date" class="ec-select" value="${view.from}" data-ev="from"></label>
          <label>To <input type="date" class="ec-select" value="${view.to}" data-ev="to"></label>
        </div>
        <span class="ec-rangelabel" id="ec-rangelabel">${rangeLabel()}</span>
      </div>`;
  }

  function overviewHtml() {
    return `
      <div class="ec-two wide">
        <section class="card ec-card">
          <div class="ec-card-head">
            <h2>Net earnings</h2>
            <div class="ec-seg" role="tablist" aria-label="Chart period">
              ${["daily", "weekly", "monthly"].map((k) => `<button type="button" role="tab" class="${view.chart === k ? "on" : ""}" aria-selected="${view.chart === k}" data-e="chart" data-key="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}
            </div>
          </div>
          <div id="ec-chart-wrap">${chartHtml()}</div>
        </section>
        <section class="card ec-card">
          <h2>Earnings breakdown</h2>
          <p class="ec-sub" id="ec-bd-range">${rangeLabel()}</p>
          <div id="ec-bd-wrap">${breakdownHtml()}</div>
        </section>
      </div>
      <section class="card ec-card">
        <h2>Upcoming / not yet settled</h2>
        <div id="ec-up-wrap">${upcomingHtml()}</div>
      </section>`;
  }

  function tabBody() {
    if (view.tab === "transactions") return `<section class="card ec-card"><div class="ec-card-head"><h2>Transaction history</h2>
      <label class="ec-search">${icon("i-search")}<input type="search" placeholder="Search by order ID or customer" value="${esc(view.q)}" aria-label="Search transactions" data-ev="q"></label></div>
      <div id="ec-txn-wrap">${txnSection()}</div></section>`;
    if (view.tab === "payouts") return payoutsSection();
    return overviewHtml();
  }

  function earningsPage(path) {
    document.body.classList.remove("ec-lock");
    view.openTxn = null; view.openPayout = null;
    if (path && findOrder(path)) {
      view.tab = "transactions"; view.range = "custom"; view.q = "";
      const t = completedAt(findOrder(path)) || Date.now();
      view.from = isoDay(t - 30 * DAY); view.to = isoDay(Math.max(t, Date.now()));
      setTimeout(() => { if (page()) openTxn(path); }, 0);
    }
    return `
      <div class="ec-page" id="ec-page">
        ${moneyTabs("earnings")}
        <header class="ec-head">
          <div>
            <h1>Earnings</h1>
            <p>Track your Dobara sales, payouts and restaurant revenue.</p>
          </div>
          <button type="button" class="btn btn-primary ec-download" data-e="download">${icon("i-list")} Download Statement</button>
        </header>
        ${rangeControls()}
        <section class="metrics ec-stats" id="ec-summary" aria-label="Earnings summary">${summaryHtml()}</section>
        <div class="ec-subtabs" role="tablist" aria-label="Earnings sections">
          ${[["overview", "Overview"], ["transactions", "Transactions"], ["payouts", "Payouts"]].map(([k, l]) => `<button type="button" role="tab" class="${view.tab === k ? "on" : ""}" aria-selected="${view.tab === k}" data-e="tab" data-key="${k}">${l}</button>`).join("")}
        </div>
        <div id="ec-body">${tabBody()}</div>
        <p class="ec-foot"><button type="button" class="link-btn" data-e="reset">Reset demo data</button></p>
        <div class="ec-scrim" id="ec-scrim" hidden></div>
        <aside class="ec-drawer" id="ec-drawer" aria-label="Details" aria-hidden="true"></aside>
      </div>`;
  }

  const page = () => $("#ec-page");

  function renderBody() {
    $("#ec-summary").innerHTML = summaryHtml();
    $("#ec-body").innerHTML = tabBody();
    document.querySelectorAll(".ec-subtabs button").forEach((b) => {
      const on = b.dataset.key === view.tab;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    });
    renderDrawer();
  }

  // ============================================================
  //  DRAWER: transaction and payout details
  // ============================================================

  function txnDrawer(o) {
    const f = S.finance(o);
    const s = S.txnStatus(o);
    const payout = S.activePayout(o.id);
    const done = completedAt(o);
    const expected = fmtWeekday(S.nextPayoutDate());
    const eligible = S.isEligible(o);
    return `
      <header class="ec-dhead">
        <button type="button" class="icon-btn ec-close" data-e="close" aria-label="Close details"><span class="ec-ic-back">${icon("i-back")}</span><span class="ec-ic-x">${icon("i-close")}</span></button>
        <div><h2>Transaction #${o.id}</h2><small>${fmtStamp(done)}</small></div>
        <span class="ec-badge s-${s.key}">${s.label}</span>
      </header>
      <div class="ec-dbody">
        <section class="ec-block">
          <h3>Order information</h3>
          <dl class="ec-dl">
            <div><dt>Order ID</dt><dd>#${o.id}</dd></div>
            <div><dt>Date and time</dt><dd>${fmtStamp(done)}</dd></div>
            <div><dt>Customer</dt><dd>${esc(o.customer)}</dd></div>
            <div><dt>Order type</dt><dd>${o.type === "delivery" ? "Delivery by Dobara" : "Customer pickup"}</dd></div>
            <div><dt>Order status</dt><dd>Completed</dd></div>
          </dl>
          <ul class="ec-its">${o.items.map((i) => `<li><span>${i.qty} × ${esc(i.name)}</span><b>${rupees(i.price * i.qty)}</b></li>`).join("")}</ul>
        </section>

        <section class="ec-block">
          <h3>Financial breakdown</h3>
          <dl class="ec-bd tight">
            <div><dt>Gross Food Sales</dt><dd>${money(f.gross)}</dd></div>
            <div><dt>Discount</dt><dd class="minus">${money(-f.discount)}</dd></div>
            <div class="sub"><dt>Customer Food Payment</dt><dd>${money(f.customerPaid)}</dd></div>
            <div><dt>Dobara Platform Fee</dt><dd class="minus">${money(-f.fee)}</dd></div>
            <div><dt>Other Adjustments</dt><dd class="minus">${money(-f.adjustments)}</dd></div>
            <div class="final"><dt>Net Restaurant Earnings</dt><dd>${money(f.net)}</dd></div>
          </dl>
          <p class="ec-formula"><strong>${money(f.gross)} − ${money(f.discount)} − ${money(f.fee)} − ${money(f.adjustments)} = ${money(f.net)}</strong></p>
          ${o.adjustment && !o.refund ? `<p class="ec-note">Adjustment: ${esc(o.adjustment.note)}</p>` : ""}
          ${o.refund ? `<p class="ec-note">Refunded ${fmtLong(o.refund.at)}. ${esc(o.refund.reason)} The platform fee is reversed and no earnings remain for this order.</p>` : ""}
          <p class="ec-mock">${icon("i-alert")} Illustrative mock data, not Dobara's real commercial terms.</p>
        </section>

        <section class="ec-block">
          <h3>Payment information</h3>
          <dl class="ec-dl">
            <div><dt>Payment status</dt><dd>${s.label}${o.adjustment && !o.refund ? " (adjusted)" : ""}</dd></div>
            <div><dt>Payout batch ID</dt><dd>${payout ? `<button type="button" class="ec-linkbtn" data-e="openpayout" data-id="${payout.id}">${payout.id}</button>` : "Not in a payout yet"}</dd></div>
            ${payout && payout.status !== "paid" ? `<div><dt>Payout date</dt><dd>${fmtLong(payout.date)}</dd></div>` : ""}
            ${eligible ? `<div><dt>Expected payout</dt><dd>Around ${expected}</dd></div>` : ""}
            ${payout && payout.status === "paid" ? `<div><dt>Paid on</dt><dd>${fmtStamp(payout.paidAt)}</dd></div>` : ""}
          </dl>
          ${eligible ? `<p class="ec-note">The expected date is an estimate based on a mock weekly schedule. It is not guaranteed.</p>` : ""}
        </section>

        <a class="ec-link" href="#/orders/${o.id}">${icon("i-orders")} View order in Orders</a>
        ${o.type === "delivery" ? `<a class="ec-link" href="#/deliveries/${o.id}">${icon("i-truck")} View delivery</a>` : ""}
        ${!o.refund && !payout ? `<button type="button" class="ec-demo" data-e="refund" data-id="${o.id}">Demo: refund this order</button>` : ""}
      </div>`;
  }

  function payoutDrawer(p) {
    const orders = S.payoutOrders(p);
    const total = S.payoutAmount(p);
    const steps = { scheduled: [["processing", "Mark as Processing"]], processing: [["paid", "Mark as Paid"], ["failed", "Mark as Failed"]] }[p.status] || [];
    return `
      <header class="ec-dhead">
        <button type="button" class="icon-btn ec-close" data-e="close" aria-label="Close details"><span class="ec-ic-back">${icon("i-back")}</span><span class="ec-ic-x">${icon("i-close")}</span></button>
        <div><h2>Payout ${p.id}</h2><small>${fmtLong(p.status === "paid" && p.paidAt ? p.paidAt : p.date)}</small></div>
        <span class="ec-badge p-${p.status}">${PAYOUT_LABEL[p.status]}</span>
      </header>
      <div class="ec-dbody">
        <section class="ec-block">
          <h3>Payout summary</h3>
          <dl class="ec-dl">
            <div><dt>Payout ID</dt><dd>${p.id}</dd></div>
            <div><dt>Amount</dt><dd class="big">${money(total)}</dd></div>
            <div><dt>Orders included</dt><dd>${orders.length}</dd></div>
            <div><dt>Payment method</dt><dd>${esc(p.method)}</dd></div>
            <div><dt>Status</dt><dd>${PAYOUT_LABEL[p.status]}</dd></div>
            <div><dt>${p.status === "paid" ? "Paid on" : "Payout date"}</dt><dd>${fmtLong(p.status === "paid" && p.paidAt ? p.paidAt : p.date)}</dd></div>
          </dl>
          ${p.status === "failed" ? `<p class="ec-note">This payout failed. Its orders are back in Pending Payout and can be included in a new payout.</p>` : ""}
          ${p.status === "scheduled" || p.status === "processing" ? `<p class="ec-note">Dates are estimates from a mock schedule, not guarantees.</p>` : ""}
        </section>
        <section class="ec-block">
          <h3>Orders in this payout</h3>
          <ul class="ec-plist">${orders.map((o) => `
            <li><button type="button" data-txn="${o.id}"><strong>#${o.id}</strong><span>${esc(o.customer)}</span><em>${fmtShort(completedAt(o))}</em><b>${money(S.finance(o).net)}</b></button></li>`).join("")}</ul>
          <p class="ec-total">Total <strong>${money(total)}</strong></p>
        </section>
        ${steps.length ? `
        <section class="ec-block">
          <h3>Demo controls</h3>
          <p class="ec-note">Real payouts are updated by Dobara. Use these to simulate the status changes.</p>
          <div class="ec-steps">${steps.map(([key, label]) => `<button type="button" class="btn ${key === "failed" ? "btn-soft" : "btn-primary"}" data-e="payoutstatus" data-id="${p.id}" data-status="${key}">${label}</button>`).join("")}</div>
        </section>` : ""}
      </div>`;
  }

  function renderDrawer() {
    const drawer = $("#ec-drawer");
    if (!drawer) return;
    const o = view.openTxn ? findOrder(view.openTxn) : null;
    const p = view.openPayout ? S.payouts.find((x) => x.id === view.openPayout) : null;
    if (!o && !p) {
      drawer.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); drawer.innerHTML = "";
      return;
    }
    const keep = drawer.querySelector(".ec-dbody")?.scrollTop || 0;
    drawer.innerHTML = o ? txnDrawer(o) : payoutDrawer(p);
    const body = drawer.querySelector(".ec-dbody");
    if (body) body.scrollTop = keep;
  }

  function setDrawer(open) {
    const wide = window.innerWidth >= 1280;
    $("#ec-drawer").classList.toggle("open", open);
    $("#ec-drawer").setAttribute("aria-hidden", String(!open));
    page().classList.toggle("has-drawer", open && wide);
    $("#ec-scrim").hidden = !(open && !wide);
    document.body.classList.toggle("ec-lock", open && !wide);
  }

  function openTxn(id) {
    view.openTxn = id; view.openPayout = null;
    renderDrawer(); setDrawer(true);
    $("#ec-drawer .ec-close")?.focus({ preventScroll: true });
    markSelected();
  }

  function openPayout(id) {
    view.openPayout = id; view.openTxn = null;
    renderDrawer(); setDrawer(true);
    $("#ec-drawer .ec-close")?.focus({ preventScroll: true });
  }

  function closeDrawer() {
    view.openTxn = null; view.openPayout = null;
    $("#ec-drawer").innerHTML = "";
    setDrawer(false);
    markSelected();
  }

  function markSelected() {
    document.querySelectorAll(".ec-row").forEach((r) => r.classList.toggle("selected", r.dataset.txn === view.openTxn));
  }

  // ============================================================
  //  DIALOGS
  // ============================================================

  function makeDialog(html) {
    const dialog = document.createElement("dialog");
    dialog.className = "ec-modal";
    dialog.innerHTML = html;
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close("cancel"); });
    document.body.appendChild(dialog);
    return dialog;
  }

  function confirmDialog({ title, text, confirmLabel, cancelLabel = "Cancel" }) {
    return new Promise((resolve) => {
      const dialog = makeDialog(`
        <form method="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p>
          <div class="ec-modal-actions"><button class="btn btn-soft" value="cancel">${esc(cancelLabel)}</button><button class="btn btn-primary" value="ok">${esc(confirmLabel)}</button></div>
        </form>`);
      dialog.addEventListener("close", () => { resolve(dialog.returnValue === "ok"); dialog.remove(); });
      dialog.showModal();
    });
  }

  // A pretend form. It never collects or stores real bank details.
  function editPaymentDialog() {
    const d = S.payment();
    const dialog = makeDialog(`
      <form method="dialog" novalidate>
        <h2>Edit Payment Details</h2>
        <p class="ec-mock">${icon("i-alert")} Simulated form. Please don't enter real bank details. Only the last 4 digits are used, for display.</p>
        <label class="ec-f">Account holder<input class="ec-input" name="holder" value="${esc(d.holder)}" maxlength="60"></label>
        <label class="ec-f">Bank name<input class="ec-input" name="bank" value="${esc(d.bank)}" maxlength="40"></label>
        <label class="ec-f">Last 4 digits of account number<input class="ec-input" name="last4" value="${esc(d.last4)}" inputmode="numeric" maxlength="4" pattern="[0-9]{4}"></label>
        <label class="ec-f">Payment method
          <select class="ec-input" name="method">${["Bank transfer (NEFT)", "Bank transfer (IMPS)", "UPI"].map((m) => `<option ${m === d.method ? "selected" : ""}>${m}</option>`).join("")}</select></label>
        <p class="ec-error" id="ec-pay-error" role="alert"></p>
        <div class="ec-modal-actions"><button class="btn btn-soft" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="ok">Save details</button></div>
      </form>`);
    const form = dialog.querySelector("form");
    form.addEventListener("submit", (e) => {
      if (e.submitter && e.submitter.value === "cancel") return;
      const data = Object.fromEntries(new FormData(form));
      const error = !data.holder.trim() ? "Enter the account holder name."
        : !data.bank.trim() ? "Enter the bank name."
        : !/^\d{4}$/.test(data.last4) ? "Enter exactly 4 digits." : "";
      if (error) { e.preventDefault(); $("#ec-pay-error").textContent = error; return; }
      const bankCode = data.bank.replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase().padEnd(4, "X");
      S.savePayment({ holder: data.holder.trim(), bank: data.bank.trim(), last4: data.last4, method: data.method, bankCode });
      showToast("Payment details updated (simulated).");
    });
    dialog.addEventListener("close", () => dialog.remove());
    dialog.showModal();
  }

  // ============================================================
  //  CSV STATEMENT
  // ============================================================

  function statementCsv() {
    const [from, to] = rangeBounds();
    const rows = completedBetween(from, to).sort((a, b) => completedAt(a) - completedAt(b));
    const cell = (v) => { const t = String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const lines = [["Date", "Order ID", "Gross Food Sales", "Discount", "Platform Fee", "Other Adjustments", "Net Earnings", "Payout Status"]];
    rows.forEach((o) => {
      const f = S.finance(o);
      lines.push([isoDay(completedAt(o)), o.id, f.gross, f.discount, f.fee, f.adjustments, f.net, S.txnStatus(o).label]);
    });
    return { text: lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n", count: rows.length, from, to };
  }

  function downloadStatement() {
    const { text, count, from, to } = statementCsv();
    if (!count) return showToast("No transactions in this date range to download.");
    const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dobara-statement-${isoDay(from)}-to-${isoDay(to)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Statement downloaded (${plural(count, "transaction", "transactions")}).`);
  }

  // ============================================================
  //  EVENTS
  // ============================================================

  function showChartTip(col) {
    const tip = $("#ec-tip");
    const plot = col.closest(".ec-plot");
    if (!tip || !plot) return;
    tip.textContent = col.dataset.tip;
    tip.hidden = false;
    const c = col.getBoundingClientRect();
    const p = plot.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(c.left - p.left + c.width / 2, half), p.width - half);
    tip.style.left = `${x}px`;
  }

  document.addEventListener("mouseover", (e) => { if (!page()) return; const col = e.target.closest(".ec-col"); if (col) showChartTip(col); });
  document.addEventListener("focusin", (e) => { if (!page()) return; const col = e.target.closest?.(".ec-col"); if (col) showChartTip(col); });
  document.addEventListener("mouseout", (e) => { if (e.target.closest?.(".ec-cols") && !e.relatedTarget?.closest?.(".ec-cols")) { const tip = $("#ec-tip"); if (tip) tip.hidden = true; } });

  document.addEventListener("click", async (event) => {
    if (!page()) return;
    if (event.target.id === "ec-scrim") return closeDrawer();
    const col = event.target.closest(".ec-col");
    if (col) return showChartTip(col);

    const control = event.target.closest("[data-e]");
    if (control) {
      const action = control.dataset.e;
      if (action === "tab") { view.tab = control.dataset.key; return renderBody(); }
      if (action === "chart") { view.chart = control.dataset.key; return renderBody(); }
      if (action === "filter") { view.filter = control.dataset.key; view.limit = 25; return renderBody(); }
      if (action === "more") { view.limit += 25; return renderBody(); }
      if (action === "clear") { Object.assign(view, { filter: "all", q: "", limit: 25 }); return renderBody(); }
      if (action === "close") return closeDrawer();
      if (action === "download") return downloadStatement();
      if (action === "editpay") return editPaymentDialog();
      if (action === "openpayout") return openPayout(control.dataset.id);
      if (action === "request") {
        const b = balances();
        const yes = await confirmDialog({
          title: "Create a payout?",
          text: `${plural(b.pendingCount, "completed order", "completed orders")} worth ${money(b.pending)} will be included. This is a simulated payout and moves no real money.`,
          confirmLabel: "Create payout",
        });
        if (!yes) return;
        const payout = S.requestPayout();
        return showToast(payout ? `Payout ${payout.id} scheduled for ${fmtWeekday(payout.date)}.` : "Nothing is pending right now.");
      }
      if (action === "payoutstatus") {
        const ok = S.setPayoutStatus(control.dataset.id, control.dataset.status);
        const label = PAYOUT_LABEL[control.dataset.status];
        return showToast(ok ? (control.dataset.status === "failed" ? "Payout failed. The orders are back in Pending Payout." : `Payout marked as ${label}.`) : "That change isn't allowed.");
      }
      if (action === "refund") {
        const yes = await confirmDialog({ title: "Refund this order? (demo)", text: "The order's earnings become ₹0 and the platform fee is reversed. This only works for orders not yet in a payout.", confirmLabel: "Refund order" });
        if (!yes) return;
        S.refund(control.dataset.id);
        return showToast(`Order #${control.dataset.id} refunded (demo).`);
      }
      if (action === "reset") {
        const yes = await confirmDialog({ title: "Reset demo data?", text: "Orders, deliveries, earnings and payouts all go back to the starting sample data." , confirmLabel: "Reset" });
        if (!yes) return;
        S.reset();
        Object.assign(view, { range: "month", from: "", to: "", tab: "overview", chart: "daily", filter: "all", q: "", limit: 25, openTxn: null, openPayout: null });
        viewEl.innerHTML = earningsPage();
        return showToast("Demo data reset.");
      }
    }

    const txn = event.target.closest("[data-txn]");
    if (txn) return openTxn(txn.dataset.txn);
    const payout = event.target.closest("[data-payout]");
    if (payout) openPayout(payout.dataset.payout);
  });

  document.addEventListener("keydown", (event) => {
    if (!page()) return;
    if (event.key === "Escape" && (view.openTxn || view.openPayout) && !document.querySelector("dialog[open]")) return closeDrawer();
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".ec-row, .ec-prow")) {
      event.preventDefault();
      if (event.target.dataset.txn) openTxn(event.target.dataset.txn); else openPayout(event.target.dataset.payout);
    }
  });

  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("[data-ev]");
    if (!el || !page()) return;
    const name = el.dataset.ev;
    if (name === "q") { view.q = el.value; view.limit = 25; const wrap = $("#ec-txn-wrap"); if (wrap) wrap.innerHTML = txnSection(); return; }
    if (name === "range") {
      view.range = el.value;
      if (view.range === "custom" && !view.from) {
        const today0 = S.startOfDay(Date.now());
        view.from = isoDay(today0 - 29 * DAY); view.to = isoDay(today0);
        document.querySelector('[data-ev="from"]').value = view.from;
        document.querySelector('[data-ev="to"]').value = view.to;
      }
      $("#ec-custom").classList.toggle("ec-hide", view.range !== "custom");
    } else view[name] = el.value;
    view.limit = 25;
    $("#ec-rangelabel").textContent = rangeLabel();
    renderBody();
  });

  // Any change in the shared store (Orders, Deliveries, payouts, or time) refreshes the figures
  document.addEventListener("dobara:change", () => { if (page()) renderBody(); });

  window.addEventListener("hashchange", () => {
    if (!location.hash.startsWith("#/earnings")) document.body.classList.remove("ec-lock");
  });

  // ---------- register with the router ----------

  PAGE_RENDERERS.earnings = earningsPage;
  // for testing the numbers from the browser console
  window.DobaraEarnings = { statementCsv, balances, sum, completedBetween, rangeBounds };
})();
