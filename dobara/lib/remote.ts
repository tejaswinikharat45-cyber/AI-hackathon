import { replaceCatalog, slugify, type Listing, type NgoOrder } from "./data";
import { supabase } from "./supabase";
import type { Address, Donation, DonationStatus, Order, OrderStatus, Report } from "./store";

/** Database <-> app shape conversions and loaders. Only used when Supabase is configured. */

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "00:00");
const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : Date.now());

/** "2026-11-30T17:00:00+00:00" -> "Today, 5:00 PM" style label the UI already understands. */
function clockLabel(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  const t = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).toUpperCase();
  return `${same ? "Today" : "Tomorrow"}, ${t}`;
}

/** Photos are stored as full GitHub URLs; use the copy bundled with the app when there is one. */
function artFor(image: string | null, emoji: string | null): Listing["art"] {
  if (image) {
    const m = /\/dobara\/public(\/food\/.+)$/.exec(image);
    return `img:${m ? m[1] : image}`;
  }
  return `emoji:${emoji ?? "🍽️"}`;
}

interface ListingRow {
  id: string; vendor_id: string; name: string; category: string; veg: boolean;
  image_url: string | null; emoji: string | null; price: number; original_price: number; stock: number;
  distance_km: number; rating: number; reviews: number; pickup_start: string; pickup_end: string;
  description: string | null; contains: string[]; allergens: string | null;
  prepared_at: string | null; best_before: string | null; status: string;
}
interface VendorRow { id: string; name: string; area: string; description: string | null }
interface NgoRow {
  id: string; ngo_name: string; area: string | null; mission: string | null; vendor_id: string; ordered: string;
  paid_meals: number; want_extra: number; donated_base: number; pickup_start: string | null; pickup_end: string | null;
}

/** Loads restaurants, dishes and NGO orders into the shared catalog. Returns total meals donated per NGO order. */
export async function loadCatalog(): Promise<Record<string, number> | null> {
  if (!supabase) return null;
  const [v, l, n, d] = await Promise.all([
    supabase.from("vendors").select("id,name,area,description"),
    supabase.from("listings").select("*").neq("status", "paused").order("created_at", { ascending: true }).order("id"),
    supabase.from("ngo_orders").select("*").order("id"),
    supabase.rpc("ngo_donated"),
  ]);
  if (v.error || l.error || n.error || !v.data || !l.data || !n.data || l.data.length === 0) return null;

  const vendors = new Map((v.data as VendorRow[]).map((r) => [r.id, r]));
  const totals: Record<string, number> = {};
  for (const r of (d.data ?? []) as { ngo_order_id: string; meals: number }[]) totals[r.ngo_order_id] = Number(r.meals);

  const listings: Listing[] = (l.data as ListingRow[]).flatMap((r) => {
    const vendor = vendors.get(r.vendor_id);
    if (!vendor) return [];
    return [{
      id: r.id, name: r.name, vendor: vendor.name, area: vendor.area, category: r.category, veg: r.veg,
      art: artFor(r.image_url, r.emoji), tint: "", rating: Number(r.rating), reviews: r.reviews,
      price: r.price, originalPrice: r.original_price, stock: r.stock, distanceKm: Number(r.distance_km),
      pickupStart: hhmm(r.pickup_start), pickupEnd: hhmm(r.pickup_end), description: r.description ?? "",
      contains: r.contains ?? [], allergens: r.allergens ?? "", preparedAt: clockLabel(r.prepared_at), bestBefore: clockLabel(r.best_before),
    }];
  });

  const ngoOrders: NgoOrder[] = (n.data as NgoRow[]).flatMap((r) => {
    const vendor = vendors.get(r.vendor_id);
    if (!vendor) return [];
    return [{
      id: r.id, ngo: r.ngo_name, area: r.area ?? "", mission: r.mission ?? "", vendor: vendor.name, ordered: r.ordered,
      paidMeals: r.paid_meals, wantExtra: r.want_extra, donatedBase: totals[r.id] ?? r.donated_base,
      pickupStart: hhmm(r.pickup_start), pickupEnd: hhmm(r.pickup_end),
    }];
  });

  replaceCatalog(listings, ngoOrders, Object.fromEntries([...vendors.values()].map((x) => [slugify(x.name), x.description])));
  return totals;
}

