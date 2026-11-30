"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import DeliveryMap, { type MapEta, type MapPhase } from "@/components/DeliveryMap";
import FoodArt from "@/components/FoodArt";
import { Icon } from "@/components/Icons";
import { ScreenHeader } from "@/components/ui";
import { fmtClock, getListing, useDist, useStore, type OrderStatus } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Track />
    </Suspense>
  );
}

interface Step {
  key: OrderStatus;
  label: string;
  pill: string;
}

const PICKUP_STEPS: Step[] = [
  { key: "placed", label: "Order Confirmed", pill: "Order confirmed" },
  { key: "preparing", label: "Being Prepared", pill: "Preparing your order…" },
  { key: "ready", label: "Ready for Pickup", pill: "Ready for pickup!" },
  { key: "collected", label: "Picked Up", pill: "Picked up" },
];

const DELIVERY_STEPS: Step[] = [
  { key: "placed", label: "Order Confirmed", pill: "Order confirmed" },
  { key: "preparing", label: "Being Prepared", pill: "Preparing your order…" },
  { key: "rider_to_restaurant", label: "Rider Heading to Restaurant", pill: "Rider heading to the restaurant" },
  { key: "picked_up", label: "Picked Up", pill: "Order picked up" },
  { key: "on_the_way", label: "Out for Delivery", pill: "Out for delivery" },
  { key: "collected", label: "Delivered", pill: "Delivered" },
];

const CANCELLABLE: OrderStatus[] = ["placed", "preparing", "ready", "rider_to_restaurant"];

function mapPhase(status: OrderStatus): MapPhase {
  switch (status) {
    case "rider_to_restaurant":
      return "approach";
    case "picked_up":
      return "atRestaurant";
    case "on_the_way":
      return "route";
    case "collected":
      return "done";
    default:
      return "idle";
  }
}

