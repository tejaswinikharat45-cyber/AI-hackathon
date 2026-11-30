// ============================================================
//  DOBARA DELIVERY PARTNER ONBOARDING - dp-store.js
//  State, mock persistence (localStorage), validators, mock data.
//  NEVER persisted: passwords, full account numbers, file contents.
//  Documents keep metadata only (name, type, size, status).
// ============================================================
DP.V = (function () {
  const C = DP.CONFIG;
  const bad = (m) => m;
  const phoneFor = (cc, v) => {
    const d = String(v || "").replace(/[\s-]/g, "");
    if (!d) return "Enter your mobile number.";
    if (!/^\d+$/.test(d)) return "Use digits only.";
    const rule = C.countryCodes.find((c) => c.code === cc) || C.countryCodes[0];
    if (cc === "+91") return /^[6-9]\d{9}$/.test(d) ? "" : "Enter a valid 10-digit Indian mobile number.";
    return d.length >= rule.min && d.length <= rule.max ? "" : `Enter a valid ${rule.min}-digit mobile number.`;
  };
  const ageOn = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    const t = new Date();
    let a = t.getFullYear() - y;
    if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a--;
    return a;
  };
  return {
    required: (label) => (v) => (String(v ?? "").trim() ? "" : `Enter ${label}.`),
    name: (v) => {
      v = String(v || "").trim();
      if (!v) return "Enter your full name.";
      if (v.length < 2 || !/^[A-Za-z][A-Za-z .'-]*$/.test(v)) return "Use letters only, for example Asha Kumar.";
      return "";
    },
    email: (v) => (!String(v || "").trim() ? "Enter your email address." : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "" : "Enter a valid email, like name@example.com."),
    phoneFor,
    pin: (v) => (!String(v || "").trim() ? "Enter your PIN code." : /^[1-9]\d{5}$/.test(v.trim()) ? "" : "PIN code must be 6 digits."),
    dob: (v) => {
      if (!v) return "Enter your date of birth.";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "Enter the date as day, month and year.";
      const [yy, mm, dd] = v.split("-").map(Number);
      const dt = new Date(yy, mm - 1, dd);
      if (dt.getFullYear() !== yy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return "That date is not valid.";
      if (dt > new Date()) return "Date of birth cannot be in the future.";
      const age = ageOn(v);
      if (age > 100) return "Check the year of your date of birth.";
      if (age < C.minAge) return `Applicants must be at least ${C.minAge} years old (prototype setting).`;
      return "";
    },
    password: (v) => {
      if (!v) return "Create a password.";
      if (v.length < 8) return "Use at least 8 characters.";
      if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "Include at least one letter and one number.";
      return "";
    },
    reg: (v) => (!v ? "" : /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}$/.test(String(v).replace(/[\s-]/g, "").toUpperCase()) ? "" : "Check the format, for example KA01AB1234."),
    regloose: (v) => (!v ? "" : /^[A-Za-z0-9 -]{4,15}$/.test(v) ? "" : "Use 4 to 15 letters or numbers."),
    account: (v) => (!v ? "Enter your account number." : !/^\d{9,18}$/.test(v) ? "Account number must be 9 to 18 digits." : ""),
    ifsc: (v) => (!v ? "Enter the IFSC code." : /^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(v).toUpperCase()) ? "" : "IFSC has 11 characters, like ABCD0123456."),
    upi: (v) => (!v ? "" : /^[a-z0-9._-]{2,64}@[a-z]{2,32}$/i.test(v.trim()) ? "" : "Check the UPI ID, for example name@bank."),
    licence: (v) => (!v ? "Enter your driving licence number." : /^[A-Za-z0-9 -]{8,20}$/.test(v) ? "" : "Use 8 to 20 letters or numbers."),
    licenceExpiry: (v) => (!v ? "Enter the licence expiry date." : isNaN(new Date(v)) ? "That date is not valid." : new Date(v + "T23:59:59") < new Date() ? "This licence has expired." : ""),
    todayISO: () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; },
  };
})();

