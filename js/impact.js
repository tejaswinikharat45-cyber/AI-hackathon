// ============================================================
//  DOBARA PARTNER PORTAL - impact.js
//  The Impact section (#/impact): lifetime banner, period summary,
//  growth chart, category breakdown, milestones, rescue history,
//  detail drawer, shareable summary and CSV report.
//
//  Nothing is stored separately. Every figure is calculated from the
//  shared order records in js/store.js:
//    - Only COMPLETED orders count (delivered, or customer pickup
//      confirmed). Cancelled, declined, unfinished and refunded
//      orders do not.
//    - Each order is counted ONCE, by its unique order ID. It does not
//      matter that the same order also shows in Orders, Deliveries and
//      Earnings.
//    - Weights and categories come from mock sample values looked up by
//      item name (Store.foodInfo). They are estimates for the prototype.
//    - Meals saved = estimated weight / the meal-equivalent weight
//      (a setting, 400 g by default). It is not a validated metric.
//  Needs app.js and store.js first.
// ============================================================
(function () {
  const S = Store;
  const DAY = 86400000;

  const CATEGORIES = ["Bakery", "Meals", "Fast Food", "Desserts", "Snacks", "Beverages", "South Indian", "Other"];
  // Dobara palette only: orange leads, with forest, leaf and the supporting colours behind it
  const CAT_COLORS = ["#F56806", "#163A23", "#5A8D3A", "#F9B04F", "#A7BE70", "#F8A986", "#F6C77A", "#D0C8AB"];
  const RANGES = [["today", "Today"], ["week", "This Week"], ["month", "This Month"], ["year", "This Year"], ["all", "All Time"], ["custom", "Custom Range"]];
  const METRICS = { kg: "Food rescued", orders: "Completed orders", meals: "Meals saved" };
  const TRACKS = {
    orders: { targets: [1, 10, 25, 50, 100, 250, 500], icon: "i-clipboard", unit: "orders" },
    meals: { targets: [100, 250, 500, 1000], icon: "i-leaf", unit: "meals" },
    kg: { targets: [50, 100, 250, 500], icon: "i-impact", unit: "kg" },
  };

  const view = { range: "month", from: "", to: "", chart: "daily", metric: "kg", cat: "all", q: "", limit: 20, openId: null };

  // ---------- helpers ----------

  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, one, many) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
  const completedAt = S.completedAt;
  const isoDay = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const fmtClock = (ts) => { const d = new Date(ts); const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  const fmtShort = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const fmtLong = (ts) => new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const fmtWeekday = (ts) => new Date(ts).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const fmtStamp = (ts) => `${fmtLong(ts)}, ${fmtClock(ts)}`;

  function fmtKg(grams) {
    return grams >= 1000 ? `${(grams / 1000).toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg` : `${Math.round(grams)} g`;
  }
  const fmtMeals = (meals) => Math.round(meals).toLocaleString("en-IN");

  // ---------- which orders count ----------

  // Completed, not refunded, counted once by unique ID
  function eligibleOrders() {
    const seen = new Set();
    return S.orders.filter((o) => {
      if (!S.isCompleted(o) || o.refund || seen.has(o.id)) return false;
      seen.add(o.id);
      return true;
    });
  }

  // Food facts for one order (weights are mock estimates, looked up by item name)
  function impactOf(o) {
    let grams = 0, unknown = 0, portions = 0;
    const cats = [];
    const lines = o.items.map((i) => {
      const f = S.foodInfo(i.name);
      const g = f.grams == null ? null : f.grams * i.qty;
      if (g == null) unknown += 1; else grams += g;
      portions += i.qty;
      if (!cats.includes(f.category)) cats.push(f.category);
      return { name: i.name, emoji: i.emoji, qty: i.qty, category: f.category, perItem: f.grams, grams: g };
    });
    return { grams, unknown, portions, meals: grams / S.mealGrams(), categories: cats, lines };
  }

  function totals(list) {
    return list.reduce((t, o) => {
      const x = impactOf(o);
      t.orders += 1; t.grams += x.grams; t.portions += x.portions; t.meals += x.meals; t.partial += x.unknown ? 1 : 0;
      return t;
    }, { orders: 0, grams: 0, portions: 0, meals: 0, partial: 0 });
  }

  const between = (list, from, to) => list.filter((o) => { const t = completedAt(o); return t >= from && t <= to; });

  // ---------- date ranges ----------

  function rangeBounds() {
    const now = Date.now();
    const today0 = S.startOfDay(now);
    const d = new Date(now);
    if (view.range === "today") return [today0, today0 + DAY - 1];
    if (view.range === "week") { const w = S.startOfWeek(now); return [w, w + 7 * DAY - 1]; }
    if (view.range === "month") return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - 1];
    if (view.range === "year") return [new Date(d.getFullYear(), 0, 1).getTime(), new Date(d.getFullYear() + 1, 0, 1).getTime() - 1];
    if (view.range === "all") return [0, Date.now() + DAY * 3650];
    const from = view.from ? new Date(view.from + "T00:00:00").getTime() : today0 - 29 * DAY;
    const to = view.to ? new Date(view.to + "T23:59:59").getTime() : today0 + DAY - 1;
    return [Math.min(from, to), Math.max(from, to)];
  }

  function rangeLabel() {
    if (view.range === "all") return "All time";
    const [from, to] = rangeBounds();
    const name = RANGES.find((r) => r[0] === view.range)[1];
    const dates = from === S.startOfDay(to) ? fmtLong(from) : `${fmtShort(from)} – ${fmtLong(to)}`;
    return view.range === "custom" ? dates : `${name} (${dates})`;
  }

  const periodOrders = () => { const [f, t] = rangeBounds(); return between(eligibleOrders(), f, t); };

  // ============================================================
  //  PAGE PIECES
  // ============================================================

  // ---------- banner (lifetime) ----------

  function bannerHtml() {
    const all = eligibleOrders().sort((a, b) => completedAt(a) - completedAt(b));
    const t = totals(all);
    const since = all.length ? `since ${fmtLong(completedAt(all[0]))}` : "";
    return `
      <section class="im-banner" aria-labelledby="im-banner-title">
        <div class="im-banner-text">
          <span class="im-eyebrow">Lifetime impact ${since}</span>
          <h2 id="im-banner-title">Look what you've saved from going to waste.</h2>
          <p>${all.length
            ? `Through Dobara, about <strong>${fmtKg(t.grams)}</strong> of surplus food found a home across <strong>${plural(t.orders, "completed order", "completed orders")}</strong>.`
            : "Your first completed surplus order will show up here."}</p>
          <div class="im-life">
            <div><strong>${fmtKg(t.grams)}</strong><span>food rescued (est.)</span></div>
            <div><strong>≈ ${fmtMeals(t.meals)}</strong><span>meals saved (est.)</span></div>
            <div><strong>${t.orders.toLocaleString("en-IN")}</strong><span>orders rescued</span></div>
          </div>
        </div>
        <div class="im-art" aria-hidden="true">
          <span class="im-plate p1">🥐</span><span class="im-plate p2">🍛</span><span class="im-plate p3">🧁</span>
          <svg viewBox="0 0 120 40"><path d="M10 30c14-16 30-16 50 0s36 16 50 0" fill="none" stroke="#F6C77A" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 7"/></svg>
        </div>
      </section>`;
  }

  // ---------- period summary ----------

  function summaryHtml() {
    const t = totals(periodOrders());
    const cards = [
      { label: "Food Rescued", value: fmtKg(t.grams), tag: "est.", note: "Food that found a home instead of going to waste.", icon: "i-leaf" },
      { label: "Meals Saved", value: `≈ ${fmtMeals(t.meals)}`, tag: "estimate", note: `Estimate: ${S.mealGrams()} g of food counted as 1 meal.`, icon: "i-impact", link: true },
      { label: "Orders Rescued", value: t.orders.toLocaleString("en-IN"), tag: "", note: "Completed surplus orders only.", icon: "i-clipboard" },
      { label: "Food Waste Diverted", value: plural(t.portions, "portion", "portions"), tag: "est.", note: "Same food as above, counted in portions. Not added on top.", icon: "i-bag" },
    ];
    return cards.map((c) => `
      <div class="card metric im-stat">
        <span class="metric-icon">${icon(c.icon)}</span>
        <strong class="metric-value">${c.value}</strong>
        <span class="metric-label">${c.label}${c.tag ? ` <em class="im-tag">${c.tag}</em>` : ""}</span>
        <small class="im-stat-note">${c.note}${c.link ? ` <button type="button" class="im-link" data-i="how">How is this calculated?</button>` : ""}</small>
      </div>`).join("");
  }

  // ---------- chart ----------

  function buckets() {
    const [from, to] = rangeBounds();
    const now = Date.now();
    const all = eligibleOrders();
    const firstDone = all.length ? Math.min(...all.map(completedAt)) : now;
    const start = view.range === "all" ? S.startOfDay(firstDone) : from;
    const end = Math.min(to, S.startOfDay(now) + DAY - 1);
    const out = [];
    let capped = false;
    if (view.chart === "daily") {
      if (end - start < DAY) {
        const day0 = S.startOfDay(start);
        for (let h = 8; h <= 23; h++) {
          const s = day0 + h * 3600000;
          out.push({ start: s, end: s + 3600000, label: `${h % 12 || 12}${h < 12 ? "a" : "p"}`, tip: `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}` });
        }
      } else {
        let s0 = S.startOfDay(start);
        if (S.startOfDay(end) - s0 > 30 * DAY) { s0 = S.startOfDay(end) - 30 * DAY; capped = true; }
        for (let t = s0; t <= end; t += DAY) out.push({ start: t, end: t + DAY, label: String(new Date(t).getDate()), tip: fmtWeekday(t) });
      }
    } else if (view.chart === "weekly") {
      const endWeek = S.startOfWeek(end);
      const startWeek = Math.max(Math.min(S.startOfWeek(start), endWeek - 7 * 7 * DAY), endWeek - 25 * 7 * DAY);
      for (let t = startWeek; t <= endWeek; t += 7 * DAY) out.push({ start: t, end: t + 7 * DAY, label: fmtShort(t), tip: `Week of ${fmtShort(t)} – ${fmtShort(t + 6 * DAY)}` });
    } else {
      const e = new Date(end);
      for (let i = 5; i >= 0; i--) {
        const s = new Date(e.getFullYear(), e.getMonth() - i, 1).getTime();
        const next = new Date(e.getFullYear(), e.getMonth() - i + 1, 1).getTime();
        out.push({ start: s, end: next, label: new Date(s).toLocaleDateString("en-IN", { month: "short" }), tip: new Date(s).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) });
      }
    }
    out.forEach((b) => {
      const t = totals(all.filter((o) => { const x = completedAt(o); return x >= b.start && x < b.end; }));
      b.grams = t.grams; b.orders = t.orders; b.meals = t.meals;
    });
    out.capped = capped;
    return out;
  }

  const metricValue = (b) => (view.metric === "kg" ? b.grams / 1000 : view.metric === "orders" ? b.orders : b.meals);
  const metricText = (v) => (view.metric === "kg" ? `${v.toFixed(1)} kg` : view.metric === "orders" ? `${Math.round(v)}` : `≈ ${Math.round(v)}`);

  function niceMax(value) {
    if (value <= 0) return view.metric === "kg" ? 10 : 4;
    const pow = Math.pow(10, Math.floor(Math.log10(value)));
    const f = value / pow;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  }

  function growthMessage() {
    const now = Date.now();
    const t0 = S.startOfDay(now);
    const all = eligibleOrders();
    const last = totals(between(all, t0 - 29 * DAY, now)).grams;
    const prev = totals(between(all, t0 - 59 * DAY, t0 - 30 * DAY + DAY - 1)).grams;
    if (!last) return { head: "Every rescue counts.", body: "Complete a surplus order to see your impact grow." };
    if (prev > 0 && last > prev) {
      return { head: "Your impact keeps growing.", body: `In the last 30 days you rescued ${fmtKg(last)} (est.), ${Math.round(((last - prev) / prev) * 100)}% more than the 30 days before.` };
    }
    return { head: "Every rescue counts.", body: `In the last 30 days you rescued ${fmtKg(last)} (est.) of surplus food.` };
  }

  function chartHtml() {
    const data = buckets();
    const vals = data.map(metricValue);
    const max = niceMax(Math.max(...vals, 0));
    const ticks = [4, 3, 2, 1, 0].map((i) => (max / 4) * i);
    const skip = data.length > 12 ? Math.ceil(data.length / 8) : 1;
    const total = totals(periodOrders());
    const tickText = (t) => (view.metric === "kg" ? `${t % 1 ? t.toFixed(1) : t}kg` : String(Math.round(t * 10) / 10));
    return `
      <div class="im-chart" role="group" aria-label="${METRICS[view.metric]} chart">
        <div class="im-yaxis" aria-hidden="true">${ticks.map((t) => `<span>${tickText(t)}</span>`).join("")}</div>
        <div class="im-plot">
          <div class="im-grid" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
          <div class="im-cols">
            ${data.map((b, i) => {
              const v = metricValue(b);
              return `<button type="button" class="im-col" data-tip="${esc(b.tip)}: ${metricText(v)} · ${plural(b.orders, "order", "orders")}" aria-label="${esc(b.tip)}: ${metricText(v)}">
                <span class="im-bar" style="--h:${v > 0 ? Math.max(2, (v / max) * 100).toFixed(1) : 0}"></span>
                <span class="im-x ${i % skip === 0 ? "" : "off"}">${esc(b.label)}</span></button>`;
            }).join("")}
          </div>
          <div class="im-tip" id="im-tip" role="status" hidden></div>
        </div>
      </div>
      <p class="im-chart-note">${METRICS[view.metric]} (estimated from completed orders). Period total: <strong>${view.metric === "kg" ? fmtKg(total.grams) : view.metric === "orders" ? total.orders : `≈ ${fmtMeals(total.meals)}`}</strong>${data.capped ? ` · showing the last 31 days of this period` : ""}</p>`;
  }

  // ---------- categories ----------

  function categoryRows(list) {
    const rows = CATEGORIES.map((name) => ({ name, grams: 0, portions: 0, orders: 0 }));
    list.forEach((o) => {
      const x = impactOf(o);
      const seen = new Set();
      x.lines.forEach((l) => {
        const row = rows.find((r) => r.name === l.category) || rows[rows.length - 1];
        row.grams += l.grams || 0; row.portions += l.qty;
        if (!seen.has(row.name)) { seen.add(row.name); row.orders += 1; }
      });
    });
    const total = rows.reduce((t, r) => t + r.grams, 0);
    rows.forEach((r) => { r.pct = total ? (r.grams / total) * 100 : 0; });
    return { rows, total };
  }

  function categoriesHtml() {
    const { rows, total } = categoryRows(periodOrders());
    const used = rows.filter((r) => r.grams > 0 || r.orders > 0).sort((a, b) => b.grams - a.grams);
    if (!used.length) return `<p class="im-empty-line">No completed orders in this period yet.</p>`;
    let acc = 0;
    const stops = used.map((r) => { const from = acc; acc += r.pct; return `${CAT_COLORS[CATEGORIES.indexOf(r.name)]} ${from}% ${acc}%`; }).join(", ");
    const none = rows.filter((r) => !used.includes(r)).map((r) => r.name);
    return `
      <div class="im-cat">
        <div class="im-donut" style="background:conic-gradient(${stops})" role="img" aria-label="Share of food rescued by category">
          <div><strong>${fmtKg(total)}</strong><span>est.</span></div>
        </div>
        <ul class="im-bars">${used.map((r) => `
          <li>
            <div class="im-bar-top"><span class="im-dot" style="background:${CAT_COLORS[CATEGORIES.indexOf(r.name)]}"></span><strong>${r.name}</strong><em>${r.pct.toFixed(0)}%</em></div>
            <div class="im-track"><span style="width:${r.pct.toFixed(1)}%;background:${CAT_COLORS[CATEGORIES.indexOf(r.name)]}"></span></div>
            <small>${fmtKg(r.grams)} (est.) · ${plural(r.portions, "portion", "portions")} · in ${plural(r.orders, "order", "orders")}</small>
          </li>`).join("")}</ul>
      </div>
      ${none.length ? `<p class="im-hint">No rescues yet in: ${none.join(", ")}.</p>` : ""}
      <p class="im-hint">Percent is each category's share of estimated weight. An order with several categories counts once in each of them.</p>`;
  }

  // ---------- shareable summary and report ----------

  function summaryData() {
    const list = periodOrders();
    const t = totals(list);
    const cats = categoryRows(list).rows.filter((r) => r.orders > 0).sort((a, b) => b.grams - a.grams).map((r) => r.name);
    return {
      restaurant: currentRestaurant.name, period: rangeLabel(), kg: fmtKg(t.grams), meals: `${fmtMeals(t.meals)} estimated`,
      orders: t.orders.toLocaleString("en-IN"), categories: cats.length ? cats.join(", ") : "None yet",
    };
  }

  function shareHtml() {
    const d = summaryData();
    return `
      <div class="im-share" id="im-share">
        <span class="im-share-brand">dobara</span>
        <h3>DOBARA IMPACT REPORT</h3>
        <dl>
          <div><dt>Restaurant</dt><dd>${esc(d.restaurant)}</dd></div>
          <div><dt>Period</dt><dd>${esc(d.period)}</dd></div>
          <div><dt>Food Rescued</dt><dd>${d.kg}</dd></div>
          <div><dt>Meals Saved</dt><dd>${d.meals}</dd></div>
          <div><dt>Orders Rescued</dt><dd>${d.orders}</dd></div>
          <div><dt>Categories Rescued</dt><dd>${esc(d.categories)}</dd></div>
        </dl>
        <p class="im-tagline">"Good food. Second chances."</p>
        <small>Weights and meals are estimates from sample data. Actual waste avoided may vary.</small>
      </div>
      <button type="button" class="btn btn-soft im-copy" data-i="copy">${icon("i-list")} Copy summary</button>`;
  }

  function summaryText() {
    const d = summaryData();
    return `DOBARA IMPACT REPORT\nRestaurant: ${d.restaurant}\nPeriod: ${d.period}\nFood Rescued: ${d.kg}\nMeals Saved: ${d.meals}\nOrders Rescued: ${d.orders}\nCategories Rescued: ${d.categories}\n"Good food. Second chances."`;
  }

  function reportCsv() {
    const list = periodOrders().sort((a, b) => completedAt(a) - completedAt(b));
    const cell = (v) => { const t = String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const lines = [["Date", "Order ID", "Food Items", "Food Categories", "Quantity Rescued", "Estimated Weight (kg)", "Estimated Meals Saved", "Completion Status"]];
    list.forEach((o) => {
      const x = impactOf(o);
      lines.push([
        isoDay(completedAt(o)), o.id, x.lines.map((l) => `${l.qty} x ${l.name}`).join("; "), x.categories.join("; "),
        x.portions, (x.grams / 1000).toFixed(3), x.meals.toFixed(2), "Completed",
      ]);
    });
    const [from, to] = rangeBounds();
    return { text: lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n", count: list.length, from: view.range === "all" && list.length ? completedAt(list[0]) : from, to: view.range === "all" ? Date.now() : to };
  }

  function downloadReport() {
    const { text, count, from, to } = reportCsv();
    if (!count) return showToast("No completed orders in this date range to include.");
    const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dobara-impact-report-${isoDay(from)}-to-${isoDay(to)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Impact report downloaded (${plural(count, "order", "orders")}).`);
  }

  // ---------- milestones (lifetime) ----------

  function milestones() {
    const all = eligibleOrders().sort((a, b) => completedAt(a) - completedAt(b));
    const cum = { orders: 0, meals: 0, kg: 0 };
    const reached = {};
    all.forEach((o) => {
      const x = impactOf(o);
      cum.orders += 1; cum.meals += x.meals; cum.kg += x.grams / 1000;
      Object.keys(TRACKS).forEach((k) => TRACKS[k].targets.forEach((target) => {
        const key = `${k}-${target}`;
        if (!reached[key] && cum[k] >= target) reached[key] = completedAt(o);
      }));
    });
    const titles = {
      orders: (n) => (n === 1 ? ["First Rescue", "Completed your first Dobara surplus order."] : [`${n} Orders Rescued`, `Reached ${n} completed surplus orders.`]),
      meals: (n) => [`${n.toLocaleString("en-IN")} Meals Saved`, `Reached an estimated ${n.toLocaleString("en-IN")} meal-equivalent portions rescued.`],
      kg: (n) => [`${n} kg Rescued`, `Rescued an estimated ${n} kilograms of surplus food.`],
    };
    const list = [];
    Object.keys(TRACKS).forEach((k) => TRACKS[k].targets.forEach((target) => {
      const [title, desc] = titles[k](target);
      const at = reached[`${k}-${target}`] || null;
      list.push({ track: k, target, title, desc, at, current: cum[k], pct: Math.min(100, (cum[k] / target) * 100) });
    }));
    return { list, cum };
  }

  const fmtProgress = (m) => {
    const cur = m.track === "kg" ? m.current.toFixed(1) : Math.round(m.current).toLocaleString("en-IN");
    return `${cur} / ${m.target.toLocaleString("en-IN")} ${TRACKS[m.track].unit}`;
  };

  function milestonesHtml() {
    const { list } = milestones();
    const next = Object.keys(TRACKS).map((k) => list.filter((m) => m.track === k && !m.at).sort((a, b) => a.target - b.target)[0]).filter(Boolean);
    const badge = (m) => m.at
      ? `<span class="im-badge got">${icon(TRACKS[m.track].icon)}<i>${icon("i-check")}</i></span>`
      : `<span class="im-ring" style="--p:${m.pct.toFixed(0)}"><b>${Math.floor(m.pct)}%</b></span>`;
    const achieved = list.filter((m) => m.at).length;
    return `
      <p class="im-sub">${achieved} of ${list.length} milestones reached. Milestones use your lifetime totals, not the selected date range.</p>
      ${next.length ? `
      <div class="im-next">
        <strong>Next up</strong>
        ${next.map((m) => `<div class="im-next-item"><span>${esc(m.title)}</span><div class="im-track"><span style="width:${m.pct.toFixed(1)}%"></span></div><small>${fmtProgress(m)}</small></div>`).join("")}
      </div>` : ""}
      <div class="im-mgrid">${list.sort((a, b) => (a.track === b.track ? a.target - b.target : 0)).map((m) => `
        <article class="im-mile ${m.at ? "got" : "locked"}" aria-label="${esc(m.title)}: ${m.at ? "achieved" : "locked"}">
          ${badge(m)}
          <div>
            <h3>${esc(m.title)}</h3>
            <p>${esc(m.desc)}</p>
            ${m.at ? `<small class="im-got">Achieved ${fmtLong(m.at)}</small>`
              : `<div class="im-track"><span style="width:${m.pct.toFixed(1)}%"></span></div><small>Locked · ${fmtProgress(m)}</small>`}
          </div>
        </article>`).join("")}</div>`;
  }

  // ---------- rescue history ----------

  function historyList() {
    const q = view.q.trim().toLowerCase();
    const nq = q.replace(/[^a-z0-9]/g, "");
    return periodOrders()
      .filter((o) => view.cat === "all" || impactOf(o).categories.includes(view.cat))
      .filter((o) => !q || o.id.toLowerCase().replace(/[^a-z0-9]/g, "").includes(nq))
      .sort((a, b) => completedAt(b) - completedAt(a));
  }

  function rowHtml(o) {
    const x = impactOf(o);
    const names = x.lines.map((l) => `${l.qty} × ${l.name}`);
    return `
      <article class="im-row ${view.openId === o.id ? "selected" : ""}" data-rescue="${o.id}" tabindex="0" aria-label="Rescue ${o.id}">
        <div class="im-c id" data-label="Order"><strong>#${o.id}</strong></div>
        <div class="im-c" data-label="Date">${fmtShort(completedAt(o))}</div>
        <div class="im-c who" data-label="Food rescued"><span>${esc(names.slice(0, 2).join(", "))}${names.length > 2 ? ` +${names.length - 2} more` : ""}</span><small>${x.categories.join(", ")}</small></div>
        <div class="im-c num" data-label="Weight (est.)">${fmtKg(x.grams)}</div>
        <div class="im-c num" data-label="Meals (est.)">≈ ${x.meals.toFixed(1)}</div>
        <div class="im-c num" data-label="Order amount">${rupees(S.finance(o).customerPaid)}</div>
      </article>`;
  }

  function historyHtml() {
    const list = historyList();
    const shown = list.slice(0, view.limit);
    if (!list.length) return `<div class="im-empty"><span class="placeholder-icon">${icon("i-leaf")}</span><h3>No rescues found.</h3><p>Try changing your search, category or date range.</p><button type="button" class="btn btn-soft" data-i="clear">Clear filters</button></div>`;
    return `
      <div class="im-thead" aria-hidden="true"><span>Order</span><span>Date</span><span>Food rescued</span><span class="r">Weight</span><span class="r">Meals</span><span class="r">Amount</span></div>
      ${shown.map(rowHtml).join("")}
      ${list.length > shown.length ? `<button type="button" class="btn btn-soft im-more" data-i="more">Show more (${list.length - shown.length} left)</button>` : ""}`;
  }

  // ---------- how it is calculated ----------

  function howHtml() {
    const names = [...new Set(S.orders.flatMap((o) => o.items.map((i) => i.name)))].sort();
    const rows = names.map((n) => ({ name: n, ...S.foodInfo(n) }));
    return `
      <ul class="im-rules">
        <li><strong>Which orders count.</strong> Only completed orders: delivered by a Dobara partner, or collected by the customer and confirmed. Cancelled, declined, unfinished and refunded orders are left out.</li>
        <li><strong>Counted once.</strong> Each order is counted once by its order ID, even though it also appears in Orders, Deliveries and Earnings.</li>
        <li><strong>Food rescued.</strong> Estimated weight of the food in those orders (item weight × quantity). The weights below are mock sample values for this prototype, not measured.</li>
        <li><strong>Meals saved.</strong> Estimated weight ÷ the meal-equivalent weight. This is an assumption, not an officially validated metric.</li>
        <li><strong>Food waste diverted.</strong> Surplus food sold through Dobara and successfully collected or delivered. Actual waste avoided may vary. It is the same food as Food Rescued, shown in portions, and is never added on top.</li>
      </ul>
      <form class="im-meal" data-i="mealform">
        <label>One meal-equivalent =
          <input type="number" class="im-input" id="im-meal-input" min="100" max="1000" step="10" value="${S.mealGrams()}" aria-label="Grams per meal"> g
        </label>
        <button type="submit" class="btn btn-soft">Save</button>
        ${S.mealGrams() !== S.defaultMealGrams() ? `<button type="button" class="link-btn" data-i="mealreset">Reset to ${S.defaultMealGrams()} g</button>` : ""}
      </form>
      <p class="im-error" id="im-meal-error" role="alert"></p>
      <div class="im-wtable">
        <div class="im-wrow head"><span>Item</span><span>Category</span><span>Est. weight each</span></div>
        ${rows.map((r) => `<div class="im-wrow"><span>${esc(r.name)}</span><span>${r.category}</span><span>${r.grams == null ? "Unknown (counted as portions)" : `${r.grams} g`}</span></div>`).join("")}
      </div>`;
  }

  // ---------- page ----------

  function rangeControls() {
    return `
      <div class="im-toolbar">
        <label class="im-rangesel"><span class="sr-only">Date range</span>
          <select class="im-select" data-iv="range" aria-label="Date range">${RANGES.map(([v, l]) => `<option value="${v}" ${view.range === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        </label>
        <div class="im-custom ${view.range === "custom" ? "" : "im-hide"}" id="im-custom">
          <label>From <input type="date" class="im-select" value="${view.from}" data-iv="from"></label>
          <label>To <input type="date" class="im-select" value="${view.to}" data-iv="to"></label>
        </div>
        <span class="im-rangelabel"><b>Selected period:</b> <span id="im-rangelabel">${esc(rangeLabel())}</span></span>
      </div>`;
  }

  function growHtml() {
    const g = growthMessage();
    return `
      <div class="im-grow"><span class="im-grow-ico">${icon("i-leaf")}</span><div><strong>${g.head}</strong><span>${g.body}</span></div></div>
      <div class="im-seg" role="tablist" aria-label="Metric">${Object.keys(METRICS).map((k) => `<button type="button" role="tab" class="${view.metric === k ? "on" : ""}" aria-selected="${view.metric === k}" data-i="metric" data-key="${k}">${METRICS[k]}</button>`).join("")}</div>
      <div class="im-seg small" role="tablist" aria-label="Chart period">${["daily", "weekly", "monthly"].map((k) => `<button type="button" role="tab" class="${view.chart === k ? "on" : ""}" aria-selected="${view.chart === k}" data-i="chart" data-key="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>
      <div id="im-chart-wrap">${chartHtml()}</div>`;
  }

  // Food shared with NGOs through bulk orders. Counted separately, so it is never added to the numbers above.
  function ngoImpactHtml() {
    if (typeof BulkStore === "undefined") return "";
    const n = BulkStore.impact();
    return `<section class="card im-card bk-impact" aria-labelledby="im-ngo-title">
      <div class="im-card-head"><h2 id="im-ngo-title">Shared with NGOs</h2><a class="btn btn-soft" href="#/bulk">Bulk orders ${icon("i-arrow")}</a></div>
      <p class="im-sub">Food given to registered NGOs through bulk orders. Counted separately from the surplus orders above.</p>
      ${n.orders ? `<div class="bk-impact-grid">
        <div><strong>${fmtMeals(n.meals)}</strong><span>meals shared</span></div>
        <div><strong>${n.kg} kg</strong><span>food shared</span></div>
        <div><strong>${n.ngos}</strong><span>${n.ngos === 1 ? "NGO" : "NGOs"} helped</span></div>
        <div><strong>${n.served.toLocaleString("en-IN")}</strong><span>people fed (reported by NGOs)</span></div></div>`
        : `<p class="im-sub">No completed bulk orders yet. When an NGO collects food and confirms it, it shows up here.</p>`}
    </section>`;
  }

  function impactPage(path) {
    document.body.classList.remove("im-lock");
    view.openId = null;
    if (path && eligibleOrders().some((o) => o.id === path)) setTimeout(() => { if (page()) openRescue(path); }, 0);
    const catOptions = [`<option value="all">All categories</option>`].concat(CATEGORIES.map((c) => `<option value="${c}" ${view.cat === c ? "selected" : ""}>${c}</option>`)).join("");
    return `
      <div class="im-page" id="im-page">
        ${moneyTabs("impact")}
        <header class="im-head">
          <div>
            <h1>Your Impact</h1>
            <p>Every rescued meal makes a difference. Here's what your restaurant has contributed through Dobara.</p>
          </div>
          <button type="button" class="btn btn-primary im-download" data-i="download">${icon("i-list")} Download Impact Report</button>
        </header>

        <div id="im-banner">${bannerHtml()}</div>
        ${rangeControls()}
        <section class="metrics im-stats" id="im-summary" aria-label="Impact for the selected period">${summaryHtml()}</section>

        ${ngoImpactHtml()}

        <div class="im-two">
          <section class="card im-card"><h2>Impact over time</h2><div id="im-grow-wrap">${growHtml()}</div></section>
          <section class="card im-card"><h2>What you rescued</h2><p class="im-sub" id="im-cat-range">${esc(rangeLabel())}</p><div id="im-cat-wrap">${categoriesHtml()}</div></section>
        </div>

        <div class="im-two even">
          <section class="card im-card"><h2>Shareable impact summary</h2><p class="im-sub">Made from the selected period.</p><div id="im-share-wrap">${shareHtml()}</div></section>
          <section class="card im-card" id="im-how"><details id="im-how-details"><summary><h2>How we calculate impact</h2>${icon("i-chevron-down", "chev")}</summary><div id="im-how-wrap">${howHtml()}</div></details></section>
        </div>

        <section class="card im-card" aria-labelledby="im-ms-title"><h2 id="im-ms-title">Milestones</h2><div id="im-ms-wrap">${milestonesHtml()}</div></section>

        <section class="card im-card" aria-labelledby="im-rescues-title">
          <div class="im-card-head">
            <h2 id="im-rescues-title">Your Rescues</h2>
            <div class="im-filters">
              <label class="im-search">${icon("i-search")}<input type="search" placeholder="Search by order ID" value="${esc(view.q)}" aria-label="Search rescues by order ID" data-iv="q"></label>
              <select class="im-select" aria-label="Category" data-iv="cat">${catOptions}</select>
            </div>
          </div>
          <p class="im-sub">Completed orders in the selected period. Cancelled and unfinished orders are not shown.</p>
          <div class="im-table" id="im-table">${historyHtml()}</div>
        </section>

        <p class="im-foot"><button type="button" class="link-btn" data-i="reset">Reset demo data</button></p>
        <div class="im-scrim" id="im-scrim" hidden></div>
        <aside class="im-drawer" id="im-drawer" aria-label="Rescue details" aria-hidden="true"></aside>
      </div>`;
  }

  const page = () => $("#im-page");

  // Re-draws everything that depends on the orders, the range or the meal setting
  function renderAll() {
    if (!page()) return;
    $("#im-banner").innerHTML = bannerHtml();
    $("#im-summary").innerHTML = summaryHtml();
    $("#im-grow-wrap").innerHTML = growHtml();
    $("#im-cat-wrap").innerHTML = categoriesHtml();
    $("#im-cat-range").textContent = rangeLabel();
    $("#im-share-wrap").innerHTML = shareHtml();
    $("#im-ms-wrap").innerHTML = milestonesHtml();
    $("#im-table").innerHTML = historyHtml();
    $("#im-rangelabel").textContent = rangeLabel();
    const input = document.activeElement && document.activeElement.id === "im-meal-input";
    if (!input) $("#im-how-wrap").innerHTML = howHtml();
    renderDrawer();
  }

  // ============================================================
  //  DETAIL DRAWER
  // ============================================================

  function rescueDrawer(o) {
    const x = impactOf(o);
    const all = eligibleOrders().sort((a, b) => completedAt(a) - completedAt(b));
    const total = totals(all);
    const nth = all.findIndex((e) => e.id === o.id) + 1;
    const share = total.grams ? (x.grams / total.grams) * 100 : 0;
    return `
      <header class="im-dhead">
        <button type="button" class="icon-btn im-close" data-i="close" aria-label="Close details"><span class="im-ic-back">${icon("i-back")}</span><span class="im-ic-x">${icon("i-close")}</span></button>
        <div><h2>Rescue #${o.id}</h2><small>${fmtStamp(completedAt(o))}</small></div>
        <span class="im-chip">Completed</span>
      </header>
      <div class="im-dbody">
        <section class="im-block">
          <h3>Order information</h3>
          <dl class="im-dl">
            <div><dt>Order ID</dt><dd>#${o.id}</dd></div>
            <div><dt>Completed</dt><dd>${fmtStamp(completedAt(o))}</dd></div>
            <div><dt>Order type</dt><dd>${o.type === "delivery" ? "Delivery by Dobara" : "Customer pickup"}</dd></div>
            <div><dt>Order amount</dt><dd>${rupees(S.finance(o).customerPaid)}</dd></div>
          </dl>
        </section>
        <section class="im-block">
          <h3>Food rescued</h3>
          <ul class="im-lines">${x.lines.map((l) => `
            <li><span class="im-em">${l.emoji}</span><div><strong>${l.qty} × ${esc(l.name)}</strong><small>${l.category}${l.perItem != null ? ` · about ${l.perItem} g each` : " · weight unknown"}</small></div><b>${l.grams == null ? "—" : fmtKg(l.grams)}</b></li>`).join("")}</ul>
          <dl class="im-dl">
            <div><dt>Portions rescued</dt><dd>${x.portions}</dd></div>
            <div><dt>Estimated weight</dt><dd class="big">${fmtKg(x.grams)}</dd></div>
            <div><dt>Estimated meals saved</dt><dd class="big">≈ ${x.meals.toFixed(1)}</dd></div>
          </dl>
          ${x.unknown ? `<p class="im-note">Some items have no weight on file, so they are counted as portions only.</p>` : ""}
          <p class="im-note">Weights are mock estimates. 1 meal-equivalent = ${S.mealGrams()} g.</p>
        </section>
        <section class="im-block">
          <h3>How this adds to your impact</h3>
          <p class="im-plain">This was your rescue number <strong>${nth.toLocaleString("en-IN")}</strong>. It adds about <strong>${fmtKg(x.grams)}</strong> to your lifetime total of <strong>${fmtKg(total.grams)}</strong> (${share.toFixed(share < 1 ? 2 : 1)}%). It is counted once, even though this order also appears in Orders, Deliveries and Earnings.</p>
        </section>
        <a class="im-linkrow" href="#/orders/${o.id}">${icon("i-orders")} View order in Orders</a>
      </div>`;
  }

  function renderDrawer() {
    const drawer = $("#im-drawer");
    if (!drawer) return;
    const o = view.openId ? eligibleOrders().find((e) => e.id === view.openId) : null;
    if (!o) { drawer.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); drawer.innerHTML = ""; return; }
    const keep = drawer.querySelector(".im-dbody")?.scrollTop || 0;
    drawer.innerHTML = rescueDrawer(o);
    const body = drawer.querySelector(".im-dbody");
    if (body) body.scrollTop = keep;
  }

  function setDrawer(open) {
    const wide = window.innerWidth >= 1280;
    $("#im-drawer").classList.toggle("open", open);
    $("#im-drawer").setAttribute("aria-hidden", String(!open));
    page().classList.toggle("has-drawer", open && wide);
    $("#im-scrim").hidden = !(open && !wide);
    document.body.classList.toggle("im-lock", open && !wide);
  }

  function openRescue(id) {
    view.openId = id;
    renderDrawer(); setDrawer(true);
    $("#im-drawer .im-close")?.focus({ preventScroll: true });
    markSelected();
  }

  function closeDrawer() {
    view.openId = null;
    $("#im-drawer").innerHTML = "";
    setDrawer(false);
    markSelected();
  }

  const markSelected = () => document.querySelectorAll(".im-row").forEach((r) => r.classList.toggle("selected", r.dataset.rescue === view.openId));

  // ============================================================
  //  EVENTS
  // ============================================================

  function showChartTip(col) {
    const tip = $("#im-tip");
    const plot = col.closest(".im-plot");
    if (!tip || !plot) return;
    tip.textContent = col.dataset.tip;
    tip.hidden = false;
    const c = col.getBoundingClientRect();
    const p = plot.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(Math.max(c.left - p.left + c.width / 2, half), p.width - half)}px`;
  }

  document.addEventListener("mouseover", (e) => { if (!page()) return; const col = e.target.closest(".im-col"); if (col) showChartTip(col); });
  document.addEventListener("focusin", (e) => { if (!page()) return; const col = e.target.closest?.(".im-col"); if (col) showChartTip(col); });
  document.addEventListener("mouseout", (e) => { if (e.target.closest?.(".im-cols") && !e.relatedTarget?.closest?.(".im-cols")) { const tip = $("#im-tip"); if (tip) tip.hidden = true; } });

  async function copySummary() {
    const text = summaryText();
    try { await navigator.clipboard.writeText(text); showToast("Impact summary copied."); }
    catch (e) {
      const area = document.createElement("textarea");
      area.value = text; document.body.appendChild(area); area.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { /* ignore */ }
      area.remove();
      showToast(ok ? "Impact summary copied." : "Couldn't copy. Please select the text and copy it.");
    }
  }

  document.addEventListener("click", (event) => {
    if (!page()) return;
    if (event.target.id === "im-scrim") return closeDrawer();
    const col = event.target.closest(".im-col");
    if (col) return showChartTip(col);

    const control = event.target.closest("[data-i]");
    if (control && control.tagName !== "FORM") {
      const action = control.dataset.i;
      if (action === "metric") { view.metric = control.dataset.key; return renderAll(); }
      if (action === "chart") { view.chart = control.dataset.key; return renderAll(); }
      if (action === "more") { view.limit += 20; return renderAll(); }
      if (action === "clear") { Object.assign(view, { cat: "all", q: "", limit: 20 }); const s = document.querySelector('[data-iv="q"]'); if (s) s.value = ""; const c = document.querySelector('[data-iv="cat"]'); if (c) c.value = "all"; return renderAll(); }
      if (action === "close") return closeDrawer();
      if (action === "download") return downloadReport();
      if (action === "copy") return copySummary();
      if (action === "how") { const d = $("#im-how-details"); d.open = true; return $("#im-how").scrollIntoView({ behavior: "smooth", block: "start" }); }
      if (action === "mealreset") { S.setMealGrams(S.defaultMealGrams()); return showToast(`Meal-equivalent reset to ${S.defaultMealGrams()} g.`); }
      if (action === "reset") {
        if (!window.confirm("Reset demo data? Orders, deliveries, earnings and impact go back to the sample data.")) return;
        S.reset();
        Object.assign(view, { range: "month", from: "", to: "", chart: "daily", metric: "kg", cat: "all", q: "", limit: 20, openId: null });
        viewEl.innerHTML = impactPage();
        return showToast("Demo data reset.");
      }
    }
    const row = event.target.closest("[data-rescue]");
    if (row) openRescue(row.dataset.rescue);
  });

  // The meal-equivalent form
  document.addEventListener("submit", (event) => {
    if (!event.target.matches?.('[data-i="mealform"]')) return;
    event.preventDefault();
    const value = Number(document.getElementById("im-meal-input").value);
    const error = $("#im-meal-error");
    if (!Number.isFinite(value) || value < 100 || value > 1000) { error.textContent = "Enter a weight between 100 g and 1000 g."; return; }
    error.textContent = "";
    document.getElementById("im-meal-input").blur();   // so the panel can redraw with the new value
    S.setMealGrams(Math.round(value));
    showToast(`One meal-equivalent is now ${Math.round(value)} g. Meals saved updated.`);
  });

  document.addEventListener("keydown", (event) => {
    if (!page()) return;
    if (event.key === "Escape" && view.openId) return closeDrawer();
    if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".im-row")) { event.preventDefault(); openRescue(event.target.dataset.rescue); }
  });

  document.addEventListener("input", (event) => {
    const el = event.target.closest?.("[data-iv]");
    if (!el || !page()) return;
    const name = el.dataset.iv;
    if (name === "q") { view.q = el.value; view.limit = 20; $("#im-table").innerHTML = historyHtml(); return; }
    if (name === "cat") { view.cat = el.value; view.limit = 20; $("#im-table").innerHTML = historyHtml(); return; }
    if (name === "range") {
      view.range = el.value;
      if (view.range === "custom" && !view.from) {
        const today0 = S.startOfDay(Date.now());
        view.from = isoDay(today0 - 29 * DAY); view.to = isoDay(today0);
        document.querySelector('[data-iv="from"]').value = view.from;
        document.querySelector('[data-iv="to"]').value = view.to;
      }
      $("#im-custom").classList.toggle("im-hide", view.range !== "custom");
    } else view[name] = el.value;
    view.limit = 20;
    renderAll();
  });

  // Any change in the shared store (new completed orders, payouts, time) refreshes the figures
  document.addEventListener("dobara:change", () => { if (page()) renderAll(); });

  window.addEventListener("hashchange", () => {
    if (!location.hash.startsWith("#/impact")) document.body.classList.remove("im-lock");
  });

  // ---------- register with the router ----------

  PAGE_RENDERERS.impact = impactPage;
  // for checking the numbers from the browser console
  window.DobaraImpact = { eligibleOrders, impactOf, totals, categoryRows, milestones, reportCsv, summaryData, rangeBounds, historyList, view };
})();
