"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icons";
import { ScreenHeader } from "@/components/ui";
import { getListing, useStore, type Report } from "@/lib/store";

const ISSUES = [
  "My order wasn't ready or the kitchen was closed",
  "The kitchen cancelled my order",
  "I couldn't collect my order in time",
  "Wrong or missing item",
  "Food quality or safety concern",
  "My pickup code isn't working",
  "Something else",
];

const FAQS = [
  {
    q: "My order wasn't ready when I reached the kitchen",
    a: "Show the pickup code on your order page and ask the staff to check. If they can't hand it over, report it below with the 'wasn't ready' option so it's recorded against the kitchen.",
  },
  {
    q: "I missed my pickup window. What happens?",
    a: "Orders are only valid inside the kitchen's pickup window, because the food is surplus for that evening. A missed order may expire, and repeated no-shows can lead to restrictions on reserving.",
  },
  {
    q: "How do I cancel an order?",
    a: "Open the order from the Orders tab and tap 'Cancel order' before you collect. The items go back on sale for others straight away.",
  },
  {
    q: "How does payment work?",
    a: "For now you pay in cash: the kitchen when you collect, or the delivery partner when your order arrives. Online payments are coming soon.",
  },
  {
    q: "Is the food safe to eat?",
    a: "Each listing shows when it was prepared, its best-before time and known allergens. The kitchen is responsible for food handling and safety. If something isn't right, report it below.",
  },
];

export default function Help() {
  const { orders, reports, reportIssue, ready, remote, user } = useStore();
  const router = useRouter();
  const [orderId, setOrderId] = useState("");
  const [type, setType] = useState("");
  const [details, setDetails] = useState("");
  const [sent, setSent] = useState<Report | null>(null);
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (remote && !user) {
      router.push("/login?next=/help");
      return;
    }
    if (!type) {
      setError("Please choose what went wrong.");
      return;
    }
    setError("");
    setSent(reportIssue(orderId || null, type, details));
    setType("");
    setDetails("");
    setOrderId("");
  };

  return (
    <div className="pb-28 lg:mx-auto lg:max-w-2xl">
      <ScreenHeader title="Help & Support" back={null} />

      <section className="mx-4 rounded-2xl bg-forest p-5 text-white">
        <p className="font-display text-xl font-bold">Something went wrong with your order?</p>
        <p className="mt-1 text-sm text-white/80">
          Tell us below if an order wasn&apos;t ready, wasn&apos;t handed over, or the food wasn&apos;t right. Reports are recorded against the
          kitchen so we can follow up.
        </p>
      </section>

      <section className="mx-4 mt-5">
        <h2 className="font-display text-lg font-bold">Report a problem</h2>

        {sent ? (
          <div className="mt-3 rounded-2xl border border-line bg-white p-5 text-center" role="status">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#3d8f4f] text-xl text-white">✓</div>
            <p className="mt-3 font-bold">We&apos;ve got your report</p>
            <p className="mt-1 font-mono text-sm text-muted">{sent.id}</p>
            <p className="mt-2 text-sm text-muted">It&apos;s been recorded and will be reviewed with the kitchen. Keep this reference handy.</p>
            <button onClick={() => setSent(null)} className="mt-4 text-sm font-bold text-brand">
              Report another problem
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-3 space-y-4 rounded-2xl border border-line bg-white p-4">
            <label className="block text-sm font-semibold">
              Which order?
              <select
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-normal"
              >
                <option value="">Not about a specific order</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {getListing(o.items[0].listingId)?.vendor} · ₹{o.total}
                  </option>
                ))}
              </select>
              {ready && orders.length === 0 && <span className="mt-1 block text-xs font-normal text-muted">You haven&apos;t placed an order yet.</span>}
            </label>

            <fieldset>
              <legend className="text-sm font-semibold">What went wrong?</legend>
              <div className="mt-1.5 space-y-1.5">
                {ISSUES.map((i) => (
                  <label
                    key={i}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${
                      type === i ? "border-brand bg-brand/5" : "border-line"
                    }`}
                  >
                    <input type="radio" name="issue" checked={type === i} onChange={() => setType(i)} className="h-4 w-4 accent-[#f26b1d]" />
                    {i}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm font-semibold">
              Details <span className="font-normal text-muted">(optional)</span>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                placeholder="Tell us what happened"
                className="mt-1.5 w-full rounded-xl border border-line px-3 py-2.5 text-sm font-normal outline-none focus:border-brand"
              />
            </label>

            {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
            <button type="submit" className="w-full rounded-xl bg-brand py-3.5 text-base font-bold text-white hover:bg-brand-dark">
              Submit report
            </button>
          </form>
        )}
      </section>

      {reports.length > 0 && (
        <section className="mx-4 mt-5">
          <h2 className="font-display text-lg font-bold">Your reports</h2>
          <ul className="mt-3 space-y-2">
            {reports.map((r) => (
              <li key={r.id} className="rounded-xl border border-line bg-white p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-muted">{r.id}</span>
                  <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">Open</span>
                </div>
                <p className="mt-1 font-semibold">{r.type}</p>
                {r.orderId && <p className="text-xs text-muted">Order {r.orderId}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mx-4 mt-6">
        <h2 className="font-display text-lg font-bold">Common questions</h2>
        <div className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
          {FAQS.map((f) => (
            <details key={f.q} className="group px-4 py-3.5">
              <summary className="flex cursor-pointer list-none items-center gap-3 text-[15px] font-semibold">
                <Icon name="help" className="h-5 w-5 shrink-0 text-brand" />
                <span className="flex-1">{f.q}</span>
                <Icon name="chevron" className="h-4 w-4 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 pl-8 text-sm leading-relaxed text-ink/75">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
