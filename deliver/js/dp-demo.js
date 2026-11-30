// ============================================================
//  DOBARA DELIVERY PARTNER - SHOWCASE DEMO (Farhan Qureshi only)
//  For presentations. ONLY the demo partner acc-105 gets:
//   - a believable history of completed orders (My Orders, Earnings, payouts)
//   - incoming delivery requests after going online (accept / decline / expire)
//  Every other account stays empty. All data is fictional.
//  Orders and earnings still live in the one shared model
//  (account.ops.orderList / payouts), so every page stays consistent.
// ============================================================
DP.Demo = (function () {
  const DEMO_ID = "acc-105";
  const M = 60000, H = 3600000, D = 86400000;
  const OFFER_SECONDS = 30, FIRST_DELAY = 5000, AFTER_DECLINE = 9000, AFTER_ACCEPT = 15000, MAX_ACTIVE = 2, MAX_ACCEPTS = 2;

  // Fictional restaurants and areas (Bengaluru style, sample addresses only)
  const SHOPS = [
    ["The Green Bowl", "Koramangala", "Sample Plaza, 5th Block"], ["Daily Crust Bakery", "Indiranagar", "Sample Street, 100 Feet Road"],
    ["Fresh Theory", "Jayanagar", "Sample Court, 4th Block"], ["Spice Route Kitchen", "HSR Layout", "Sample Arcade, Sector 2"],
    ["Millet & Co", "BTM Layout", "Sample Square, 2nd Stage"], ["Sunrise Sweets", "Whitefield", "Sample Road, Main Street"],
    ["Leaf & Ladle", "Malleshwaram", "Sample Lane, 8th Cross"], ["Bake Habit", "Bellandur", "Sample Park, Outer Ring Road"],
  ];
  const DROPS = [
    ["HSR Layout", "Sample Apartments, 27th Main"], ["Domlur", "Sample Residency, 2nd Stage"], ["BTM Layout", "Sample Nest, 16th Main"],
    ["Marathahalli", "Sample Heights, Outer Ring Road"], ["Indiranagar", "Sample Villa, 12th Main"], ["Bellandur", "Sample Towers, Green Glen"],
    ["JP Nagar", "Sample Gardens, 5th Phase"], ["Ejipura", "Sample Homes, 6th Block"],
  ];
  const isDemo = (a) => !!a && a.id === DEMO_ID;
  const pay = (km) => 24 + Math.round(km * 6);              // demo amounts only, not a Dobara formula

  function build(i, orderId, status, assignedAt, km, mins, items) {
    const s = SHOPS[i % SHOPS.length], d = DROPS[(i * 3 + 1) % DROPS.length], amt = pay(km), done = status === "completed";
    const t = (m) => assignedAt + m * M;
    const stages = ["assigned", "accepted", "pickup", "picked_up", "delivery", "completed"];
    const at = [0, 2, 8, 13, 14, 14 + mins];
    const n = done ? 6 : 2;
    return { id: "ord-" + orderId.slice(3), orderId, txId: "TX-" + orderId.slice(3), status, restaurantName: s[0],
      pickupAddress: `${s[2]}, ${s[1]}, Bengaluru`, pickupArea: `${s[1]}, Bengaluru`,
      customerDeliveryAddress: `${d[1]}, ${d[0]}, Bengaluru`, deliveryArea: `${d[0]}, Bengaluru`,
      assignedAt, acceptedAt: t(2), pickedUpAt: done ? t(13) : null, completedAt: done ? t(14 + mins) : null,
      estimatedDistance: km, actualDistance: done ? km : null, estimatedDuration: mins, actualDuration: done ? mins : null,
      estimatedPayout: amt, earnedAmount: done ? amt : null, itemsCount: items, mock: false,
      pickupInstructions: i % 3 === 0 ? "Ask for the Dobara order at the counter." : "",
      statusTimeline: stages.slice(0, n).map((k, j) => ({ stage: k, at: t(at[j]) })) };
  }

  // [hours ago, km, minutes, items]; today first, then older
  const HISTORY = [[1.6, 3.4, 22, 2], [4.2, 5.1, 28, 3], [22, 2.8, 18, 1], [26, 4.6, 26, 2], [29, 6.2, 31, 4], [33, 3.1, 20, 2],
    [47, 5.4, 29, 2], [51, 2.6, 17, 1], [55, 4.0, 24, 3], [74, 3.7, 23, 2], [79, 5.9, 30, 2], [124, 4.4, 25, 3], [129, 2.9, 19, 1],
    [220, 5.2, 28, 2], [226, 3.3, 21, 2], [243, 6.0, 32, 3], [340, 4.1, 24, 2], [347, 3.5, 22, 1], [356, 5.6, 29, 3]];

  function seed(o) {
    const now = Date.now();
    o.orderList = HISTORY.map(([h, km, mins, items], i) => build(i + 2, "DB-" + (20470 - i), "completed", now - h * H, km, mins, items));
    // payouts: older earnings are paid, the middle group is processing, the newest has no payout yet
    const done = o.orderList, ageD = (x) => (now - x.completedAt) / D;
    const group = (lo, hi) => done.filter((x) => ageD(x) >= lo && ageD(x) < hi);
    const mk = (id, ids, status) => {
      const last = Math.max(...ids.map((tid) => done.find((x) => x.txId === tid).completedAt)), created = last + 6 * H;
      return { id: id.toLowerCase(), payoutId: id, status, createdAt: created, paidAt: status === "paid" ? created + 20 * H : null,
        paymentMethod: "Bank transfer", reference: status === "paid" ? "REF-" + id.slice(4) + "-" + (created % 100000) : null,
        associatedTransactionIds: ids, mock: false };
    };
    const ids = (arr) => arr.map((x) => x.txId);
    o.payouts = [mk("PAY-1042", ids(group(10, 99)), "paid"), mk("PAY-1043", ids(group(4, 10)), "paid"), mk("PAY-1044", ids(group(1.5, 4)), "processing")].filter((p) => p.associatedTransactionIds.length);
    o.offer = null; o.nextOfferAt = null; o.offerSeq = 0; o.acceptCount = 0; o.demoSeeded = true;
  }
  function ensure(a, o) { if (isDemo(a) && !o.demoSeeded) seed(o); }
  function reseed() { const a = DP.Store.acct(); if (!isDemo(a)) return false; const o = DP.Ops.st(a); seed(o); o.online = false; o.since = null; DP.Store.flush(); return true; }

  // ----- incoming requests -----
  const activeCount = (o) => o.orderList.filter((x) => x.status !== "completed").length;
  function newOffer(o) {
    const i = o.offerSeq++, km = [3.2, 4.5, 2.7, 5.3, 3.9, 6.1][i % 6], mins = Math.round(12 + km * 3.4);
    const x = build(i + 11, "DB-" + (20490 + i), "assigned", Date.now(), km, mins, 1 + (i % 3));
    o.offer = { orderId: x.orderId, restaurantName: x.restaurantName, pickupArea: x.pickupArea, deliveryArea: x.deliveryArea, distance: km, minutes: mins,
      payout: x.estimatedPayout, expiresAt: Date.now() + OFFER_SECONDS * 1000, order: x };
    o.notes.unshift({ id: "offer-" + x.orderId, title: "New delivery request", text: `${x.restaurantName} to ${x.deliveryArea}. Respond within ${OFFER_SECONDS} seconds.`, at: Date.now(), read: false });
  }
  function onOnline(o, v) { // called by DP.Ops.setOnline
    if (!o.demoSeeded) return;
    if (v) o.nextOfferAt = (o.acceptCount || 0) >= MAX_ACCEPTS ? null : Date.now() + FIRST_DELAY; else { o.offer = null; o.nextOfferAt = null; }
  }
  function accept() {
    const a = DP.Store.acct(), o = DP.Ops.st(a); if (!isDemo(a) || !o.offer) return;
    const x = o.offer.order, t = Date.now();
    x.status = "accepted"; x.assignedAt = t; x.acceptedAt = t; x.statusTimeline = [{ stage: "assigned", at: t }, { stage: "accepted", at: t }];
    o.orderList.push(x); o.offer = null; o.acceptCount = (o.acceptCount || 0) + 1;
    o.nextOfferAt = o.acceptCount >= MAX_ACCEPTS ? null : t + AFTER_ACCEPT;   // after two accepted orders, no more requests
    o.notes.unshift({ id: "acc-" + x.orderId, title: "Order accepted", text: `${x.orderId} from ${x.restaurantName} is in your active orders.`, at: t, read: false });
    DP.Store.flush(); toast("Order accepted. Opening navigation."); go("#/app/navigate/" + x.orderId);   // the screen expands into the delivery flow
  }
  function decline(expired) {
    const a = DP.Store.acct(), o = DP.Ops.st(a); if (!isDemo(a) || !o.offer) return;
    o.offer = null; o.nextOfferAt = Date.now() + AFTER_DECLINE; DP.Store.flush();
    toast(expired ? "Request expired." : "Request declined."); rerenderKeepScroll();
  }

  function offerCard(o) {
    const f = o.offer; if (!f) return "";
    const left = Math.max(0, Math.ceil((f.expiresAt - Date.now()) / 1000));
    return `<section class="o-card offer" id="offer" aria-labelledby="of-t" aria-live="polite">
      <div class="of-top"><h2 id="of-t">New delivery request</h2><span class="chip chip-gold of-timer" data-offer-timer>0:${String(left).padStart(2, "0")}</span></div>
      <p class="of-rest">${esc(f.restaurantName)}</p>
      <p class="act-route">${esc(f.pickupArea)} ${ico("i-arrow")} ${esc(f.deliveryArea)}</p>
      <dl class="of-meta"><div><dt>Distance</dt><dd>${f.distance} km</dd></div><div><dt>Est. time</dt><dd>${f.minutes} min</dd></div><div><dt>Payout</dt><dd>${DP.Ops.rupees(f.payout)}</dd></div></dl>
      <div class="of-bar"><span data-offer-bar style="width:${Math.round((left / OFFER_SECONDS) * 100)}%"></span></div>
      <div class="of-btns"><button class="btn btn-soft" type="button" data-act="d-decline">Decline</button><button class="btn btn-primary" type="button" data-act="d-accept">Accept</button></div></section>`;
  }

  function tick() {
    const a = DP.Store.acct(); if (!isDemo(a) || !a.ops || !a.ops.demoSeeded || a.app.status !== "approved") return;
    const o = a.ops, now = Date.now(), onHome = /^#\/app\/home/.test(location.hash);
    if (o.offer) {
      const left = Math.ceil((o.offer.expiresAt - now) / 1000);
      if (left <= 0) { if (onHome) decline(true); else { o.offer = null; o.nextOfferAt = now + AFTER_DECLINE; DP.Store.flush(); } return; }
      const t = document.querySelector("[data-offer-timer]"), b = document.querySelector("[data-offer-bar]");
      if (t) t.textContent = "0:" + String(left).padStart(2, "0"); if (b) b.style.width = Math.round((left / OFFER_SECONDS) * 100) + "%";
    } else if (o.online && o.nextOfferAt && (o.acceptCount || 0) < MAX_ACCEPTS && now >= o.nextOfferAt) {
      if (activeCount(o) >= MAX_ACTIVE) { o.nextOfferAt = now + AFTER_ACCEPT; return; }
      newOffer(o); o.nextOfferAt = null; DP.Store.flush(); toast("New delivery request!");
      if (onHome) rerenderKeepScroll();
    }
  }
  setInterval(tick, 1000);
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act]"); if (!t) return;
    if (t.dataset.act === "d-accept") accept();
    else if (t.dataset.act === "d-decline") decline(false);
    else if (DP.isDev && t.dataset.act === "dev-demo-reseed") { toast(reseed() ? "Farhan showcase data reset." : "Sign in as Farhan Qureshi first."); DP.dev.render(); render(); }
  });
  return { ensure, reseed, onOnline, offerCard, isDemo };
})();
