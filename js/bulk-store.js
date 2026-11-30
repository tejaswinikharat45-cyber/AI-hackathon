// ============================================================
//  DOBARA - NGO BULK ORDERS - bulk-store.js
//  The shared data and rules for NGO bulk orders. Both the restaurant
//  portal (index.html) and the NGO page (ngo.html) use this file, so they
//  always agree. Data is saved in localStorage ("dobara-bulk-v1"), which
//  both pages share because they are on the same site. No backend.
// ============================================================

const BulkStore = (() => {
  const KEY = "dobara-bulk-v1";
  const LISTINGS_KEY = "dobara-listings-v1";
  const HOUR = 3600000;
  const DAY = 86400000;
  const NGO_RATE = 0.5;   // an "NGO rate" order costs half of the listed price

  // The journey, in order. "who" says whose move it is next.
  const STATUS = {
    requested: { label: "New request", ngo: "Waiting for the restaurant", rest: "Review this request", tone: "new" },
    offer_sent: { label: "Offer sent", ngo: "Review the restaurant's offer", rest: "Waiting for the NGO", tone: "wait" },
    confirmed: { label: "Confirmed", ngo: "Confirmed. The restaurant will start packing", rest: "Start preparing", tone: "ok" },
    preparing: { label: "Preparing", ngo: "Your food is being prepared", rest: "Pack the order", tone: "prog" },
    ready: { label: "Ready for pickup", ngo: "Come and collect with your pickup code", rest: "Waiting for the NGO to collect", tone: "wait" },
    collected: { label: "Collected", ngo: "Confirm what you received", rest: "Waiting for the NGO to confirm", tone: "prog" },
    completed: { label: "Completed", ngo: "Done. Thank you!", rest: "Done", tone: "done" },
    declined: { label: "Declined", ngo: "The restaurant could not accept this", rest: "Declined", tone: "bad" },
    cancelled: { label: "Cancelled", ngo: "Cancelled", rest: "Cancelled", tone: "bad" }
  };
  // The steps shown on the tracker (declined and cancelled stop the journey early)
  const STEPS = [
    ["requested", "Request sent"], ["confirmed", "Confirmed"], ["preparing", "Preparing"],
    ["ready", "Ready for pickup"], ["collected", "Collected"], ["completed", "Completed"]
  ];
  const ACTIVE = ["requested", "offer_sent", "confirmed", "preparing", "ready", "collected"];

  // How many people one unit of food roughly feeds
  const MEALS_PER_UNIT = { item: 1, box: 4, pack: 3, portion: 1, kg: 3, other: 1 };
  const UNIT_NAMES = { item: ["item", "items"], box: ["box", "boxes"], pack: ["pack", "packs"], portion: ["portion", "portions"], kg: ["kg", "kg"], other: ["unit", "units"] };

  const PURPOSES = ["Community kitchen", "Shelter or night shelter", "Children's home", "Old-age home", "School meal programme", "Relief / emergency drive", "Other"];
  const VEHICLES = ["On foot / own transport", "Two-wheeler", "Car", "Van or tempo", "Refrigerated van"];

  let state = { orders: [], nextNo: 2001 };

  // ---------- small helpers ----------

  const uid = () => Math.random().toString(36).slice(2, 8);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function isoDate(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function unitName(unit, qty) {
    const names = UNIT_NAMES[unit] || UNIT_NAMES.other;
    return Number(qty) === 1 ? names[0] : names[1];
  }

  // ---------- saving and loading ----------

  // Bulk orders live in Supabase (table rp_bulk_orders, one row per order) so the NGO page and
  // the restaurant portal share them on any device. This browser also keeps a copy (localStorage):
  // the screen reads that copy instantly, and the copy is brought up to date from Supabase every few seconds.
  const cloud = typeof Cloud !== "undefined" && Cloud.enabled ? Cloud : null;
  const pending = new Set();   // order numbers changed here that Supabase has not confirmed yet
  const POLL_MS = 4000;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage blocked */ }
  }
  function changed() {
    document.dispatchEvent(new CustomEvent("dobara:bulk-change"));
  }

  // An order was changed here: keep the local copy, tell the screen, and send the row to Supabase
  function commit(order) {
    save();
    changed();
    if (cloud && order) sendOrder(order);
  }

  async function sendOrder(order) {
    pending.add(order.id);
    try {
      await cloud.bulk.save(order);
      pending.delete(order.id);
    } catch (error) {
      console.warn("Could not save the bulk order yet, will retry:", error.message);   // stays pending, retried by pull()
    }
  }

  function load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
    if (saved && Array.isArray(saved.orders)) {
      state = saved;
    } else if (cloud) {
      state = { orders: [], nextNo: 2001 };   // the first pull fills it
    } else {
      state = { orders: seedOrders(), nextNo: 2004 };
      save();
    }
  }

  // Brings this browser up to date with Supabase. Returns true if anything changed on screen.
  let pulling = false;
  async function pull() {
    if (!cloud || pulling || claiming.size) return false;
    pulling = true;
    try {
      for (const id of [...pending]) {                       // first retry anything that did not get saved
        const mine = get(id);
        if (mine) { await cloud.bulk.save(mine); }
        pending.delete(id);
      }
      let remote = await cloud.bulk.list();
      if (!remote.length && !(await cloud.bulk.seededFlag())) {   // very first run: add the sample orders once
        const seeds = seedOrders();
        await cloud.bulk.saveMany(seeds);
        await cloud.bulk.setSeeded();
        remote = seeds;
      }
      const before = JSON.stringify(state.orders);
      const byId = new Map(remote.map((o) => [o.id, o]));
      const merged = [];
      byId.forEach((theirs, id) => {
        const mine = get(id);
        merged.push(mine && (pending.has(id) || (mine.updatedAt || 0) >= (theirs.updatedAt || 0)) ? mine : theirs);
      });
      state.orders.forEach((mine) => { if (!byId.has(mine.id) && pending.has(mine.id)) merged.push(mine); });   // new here, not saved yet
      state.orders = merged;
      state.nextNo = Math.max(state.nextNo || 2001, ...state.orders.map((o) => Number(String(o.id).replace(/\D/g, "")) + 1 || 0));
      const after = JSON.stringify(state.orders);
      if (before !== after) { save(); changed(); return true; }
    } catch (error) {
      console.warn("Could not reach Supabase for bulk orders:", error.message);
    } finally {
      pulling = false;
    }
    return false;
  }

  function startSync() {
    if (!cloud) {
      // No cloud: the other tab saves into the same browser storage, so listen for that instead
      window.addEventListener("storage", (event) => { if (event.key === KEY) { load(); changed(); } });
      return;
    }
    pull();
    setInterval(() => { if (!document.hidden) pull(); }, POLL_MS);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pull(); });
  }

  // ---------- the food the NGO can choose from (the restaurant's active listings) ----------

  let catalogCache = null;

  async function loadCatalog() {
    // The restaurant's listings come from Supabase (this browser's copy is the fallback)
    let saved = cloud ? await cloud.fetchListings() : null;
    if (!saved) { try { saved = JSON.parse(localStorage.getItem(LISTINGS_KEY)); } catch (e) { /* ignore */ } }
    let list = saved;
    // The sample data also tells us each dish's photo, in case the saved copy has none
    const seedPhotos = {};
    try {
      const json = await (await fetch("data/listings.json")).json();
      json.listings.forEach((s) => { if (s.photo) seedPhotos[s.id] = s.photo; });
      if (!Array.isArray(list)) list = json.listings;
    } catch (e) { if (!Array.isArray(list)) throw e; }
    const emojis = { Bakery: "🥐", Meals: "🍛", "Fast Food": "🍕", Desserts: "🍰", Snacks: "🥨", Beverages: "🥤", Other: "🍽️" };
    catalogCache = list
      .filter((l) => l.status === "active" && Number(l.quantity) > 0 && Number(l.price) > 0)
      .map((l) => ({
        id: l.id, name: l.name, category: l.category, unit: l.unit || "item", price: Number(l.price),
        available: Number(l.quantity), photo: l.image || l.photo || seedPhotos[l.id] || "", emoji: l.emoji || emojis[l.category] || "🍽️",
        veg: !(l.tags || []).includes("nonveg"), mealsPerUnit: MEALS_PER_UNIT[l.unit] || 1
      }));
    return catalogCache;
  }
  const catalog = () => catalogCache || [];

  // ---------- numbers ----------

  const lineQty = (l) => (l.qtyConfirmed != null ? l.qtyConfirmed : l.qtyRequested);
  const requestedUnits = (o) => o.lines.reduce((sum, l) => sum + l.qtyRequested, 0);
  const confirmedUnits = (o) => o.lines.reduce((sum, l) => sum + lineQty(l), 0);
  const mealsOf = (o) => Math.round(o.lines.reduce((sum, l) => sum + (o.status === "requested" ? l.qtyRequested : lineQty(l)) * l.mealsPerUnit, 0));
  const unitPriceFor = (o, line) => (o.pricing === "donation" ? 0 : Math.round(line.unitPrice * NGO_RATE));
  const totalOf = (o) => o.lines.reduce((sum, l) => sum + lineQty(l) * unitPriceFor(o, l), 0);
  const listedValue = (o) => o.lines.reduce((sum, l) => sum + lineQty(l) * l.unitPrice, 0);
  // Estimated weight if the restaurant did not weigh it: about 0.4 kg per meal
  const estimatedKg = (o) => Math.round(mealsOf(o) * 0.4 * 10) / 10;
  const kgOf = (o) => (o.collected && o.collected.weightKg > 0 ? o.collected.weightKg : estimatedKg(o));

  // ---------- reading ----------

  const all = () => state.orders.slice().sort((a, b) => b.createdAt - a.createdAt);
  const get = (id) => state.orders.find((o) => o.id === id) || null;
  const forNgo = (ngoName) => all().filter((o) => o.ngo.name.toLowerCase() === String(ngoName || "").toLowerCase());
  const isActive = (o) => ACTIVE.includes(o.status);
  const counts = () => {
    const c = {};
    state.orders.forEach((o) => { c[o.status] = (c[o.status] || 0) + 1; });
    return c;
  };

  // What the restaurant has to do next (used for the dashboard and tabs)
  const needsRestaurant = (o) => ["requested", "confirmed", "preparing"].includes(o.status);

  // Totals for completed orders (the impact of NGO donations)
  function impact() {
    const done = state.orders.filter((o) => o.status === "completed");
    const ngos = new Set(done.map((o) => o.ngo.name.toLowerCase()));
    return {
      orders: done.length,
      meals: done.reduce((sum, o) => sum + mealsOf(o), 0),
      kg: Math.round(done.reduce((sum, o) => sum + kgOf(o), 0) * 10) / 10,
      ngos: ngos.size,
      served: done.reduce((sum, o) => sum + (o.completed ? Number(o.completed.served) || 0 : 0), 0)
    };
  }

  // ---------- changing orders ----------

  function stamp(o, status, note) {
    o.status = status;
    o.updatedAt = Date.now();
    o.events.push({ status, at: o.updatedAt, note: note || "" });
  }
  const guard = (o, allowed) => {
    if (!o) return "That order could not be found.";
    if (!allowed.includes(o.status)) return `This order is "${STATUS[o.status].label}", so that step is not allowed now.`;
    return "";
  };
  const fail = (error) => ({ ok: false, error });
  const done = (o) => { commit(o); return { ok: true, order: o }; };

  // The NGO sends a request
  function create(data) {
    const lines = (data.lines || []).filter((l) => l.qtyRequested > 0).map((l) => ({
      listingId: l.listingId, name: l.name, unit: l.unit, unitPrice: l.unitPrice, photo: l.photo || "", emoji: l.emoji || "",
      mealsPerUnit: l.mealsPerUnit || 1, qtyRequested: Math.floor(l.qtyRequested), qtyConfirmed: null
    }));
    if (!lines.length) return fail("Choose at least one food item.");
    const no = state.nextNo++;
    const now = Date.now();
    const o = {
      id: `BK-${no}`, createdAt: now, updatedAt: now, status: "requested",
      ngo: clone(data.ngo), purpose: data.purpose, beneficiaries: Number(data.beneficiaries) || 0,
      lines, payPref: data.payPref === "pay" ? "pay" : "donation", pricing: data.payPref === "pay" ? "ngo-rate" : "donation",
      pickup: clone(data.pickup), vehicle: data.vehicle, notes: data.notes || "",
      events: [{ status: "requested", at: now, note: "" }], messages: [], code: "", collected: null, completed: null, reason: ""
    };
    state.orders.push(o);
    save();
    changed();
    if (cloud) claim(o);
    return { ok: true, order: o };
  }

  // Saves a brand-new order in Supabase. If another NGO just took the same order number, use the next free one.
  const claiming = new Set();
  async function claim(o) {
    claiming.add(o.id);
    pending.add(o.id);
    try {
      for (let attempt = 0; attempt < 6; attempt++) {
        if (await cloud.bulk.insertNew(o)) { pending.delete(o.id); return; }
        const remote = await cloud.bulk.list();
        const taken = remote.map((r) => Number(String(r.id).replace(/\D/g, "")));
        const next = Math.max(...taken, ...state.orders.filter((x) => x !== o).map((x) => Number(String(x.id).replace(/\D/g, "")))) + 1;
        pending.delete(o.id); claiming.delete(o.id);
        o.id = `BK-${next}`;
        claiming.add(o.id); pending.add(o.id);
        save(); changed();
      }
    } catch (error) {
      console.warn("Could not save the new bulk order yet, will retry:", error.message);   // stays pending
    } finally {
      claiming.delete(o.id);
    }
  }

  // The restaurant replies. If it changes quantities or the price type, the NGO must agree first.
  function respond(id, reply) {
    const o = get(id);
    const err = guard(o, ["requested"]);
    if (err) return fail(err);
    // Asking the NGO to pay when it asked for a donation is a change. Giving it free is not.
    let anyChange = o.payPref === "donation" && reply.pricing === "ngo-rate";
    o.lines.forEach((l) => {
      const q = Math.max(0, Math.floor(Number(reply.qty[l.listingId])));
      l.qtyConfirmed = Number.isFinite(q) ? q : l.qtyRequested;
      if (l.qtyConfirmed !== l.qtyRequested) anyChange = true;
    });
    if (!confirmedUnits(o)) return fail("Confirm at least one item, or decline the request.");
    o.pricing = reply.pricing === "ngo-rate" ? "ngo-rate" : "donation";
    if (reply.pickup) {
      const before = JSON.stringify(o.pickup);
      o.pickup = clone(reply.pickup);
      if (JSON.stringify(o.pickup) !== before) anyChange = true;
    }
    if (reply.note) o.messages.push({ from: "restaurant", text: reply.note, at: Date.now() });
    stamp(o, anyChange ? "offer_sent" : "confirmed", anyChange ? "Restaurant changed the order" : "");
    return done(o);
  }

  function decline(id, reason) {
    const o = get(id);
    const err = guard(o, ["requested"]);
    if (err) return fail(err);
    if (!String(reason || "").trim()) return fail("Please give a reason so the NGO understands.");
    o.reason = reason.trim();
    stamp(o, "declined", o.reason);
    return done(o);
  }

  // The NGO answers the restaurant's offer
  function ngoAccept(id) {
    const o = get(id);
    const err = guard(o, ["offer_sent"]);
    if (err) return fail(err);
    stamp(o, "confirmed", "NGO accepted the offer");
    return done(o);
  }
  function ngoDeclineOffer(id) {
    const o = get(id);
    const err = guard(o, ["offer_sent"]);
    if (err) return fail(err);
    o.reason = "The NGO did not accept the offer";
    stamp(o, "cancelled", o.reason);
    return done(o);
  }

  // Either side can cancel until the food is ready
  function cancel(id, by, reason) {
    const o = get(id);
    const err = guard(o, ["requested", "offer_sent", "confirmed", "preparing"]);
    if (err) return fail(err);
    if (!String(reason || "").trim()) return fail("Please give a reason.");
    o.reason = `${by === "ngo" ? "Cancelled by the NGO" : "Cancelled by the restaurant"}: ${reason.trim()}`;
    stamp(o, "cancelled", o.reason);
    return done(o);
  }

  function startPreparing(id) {
    const o = get(id);
    const err = guard(o, ["confirmed"]);
    if (err) return fail(err);
    stamp(o, "preparing");
    return done(o);
  }

  // Packing finished: the NGO now gets a 4-digit pickup code
  function markReady(id) {
    const o = get(id);
    const err = guard(o, ["preparing"]);
    if (err) return fail(err);
    o.code = String(Math.floor(1000 + Math.random() * 9000));
    stamp(o, "ready", "Pickup code created");
    return done(o);
  }

  // The NGO shows its code at the counter. The restaurant types it in to hand the food over.
  function handover(id, details) {
    const o = get(id);
    const err = guard(o, ["ready"]);
    if (err) return fail(err);
    if (String(details.code || "").trim() !== o.code) return fail("That code does not match. Ask the NGO to check the code in their order.");
    if (!String(details.collectedBy || "").trim()) return fail("Enter the name of the person collecting.");
    const kg = Number(details.weightKg);
    o.collected = { by: details.collectedBy.trim(), weightKg: kg > 0 ? Math.round(kg * 10) / 10 : 0 };
    stamp(o, "collected", `Collected by ${o.collected.by}`);
    return done(o);
  }

  // The NGO confirms what it received
  function complete(id, details) {
    const o = get(id);
    const err = guard(o, ["collected"]);
    if (err) return fail(err);
    const served = Math.floor(Number(details.served));
    if (!(served > 0)) return fail("Enter roughly how many people were fed.");
    o.completed = { served, rating: Math.min(5, Math.max(0, Number(details.rating) || 0)), note: (details.note || "").trim() };
    stamp(o, "completed", "NGO confirmed receipt");
    return done(o);
  }

  function message(id, from, text) {
    const o = get(id);
    if (!o) return fail("That order could not be found.");
    if (!String(text || "").trim()) return fail("Type a message first.");
    o.messages.push({ from, text: text.trim(), at: Date.now() });
    o.updatedAt = Date.now();
    return done(o);
  }

  // Start again with the sample data (used by the "reset demo" link)
  function reset() {
    state = { orders: seedOrders(), nextNo: 2004 };
    pending.clear();
    save();
    changed();
    if (cloud) cloud.bulk.clear().then(() => cloud.bulk.saveMany(state.orders)).catch((e) => console.warn("Could not reset in Supabase:", e.message));
  }

  // ---------- sample orders (so the section is not empty the first time) ----------

  function seedOrders() {
    const now = Date.now();
    const line = (id, name, unit, price, photo, emoji, req, conf) => ({
      listingId: id, name, unit, unitPrice: price, photo, emoji, mealsPerUnit: MEALS_PER_UNIT[unit] || 1, qtyRequested: req, qtyConfirmed: conf
    });
    const brownies = (req, conf) => line("l1", "Belgian Chocolate Brownie Box", "box", 90, "assets/food/brownies.jpg", "🍫", req, conf);
    const croissant = (req, conf) => line("l2", "Butter Croissant Pack", "pack", 120, "assets/food/croissant.jpg", "🥐", req, conf);
    const sandwich = (req, conf) => line("l3", "Grilled Veg Sandwich Box", "box", 80, "assets/food/sandwich.jpg", "🥪", req, conf);
    const pizza = (req, conf) => line("l4", "Margherita Pizza Slices", "portion", 60, "assets/food/pizza.jpg", "🍕", req, conf);
    const ev = (list) => list.map(([status, ago, note]) => ({ status, at: now - ago * HOUR, note: note || "" }));
    return [
      {
        id: "BK-2003", createdAt: now - 1.5 * HOUR, updatedAt: now - 1.5 * HOUR, status: "requested",
        ngo: { name: "Annapurna Seva Trust", person: "Meera Nair", phone: "9812345670", email: "meera@annapurnaseva.org", regNo: "MH/2011/0045821", address: "Plot 14, Dadar East, Mumbai" },
        purpose: "Community kitchen", beneficiaries: 120, payPref: "donation", pricing: "donation",
        lines: [sandwich(15, null), pizza(40, null), croissant(10, null)],
        pickup: { date: isoDate(1), start: "17:00", end: "18:30" }, vehicle: "Van or tempo",
        notes: "We serve dinner at 8 PM at the community hall. Please pack in boxes that can be stacked.",
        events: ev([["requested", 1.5]]), messages: [], code: "", collected: null, completed: null, reason: ""
      },
      {
        id: "BK-2002", createdAt: now - 20 * HOUR, updatedAt: now - 3 * HOUR, status: "confirmed",
        ngo: { name: "Hope Shelter Foundation", person: "Rahul Verma", phone: "9876501234", email: "rahul@hopeshelter.in", regNo: "MH/2016/0098123", address: "Near Kurla Station, Mumbai" },
        purpose: "Shelter or night shelter", beneficiaries: 60, payPref: "pay", pricing: "ngo-rate",
        lines: [brownies(12, 12), sandwich(20, 20)],
        pickup: { date: isoDate(0), start: "19:00", end: "20:00" }, vehicle: "Car", notes: "",
        events: ev([["requested", 20], ["confirmed", 3, "Accepted as requested"]]),
        messages: [{ from: "restaurant", text: "Happy to help. Please bring clean containers if you have them.", at: now - 3 * HOUR }],
        code: "", collected: null, completed: null, reason: ""
      },
      {
        id: "BK-2001", createdAt: now - 3 * DAY, updatedAt: now - 2.9 * DAY, status: "completed",
        ngo: { name: "Little Steps Children's Home", person: "Sister Agnes", phone: "9700011122", email: "office@littlesteps.org", regNo: "MH/2009/0031276", address: "Church Road, Bandra West, Mumbai" },
        purpose: "Children's home", beneficiaries: 45, payPref: "donation", pricing: "donation",
        lines: [croissant(8, 8), brownies(6, 6)],
        pickup: { date: isoDate(-3), start: "18:00", end: "19:00" }, vehicle: "Two-wheeler", notes: "",
        events: ev([["requested", 74], ["confirmed", 72, "Accepted as requested"], ["preparing", 50], ["ready", 49.5, "Pickup code created"], ["collected", 49, "Collected by Joseph"], ["completed", 47, "NGO confirmed receipt"]]),
        messages: [], code: "4821", collected: { by: "Joseph", weightKg: 9.5 }, completed: { served: 40, rating: 5, note: "The children loved the brownies. Thank you so much!" }, reason: ""
      }
    ];
  }

  load();
  startSync();

  return {
    STATUS, STEPS, ACTIVE, PURPOSES, VEHICLES, NGO_RATE, MEALS_PER_UNIT,
    loadCatalog, catalog, all, get, forNgo, isActive, counts, needsRestaurant, impact,
    pull, create, respond, decline, ngoAccept, ngoDeclineOffer, cancel, startPreparing, markReady, handover, complete, message, reset,
    mealsOf, requestedUnits, confirmedUnits, lineQty, unitPriceFor, totalOf, listedValue, kgOf, estimatedKg, unitName, isoDate
  };
})();