const times = <T extends string>(o: Record<string, string> | null) =>
  Object.fromEntries(Object.entries(o ?? {}).map(([k, val]) => [k, ms(val)])) as Partial<Record<T, number>>;

export interface Account {
  name: string;
  vegMode: boolean;
  orders: Order[];
  donations: Donation[];
  reports: Report[];
  addresses: Address[];
  saved: string[];
}

/** Everything that belongs to the signed-in person. */
export async function loadAccount(userId: string): Promise<Account | null> {
  if (!supabase) return null;
  const [p, o, s, d, r, a, sv] = await Promise.all([
    supabase.from("profiles").select("full_name,veg_mode").eq("id", userId).maybeSingle(),
    supabase.from("orders").select("*, order_items(listing_id,qty,price,original_price)").eq("customer_id", userId).order("created_at", { ascending: false }),
    supabase.from("order_secrets").select("order_id,otp"),
    supabase.from("donations").select("*, donation_items(listing_id,qty,price)").eq("donor_id", userId).order("created_at", { ascending: false }),
    supabase.from("reports").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("addresses").select("*").eq("user_id", userId),
    supabase.from("saved_items").select("ref").eq("user_id", userId).eq("kind", "listing"),
  ]);
  if (o.error || d.error) return null;

  const otps = new Map(((s.data ?? []) as { order_id: string; otp: string }[]).map((x) => [x.order_id, x.otp]));
  type OrderRow = {
    id: string; total: number; savings: number; status: OrderStatus; created_at: string; payment: string; mode: "pickup" | "delivery";
    delivery_fee: number; deliver_to: { address: string; area: string } | null; status_times: Record<string, string>;
    order_items: { listing_id: string; qty: number; price: number; original_price: number }[];
  };
  const orders: Order[] = ((o.data ?? []) as OrderRow[]).map((x) => ({
    id: x.id,
    items: x.order_items.map((i) => ({ listingId: i.listing_id, qty: i.qty, price: i.price, originalPrice: i.original_price })),
    total: x.total, savings: x.savings, status: x.status, createdAt: ms(x.created_at), otp: otps.get(x.id) ?? "----",
    payment: x.payment, mode: x.mode, deliveryFee: x.delivery_fee, deliverTo: x.deliver_to, times: times<OrderStatus>(x.status_times),
  }));

  type DonationRow = {
    id: string; ngo_order_id: string; meals: number; total: number; note: string | null; created_at: string;
    status: DonationStatus; status_times: Record<string, string>; donation_items: { listing_id: string; qty: number; price: number }[];
  };
  const donations: Donation[] = ((d.data ?? []) as DonationRow[]).map((x) => ({
    id: x.id, ngoOrderId: x.ngo_order_id, meals: x.meals, total: x.total, note: x.note ?? "", createdAt: ms(x.created_at), status: x.status,
    items: x.donation_items.map((i) => ({ listingId: i.listing_id, qty: i.qty, price: i.price })),
    times: times<DonationStatus>(x.status_times),
  }));

  const reports: Report[] = ((r.data ?? []) as { id: string; order_id: string | null; type: string; details: string | null; created_at: string }[]).map((x) => ({
    id: x.id, orderId: x.order_id, type: x.type, details: x.details ?? "", createdAt: ms(x.created_at), status: "open",
  }));
  const addresses: Address[] = ((a.data ?? []) as { id: string; label: Address["label"]; line: string; area: string }[]).map((x) => ({
    id: x.id, label: x.label, line: x.line, area: x.area,
  }));

  const prof = p.data as { full_name: string | null; veg_mode: boolean } | null;
  return {
    name: prof?.full_name ?? "",
    vegMode: prof?.veg_mode ?? false,
    orders, donations, reports, addresses,
    saved: ((sv.data ?? []) as { ref: string }[]).map((x) => x.ref),
  };
}
