// ============================================================
//  DOBARA PARTNER PORTAL - store.js
//  THE SHARED SOURCE OF TRUTH for Orders, Deliveries and Earnings.
//
//  There is ONE list of order records (Store.orders). Everything else
//  is linked to an order by its ID:
//    - order.delivery   the delivery record (only for delivery orders,
//                       created when the restaurant marks the order ready)
//    - finance(order)   money figures, always calculated from the items
//    - Store.payouts    each payout lists the order IDs it pays
//  The Orders, Deliveries and Earnings pages only READ this data and
//  change it through the functions below. That is what keeps their
//  statuses and numbers consistent. Everything is saved in
//  localStorage; mock data comes from data/store.json.
//
//  Status rules (order.status <-> order.delivery.stage):
//    new -> accepted -> preparing -> ready -> pickedup -> completed
//    ready      = delivery stage awaiting / assigned / arriving / handover
//    pickedup   = delivery stage pickedup / outfor
//    completed  = delivery stage delivered (or customer pickup confirmed)
//    cancelled  = only from "new"; never has a delivery record
//  Customer pickup orders never get a delivery record.
//  Only completed, non-refunded orders earn money.
// ============================================================
const Store = (function () {
  const KEY = "dobara-store-v2";
  const VERSION = 2;
  const MIN = 60000;
  const DAY = 86400000;

  const orders = [];     // never reassigned, so other files can keep a reference
  const payouts = [];
  const meta = { nextTemplate: 0, payoutNo: 1001, payment: null };
  let config = null;
  let loading = null;

  // ---------- date helpers ----------
  const startOfDay = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const startOfWeek = (ts) => { const d = new Date(startOfDay(ts)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }; // Monday
  const startOfMonth = (ts) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };

  const changed = () => document.dispatchEvent(new CustomEvent("dobara:change"));
  function persist() {
    saveSetting(KEY, JSON.stringify({ version: VERSION, orders, payouts, meta }));
  }
  function commit() { persist(); changed(); }

  // ============================================================
  //  SEED DATA
  // ============================================================

  // Small repeatable random numbers, so the history looks the same after every reset
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Turns one line of store.json (days / minutes ago) into a real order with timestamps
  function seedOrder(s) {
    const now = Date.now();
    const today0 = startOfDay(now);
    const placed = s.day === 0
      ? Math.min(now - 30000, Math.max(now - s.minsAgo * MIN, today0 + MIN))
      : today0 + s.day * DAY + (1440 - s.minsAgo) * MIN;   // minutes before midnight of that day
    const at = (mins) => Math.min(placed + mins * MIN, now);
    const events = { placed };
    Object.entries(s.events || {}).forEach(([name, mins]) => { events[name] = at(mins); });
    const o = {
      id: s.id, customer: s.customer, phone: s.phone, type: s.type, status: s.status, prepMinutes: s.prepMinutes,
      address: s.address || null, distanceKm: s.distanceKm || null,
      items: s.items, instructions: s.instructions || "", payment: { ...s.payment }, events,
      cancel: s.cancel || null, adjustment: s.adjustment || null,
      refund: s.refund ? { at: at(s.refund.afterMins), reason: s.refund.reason } : null,
      delivery: null,
    };
    if (s.delivery) {
      const d = s.delivery;
      const issue = d.issue ? {
        type: d.issue.type, state: d.issue.state, description: d.issue.description, update: d.issue.update,
        reportedAt: at(d.issue.reportedAfterMins), updatedAt: at(d.issue.updatedAfterMins),
        expectedAt: d.issue.expectedMins != null ? now + d.issue.expectedMins * MIN : null,
      } : null;
      o.delivery = {
        stage: d.stage, partnerId: d.partner || null, partnerKm: d.partnerKm || 0,
        partnerEtaAt: d.partnerEtaMins != null ? now + d.partnerEtaMins * MIN : null,
        deliveryEtaAt: d.deliveryEtaMins != null ? now + d.deliveryEtaMins * MIN : null,
        partnerDueAt: null, issue,
        lastUpdatedAt: Math.max(...Object.values(events), issue ? issue.updatedAt : 0),
      };
    }
    return o;
  }

  // About four months of older, finished orders (so weekly and monthly charts have data)
  function historySeeds() {
    const rng = mulberry32(20260101);
    const pick = (list) => list[Math.floor(rng() * list.length)];
    const out = [];
    let no = 500;
    const today0 = startOfDay(Date.now());
    for (let day = -120; day <= -2; day++) {
      const weekday = new Date(today0 + day * DAY).getDay();
      const count = 2 + Math.floor(rng() * 3) + (weekday === 0 || weekday === 6 ? 1 : 0);
      const minutes = Array.from({ length: count }, () => 660 + Math.floor(rng() * 600)).sort((a, b) => a - b);
      minutes.forEach((minute) => {
        const picked = [];
        const lines = 1 + Math.floor(rng() * 3);
        while (picked.length < lines) { const c = pick(config.catalog); if (!picked.includes(c)) picked.push(c); }
        const type = rng() < 0.55 ? "delivery" : "pickup";
        const prep = 10 + Math.floor(rng() * 16);
        const accepted = 1 + Math.floor(rng() * 2);
        const preparing = accepted + 1 + Math.floor(rng() * 2);
        const ready = preparing + prep;
        const roll = rng();
        const method = pick(["UPI", "UPI", "Card", "Cash"]);
        const s = {
          id: `DB-${String(no++).padStart(4, "0")}`, customer: pick(config.people),
          phone: `9${Math.floor(1000 + rng() * 8999)} ${Math.floor(10000 + rng() * 89999)}`,
          type, status: "completed", day, minsAgo: 1440 - minute, prepMinutes: prep,
          items: picked.map((c) => ({ name: c.name, emoji: c.emoji, qty: 1 + Math.floor(rng() * 3), original: c.original, price: c.price })),
          instructions: "", payment: { method, paid: true }, events: { accepted, preparing, ready },
        };
        if (roll < 0.04) {
          s.status = "cancelled"; s.events = { cancelled: 3 };
          s.cancel = rng() < 0.5 ? { by: "customer", reason: "Customer changed their mind" } : { by: "restaurant", reason: "Restaurant too busy" };
          s.payment = { method, paid: false, refunded: method !== "Cash" };
          if (type === "delivery") { s.address = pick(config.addresses); s.distanceKm = 1 + Math.floor(rng() * 50) / 10; }
          out.push(s);
          return;
        }
        if (type === "delivery") {
          const assigned = ready + 1 + Math.floor(rng() * 3);
          const arriving = assigned + 3 + Math.floor(rng() * 3);
          const pickedUp = arriving + 2 + Math.floor(rng() * 3);
          const delivered = pickedUp + 10 + Math.floor(rng() * 20);
          Object.assign(s.events, { assigned, arriving, pickedUp, outForDelivery: pickedUp + 1, delivered, completed: delivered });
          s.address = pick(config.addresses);
          s.distanceKm = 1 + Math.floor(rng() * 50) / 10;
          s.delivery = { stage: "delivered", partner: pick(config.partners).id, partnerKm: 0, partnerEtaMins: null, deliveryEtaMins: null, issue: null };
        } else {
          s.events.completed = ready + 3 + Math.floor(rng() * 20);
        }
        const completedAfter = s.events.completed;
        if (roll < 0.06) {
          s.refund = { afterMins: completedAfter + 120, reason: "Customer reported a problem. Order refunded by Dobara." };
          s.payment = { method, paid: false, refunded: true };
        } else if (roll < 0.10) {
          s.adjustment = { amount: 10 + Math.floor(rng() * 5) * 10, note: "Goodwill credit to the customer." };
        }
        out.push(s);
      });
    }
    return out;
  }

  const completedAt = (o) => o.events.completed || o.events.delivered || null;
  const isCompleted = (o) => o.status === "completed";

  // Weekly payouts: every Monday pays the completed orders of the week before
  function buildSeedPayouts() {
    payouts.length = 0;
    const thisMonday = startOfWeek(Date.now());
    const groups = new Map();
    orders.filter((o) => isCompleted(o) && !o.refund).forEach((o) => {
      const done = completedAt(o);
      if (done >= thisMonday) return;                       // this week's orders stay pending
      const payoutMonday = startOfWeek(done) + 7 * DAY;     // the Monday after their week
      if (!groups.has(payoutMonday)) groups.set(payoutMonday, []);
      groups.get(payoutMonday).push(o);
    });
    [...groups.keys()].sort((a, b) => a - b).forEach((monday) => {
      const list = groups.get(monday).sort((a, b) => completedAt(a) - completedAt(b));
      const isLatest = monday === thisMonday;
      payouts.push({
        id: `PO-${meta.payoutNo++}`, createdAt: monday - DAY, date: monday, method: meta.payment.method,
        status: isLatest ? "processing" : "paid", orderIds: list.map((o) => o.id),
        paidAt: isLatest ? null : Math.min(monday + DAY + 10 * 3600000, Date.now()),
      });
    });
  }

  function seedAll() {
    orders.length = 0;
    meta.nextTemplate = 0;
    meta.payoutNo = 1001;
    meta.payment = { ...config.payment };
    config.orders.map(seedOrder).concat(historySeeds().map(seedOrder)).forEach((o) => orders.push(o));
    buildSeedPayouts();
    persist();
  }

  // ---------- restaurant profile, support tickets and chat ----------
  // The profile and tickets live in `meta` (saved with everything else). "Reset demo data"
  // does not touch them, so a restaurant's own edits and tickets are never wiped by it.
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function seedTickets() {
    const now = Date.now();
    return config.tickets.map((t) => ({
      id: t.id, title: t.title, category: t.category, issueType: t.issueType || null, orderId: t.orderId || null,
      priority: t.priority, status: t.status, description: t.description, attachments: t.attachments || [],
      createdAt: now - t.createdMinsAgo * MIN, updatedAt: now - t.updatedMinsAgo * MIN,
      messages: t.messages.map((m, i) => ({
        id: `${t.id}-m${i + 1}`, from: m.from, name: m.from === "support" ? "Dobara Support (demo)" : "You", text: m.text, at: now - m.minsAgo * MIN,
      })),
      autoAt: null, autoKind: null,
    }));
  }

  function ensureExtras() {
    let added = false;
    if (!meta.profile) { meta.profile = clone(config.profile); added = true; }
    if (!meta.tickets) { meta.tickets = seedTickets(); added = true; }
    if (!meta.ticketNo) { meta.ticketNo = 1043; added = true; }
    if (!meta.chat) { meta.chat = []; added = true; }
    if (added) persist();
  }

  const profile = () => meta.profile;
  const notifyEnabled = (key) => !meta.profile || !meta.profile.notifications || meta.profile.notifications[key] !== false;
  const contact = () => config.contact;

  // Saves part of the profile. A nested group (address, hours, pickup...) is merged one level deep.
  function saveProfile(patch) {
    Object.keys(patch).forEach((key) => {
      const cur = meta.profile[key];
      const val = patch[key];
      const plain = (x) => x && typeof x === "object" && !Array.isArray(x);
      meta.profile[key] = plain(val) && plain(cur) ? { ...cur, ...val } : val;
    });
    persist();
    changed();
    document.dispatchEvent(new CustomEvent("dobara:profile"));
  }

  const tickets = () => meta.tickets.slice().sort((a, b) => b.updatedAt - a.updatedAt);
  const ticket = (id) => meta.tickets.find((t) => t.id === id) || null;
  const openTicketsForOrder = (orderId) => meta.tickets.filter((t) => t.orderId === orderId && !["Resolved", "Closed"].includes(t.status));

  function addMessage(t, from, text, at = Date.now()) {
    t.messages.push({ id: `${t.id}-m${t.messages.length + 1}`, from, name: from === "support" ? "Dobara Support (demo)" : from === "system" ? "System" : "You", text, at });
    t.updatedAt = at;
  }

  // New tickets get a unique ID (DB-SUP-1043, 1044, ...). Nothing is sent anywhere.
  function createTicket(data) {
    const now = Date.now();
    const t = {
      id: `DB-SUP-${meta.ticketNo++}`, title: data.title.trim(), category: data.category, issueType: data.issueType || null,
      orderId: data.orderId || null, priority: data.priority === "Urgent" ? "Urgent" : "Normal", status: "Open",
      description: data.description.trim(), attachments: data.attachments || [], createdAt: now, updatedAt: now, messages: [],
      autoAt: now + 6000, autoKind: "review",
    };
    addMessage(t, "restaurant", t.description, now);
    meta.tickets.push(t);
    commit();
    return t;
  }

  function replyToTicket(id, text) {
    const t = ticket(id);
    if (!t || t.status === "Closed" || t.status === "Resolved" || !text.trim()) return null;
    addMessage(t, "restaurant", text.trim());
    if (t.status === "Waiting for Restaurant") t.status = "In Review";
    t.autoAt = Date.now() + 6000; t.autoKind = "ack";
    commit();
    return t;
  }

  function reopenTicket(id) {
    const t = ticket(id);
    if (!t || !["Resolved", "Closed"].includes(t.status)) return null;
    t.status = "Open";
    addMessage(t, "system", "You reopened this ticket.");
    t.autoAt = Date.now() + 6000; t.autoKind = "review";
    commit();
    return t;
  }

  // Demo-only automatic updates (clearly labelled as automated demo replies)
  function processTickets(now, notes) {
    let any = false;
    meta.tickets.forEach((t) => {
      if (!t.autoAt || now < t.autoAt) return;
      if (t.autoKind === "review") {
        if (t.status === "Open") t.status = "In Review";
        addMessage(t, "support", "Thanks. Your ticket is now in the review queue. This is an automated demo update, not a message from a real agent.", t.autoAt);
      } else {
        t.status = "In Review";
        addMessage(t, "support", "Thanks for your reply. It has been added to the ticket. This is an automated demo update.", t.autoAt);
      }
      t.autoAt = null; t.autoKind = null;
      if (notifyEnabled("tickets")) notes.push(`Ticket ${t.id} was updated (demo)`);
      any = true;
    });
    return any;
  }

  // The mock support chat is just a saved list of messages
  const chat = () => meta.chat;
  function addChat(from, text) { meta.chat.push({ from, text, at: Date.now() }); persist(); }
  function clearChat() { meta.chat = []; persist(); }

  function load() {
    if (loading) return loading;
    loading = (async () => {
      const response = await fetch("data/store.json");
      if (!response.ok) throw new Error("Could not load data/store.json");
      config = await response.json();
      let saved = null;
      try { saved = JSON.parse(readSetting(KEY)); } catch (e) { /* ignore */ }
      if (saved && saved.version === VERSION && Array.isArray(saved.orders)) {
        orders.push(...saved.orders);
        payouts.push(...saved.payouts);
        Object.assign(meta, saved.meta);
      } else {
        seedAll();
      }
      ensureExtras();
      process();
    })();
    return loading;
  }

  function reset() {
    seedAll();
    changed();
  }

  // ============================================================
  //  LOOKUPS
  // ============================================================

  const get = (id) => orders.find((o) => o.id === id) || null;
  const partners = () => config.partners;
  const partner = (id) => config.partners.find((p) => p.id === id) || null;
  const isDeliveryOrder = (o) => o.type === "delivery" && Boolean(o.delivery);

  // ============================================================
  //  ORDER WORKFLOW (the restaurant's steps)
  // ============================================================

  function accept(id) {
    const o = get(id);
    if (!o || o.status !== "new") return false;
    o.status = "accepted"; o.events.accepted = Date.now();
    commit(); return true;
  }

  function start(id) {
    const o = get(id);
    if (!o || o.status !== "accepted") return false;
    o.status = "preparing"; o.events.preparing = Date.now();
    commit(); return true;
  }

  // Ready: delivery orders now get a delivery record. Pickup orders never do.
  function ready(id) {
    const o = get(id);
    if (!o || o.status !== "preparing") return false;
    const now = Date.now();
    o.status = "ready"; o.events.ready = now;
    if (o.type === "delivery") {
      o.delivery = {
        stage: "awaiting", partnerId: null, partnerKm: 0, partnerEtaAt: null, deliveryEtaAt: null,
        partnerDueAt: now + 15000, issue: null, lastUpdatedAt: now,
      };
    }
    commit(); return true;
  }

  function decline(id, reason) {
    const o = get(id);
    if (!o || o.status !== "new") return false;
    o.status = "cancelled"; o.events.cancelled = Date.now();
    o.cancel = { by: "restaurant", reason };
    if (o.payment.paid) { o.payment.paid = false; o.payment.refunded = true; }
    commit(); return true;
  }

  // Customer pickup: the customer collected the food
  function collect(id) {
    const o = get(id);
    if (!o || o.type !== "pickup" || o.status !== "ready") return false;
    o.status = "completed"; o.events.completed = Date.now(); o.payment.paid = true;
    commit(); return true;
  }

  // Delivery: the restaurant handed the food to the partner (only when the partner has arrived)
  function handover(id) {
    const o = get(id);
    if (!o || !isDeliveryOrder(o) || o.delivery.stage !== "handover") return false;
    const now = Date.now();
    o.status = "pickedup"; o.events.pickedUp = now;
    o.delivery.stage = "pickedup";
    o.delivery.deliveryEtaAt = now + Math.round(12 + (o.distanceKm || 2) * 3) * MIN;
    o.delivery.lastUpdatedAt = now;
    commit(); return true;
  }

  // ============================================================
  //  DOBARA'S STEPS (delivery partner, tracking, issues)
  //  The restaurant never calls these. Time and the simulate /
  //  refresh buttons do.
  // ============================================================

  function pickPartner() {
    const busy = orders.filter((o) => o.delivery && !["delivered"].includes(o.delivery.stage)).map((o) => o.delivery.partnerId);
    const free = config.partners.filter((p) => !busy.includes(p.id));
    const pool = free.length ? free : config.partners;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Moves a delivery one stage forward at time `at`. Returns a short message, or null.
  function stepDelivery(o, at) {
    const d = o.delivery;
    let message = null;
    if (d.stage === "awaiting") {
      const p = pickPartner();
      d.partnerId = p.id; d.partnerKm = +(1.5 + Math.random() * 3).toFixed(1);
      d.partnerEtaAt = at + 9 * MIN; d.partnerDueAt = null;
      o.events.assigned = at; d.stage = "assigned";
      message = `Dobara assigned ${p.name} to #${o.id}`;
    } else if (d.stage === "assigned") {
      d.partnerEtaAt = at + 5 * MIN; d.partnerKm = Math.min(d.partnerKm, 1.2);
      o.events.arriving = at; d.stage = "arriving";
    } else if (d.stage === "arriving") {
      d.partnerEtaAt = at; d.partnerKm = 0; d.stage = "handover";
      message = `Delivery partner arrived for #${o.id}. Please hand over the food.`;
    } else if (d.stage === "pickedup") {
      o.events.outForDelivery = at; d.stage = "outfor";
    } else if (d.stage === "outfor") {
      o.events.delivered = at; o.events.completed = at;
      d.stage = "delivered"; o.status = "completed"; o.payment.paid = true;
      message = `Order #${o.id} was delivered. Earnings updated.`;
    }
    d.lastUpdatedAt = at;
    return message;
  }

  const activeIssue = (o) => Boolean(o.delivery && o.delivery.issue && o.delivery.issue.state !== "resolved");

  function progressIssue(o, at) {
    const d = o.delivery;
    const i = d.issue;
    if (i.state === "monitoring") {
      i.state = "handling";
      i.update = "The Dobara delivery team is now handling this. No action is needed from your restaurant.";
      i.expectedAt = at + 8 * MIN;
    } else if (i.state === "handling") {
      i.state = "resolved";
      i.update = "Resolved. The delivery is back on track.";
      i.expectedAt = null;
      if (d.stage === "arriving") d.partnerEtaAt = at + 4 * MIN;
      if (d.stage === "outfor") d.deliveryEtaAt = at + 6 * MIN;
      if (d.stage === "awaiting") stepDelivery(o, at);
    }
    i.updatedAt = at; d.lastUpdatedAt = at;
  }

  // Dobara's team opens an issue by itself when something runs very late
  function detectIssue(o, now) {
    const d = o.delivery;
    if (d.issue) return false;
    let type = null, description = "", update = "";
    const late = (ts) => (ts ? Math.max(0, Math.floor((now - ts) / MIN)) : 0);
    if (d.stage === "awaiting" && !d.partnerDueAt && late(o.events.ready) >= 15) {
      type = "No delivery partner assigned";
      description = "No partner has accepted this order yet.";
      update = "Dobara is searching for the nearest available partner.";
    } else if (d.stage === "arriving" && late(d.partnerEtaAt) >= 5) {
      type = "Partner taking longer than expected";
      description = "The delivery partner has not reached your restaurant yet.";
      update = "Dobara is in touch with the partner and monitoring the delay.";
    } else if (d.stage === "outfor" && late(d.deliveryEtaAt) >= 5) {
      type = "Customer delivery delayed";
      description = "The delivery to the customer is taking longer than expected.";
      update = "Dobara has informed the customer and is monitoring the delivery.";
    }
    if (!type) return false;
    d.issue = { type, state: "monitoring", description, update, reportedAt: now, updatedAt: now, expectedAt: now + 10 * MIN };
    d.lastUpdatedAt = now;
    return true;
  }

  // Time moves deliveries along (partner arrives, order goes out, order arrives)
  function process() {
    if (!config) return false;
    const now = Date.now();
    let any = false;
    const notes = [];
    orders.forEach((o) => {
      if (!isDeliveryOrder(o) || o.status === "completed" || o.status === "cancelled") return;
      const d = o.delivery;
      for (let guard = 0; guard < 8; guard++) {
        const i = d.issue;
        if (i && i.state !== "resolved") {
          if (i.state === "monitoring" && now >= i.reportedAt + 2 * MIN) { progressIssue(o, now); any = true; continue; }
          if (i.state === "handling" && i.expectedAt && now >= i.expectedAt) { progressIssue(o, now); any = true; continue; }
          break;
        }
        let at = null;
        if (d.stage === "awaiting" && d.partnerDueAt && now >= d.partnerDueAt) at = d.partnerDueAt;
        else if (d.stage === "assigned" && d.partnerEtaAt - now <= 5 * MIN) at = d.partnerEtaAt - 5 * MIN;
        else if (d.stage === "arriving" && now >= d.partnerEtaAt) at = d.partnerEtaAt;
        else if (d.stage === "pickedup" && now - o.events.pickedUp >= 2 * MIN) at = o.events.pickedUp + 2 * MIN;
        else if (d.stage === "outfor" && now >= d.deliveryEtaAt) at = d.deliveryEtaAt;
        if (at === null) break;
        const note = stepDelivery(o, Math.min(Math.max(at, o.events.ready || 0), now));
        if (note && notifyEnabled(d.stage === "delivered" ? "orderUpdates" : "deliveryArrival")) notes.push(note);
        any = true;
      }
      if (detectIssue(o, now)) any = true;
    });
    if (processTickets(now, notes)) any = true;
    if (any) commit();
    if (notes.length) showToast(notes.length === 1 ? notes[0] : `${notes.length} updates from Dobara`);
    return any;
  }

  // The "simulate" buttons: move one delivery to its next Dobara step
  function dobaraUpdate(id) {
    const o = get(id);
    if (!o || !isDeliveryOrder(o) || ["delivered", "handover"].includes(o.delivery.stage)) return null;
    const now = Date.now();
    const hadIssue = activeIssue(o);
    if (hadIssue) progressIssue(o, now); else stepDelivery(o, now);
    commit();
    return { hadIssue, stage: o.delivery.stage };
  }

  // The refresh button: pretend Dobara sent a batch of updates
  function dobaraRefresh() {
    const now = Date.now();
    let count = 0;
    orders.forEach((o) => {
      if (!isDeliveryOrder(o) || ["delivered", "handover"].includes(o.delivery.stage) || o.status === "completed") return;
      if (Math.random() < 0.5) {
        if (activeIssue(o)) progressIssue(o, now); else stepDelivery(o, now);
        count++;
      }
    });
    if (count) commit(); else changed();
    return count;
  }

  // A pretend new customer order (Refresh on the Orders page)
  function addIncoming() {
    const t = config.incoming[meta.nextTemplate % config.incoming.length];
    meta.nextTemplate += 1;
    const number = orders.reduce((max, o) => Math.max(max, Number(o.id.replace(/\D/g, "")) || 0), 1000) + 1;
    const o = {
      id: `DB-${number}`, customer: t.customer, phone: t.phone, type: t.type, status: "new", prepMinutes: t.prepMinutes,
      address: t.address || null, distanceKm: t.distanceKm || null,
      items: JSON.parse(JSON.stringify(t.items)), instructions: t.instructions || "", payment: { ...t.payment },
      events: { placed: Date.now() }, cancel: null, adjustment: null, refund: null, delivery: null,
    };
    orders.push(o);
    commit();
    return o;
  }

  // ============================================================
  //  MONEY (always calculated from the order, never stored twice)
  //  Mock values only. Not Dobara's real commercial terms.
  //  Gross Food Sales - Discounts - Platform Fee - Other Adjustments = Net
  // ============================================================

  function finance(o) {
    const gross = o.items.reduce((sum, i) => sum + i.original * i.qty, 0);
    const customerPaid = o.items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const discount = gross - customerPaid;
    if (o.refund) return { gross, discount, customerPaid, fee: 0, adjustments: customerPaid, net: 0, refunded: true };
    const fee = Math.round(customerPaid * config.finance.platformFeeRate);
    const adjustments = o.adjustment ? o.adjustment.amount : 0;
    return { gross, discount, customerPaid, fee, adjustments, net: customerPaid - fee - adjustments, refunded: false };
  }

  const feeRate = () => config.finance.platformFeeRate;
  const activePayout = (orderId) => payouts.find((p) => p.status !== "failed" && p.orderIds.includes(orderId)) || null;
  const isEligible = (o) => isCompleted(o) && !o.refund && !activePayout(o.id);

  // The label a transaction shows: Refunded / Paid / Processing / Pending Payout
  function txnStatus(o) {
    if (o.refund) return { key: "refunded", label: "Refunded" };
    const p = activePayout(o.id);
    if (p && p.status === "paid") return { key: "paid", label: "Paid" };
    if (p) return { key: "processing", label: "Processing" };
    return { key: "pending", label: "Pending Payout" };
  }

  function nextPayoutDate() {
    const d = new Date(startOfDay(Date.now()));
    d.setDate(d.getDate() + (((config.finance.payoutWeekday - d.getDay() + 7) % 7) || 7));
    return d.getTime();
  }

  const payoutOrders = (p) => p.orderIds.map(get).filter(Boolean);
  const payoutAmount = (p) => payoutOrders(p).reduce((sum, o) => sum + finance(o).net, 0);

  // Pays every completed order that is not already in a payout (an order can never be paid twice)
  function requestPayout() {
    const eligible = orders.filter(isEligible).sort((a, b) => completedAt(a) - completedAt(b));
    if (!eligible.length) return null;
    const payout = {
      id: `PO-${meta.payoutNo++}`, createdAt: Date.now(), date: nextPayoutDate(), method: meta.payment.method,
      status: "scheduled", orderIds: eligible.map((o) => o.id), paidAt: null,
    };
    payouts.push(payout);
    commit();
    return payout;
  }

  // Simulated payout updates: scheduled -> processing -> paid or failed
  function setPayoutStatus(id, status) {
    const p = payouts.find((x) => x.id === id);
    if (!p) return false;
    const allowed = { scheduled: ["processing"], processing: ["paid", "failed"] };
    if (!(allowed[p.status] || []).includes(status)) return false;
    p.status = status;
    if (status === "paid") p.paidAt = Date.now();
    if (status === "failed") p.failedAt = Date.now();   // its orders become pending again (no active payout)
    commit();
    return true;
  }

  // Demo: refund a completed order that is not in a payout yet
  function refund(id) {
    const o = get(id);
    if (!o || !isCompleted(o) || o.refund || activePayout(id)) return false;
    o.refund = { at: Date.now(), reason: "Refunded by Dobara (demo)." };
    o.payment.paid = false; o.payment.refunded = true;
    commit(); return true;
  }

  const payment = () => meta.payment;
  function savePayment(details) {
    meta.payment = { ...meta.payment, ...details };
    commit();
  }

  // ---------- food facts for the Impact page (mock sample values) ----------
  // Weights and categories are looked up by item name. Order records are not changed.
  function foodInfo(name) {
    const info = config.foodInfo && config.foodInfo[name];
    return info ? { category: info.category, grams: info.grams } : { category: "Other", grams: null };
  }
  const defaultMealGrams = () => (config.impact && config.impact.mealGrams) || 400;
  const mealGrams = () => meta.mealGrams || defaultMealGrams();
  function setMealGrams(grams) {
    meta.mealGrams = grams === defaultMealGrams() ? null : grams;
    commit();
  }

  return {
    profile, saveProfile, notifyEnabled, contact, tickets, ticket, openTicketsForOrder, createTicket, replyToTicket, reopenTicket,
    chat, addChat, clearChat,
    foodInfo, mealGrams, defaultMealGrams, setMealGrams,
    orders, payouts, load, reset, process, get, partners, partner, isDeliveryOrder, activeIssue,
    accept, start, ready, decline, collect, handover, dobaraUpdate, dobaraRefresh, addIncoming,
    finance, feeRate, completedAt, isCompleted, activePayout, isEligible, txnStatus,
    nextPayoutDate, payoutOrders, payoutAmount, requestPayout, setPayoutStatus, refund, payment, savePayment,
    startOfDay, startOfWeek, startOfMonth,
  };
})();

// Sections that need data wait for the store to load
EXTRA_LOADERS.push(() => Store.load());
// Time keeps moving deliveries along, even while another tab is open
setInterval(() => Store.process(), 10000);
