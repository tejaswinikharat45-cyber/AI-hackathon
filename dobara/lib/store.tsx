"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DELIVERY_FEE, LISTINGS, NGO_ORDERS, type Listing } from "./data";
import { distanceFor } from "./geo";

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

interface Store extends State {
  ready: boolean;
  available: (l: Listing) => number;
  toggleSaved: (id: string) => void;
  addToCart: (l: Listing, qty?: number) => void;
  setCartQty: (l: Listing, qty: number) => void;
  clearCart: () => void;
  placeOrder: (
    payment: string,
    opts?: { mode: OrderMode; deliverTo?: { address: string; area: string } },
  ) => Order | null;
  setStatus: (id: string, s: OrderStatus) => void;
  reportIssue: (orderId: string | null, type: string, details: string) => Report;
  donate: (ngoOrderId: string, lines: { listingId: string; qty: number }[], note: string) => Donation | string;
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

  useEffect(() => {
    // Hydrate after mount (deferred) so server and first client render match.
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) setState({ ...empty, ...JSON.parse(raw) });
      } catch {}
      setReady(true);
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) {
        try {
          setState({ ...empty, ...JSON.parse(e.newValue) });
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((fn: (s: State) => State) => {
    setState((prev) => {
      const next = fn(prev);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const left = (s: State, l: Listing) => Math.max(0, l.stock - (s.reserved[l.id] ?? 0));
  const available = useCallback((l: Listing) => left(state, l), [state]);

  const toggleSaved = useCallback(
    (id: string) =>
      commit((s) => ({
        ...s,
        saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [...s.saved, id],
      })),
    [commit],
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
    (payment: string, opts?: { mode: OrderMode; deliverTo?: { address: string; area: string } }) => {
      const mode: OrderMode = opts?.mode ?? "pickup";
      const entries = Object.entries(state.cart)
        .map(([id, qty]) => ({ l: LISTINGS.find((x) => x.id === id), qty }))
        .filter((e): e is { l: Listing; qty: number } => !!e.l && e.qty > 0);
      if (entries.length === 0) return null;
      // Prevent overselling: every line must still be in stock.
      if (entries.some((e) => e.qty > left(state, e.l))) return null;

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
    [commit, state],
  );

  const setStatus = useCallback(
    (id: string, status: OrderStatus) =>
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
      }),
    [commit],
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
      return report;
    },
    [commit],
  );

  /** Buy food for an NGO's existing order. Returns the donation, or an error message. */
  const donate = useCallback(
    (ngoOrderId: string, lines: { listingId: string; qty: number }[], note: string): Donation | string => {
      const ngo = NGO_ORDERS.find((n) => n.id === ngoOrderId);
      if (!ngo) return "We couldn't find that NGO order.";
      const picked = lines
        .filter((l) => l.qty > 0)
        .map((l) => ({ l: LISTINGS.find((x) => x.id === l.listingId), qty: l.qty }))
        .filter((e): e is { l: Listing; qty: number } => !!e.l && e.l.vendor === ngo.vendor);
      if (picked.length === 0) return "Choose at least one item to donate.";

      const meals = picked.reduce((n, e) => n + e.qty, 0);
      const already = ngo.donatedBase + state.donations.filter((d) => d.ngoOrderId === ngoOrderId).reduce((n, d) => n + d.meals, 0);
      if (meals > Math.max(0, ngo.wantExtra - already)) return "That's more than this NGO still needs. Please lower the quantity.";
      if (picked.some((e) => e.qty > left(state, e.l))) return "Someone just bought some of this. Please lower the quantity.";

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
    [commit, state],
  );

  const setDonationStatus = useCallback(
    (id: string, status: DonationStatus) =>
      commit((s) => ({
        ...s,
        donations: s.donations.map((d) => (d.id === id ? { ...d, status, times: { ...d.times, [status]: Date.now() } } : d)),
      })),
    [commit],
  );

  const setLocation = useCallback((location: Place) => commit((s) => ({ ...s, location })), [commit]);
  const setName = useCallback((name: string) => commit((s) => ({ ...s, name: name.trim() || s.name })), [commit]);
  const setVegMode = useCallback((vegMode: boolean) => commit((s) => ({ ...s, vegMode })), [commit]);
  const removeAddress = useCallback(
    (id: string) => commit((s) => ({ ...s, addresses: s.addresses.filter((a) => a.id !== id) })),
    [commit],
  );
  const addAddress = useCallback(
    (a: Omit<Address, "id">) => {
      const address: Address = { ...a, id: `ADR-${Date.now().toString(36)}` };
      commit((s) => ({
        ...s,
        addresses: [address, ...s.addresses],
        location: { label: address.label, address: `${address.line}, ${address.area}`, area: address.area },
      }));
      return address;
    },
    [commit],
  );

  const value = useMemo<Store>(
    () => ({
      ...state,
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
    [
      state,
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
