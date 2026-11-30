"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DELIVERY_FEE, LISTINGS, NGO_ORDERS, type Listing } from "./data";
import { distanceFor } from "./geo";
import { loadAccount, loadCatalog } from "./remote";
import { supabase, supabaseConfigured } from "./supabase";

/**
 * Demo data layer. Everything lives in localStorage so the customer, vendor and
 * rider interfaces can share state in one browser during the hackathon demo.
 * Swap these functions for Supabase calls later without touching the UI.
 */

/**
 * Pickup orders go placed → preparing → ready → collected.
 * Delivery orders go placed → preparing → rider_to_restaurant → picked_up → on_the_way → collected (= delivered).
 */
export type OrderStatus =
  | "placed"
  | "preparing"
  | "ready"
  | "rider_to_restaurant"
  | "picked_up"
  | "on_the_way"
  | "collected"
  | "cancelled";

export type OrderMode = "pickup" | "delivery";

export interface OrderItem {
  listingId: string;
  qty: number;
  price: number;
  originalPrice: number;
}

export interface Order {
  id: string;
  items: OrderItem[];
  total: number;
  savings: number;
  status: OrderStatus;
  createdAt: number;
  otp: string;
  payment: string;
  mode: OrderMode;
  deliveryFee: number;
  deliverTo: { address: string; area: string } | null;
  times: Partial<Record<OrderStatus, number>>;
}

export interface Report {
  id: string;
  orderId: string | null;
  type: string;
  details: string;
  createdAt: number;
  status: "open";
}

export type DonationStatus = "confirmed" | "preparing" | "handed";

export interface Donation {
  id: string;
  ngoOrderId: string;
  items: { listingId: string; qty: number; price: number }[];
  meals: number;
  total: number;
  note: string;
  createdAt: number;
  status: DonationStatus;
  times: Partial<Record<DonationStatus, number>>;
}

export interface Place {
  label: string; // "Home", "Work", an area name, "Current location"…
  address: string; // second line shown under the label
  area: string; // one of the known Bengaluru areas, or "" when unknown
}

export interface Address {
  id: string;
  label: "Home" | "Work" | "Other";
  line: string;
  area: string;
}

export const DEFAULT_PLACE: Place = { label: "Bengaluru", address: "Choose your pickup location", area: "" };

interface State {
  donations: Donation[];
  location: Place;
  addresses: Address[];
  name: string;
  vegMode: boolean;
  reports: Report[];
  saved: string[];
  cart: Record<string, number>; // listingId -> qty
  reserved: Record<string, number>; // listingId -> units held by active orders
  orders: Order[];
}

export interface User {
  id: string;
  email: string;
}

interface Store extends State {
  ready: boolean;
  /** true when the app is connected to Supabase (shared database); false = built-in demo data in this browser. */
  remote: boolean;
  user: User | null;
  authReady: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, name: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  available: (l: Listing) => number;
  toggleSaved: (id: string) => void;
  addToCart: (l: Listing, qty?: number) => void;
  setCartQty: (l: Listing, qty: number) => void;
  clearCart: () => void;
  /** Resolves to the (first) placed order, or an error message. */
  placeOrder: (
    payment: string,
    opts?: { mode: OrderMode; deliverTo?: { address: string; area: string } },
  ) => Promise<Order | string>;
  setStatus: (id: string, s: OrderStatus) => void;
  reportIssue: (orderId: string | null, type: string, details: string) => Report;
  donate: (ngoOrderId: string, lines: { listingId: string; qty: number }[], note: string) => Promise<Donation | string>;
  setDonationStatus: (id: string, s: DonationStatus) => void;
  setLocation: (p: Place) => void;
  addAddress: (a: Omit<Address, "id">) => Address;
  removeAddress: (id: string) => void;
  setName: (name: string) => void;
  setVegMode: (on: boolean) => void;
}

const KEY = "dobara:v2";
const empty: State = { donations: [], location: DEFAULT_PLACE, addresses: [], name: "Demo Customer", vegMode: false, reports: [], saved: [], cart: {}, reserved: {}, orders: [] };

const Ctx = createContext<Store | null>(null);
const noopSubscribe = () => () => {};

