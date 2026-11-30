// ============================================================
//  DOBARA - CLOUD (Supabase) - cloud.js
//  Saves the portal's data in Supabase and loads it back, so it is the same
//  on every device and the NGO page and the restaurant portal share it.
//  No library: it talks to Supabase's REST API with fetch.
//
//  How it fits in (so the rest of the app did not need rewriting):
//   - The portal still keeps a copy in localStorage (fast, and works offline).
//   - Cloud.hydrate() runs once at start and copies the cloud data into that
//     copy BEFORE the sections read it.
//   - saveSetting() in app.js calls Cloud.onSave(), which sends only the rows
//     that changed to Supabase.
//   - Bulk orders (shared with the NGO page) are saved row by row, see bulk-store.js.
//  Tables (all start with rp_): rp_listings, rp_orders, rp_payouts, rp_tickets,
//  rp_kv (settings and profile), rp_bulk_orders, rp_ngos.
// ============================================================

const Cloud = (() => {
  const cfg = window.DOBARA_SUPABASE || {};
  const enabled = Boolean(cfg.url && cfg.key);
  const RID = cfg.restaurantId || "bakehouse";
  const CHUNK = 200;

  const STORE_KEY = "dobara-store-v2";
  const LISTINGS_KEY = "dobara-listings-v1";
  const SEEDED_KEY = "dobara-listings-seeded-v1";

  let status = enabled ? "connecting" : "off";
  function setStatus(next) {
    if (status === next) return;
    status = next;
    document.dispatchEvent(new CustomEvent("dobara:cloud", { detail: next }));
  }

  // ---------- the one function that talks to Supabase ----------

  async function rest(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout || 10000);
    try {
      const response = await fetch(`${cfg.url}/rest/v1/${path}`, {
        method: options.method || "GET",
        signal: controller.signal,
        headers: { apikey: cfg.key, "Content-Type": "application/json", ...(options.prefer ? { Prefer: options.prefer } : {}) },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
      if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
      const text = await response.text();
      return text ? JSON.parse(text) : null;
    } finally {
      clearTimeout(timer);
    }
  }

  // Reads every row (Supabase returns at most 1000 at a time)
  async function selectAll(table, columns, order, filter = "") {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const page = await rest(`${table}?select=${columns}${filter}&order=${order}&limit=1000&offset=${from}`);
      rows.push(...page);
      if (page.length < 1000) return rows;
    }
  }

  async function upsert(table, rows, conflict = "id") {
    for (let i = 0; i < rows.length; i += CHUNK) {
      await rest(`${table}?on_conflict=${conflict}`, { method: "POST", body: rows.slice(i, i + CHUNK), prefer: "resolution=merge-duplicates,return=minimal" });
    }
  }

  async function remove(table, ids) {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const list = ids.slice(i, i + CHUNK).map((id) => `"${String(id).replace(/"/g, "")}"`).join(",");
      await rest(`${table}?id=in.(${encodeURIComponent(list)})`, { method: "DELETE", prefer: "return=minimal" });
    }
  }

  // ---------- small settings table ----------

  async function kvGet(key) {
    const rows = await rest(`rp_kv?select=value&restaurant_id=eq.${RID}&key=eq.${encodeURIComponent(key)}`);
    return rows && rows.length ? rows[0].value : undefined;
  }
  const kvRow = (key, value) => ({ restaurant_id: RID, key, value, updated_at: new Date().toISOString() });
  const kvSet = (key, value) => upsert("rp_kv", [kvRow(key, value)], "restaurant_id,key");

  // ---------- row builders (a few real columns plus the whole record in "data") ----------

  const isoOrNull = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
  const intOrNull = (n) => (n === "" || n == null || !Number.isFinite(Number(n)) ? null : Math.round(Number(n)));
  const now = () => new Date().toISOString();
  const BUILD = {
    rp_orders: (o, seq) => ({ id: o.id, restaurant_id: RID, seq, status: o.status, type: o.type, placed_at: isoOrNull(o.events && o.events.placed), data: o, updated_at: now() }),
    rp_payouts: (p, seq) => ({ id: p.id, restaurant_id: RID, seq, status: p.status, data: p, updated_at: now() }),
    rp_tickets: (t, seq) => ({ id: t.id, restaurant_id: RID, seq, status: t.status, category: t.category, data: t, updated_at: now() }),
    rp_listings: (l, seq) => ({ id: l.id, restaurant_id: RID, seq, name: l.name, category: l.category, price: intOrNull(l.price), quantity: intOrNull(l.quantity), status: l.status, data: l, updated_at: now() })
  };

  // What the cloud is known to hold, so only changed rows are sent (id -> text of the row)
  const known = { rp_orders: new Map(), rp_payouts: new Map(), rp_tickets: new Map(), rp_listings: new Map(), kv: new Map() };

  function rememberRows(table, rows) {
    known[table] = new Map(rows.map((r) => [r.id, `${r.seq}|${JSON.stringify(r.data)}`]));
  }

  // Sends changes for one table: new and changed rows are upserted, missing rows are deleted
  async function syncRows(table, list) {
    const rows = list.map((item, i) => BUILD[table](item, i));
    const next = new Map(rows.map((r) => [r.id, `${r.seq}|${JSON.stringify(r.data)}`]));
    const prev = known[table];
    const changedRows = rows.filter((r) => prev.get(r.id) !== next.get(r.id));
    const removed = [...prev.keys()].filter((id) => !next.has(id));
    if (changedRows.length) await upsert(table, changedRows);
    if (removed.length) await remove(table, removed);
    known[table] = next;
  }

  async function syncKv(key, value) {
    const text = JSON.stringify(value);
    if (known.kv.get(key) === text) return;
    await kvSet(key, value);
    known.kv.set(key, text);
  }

  // ---------- saving: called by saveSetting() in app.js ----------

  const pendingValues = {};   // key -> latest text waiting to be sent
  let timer = null;
  let running = Promise.resolve();

  function onSave(key, value) {
    if (!enabled || (key !== STORE_KEY && key !== LISTINGS_KEY && key !== SEEDED_KEY)) return;
    pendingValues[key] = value;
    setStatus("saving");
    clearTimeout(timer);
    timer = setTimeout(() => { running = running.then(flush); }, 600);
  }

  async function flush() {
    const work = { ...pendingValues };
    Object.keys(pendingValues).forEach((k) => delete pendingValues[k]);
    try {
      if (work[LISTINGS_KEY]) {
        await syncRows("rp_listings", JSON.parse(work[LISTINGS_KEY]));
        await syncKv("listings_synced", true);
      }
      if (work[SEEDED_KEY]) await syncKv("listings_seeded", JSON.parse(work[SEEDED_KEY]));
      if (work[STORE_KEY]) {
        const blob = JSON.parse(work[STORE_KEY]);
        const { tickets = [], ...meta } = blob.meta || {};
        await syncRows("rp_orders", blob.orders || []);
        await syncRows("rp_payouts", blob.payouts || []);
        await syncRows("rp_tickets", tickets);
        await syncKv("store_meta", { version: blob.version, meta });   // written last: it marks the store as saved
      }
      if (!Object.keys(pendingValues).length) setStatus("synced");
    } catch (error) {
      console.warn("Could not save to Supabase, will retry:", error.message);
      Object.assign(work, pendingValues);
      Object.keys(work).forEach((k) => { if (!(k in pendingValues)) pendingValues[k] = work[k]; });
      setStatus("offline");
      clearTimeout(timer);
      timer = setTimeout(() => { running = running.then(flush); }, 8000);
    }
  }

  // ---------- loading at start: cloud data goes into the local copy first ----------

  function writeLocal(key, text) { try { localStorage.setItem(key, text); } catch (e) { /* ignore */ } }
  const readLocal = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };

  async function hydrate() {
    if (!enabled) return;
    try {
      const [meta, listingsSynced, seeded] = await Promise.all([kvGet("store_meta"), kvGet("listings_synced"), kvGet("listings_seeded")]);

      // Restaurant store: orders, payouts, tickets, profile, settings
      if (meta) {
        const [orders, payouts, tickets] = await Promise.all([
          selectAll("rp_orders", "id,seq,data", "seq.asc", `&restaurant_id=eq.${RID}`),
          selectAll("rp_payouts", "id,seq,data", "seq.asc", `&restaurant_id=eq.${RID}`),
          selectAll("rp_tickets", "id,seq,data", "seq.asc", `&restaurant_id=eq.${RID}`)
        ]);
        const toRows = (rows) => rows.map((r) => ({ id: r.id, seq: r.seq, data: r.data }));
        rememberRows("rp_orders", toRows(orders));
        rememberRows("rp_payouts", toRows(payouts));
        rememberRows("rp_tickets", toRows(tickets));
        known.kv.set("store_meta", JSON.stringify(meta));
        writeLocal(STORE_KEY, JSON.stringify({ version: meta.version, orders: orders.map((r) => r.data), payouts: payouts.map((r) => r.data), meta: { ...meta.meta, tickets: tickets.map((r) => r.data) } }));
      } else if (readLocal(STORE_KEY)) {
        onSave(STORE_KEY, readLocal(STORE_KEY));   // first run: upload what this browser already has
      }

      // Listings
      if (listingsSynced) {
        const listings = await selectAll("rp_listings", "id,seq,data", "seq.asc", `&restaurant_id=eq.${RID}`);
        rememberRows("rp_listings", listings.map((r) => ({ id: r.id, seq: r.seq, data: r.data })));
        known.kv.set("listings_synced", "true");
        writeLocal(LISTINGS_KEY, JSON.stringify(listings.map((r) => r.data)));
        if (seeded) { known.kv.set("listings_seeded", JSON.stringify(seeded)); writeLocal(SEEDED_KEY, JSON.stringify(seeded)); }
      } else {
        if (readLocal(LISTINGS_KEY)) onSave(LISTINGS_KEY, readLocal(LISTINGS_KEY));
        if (readLocal(SEEDED_KEY)) onSave(SEEDED_KEY, readLocal(SEEDED_KEY));
      }
      setStatus(Object.keys(pendingValues).length ? "saving" : "synced");
    } catch (error) {
      console.warn("Supabase is not reachable, using this browser's saved copy:", error.message);
      setStatus("offline");
    }
  }

  // ---------- listings for the NGO page (read only) ----------

  async function fetchListings() {
    if (!enabled) return null;
    try {
      const rows = await selectAll("rp_listings", "data", "seq.asc", `&restaurant_id=eq.${RID}`);
      return rows.length ? rows.map((r) => r.data) : null;
    } catch (error) { return null; }
  }

  // ---------- NGOs ----------

  const ngoId = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  async function saveNgo(profile) {
    if (!enabled) return;
    try { await upsert("rp_ngos", [{ id: ngoId(profile.name), name: profile.name, data: profile, updated_at: now() }]); } catch (e) { /* not critical */ }
  }

  // ---------- bulk orders (row by row; used by bulk-store.js) ----------

  const bulkRow = (o) => ({ id: o.id, restaurant_id: RID, ngo_name: o.ngo.name, status: o.status, data: o, created_at: isoOrNull(o.createdAt) || now(), updated_at: isoOrNull(o.updatedAt) || now() });

  const bulk = {
    list: () => selectAll("rp_bulk_orders", "data", "created_at.asc", `&restaurant_id=eq.${RID}`).then((rows) => rows.map((r) => r.data)),
    save: (order) => upsert("rp_bulk_orders", [bulkRow(order)]),
    saveMany: (orders) => upsert("rp_bulk_orders", orders.map(bulkRow)),
    // Inserts a new order only if its number is free. Returns false if someone else already used it.
    async insertNew(order) {
      const result = await rest("rp_bulk_orders?on_conflict=id", { method: "POST", body: [bulkRow(order)], prefer: "resolution=ignore-duplicates,return=representation" });
      return Array.isArray(result) && result.length > 0;
    },
    async clear() { await rest(`rp_bulk_orders?restaurant_id=eq.${RID}`, { method: "DELETE", prefer: "return=minimal" }); },
    seededFlag: () => kvGet("bulk_seeded"),
    setSeeded: () => kvSet("bulk_seeded", true)
  };

  return { enabled, hydrate, onSave, fetchListings, saveNgo, bulk, get status() { return status; }, setStatus };
})();
