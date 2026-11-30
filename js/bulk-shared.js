// ============================================================
//  DOBARA - NGO BULK ORDERS - bulk-shared.js
//  Small pieces of screen that both sides use: the tracker, the item
//  list, the message thread and the printable receipt.
//  Needs bulk-store.js first.
// ============================================================

const BulkUI = (() => {
  const B = BulkStore;

  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name, extra = "") => `<svg class="ico ${extra}" aria-hidden="true"><use href="#${name}"/></svg>`;
  const rupees = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const num = (n) => Number(n).toLocaleString("en-IN");

  function fmtClock(ts) {
    const d = new Date(ts);
    const h = d.getHours();
    return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  }
  const fmtHHMM = (hhmm) => {
    if (!hhmm) return "";
    const [h, m] = hhmm.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  };
  function fmtDay(iso) {
    if (!iso) return "";
    if (iso === B.isoDate(0)) return "Today";
    if (iso === B.isoDate(1)) return "Tomorrow";
    return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  }
  const fmtStamp = (ts) => `${new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${fmtClock(ts)}`;
  function ago(ts) {
    const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} hr ago`;
    const days = Math.round(hours / 24);
    return `${days} ${days === 1 ? "day" : "days"} ago`;
  }
  const pickupText = (o) => `${fmtDay(o.pickup.date)}, ${fmtHHMM(o.pickup.start)} – ${fmtHHMM(o.pickup.end)}`;
  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

  const badge = (status) => `<span class="bk-badge t-${B.STATUS[status].tone}">${B.STATUS[status].label}</span>`;

  // One food picture (photo, or emoji if there is none)
  const thumb = (line) => `<span class="bk-thumb">${line.photo ? `<img src="${esc(line.photo)}" alt="">` : `<span aria-hidden="true">${line.emoji || "🍽️"}</span>`}</span>`;

  // ---------- the tracker (vertical, with times) ----------

  function tracker(o) {
    const at = (status) => {
      const e = o.events.slice().reverse().find((x) => x.status === status);
      return e ? e.at : null;
    };
    const stopped = o.status === "declined" || o.status === "cancelled";
    const reachedList = B.STEPS.map(([s]) => Boolean(at(s)));
    // The step the order is on now is the last one reached (unless it is finished or stopped)
    const currentIdx = stopped || o.status === "completed" ? -1 : reachedList.lastIndexOf(true);
    const rows = B.STEPS.map(([status, label], i) => {
      const cls = i === currentIdx ? "current" : reachedList[i] ? "done" : "todo";
      const extra = status === "requested" && o.status === "offer_sent" ? "Restaurant sent a changed offer, waiting for the NGO to accept" : "";
      const t = at(status);
      return `<li class="${cls}"><span class="bk-dot">${cls === "done" ? icon("i-check") : ""}</span>
        <div><strong>${label}</strong><small>${t ? fmtStamp(t) : ""}${extra ? (t ? " · " : "") + extra : ""}</small></div></li>`;
    }).join("");
    const end = stopped
      ? `<li class="stopped"><span class="bk-dot">${icon("i-close")}</span><div><strong>${B.STATUS[o.status].label}</strong><small>${at(o.status) ? fmtStamp(at(o.status)) : ""}</small></div></li>`
      : "";
    return `<ol class="bk-tl">${rows}${end}</ol>`;
  }

  // ---------- items ----------

  function linesHtml(o, opts = {}) {
    const showConfirmed = opts.showConfirmed !== false && o.lines.some((l) => l.qtyConfirmed != null);
    const rows = o.lines.map((l) => {
      const req = `${num(l.qtyRequested)} ${B.unitName(l.unit, l.qtyRequested)}`;
      const conf = l.qtyConfirmed != null && l.qtyConfirmed !== l.qtyRequested
        ? `<span class="bk-changed">${l.qtyConfirmed ? `${num(l.qtyConfirmed)} ${B.unitName(l.unit, l.qtyConfirmed)}` : "Not available"}</span>` : "";
      const priceCell = showConfirmed
        ? `<b>${o.pricing === "donation" ? "Free" : rupees(B.lineQty(l) * B.unitPriceFor(o, l))}</b>` : "";
      return `<li>${thumb(l)}
        <div class="bk-line-main"><strong>${esc(l.name)}</strong>
          <small>${showConfirmed && conf ? `Asked for ${req}` : req}${conf ? ` → ${conf}` : ""}</small></div>${priceCell}</li>`;
    }).join("");
    return `<ul class="bk-lines">${rows}</ul>`;
  }

  function totalsHtml(o) {
    const units = B.confirmedUnits(o);
    const meals = B.mealsOf(o);
    const pricingLabel = o.pricing === "donation" ? "Free donation" : `NGO rate (${Math.round(B.NGO_RATE * 100)}% of listed price)`;
    const money = o.status === "requested" ? "" : `
      <div><dt>Food value</dt><dd>${rupees(B.listedValue(o))}</dd></div>
      <div><dt>Pricing</dt><dd>${pricingLabel}</dd></div>
      <div class="bk-final"><dt>NGO pays</dt><dd>${rupees(B.totalOf(o))}</dd></div>`;
    return `<dl class="bk-sum">
      <div><dt>Total items</dt><dd>${num(units)}</dd></div>
      <div><dt>Roughly feeds</dt><dd>${num(meals)} people</dd></div>${money}</dl>`;
  }

  // ---------- messages ----------

  function thread(o, viewer) {
    const rows = o.messages.map((m) => `
      <li class="${m.from === viewer ? "mine" : "theirs"}"><p>${esc(m.text)}</p>
        <small>${m.from === "ngo" ? esc(o.ngo.name) : "Restaurant"} · ${fmtStamp(m.at)}</small></li>`).join("");
    return `<ul class="bk-thread">${rows || '<li class="empty">No messages yet.</li>'}</ul>`;
  }
  function composer(o) {
    return `<form class="bk-compose" data-form="message" data-id="${o.id}">
      <input type="text" name="text" maxlength="300" placeholder="Write a message" autocomplete="off" aria-label="Message">
      <button class="btn btn-soft" type="submit">Send</button></form>`;
  }

  // ---------- printable receipt ----------

  function receipt(o) {
    const c = o.completed;
    const free = o.pricing === "donation";
    const rows = o.lines.map((l) => `<tr><td>${esc(l.name)}</td><td>${num(B.lineQty(l))} ${B.unitName(l.unit, B.lineQty(l))}</td>
      <td>${free ? "Free" : rupees(B.unitPriceFor(o, l))}</td><td>${free ? "Free" : rupees(B.lineQty(l) * B.unitPriceFor(o, l))}</td></tr>`).join("");
    return `<article class="bk-receipt" id="bk-receipt">
      <header><span class="bk-r-brand">dobara</span><span>Donation receipt</span></header>
      <h2>${esc(o.id)}</h2>
      <p class="bk-r-sub">Food shared by <strong>The Bake House</strong> with <strong>${esc(o.ngo.name)}</strong></p>
      <dl class="bk-r-grid">
        <div><dt>NGO</dt><dd>${esc(o.ngo.name)}<br><small>Reg. no. ${esc(o.ngo.regNo)}</small></dd></div>
        <div><dt>Collected</dt><dd>${(o.events.find((e) => e.status === "collected") && fmtStamp(o.events.find((e) => e.status === "collected").at)) || "-"}<br><small>by ${esc(o.collected ? o.collected.by : "-")}</small></dd></div>
        <div><dt>Purpose</dt><dd>${esc(o.purpose)}</dd></div>
        <div><dt>People fed (reported)</dt><dd>${c ? num(c.served) : "-"}</dd></div>
      </dl>
      <table><thead><tr><th>Item</th><th>Quantity</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td colspan="3">Total paid by NGO</td><td>${free ? "Free (donation)" : rupees(B.totalOf(o))}</td></tr></tfoot></table>
      <div class="bk-r-impact">
        <div><b>${num(B.mealsOf(o))}</b><span>meals saved</span></div>
        <div><b>${B.kgOf(o)} kg</b><span>food rescued</span></div>
        <div><b>${rupees(B.listedValue(o))}</b><span>food value shared</span></div>
      </div>
      <p class="bk-r-foot">Thank you for making sure good food reached people who needed it. Generated on ${fmtStamp(Date.now())}. This is a sample receipt for a prototype.</p>
    </article>`;
  }

  function printReceipt() {
    const el = document.getElementById("bk-receipt");
    if (!el) return;
    document.body.classList.add("bk-printing");
    window.print();
    setTimeout(() => document.body.classList.remove("bk-printing"), 500);
  }

  return { esc, icon, rupees, num, fmtClock, fmtHHMM, fmtDay, fmtStamp, ago, pickupText, initials, badge, thumb, tracker, linesHtml, totalsHtml, thread, composer, receipt, printReceipt };
})();