const makeId = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `DBR-${s}`;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(empty);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!supabaseConfigured);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [catalogTick, setCatalogTick] = useState(0);
  const userRef = useRef<User | null>(null);
  const remote = supabaseConfigured;

  // Only what belongs to this device is kept in the browser when connected to the database.
  const persistable = (s: State) => (remote ? { cart: s.cart, location: s.location } : s);

  useEffect(() => {
    // Hydrate after mount (deferred) so server and first client render match.
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          setState({ ...empty, ...(remote ? { cart: saved.cart ?? {}, location: saved.location ?? DEFAULT_PLACE, name: "" } : saved) });
        } else if (remote) setState({ ...empty, name: "" });
      } catch {}
      setReady(true);
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) {
        try {
          const saved = JSON.parse(e.newValue);
          setState((s) => ({ ...(remote ? s : empty), ...(remote ? { cart: saved.cart ?? {}, location: saved.location ?? s.location } : saved) }));
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [remote]);

  const commit = useCallback(
    (fn: (s: State) => State) => {
      setState((prev) => {
        const next = fn(prev);
        try {
          localStorage.setItem(KEY, JSON.stringify(persistable(next)));
        } catch {}
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remote],
  );

  /** Re-read the signed-in person's data from the database. */
  const refreshAccount = useCallback(async () => {
    const u = userRef.current;
    if (!u) return;
    const acc = await loadAccount(u.id);
    if (!acc || userRef.current?.id !== u.id) return;
    setState((s) => ({
      ...s,
      orders: acc.orders,
      donations: acc.donations,
      reports: acc.reports,
      addresses: acc.addresses,
      saved: acc.saved,
      vegMode: acc.vegMode,
      name: acc.name || u.email.split("@")[0],
    }));
  }, []);

  /** Re-read dishes and stock (and NGO progress) from the database. */
  const refreshCatalog = useCallback(async () => {
    const totals = await loadCatalog();
    if (totals) setCatalogVersion((v) => v + 1);
  }, []);

  // Catalog: load once, then keep it fresh as stock changes anywhere.
  useEffect(() => {
    if (!supabase) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshCatalog();
    const sb = supabase;
    const ch = sb
      .channel("catalog")
      .on("postgres_changes", { event: "*", schema: "public", table: "listings" }, () => setCatalogTick((t) => t + 1))
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [refreshCatalog]);

  useEffect(() => {
    if (catalogTick === 0) return;
    const t = setTimeout(refreshCatalog, 400); // batch bursts of changes
    return () => clearTimeout(t);
  }, [catalogTick, refreshCatalog]);

  // Session: restore it, follow sign-in / sign-out, and load the person's data.
  useEffect(() => {
    if (!supabase) return;
    const sb = supabase;
    const apply = (u: User | null) => {
      userRef.current = u;
      setUser(u);
      if (u) refreshAccount();
      else setState((s) => ({ ...s, orders: [], donations: [], reports: [], addresses: [], saved: [], vegMode: false, name: "" }));
    };
    sb.auth.getSession().then(({ data }) => {
      const s = data.session;
      apply(s?.user ? { id: s.user.id, email: s.user.email ?? "" } : null);
      setAuthReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => {
      const next = s?.user ? { id: s.user.id, email: s.user.email ?? "" } : null;
      if (next?.id !== userRef.current?.id) apply(next);
    });
    return () => sub.subscription.unsubscribe();
  }, [refreshAccount]);

  // Live order / donation updates (restaurant or rider moves an order -> the customer sees it at once).
  useEffect(() => {
    if (!supabase || !user) return;
    const sb = supabase;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(refreshAccount, 300);
    };
    const ch = sb
      .channel(`mine-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "donations" }, soon)
      .subscribe();
    return () => {
      clearTimeout(timer);
      sb.removeChannel(ch);
    };
  }, [user, refreshAccount]);

  const authError = (m: string) =>
    /invalid login/i.test(m) ? "That email and password don't match." : /already registered/i.test(m) ? "That email already has an account. Try logging in." : m;

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return "Accounts are not set up on this device.";
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? authError(error.message) : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    if (!supabase) return "Accounts are not set up on this device.";
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } });
    if (error) return authError(error.message);
    if (!data.session) return "CONFIRM"; // the project asks people to confirm their email first
    return null;
  }, []);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
  }, []);

  const left = (s: State, l: Listing) => Math.max(0, l.stock - (s.reserved[l.id] ?? 0));
  const available = useCallback((l: Listing) => left(state, l), [state]);

  /** Run a database write for the signed-in person without blocking the screen; re-sync afterwards. */
  const sync = useCallback(
    (job: () => PromiseLike<{ error: { message: string } | null }>) => {
      if (!supabase || !userRef.current) return;
      Promise.resolve(job()).then(() => refreshAccount());
    },
    [refreshAccount],
  );

  const toggleSaved = useCallback(
    (id: string) => {
      const on = !state.saved.includes(id);
      commit((s) => ({ ...s, saved: on ? [...s.saved, id] : s.saved.filter((x) => x !== id) }));
      const u = userRef.current;
      if (supabase && u) {
        const sb = supabase;
        sync(() =>
          on
            ? sb.from("saved_items").insert({ user_id: u.id, kind: "listing", ref: id })
            : sb.from("saved_items").delete().eq("user_id", u.id).eq("kind", "listing").eq("ref", id),
        );
      }
    },
    [commit, state.saved, sync],
  );

  const setCartQty = useCallback(
    (l: Listing, qty: number) =>
      commit((s) => {
        const q = Math.min(Math.max(0, qty), left(s, l));
        const cart = { ...s.cart };
        if (q === 0) delete cart[l.id];
        else cart[l.id] = q;
        return { ...s, cart };
      }),
    [commit],
  );

  const addToCart = useCallback(
    (l: Listing, qty = 1) =>
      commit((s) => {
        const q = Math.min((s.cart[l.id] ?? 0) + qty, left(s, l));
        return q <= 0 ? s : { ...s, cart: { ...s.cart, [l.id]: q } };
      }),
    [commit],
  );

  const clearCart = useCallback(() => commit((s) => ({ ...s, cart: {} })), [commit]);

  const placeOrder = useCallback(
    async (payment: string, opts?: { mode: OrderMode; deliverTo?: { address: string; area: string } }): Promise<Order | string> => {
      const mode: OrderMode = opts?.mode ?? "pickup";
      const entries = Object.entries(state.cart)
        .map(([id, qty]) => ({ l: LISTINGS.find((x) => x.id === id), qty }))
        .filter((e): e is { l: Listing; qty: number } => !!e.l && e.qty > 0);
      if (entries.length === 0) return "Your cart is empty.";
      // Prevent overselling: every line must still be in stock.
      if (entries.some((e) => e.qty > left(state, e.l))) return "Someone just grabbed some of these. Please review your cart.";

      // Shared database: one atomic call; the database re-checks stock and prices.
      if (supabase) {
        if (!userRef.current) return "Please log in to place your order.";
        const { data, error } = await supabase.rpc("place_orders", {
          p_items: entries.map((e) => ({ listing_id: e.l.id, qty: e.qty })),
          p_mode: mode,
          p_deliver_to: mode === "delivery" ? (opts?.deliverTo ?? null) : null,
          p_payment: payment,
        });
        if (error || !data?.length) {
          refreshCatalog();
          return error?.message ?? "We couldn't place that order. Please try again.";
        }
        commit((s) => ({ ...s, cart: {} }));
        await Promise.all([refreshAccount(), refreshCatalog()]);
        return { id: (data as string[])[0] } as Order;
      }

      const items: OrderItem[] = entries.map((e) => ({
        listingId: e.l.id,
        qty: e.qty,
        price: e.l.price,
        originalPrice: e.l.originalPrice,
      }));
      const now = Date.now();
      const order: Order = {
        id: makeId(),
        items,
        total: items.reduce((n, i) => n + i.price * i.qty, 0) + (mode === "delivery" ? DELIVERY_FEE : 0),
        savings: items.reduce((n, i) => n + (i.originalPrice - i.price) * i.qty, 0),
        status: "placed",
        createdAt: now,
        otp: String(Math.floor(1000 + Math.random() * 9000)),
        payment,
        mode,
        deliveryFee: mode === "delivery" ? DELIVERY_FEE : 0,
        deliverTo: mode === "delivery" ? (opts?.deliverTo ?? null) : null,
        times: { placed: now },
      };
      commit((s) => {
        const reserved = { ...s.reserved };
        for (const i of items) reserved[i.listingId] = (reserved[i.listingId] ?? 0) + i.qty;
        return { ...s, cart: {}, reserved, orders: [order, ...s.orders] };
      });
      return order;
    },
    [commit, state, refreshAccount, refreshCatalog],
  );

  const setStatus = useCallback(
    (id: string, status: OrderStatus) => {
      if (supabase) {
        // Customers can cancel for real; every other step is the demo shortcut (restaurant / rider normally do these).
        const sb = supabase;
        const job =
          status === "cancelled"
            ? sb.rpc("set_order_status", { p_order_id: id, p_status: "cancelled" })
            : sb.rpc("demo_advance_order", { p_order_id: id });
        Promise.resolve(job).then(() => Promise.all([refreshAccount(), refreshCatalog()]));
        return;
      }
      commit((s) => {
        const o = s.orders.find((x) => x.id === id);
        if (!o) return s;
        const releases = status === "cancelled" && o.status !== "cancelled" && o.status !== "collected";
        const reserved = { ...s.reserved };
        if (releases) for (const i of o.items) reserved[i.listingId] = Math.max(0, (reserved[i.listingId] ?? 0) - i.qty);
        return {
          ...s,
          reserved,
          orders: s.orders.map((x) =>
            x.id === id ? { ...x, status, times: { ...x.times, [status]: Date.now() } } : x,
          ),
        };
      });
    },
    [commit, refreshAccount, refreshCatalog],
  );

  const reportIssue = useCallback(
    (orderId: string | null, type: string, details: string) => {
      const report: Report = {
        id: makeId().replace("DBR-", "HLP-"),
        orderId,
        type,
        details: details.trim(),
        createdAt: Date.now(),
        status: "open",
      };
      commit((s) => ({ ...s, reports: [report, ...s.reports] }));
      const u = userRef.current;
      if (supabase && u) {
        const sb = supabase;
        sync(() => sb.from("reports").insert({ id: report.id, user_id: u.id, order_id: orderId, type, details: report.details }));
      }
      return report;
    },
    [commit, sync],
  );

  /** Buy food for an NGO's existing order. Returns the donation, or an error message. */
  const donate = useCallback(
    async (ngoOrderId: string, lines: { listingId: string; qty: number }[], note: string): Promise<Donation | string> => {
      const ngo = NGO_ORDERS.find((n) => n.id === ngoOrderId);
      if (!ngo) return "We couldn't find that NGO order.";
      const picked = lines
        .filter((l) => l.qty > 0)
        .map((l) => ({ l: LISTINGS.find((x) => x.id === l.listingId), qty: l.qty }))
        .filter((e): e is { l: Listing; qty: number } => !!e.l && e.l.vendor === ngo.vendor);
      if (picked.length === 0) return "Choose at least one item to donate.";

      const meals = picked.reduce((n, e) => n + e.qty, 0);
      const already = donatedMeals(ngoOrderId, ngo.donatedBase, state.donations);
      if (meals > Math.max(0, ngo.wantExtra - already)) return "That's more than this NGO still needs. Please lower the quantity.";
      if (picked.some((e) => e.qty > left(state, e.l))) return "Someone just bought some of this. Please lower the quantity.";

      if (supabase) {
        if (!userRef.current) return "Please log in to donate.";
        const { data, error } = await supabase.rpc("donate", {
          p_ngo_order_id: ngoOrderId,
          p_items: picked.map((e) => ({ listing_id: e.l.id, qty: e.qty })),
          p_note: note.trim().slice(0, 160),
        });
        if (error || !data) {
          refreshCatalog();
          return error?.message ?? "We couldn't complete that donation. Please try again.";
        }
        await Promise.all([refreshAccount(), refreshCatalog()]);
        return { id: data as string } as Donation;
      }

      const items = picked.map((e) => ({ listingId: e.l.id, qty: e.qty, price: e.l.price }));
      const now = Date.now();
      const donation: Donation = {
        id: makeId().replace("DBR-", "DON-"),
        ngoOrderId,
        items,
        meals,
        total: items.reduce((n, i) => n + i.price * i.qty, 0),
        note: note.trim().slice(0, 160),
        createdAt: now,
        status: "confirmed",
        times: { confirmed: now },
      };
      commit((s) => {
        const reserved = { ...s.reserved };
        for (const i of items) reserved[i.listingId] = (reserved[i.listingId] ?? 0) + i.qty; // donated food is taken off sale
        return { ...s, reserved, donations: [donation, ...s.donations] };
      });
      return donation;
    },
    [commit, state, refreshAccount, refreshCatalog],
  );

  const setDonationStatus = useCallback(
    (id: string, status: DonationStatus) => {
      if (supabase) {
        Promise.resolve(supabase.rpc("demo_advance_donation", { p_donation_id: id })).then(() => refreshAccount());
        return;
      }
      commit((s) => ({
        ...s,
        donations: s.donations.map((d) => (d.id === id ? { ...d, status, times: { ...d.times, [status]: Date.now() } } : d)),
      }));
    },
    [commit, refreshAccount],
  );

  const setLocation = useCallback((location: Place) => commit((s) => ({ ...s, location })), [commit]);
  const setName = useCallback(
    (name: string) => {
      const n = name.trim();
      if (!n) return;
      commit((s) => ({ ...s, name: n }));
      const u = userRef.current;
      if (supabase && u) {
        const sb = supabase;
        sync(() => sb.from("profiles").update({ full_name: n }).eq("id", u.id));
      }
    },
    [commit, sync],
  );
  const setVegMode = useCallback(
    (vegMode: boolean) => {
      commit((s) => ({ ...s, vegMode }));
      const u = userRef.current;
      if (supabase && u) {
        const sb = supabase;
        sync(() => sb.from("profiles").update({ veg_mode: vegMode }).eq("id", u.id));
      }
    },
    [commit, sync],
  );
  const removeAddress = useCallback(
    (id: string) => {
      commit((s) => ({ ...s, addresses: s.addresses.filter((a) => a.id !== id) }));
      if (supabase && userRef.current) {
        const sb = supabase;
        sync(() => sb.from("addresses").delete().eq("id", id));
      }
    },
    [commit, sync],
  );
  const addAddress = useCallback(
    (a: Omit<Address, "id">) => {
      const signedIn = !!(supabase && userRef.current);
      const address: Address = { ...a, id: signedIn ? crypto.randomUUID() : `ADR-${Date.now().toString(36)}` };
      commit((s) => ({
        ...s,
        addresses: [address, ...s.addresses],
        location: { label: address.label, address: `${address.line}, ${address.area}`, area: address.area },
      }));
      const u = userRef.current;
      if (supabase && u) {
        const sb = supabase;
        sync(() => sb.from("addresses").insert({ id: address.id, user_id: u.id, label: address.label, line: address.line, area: address.area }));
      }
      return address;
    },
    [commit, sync],
  );

  const value = useMemo<Store>(
    () => ({
      ...state,
      remote,
      user,
      authReady,
      signIn,
      signUp,
      signOut,
      donate,
      setDonationStatus,
      setLocation,
      addAddress,
      removeAddress,
      setName,
      setVegMode,
      ready,
      available,
      toggleSaved,
      addToCart,
      setCartQty,
      clearCart,
      placeOrder,
      setStatus,
      reportIssue,
    }),
    // catalogVersion: re-render everyone when stock / dishes change in the database
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      state,
      catalogVersion,
      remote,
      user,
      authReady,
      signIn,
      signUp,
      signOut,
      ready,
      available,
      toggleSaved,
      addToCart,
      setCartQty,
      clearCart,
      placeOrder,
      setStatus,
      reportIssue,
      donate,
      setDonationStatus,
      setLocation,
      addAddress,
      removeAddress,
      setName,
      setVegMode,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore must be used inside StoreProvider");
  // Evaluated per consumer: false while that component hydrates (matches the server HTML), true afterwards.
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return c.ready && hydrated
    ? c
    : { ...c, ready: false, ...empty, location: DEFAULT_PLACE };
}

/** Extra meals donated so far for an NGO order (sample baseline + this device's donations). */
export function donatedMeals(ngoOrderId: string, base: number, donations: Donation[]) {
  // Connected: `base` already is the live total across all donors. Demo: add this device's donations.
  if (supabaseConfigured) return base;
  return base + donations.filter((d) => d.ngoOrderId === ngoOrderId).reduce((n, d) => n + d.meals, 0);
}

/** Distance (km) from the user's chosen location to a listing. */
export function useDist() {
  const { location } = useStore();
  const area = location.area;
  return useCallback((l: Listing) => distanceFor(l.area, l.distanceKm, area), [area]);
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Order placed",
  preparing: "Being prepared",
  ready: "Ready for pickup",
  rider_to_restaurant: "Rider assigned",
  picked_up: "Picked up",
  on_the_way: "On the way",
  collected: "Done",
  cancelled: "Cancelled",
};

export const getListing =(id: string) => LISTINGS.find((l) => l.id === id);

export const fmtClock = (ts?: number) =>
  ts ? new Date(ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "";