DP.Store = (function () {
  const C = DP.CONFIG;
  const DAY = 86400000;
  let S = null;
  let timer = null;

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const now = () => Date.now();

  function blankApp() {
    return {
      status: "draft", step: 1, maxStep: 1,
      personal: {}, vehicle: { type: "" }, docs: {},
      payment: { holder: "", bank: "", last4: "", ifsc: "", upi: "", set: false },
      photoName: "", declared: false,
      appId: null, submittedAt: null, decidedAt: null, rejectReason: "", reapplyAllowed: C.allowReapplyDefault,
      corrections: [], history: [],
    };
  }

  // ---------- fictional mock applicants (one per status) ----------
  function seed() {
    const t = now();
    const doc = (name, type, status, extra) => ({ name, type, size: 240000, status, at: t - 3 * DAY, ...(extra || {}) });
    const personal = (name, mobile, email, city, state, pin) => ({
      fullName: name, dob: "1996-04-12", gender: "", mobile, email,
      address: "Flat 12, Demo Residency, Sample Road", locality: "Demo Nagar", city, state, pin,
      ecName: "Demo Contact", ecPhone: "9000000099",
    });
    const pay = (holder) => ({ holder, bank: "Demo Bank", last4: "4821", ifsc: "DEMO0001234", upi: "", set: true });
    const moto = { type: "motorcycle", reg: "KA01AB1234", make: "Demo Motors", model: "Sample 125", colour: "Black", licenceNumber: "DL01 20200001234", licenceExpiry: "2032-05-20" };
    const fullDocs = (st) => ({
      identity: doc("identity-card.jpg", "image/jpeg", st), licence: doc("licence-front.jpg", "image/jpeg", st),
      rc: doc("registration.pdf", "application/pdf", st),
    });
    const mk = (id, over) => Object.assign(blankApp(), { step: 5, maxStep: 5, declared: true, appId: id, submittedAt: t - 3 * DAY, ...over });
    const accts = [
      { id: "acc-101", name: "Kabir Nair", cc: "+91", mobile: "9876500001", email: "kabir.demo@example.com", createdAt: t - DAY,
        app: Object.assign(blankApp(), { step: 3, maxStep: 3, personal: personal("Kabir Nair", "9876500001", "kabir.demo@example.com", "Bengaluru", "Karnataka", "560001"),
          vehicle: { type: "bicycle", bicycleType: "Geared", make: "", model: "", colour: "Green" }, docs: { identity: doc("aadhaar-demo.jpg", "image/jpeg", "uploaded") } }) },
      { id: "acc-102", name: "Isha Rao", cc: "+91", mobile: "9876500002", email: "isha.demo@example.com", createdAt: t - 2 * DAY,
        app: mk("DP-20261125-0102", { status: "pending", personal: personal("Isha Rao", "9876500002", "isha.demo@example.com", "Pune", "Maharashtra", "411001"),
          vehicle: clone(moto), docs: fullDocs("pending"), payment: pay("Isha Rao"), submittedAt: t - 2 * DAY }) },
      { id: "acc-103", name: "Rohan Desai", cc: "+91", mobile: "9876500003", email: "rohan.demo@example.com", createdAt: t - 5 * DAY,
        app: mk("DP-20261123-0103", { status: "under_review", personal: personal("Rohan Desai", "9876500003", "rohan.demo@example.com", "Mumbai", "Maharashtra", "400001"),
          vehicle: clone(moto), docs: Object.assign(fullDocs("verified"), { rc: doc("registration.pdf", "application/pdf", "pending") }), payment: pay("Rohan Desai"), submittedAt: t - 4 * DAY }) },
      { id: "acc-104", name: "Meera Iyer", cc: "+91", mobile: "9876500004", email: "meera.demo@example.com", createdAt: t - 6 * DAY,
        app: mk("DP-20261122-0104", { status: "info_required", personal: personal("Meera Iyer", "9876500004", "meera.demo@example.com", "Chennai", "Tamil Nadu", "600001"),
          vehicle: clone(moto), docs: Object.assign(fullDocs("verified"), { rc: doc("registration.pdf", "application/pdf", "needs_correction", { reason: "The registration number is cut off at the edge of the photo." }), identity: doc("identity-card.jpg", "image/jpeg", "pending") }),
          payment: pay("Meera Iyer"), submittedAt: t - 5 * DAY,
          corrections: [
            { id: "c1", kind: "doc", docId: "rc", reason: "The registration number is cut off at the edge of the photo.", instruction: "Upload a clear photo that shows the whole document, including the registration number.", done: false },
            { id: "c2", kind: "info", step: 1, reason: "The PIN code does not seem to match the locality.", instruction: "Check your PIN code and update your address details.", done: false },
          ] }) },
      { id: "acc-105", name: "Farhan Qureshi", cc: "+91", mobile: "9876500005", email: "farhan.demo@example.com", createdAt: t - 9 * DAY,
        app: mk("DP-20261119-0105", { status: "approved", personal: personal("Farhan Qureshi", "9876500005", "farhan.demo@example.com", "Hyderabad", "Telangana", "500001"),
          vehicle: clone(moto), docs: fullDocs("verified"), payment: pay("Farhan Qureshi"), submittedAt: t - 8 * DAY, decidedAt: t - 2 * DAY }) },
      { id: "acc-106", name: "Dev Malhotra", cc: "+91", mobile: "9876500006", email: "dev.demo@example.com", createdAt: t - 8 * DAY,
        app: mk("DP-20261120-0106", { status: "rejected", personal: personal("Dev Malhotra", "9876500006", "dev.demo@example.com", "Delhi", "Delhi", "110001"),
          vehicle: clone(moto), docs: fullDocs("rejected"), payment: pay("Dev Malhotra"), submittedAt: t - 7 * DAY, decidedAt: t - DAY,
          rejectReason: "We could not match the name on your identity proof with the name on your application. (Demo reason)", reapplyAllowed: false }) },
    ];
    return { v: 1, seq: 107, sessionId: null, accounts: accts, verify: null, pendingReg: null };
  }

  // ---------- load / save ----------
  function load() {
    try { S = JSON.parse(localStorage.getItem(C.storageKey)); } catch (e) { S = null; }
    if (!S || S.v !== 1 || !Array.isArray(S.accounts)) { S = seed(); persist(); }
    // an upload that was interrupted by a refresh did not finish
    S.accounts.forEach((a) => Object.keys(a.app.docs).forEach((k) => { if (a.app.docs[k].status === "uploading") delete a.app.docs[k]; }));
  }
  function persist() { try { localStorage.setItem(C.storageKey, JSON.stringify(S)); } catch (e) { /* storage blocked */ } if (DP.Cloud) DP.Cloud.touch(); }
  function save() {
    clearTimeout(timer);
    timer = setTimeout(() => { persist(); document.dispatchEvent(new CustomEvent("dp:saved")); }, 250);
  }
  function flush() { clearTimeout(timer); persist(); }
  function resetAll() { DP.mem.files = {}; DP.mem.docErr = {}; S = seed(); persist(); }

  // ---------- accounts ----------
  const state = () => S;
  const acct = () => S.accounts.find((a) => a.id === S.sessionId) || null;
  const app = () => (acct() ? acct().app : null);
  const byMobile = (cc, m) => S.accounts.find((a) => a.mobile === String(m).replace(/[\s-]/g, "") && a.cc === cc) || null;
  const byEmail = (e) => S.accounts.find((a) => a.email.toLowerCase() === String(e).trim().toLowerCase()) || null;
  function signIn(id) { S.sessionId = id; persist(); }
  function signOut() { S.sessionId = null; S.verify = null; persist(); }
  function createAccount(r) {
    const a = { id: "acc-" + (200 + S.accounts.length) + "-" + now().toString(36), name: r.name.trim(), cc: r.cc, mobile: r.mobile.replace(/[\s-]/g, ""),
      email: r.email.trim(), createdAt: now(), app: blankApp() };
    a.app.personal = { mobile: a.mobile, fullName: a.name, email: a.email };
    S.accounts.push(a);
    S.sessionId = a.id; S.verify = null; S.pendingReg = null;
    persist();
    return a;
  }

  // ---------- documents ----------
  const docApplies = (cfg, v) => cfg.appliesTo === "all" || cfg.appliesTo.includes(v);
  const docRequired = (cfg, v) => cfg.requiredFor.includes(v);
  const docsFor = (v) => C.docs.filter((d) => v && docApplies(d, v));
  const hasFile = (rec) => Boolean(rec && rec.name && rec.status !== "uploading");

  // ---------- validation (one schema per step) ----------
  function schema(step, a) {
    const p = a.app.personal, V = DP.V, vt = a.app.vehicle.type;
    const out = [];
    const add = (path, label, fn) => out.push({ path, label, fn });
    if (step === 1) {
      add("personal.fullName", "Full legal name", V.name);
      add("personal.dob", "Date of birth", V.dob);
      add("personal.email", "Email", V.email);
      add("personal.address", "Residential address", (v) => (!String(v || "").trim() ? "Enter your residential address." : String(v).trim().length < 5 ? "Enter your full address." : ""));
      add("personal.locality", "Area", V.required("your area or locality"));
      add("personal.city", "City", V.required("your city"));
      add("personal.state", "State", (v) => (v ? "" : "Choose your state."));
      add("personal.pin", "PIN code", V.pin);
      add("personal.ecName", "Emergency contact name", V.name);
      add("personal.ecPhone", "Emergency contact phone", (v) => {
        const e = V.phoneFor("+91", v);
        if (e) return e;
        return String(v).replace(/[\s-]/g, "") === a.mobile ? "Use a different number from your own." : "";
      });
    }
    if (step === 2) {
      add("vehicle.type", "Vehicle", (v) => (v ? "" : "Choose how you will deliver."));
      (C.vehicleFields[vt] || []).forEach((f) => {
        const fn = (v) => {
          const s = String(v ?? "").trim();
          if (!s) return f.req ? `Enter ${f.label.toLowerCase()}.` : "";
          if (f.kind === "reg") return V.reg(s);
          if (f.kind === "regloose") return V.regloose(s);
          if (f.kind === "number") return /^\d{1,3}$/.test(s) ? "" : "Enter a number, for example 40.";
          return "";
        };
        add("vehicle." + f.key, f.label, fn);
      });
      if (C.licenceDetailsFor.includes(vt)) {
        add("vehicle.licenceNumber", "Driving licence number", V.licence);
        add("vehicle.licenceExpiry", "Licence expiry date", V.licenceExpiry);
      }
    }
    if (step === 3) {
      docsFor(vt).forEach((d) => {
        if (docRequired(d, vt)) add("doc." + d.id, d.name, () => (hasFile(a.app.docs[d.id]) ? "" : `Upload your ${d.name.toLowerCase()}.`));
      });
    }
    if (step === 4) {
      add("payment.holder", "Account holder name", (v) => (!String(v || "").trim() ? "Enter the account holder name." : V.name(v).replace("your full name", "the account holder name")));
      add("payment.bank", "Bank name", V.required("your bank name"));
      add("mem.acct", "Account number", (v) => (a.app.payment.set && !DP.mem.changeAcct ? "" : V.account(String(v || "").replace(/\s/g, ""))));
      add("mem.acct2", "Confirm account number", (v) => {
        if (a.app.payment.set && !DP.mem.changeAcct) return "";
        if (!v) return "Enter the account number again.";
        return String(v).replace(/\s/g, "") === String(DP.mem.acct || "").replace(/\s/g, "") ? "" : "The account numbers do not match.";
      });
      add("payment.ifsc", "IFSC code", V.ifsc);
      add("payment.upi", "UPI ID", V.upi);
    }
    if (step === 5) add("app.declared", "Declaration", () => (a.app.declared ? "" : "Tick the box to confirm."));
    return out;
  }
  function valueAt(path, a) {
    const [root, key] = path.split(".");
    if (root === "mem") return DP.mem[key];
    if (root === "doc") return a.app.docs[key];
    if (root === "app") return a.app[key];
    return a.app[root] ? a.app[root][key] : undefined;
  }
  // Errors for one step: { path: message }
  function stepErrors(step, a) {
    const out = {};
    schema(step, a).forEach((s) => { const m = s.fn(valueAt(s.path, a)); if (m) out[s.path] = m; });
    return out;
  }
  function allErrors(a) {
    const r = {};
    [1, 2, 3, 4].forEach((n) => { const e = stepErrors(n, a); if (Object.keys(e).length) r[n] = e; });
    return r;
  }
  const stepDone = (n, a) => Object.keys(stepErrors(n, a)).length === 0;
  const firstIncomplete = (a) => { for (let n = 1; n <= 4; n++) if (!stepDone(n, a)) return n; return 5; };

  // ---------- submission ----------
  const pad = (n) => String(n).padStart(2, "0");
  function newAppId() {
    const d = new Date();
    let id;
    do { id = `DP-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${String(S.seq++).padStart(4, "0")}`; }
    while (S.accounts.some((a) => a.app.appId === id));
    return id;
  }
  function submit() {
    const a = acct();
    if (!a || a.app.submittedAt || a.app.status !== "draft") return null;       // duplicate submission prevented
    if (Object.keys(allErrors(a)).length || !a.app.declared) return null;
    const ap = a.app;
    ap.appId = newAppId(); ap.submittedAt = now(); ap.status = "pending";
    Object.keys(ap.docs).forEach((k) => { if (ap.docs[k].status === "uploaded") ap.docs[k].status = "pending"; });
    ap.history.push({ at: now(), text: "Application submitted" });
    persist();
    return ap;
  }
  function correctionsOpen(a) { return a.app.corrections.filter((c) => !c.done); }
  function resubmit() {
    const a = acct();
    if (!a || a.app.status !== "info_required") return false;
    const ap = a.app;
    const blocked = ap.corrections.some((c) => !c.done) || Object.values(ap.docs).some((d) => ["rejected", "needs_correction"].includes(d.status));
    if (blocked) return false;
    Object.keys(ap.docs).forEach((k) => { if (ap.docs[k].status === "uploaded") ap.docs[k].status = "pending"; });
    ap.corrections = []; ap.status = "pending";
    ap.history.push({ at: now(), text: "Updates resubmitted" });
    persist();
    return true;
  }
  function reapply() {
    const a = acct();
    if (!a || a.app.status !== "rejected" || !a.app.reapplyAllowed) return false;
    const old = a.app;
    a.app = Object.assign(blankApp(), { personal: old.personal, vehicle: old.vehicle, payment: old.payment, step: 1, maxStep: 4, reapplyAllowed: false,
      history: [{ at: now(), text: "Started a new application" }] });
    DP.mem.changeAcct = false;
    persist();
    return true;
  }

  return { load, save, flush, persist, resetAll, state, acct, app, byMobile, byEmail, signIn, signOut, createAccount,
    docApplies, docRequired, docsFor, hasFile, stepErrors, allErrors, stepDone, firstIncomplete, submit, resubmit, reapply,
    correctionsOpen, newAppId, blankApp, schema, valueAt };
})();