function Track() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { orders, setStatus, ready } = useStore();
  const dist = useDist();
  const [eta, setEta] = useState<MapEta | null>(null);
  const [note, setNote] = useState("");
  const o = orders.find((x) => x.id === id);

  if (!ready) return null;
  if (!o) {
    return (
      <div className="px-4 pt-20 text-center">
        <p className="text-muted">Order not found.</p>
        <Link href="/orders" className="mt-4 inline-block font-semibold text-brand">
          Your orders
        </Link>
      </div>
    );
  }

  const delivery = (o.mode ?? "pickup") === "delivery";
  const steps = delivery ? DELIVERY_STEPS : PICKUP_STEPS;
  const cancelled = o.status === "cancelled";
  const current = steps.findIndex((s) => s.key === o.status);
  const active = !cancelled && o.status !== "collected";
  const first = getListing(o.items[0].listingId);
  const itemsTotal = o.total - (o.deliveryFee ?? 0);
  const riderAssigned = o.status === "rider_to_restaurant" || o.status === "picked_up" || o.status === "on_the_way";
  const showMap = delivery && !cancelled;

  const nextStatus = (): { to: OrderStatus; label: string } | null => {
    if (delivery) {
      switch (o.status) {
        case "placed":
          return { to: "preparing", label: "Restaurant starts preparing" };
        case "preparing":
          return { to: "rider_to_restaurant", label: "Rider heads to the restaurant" };
        case "rider_to_restaurant":
          return { to: "picked_up", label: "Rider picks up the order" };
        case "picked_up":
          return { to: "on_the_way", label: "Rider is on the way to you" };
        case "on_the_way":
          return { to: "collected", label: "Mark as delivered" };
        default:
          return null;
      }
    }
    switch (o.status) {
      case "placed":
        return { to: "preparing", label: "Being Prepared" };
      case "preparing":
        return { to: "ready", label: "Ready for Pickup" };
      case "ready":
        return { to: "collected", label: "Picked Up" };
      default:
        return null;
    }
  };

  const next = active ? nextStatus() : null;
  const advance = () => {
    if (!next) return;
    setStatus(o.id, next.to);
    if (next.to === "collected") router.push(`/orders/${o.id}/done`);
  };

  // The floating bubble on the map.
  const bubble = (() => {
    if (o.status === "placed" || o.status === "preparing") return { label: "Estimated delivery", value: "~35 min" };
    if (o.status === "rider_to_restaurant")
      return { label: "Rider reaches restaurant in", value: eta?.kind === "restaurant" ? `${eta.min} min` : "…" };
    if (o.status === "picked_up") return { label: "Order picked up", value: "Leaving now" };
    if (o.status === "on_the_way") return { label: "Arriving in", value: eta?.kind === "you" ? `${eta.min} min` : "…" };
    return { label: "Delivered", value: fmtClock(o.times.collected) };
  })();

  return (
    <div className="flex min-h-screen flex-col pb-10 lg:min-h-0">
      <ScreenHeader title="Track Order" subtitle={`#${o.id}`} back="/orders" center />

      {/* Desktop: map on the left, details on the right. Phones and tablets: stacked. */}
      <div className={showMap ? "lg:grid lg:grid-cols-[1.15fr_1fr] lg:items-start lg:gap-6" : "lg:mx-auto lg:w-full lg:max-w-xl"}>
      {showMap && (
        <div className="relative h-[300px] w-full overflow-hidden md:h-[380px] lg:sticky lg:top-6 lg:h-[440px] lg:rounded-3xl">
          <DeliveryMap
            phase={mapPhase(o.status)}
            since={o.times[o.status]}
            vendor={first?.vendor ?? "Restaurant"}
            restaurantArea={first?.area ?? ""}
            youLabel="You"
            onEta={setEta}
          />
          <div className="absolute left-[62%] top-4 -translate-x-1/2 rounded-2xl bg-white/95 px-5 py-2 text-center shadow-lg" aria-live="polite">
            <p className="text-[12px] font-semibold text-brand">{bubble.label}</p>
            <p className="text-[22px] font-extrabold leading-tight text-brand">{bubble.value}</p>
          </div>
          <span className="absolute bottom-8 left-3 rounded-md bg-white/90 px-2 py-1 text-[10px] font-semibold text-muted">
            Demo map, not real locations
          </span>
        </div>
      )}

      <div className={`relative flex-1 bg-background px-4 ${showMap ? "-mt-5 rounded-t-3xl pt-5 lg:mt-0 lg:rounded-none lg:px-0 lg:pt-0" : "pt-2"}`}>
        {cancelled && (
          <p className="rounded-2xl bg-red-100 p-4 text-sm font-semibold text-red-800">
            This order was cancelled and the stock was released for others.
          </p>
        )}

        {/* Pickup orders: status summary instead of a map */}
        {!delivery && !cancelled && (
          <div className="rounded-3xl bg-white p-5 shadow-[0_2px_14px_rgba(120,70,10,.08)]">
            <p className="text-xs text-muted">Order status</p>
            <p className="text-[22px] font-extrabold text-forest">{steps[current]?.pill}</p>
          </div>
        )}

        {/* Delivery partner */}
        {delivery && riderAssigned && (
          <div className="rounded-3xl bg-white p-4 shadow-[0_2px_14px_rgba(120,70,10,.08)]">
            <div className="flex items-center gap-3">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-sand text-3xl" aria-hidden>
                🧑
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-bold">Ramesh K.</p>
                <p className="text-[13px] text-muted">Your delivery partner (demo)</p>
              </div>
              <button
                aria-label="Call delivery partner"
                onClick={() => setNote("Demo: calling and chat arrive once the rider app is live.")}
                className="grid h-11 w-11 place-items-center rounded-full bg-[#fbeccf] text-forest"
              >
                <Icon name="phone" className="h-5 w-5" />
              </button>
              <button
                aria-label="Chat with delivery partner"
                onClick={() => setNote("Demo: calling and chat arrive once the rider app is live.")}
                className="grid h-11 w-11 place-items-center rounded-full bg-[#fbeccf] text-forest"
              >
                <Icon name="chat" className="h-5 w-5" />
              </button>
            </div>
            {note && (
              <p role="status" className="mt-3 rounded-xl bg-[#faf5ea] px-3 py-2 text-xs text-muted">
                {note}
              </p>
            )}
          </div>
        )}

        {/* Timeline */}
        {!cancelled && (
          <ol className="mt-3 rounded-3xl bg-white p-5 shadow-[0_2px_14px_rgba(120,70,10,.08)]">
            {steps.map((s, i) => {
              const done = i < current || o.status === "collected";
              const now = i === current && o.status !== "collected";
              return (
                <li key={s.key} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < steps.length - 1 && (
                    <span className={`absolute left-[13px] top-7 h-full w-0.5 ${i < current ? "bg-forest" : "bg-line"}`} />
                  )}
                  <span
                    className={`z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${
                      done ? "bg-forest" : now ? "bg-forest ring-4 ring-forest/20" : "border-2 border-line bg-white"
                    }`}
                  >
                    {done ? "✓" : now ? <span className="h-2 w-2 rounded-full bg-white" /> : ""}
                  </span>
                  <div className="-mt-0.5">
                    <p className={`text-[16px] font-bold ${done || now ? "text-forest" : "text-muted"}`}>{s.label}</p>
                    <p className="text-[13px] text-muted">{o.times[s.key] ? fmtClock(o.times[s.key]) : " "}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {active && (
          <div className="mt-3 rounded-3xl border-2 border-dashed border-brand/40 bg-white p-4 text-center">
            <p className="text-xs text-muted">{delivery ? "Tell the rider this code when they arrive" : "Show this code at the counter"}</p>
            <p className="text-4xl font-extrabold tracking-[0.3em] text-brand">{o.otp}</p>
          </div>
        )}

        {/* Order details */}
        <div className="mt-3 rounded-3xl bg-white p-4 shadow-[0_2px_14px_rgba(120,70,10,.08)]">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-sand">
              {first && <FoodArt kind={first.art} className="h-full w-full p-0.5" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold">{first?.vendor}</p>
              <p className="text-xs text-muted">
                {first ? dist(first) : ""} km · {first?.area}
              </p>
            </div>
            <p className="text-lg font-extrabold">₹{o.total}</p>
          </div>
          <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            {o.items.map((i) => (
              <li key={i.listingId} className="flex justify-between">
                <span>
                  {i.qty} × {getListing(i.listingId)?.name}
                </span>
                <span className="text-muted">₹{i.qty * i.price}</span>
              </li>
            ))}
            {delivery && (
              <>
                <li className="flex justify-between text-muted">
                  <span>Items</span>
                  <span>₹{itemsTotal}</span>
                </li>
                <li className="flex justify-between text-muted">
                  <span>Delivery fee</span>
                  <span>₹{o.deliveryFee}</span>
                </li>
              </>
            )}
          </ul>
          {delivery && o.deliverTo && (
            <p className="mt-2 text-xs text-muted">
              <strong className="text-ink">Delivering to:</strong> {o.deliverTo.address}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">Pay: {o.payment}</p>
        </div>

        {active && next && (
          <div className="mt-4 space-y-2">
            {/* Demo-only control until the vendor and rider interfaces drive status changes. */}
            <button
              onClick={advance}
              className="w-full rounded-2xl border border-dashed border-brand/50 py-3 text-xs font-bold text-brand hover:bg-brand/5"
            >
              Demo: {next.label}
              {next.to === "collected" ? "" : " →"}
            </button>
            {CANCELLABLE.includes(o.status) && (
              <button onClick={() => setStatus(o.id, "cancelled")} className="w-full py-2 text-sm font-semibold text-red-700">
                Cancel order
              </button>
            )}
          </div>
        )}
        {o.status === "collected" && (
          <Link href={`/orders/${o.id}/done`} className="mt-4 block rounded-2xl bg-brand py-3.5 text-center text-sm font-bold text-white">
            See completion
          </Link>
        )}

        <Link href="/help" className="mt-4 block text-center text-sm font-semibold text-forest underline underline-offset-4">
          Need help with this order?
        </Link>
      </div>
      </div>
    </div>
  );
}
