// ============================================================
//  DOBARA DELIVERY PARTNER - SUPABASE SYNC
//  The app still runs from localStorage (fast, works offline).
//  This layer mirrors that data to Supabase and loads it back:
//    dp_accounts  one row per partner (profile + onboarding application + ops state)
//    dp_orders    one row per order
//    dp_payouts   one row per payout
//    dp_tickets   one row per support ticket
//  Orders, earnings, payouts and tickets keep their ONE shared model;
//  they are only stored in separate tables.
//  If Supabase is unreachable the app carries on with local data and
//  retries on the next change. Add ?nocloud=1 to the URL to switch it off.
//
//  Only the PUBLISHABLE (browser) key is used here. Never put a secret
//  or service_role key in this file.
//  PROTOTYPE NOTE: sign-in is a mock OTP, so the database policies allow
//  the anon role. Use fictional data only until real sign-in is added.
// ============================================================
DP.Cloud = (function () {
  const URL_ = "https://bgrydvfjigvnffqabzyn.supabase.co";
  // public "anon" browser key (safe to ship; access is limited by the database policies)
  const KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJncnlkdmZqaWd2bmZmcWFienluIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4Mzk1MTEsImV4cCI6MjExMTQxNTUxMX0.Kxfvquk76_Dz0eLCuemfdgpfv7uv54a_wwGlIM6E5OE";
  const enabled = !/[?&]nocloud=1/.test(location.search);
  const info = { enabled, state: enabled ? "connecting" : "off", last: null, error: "" };
  const snap = {};            // what the cloud is known to hold: key -> JSON
  let ready = false, timer = null, busy = false, again = false;

  async function req(method, table, o = {}) {
    const r = await fetch(`${URL_}/rest/v1/${table}${o.query || ""}`, {
      method, headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json", ...(o.prefer ? { Prefer: o.prefer } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
    if (!r.ok) throw new Error(`${table} ${method} ${r.status}`);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }

  // ---- account <-> rows ----
  const iso = (ms) => (ms ? new Date(ms).toISOString() : null);
  function split(a) {
    const { ops, ...rest } = a, rows = { orders: [], payouts: [], tickets: [] };
    let opsRest = null;
    if (ops) {
      const { orderList, payouts, support, ...r } = ops; opsRest = r;
      if (support) { const { tickets, ...sr } = support; opsRest.support = sr; rows.tickets = tickets || []; }
      rows.orders = orderList || []; rows.payouts = payouts || [];
      opsRest._n = { o: rows.orders.length, p: rows.payouts.length, t: rows.tickets.length };   // lets a later load detect a half-finished upload
    }
    return { acc: { id: a.id, mobile: a.mobile, name: a.name, status: a.app && a.app.status, data: rest, ops: opsRest }, ...rows };
  }
  const orderRow = (id, x) => ({ account_id: id, order_id: x.orderId, status: x.status, restaurant_name: x.restaurantName, earned_amount: x.earnedAmount, completed_at: iso(x.completedAt), data: x });
  const payoutRow = (id, p) => ({ account_id: id, payout_id: p.payoutId, status: p.status, data: p });
  const ticketRow = (id, t) => ({ account_id: id, ticket_id: t.id, status: t.status, category: t.category, data: t });
  function join(r, orders, payouts, tickets) {
    const a = { ...r.data };
    if (r.ops) {
      const o = { ...r.ops }; delete o._n;
      o.orderList = orders.map((x) => x.data).sort((p, q) => (p.assignedAt || 0) - (q.assignedAt || 0));
      o.payouts = payouts.map((x) => x.data);
      o.support = { ...(o.support || { fb: {}, seq: 1000 }), tickets: tickets.map((x) => x.data) };
      a.ops = o;
    }
    return a;
  }

  // ---- push: send only what changed ----
  async function push() {
    if (!enabled || !ready) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const S = DP.Store.state(), now = new Date().toISOString(), seen = new Set(), up = { a: [], o: [], p: [], t: [] }, nxt = {};
      S.accounts.forEach((a) => {
        const sp = split(a);
        const add = (k, row, list) => { seen.add(k); const j = JSON.stringify(row); nxt[k] = j; if (snap[k] !== j) list.push({ ...row, updated_at: now }); };
        add("a|" + a.id, sp.acc, up.a);
        sp.orders.forEach((x) => add(`o|${a.id}|${x.orderId}`, orderRow(a.id, x), up.o));
        sp.payouts.forEach((x) => add(`p|${a.id}|${x.payoutId}`, payoutRow(a.id, x), up.p));
        sp.tickets.forEach((x) => add(`t|${a.id}|${x.id}`, ticketRow(a.id, x), up.t));
      });
      const gone = Object.keys(snap).filter((k) => !seen.has(k)), goneAcc = new Set(gone.filter((k) => k[0] === "a").map((k) => k.slice(2)));
      const up_ = (t, rows, c) => (rows.length ? req("POST", t, { query: `?on_conflict=${c}`, body: rows, prefer: "resolution=merge-duplicates,return=minimal" }) : null);
      await up_("dp_accounts", up.a, "id");
      await Promise.all([up_("dp_orders", up.o, "account_id,order_id"), up_("dp_payouts", up.p, "account_id,payout_id"), up_("dp_tickets", up.t, "account_id,ticket_id")]);
      const enc = encodeURIComponent, tbl = { o: ["dp_orders", "order_id"], p: ["dp_payouts", "payout_id"], t: ["dp_tickets", "ticket_id"] };
      for (const k of gone) {
        const [kind, acc, id] = k.split("|");
        if (kind === "a") await req("DELETE", "dp_accounts", { query: `?id=eq.${enc(acc)}` });
        else if (!goneAcc.has(acc)) await req("DELETE", tbl[kind][0], { query: `?account_id=eq.${enc(acc)}&${tbl[kind][1]}=eq.${enc(id)}` });
        delete snap[k];
      }
      Object.assign(snap, nxt);
      info.state = "synced"; info.last = Date.now(); info.error = "";
    } catch (e) { info.state = "offline"; info.error = String(e.message || e); }
    busy = false;
    if (again) { again = false; touch(); }
  }
  function touch() { if (!enabled || !ready) return; clearTimeout(timer); timer = setTimeout(push, 800); }

  // ---- pull once at start ----
  async function init() {
    if (!enabled) return;
    try {
      const sel = "?select=*&limit=5000";
      const [A, O, P, T] = await Promise.all([req("GET", "dp_accounts", { query: sel }), req("GET", "dp_orders", { query: sel }), req("GET", "dp_payouts", { query: sel }), req("GET", "dp_tickets", { query: sel })]);
      const S = DP.Store.state();
      if (A.length) {
        // skip any cloud account whose child rows are incomplete (an upload that was cut off) when this device has its own copy
        const complete = (r) => { if (!r.ops || !r.ops._n) return true; const n = r.ops._n, c = (L) => L.filter((x) => x.account_id === r.id).length;
          return n.o === c(O) && n.p === c(P) && n.t === c(T); };
        const remote = A.filter((r) => complete(r) || !S.accounts.some((x) => x.id === r.id))
          .map((r) => join(r, O.filter((x) => x.account_id === r.id), P.filter((x) => x.account_id === r.id), T.filter((x) => x.account_id === r.id)));
        const ids = new Set(remote.map((a) => a.id)), rm = new Map(remote.map((a) => [a.id, a]));
        // cloud wins for accounts it has; accounts that only exist locally are kept and uploaded next
        S.accounts = S.accounts.map((a) => rm.get(a.id) || a).concat(remote.filter((a) => !S.accounts.some((x) => x.id === a.id)));
        remote.forEach((a) => {
          const sp = split(a), put = (k, row) => (snap[k] = JSON.stringify(row));
          put("a|" + a.id, sp.acc); sp.orders.forEach((x) => put(`o|${a.id}|${x.orderId}`, orderRow(a.id, x)));
          sp.payouts.forEach((x) => put(`p|${a.id}|${x.payoutId}`, payoutRow(a.id, x))); sp.tickets.forEach((x) => put(`t|${a.id}|${x.id}`, ticketRow(a.id, x)));
        });
        DP.Store.persist();
        const el = document.activeElement;
        if (typeof rerenderKeepScroll === "function" && !(el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) && DP.Store.acct()) rerenderKeepScroll();
        else if (typeof render === "function" && !(el && /INPUT|TEXTAREA|SELECT/.test(el.tagName))) render();
      }
      ready = true; info.state = "synced"; info.last = Date.now();
      await push();                        // uploads local-only accounts (first run uploads the seed data)
    } catch (e) { ready = false; info.state = "offline"; info.error = String(e.message || e); }
    if (typeof DP.dev !== "undefined" && DP.dev.render) DP.dev.render();
  }

  function panel() {
    const t = info.last ? new Date(info.last).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" }) : "";
    const label = !enabled ? "Off (nocloud=1)" : info.state === "synced" ? `Connected${t ? ", last sync " + t : ""}` : info.state === "offline" ? "Offline, using local data" : "Connecting...";
    return `<h3>Cloud sync (Supabase)</h3><p class="tiny">${label}${info.error && info.state === "offline" ? ` <br>${info.error}` : ""}</p>
      ${enabled ? '<div class="dev-btns"><button type="button" data-act="dev-cloud-sync">Sync now</button></div>' : ""}`;
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest('[data-act="dev-cloud-sync"]'); if (!t || !DP.isDev) return;
    if (!ready) init(); else { push().then(() => { toast(info.state === "synced" ? "Synced to Supabase." : "Sync failed. Using local data."); DP.dev.render(); }); }
  });
  return { init, touch, push, panel, info, split, join };
})();
