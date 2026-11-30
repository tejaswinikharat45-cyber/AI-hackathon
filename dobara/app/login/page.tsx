"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ScreenHeader } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Login />
    </Suspense>
  );
}

const field = "w-full rounded-xl border border-line bg-white px-4 py-3 text-[15px] outline-none focus:border-brand";

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const { remote, user, signIn, signUp } = useStore();
  const raw = params.get("next") ?? "/home";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/home"; // stay inside the app
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    if (!email.trim() || !password) return setError("Enter your email and password.");
    if (mode === "up" && password.length < 6) return setError("Use a password with at least 6 characters.");
    setBusy(true);
    const res = mode === "in" ? await signIn(email, password) : await signUp(email, password, name);
    setBusy(false);
    if (res === "CONFIRM") {
      setInfo("Almost there. We sent you an email: open it to confirm your account, then log in.");
      setMode("in");
      return;
    }
    if (res) return setError(res);
    router.replace(next);
  };

  if (!remote) {
    return (
      <div>
        <ScreenHeader title="Log in" />
        <p className="px-4 text-sm text-muted">This copy of the app runs on built-in demo data, so there is nothing to log in to.</p>
      </div>
    );
  }

  if (user) {
    return (
      <div>
        <ScreenHeader title="You're logged in" />
        <p className="px-4 text-sm text-muted">Signed in as {user.email}.</p>
        <button onClick={() => router.replace(next)} className="mx-4 mt-4 rounded-xl bg-brand px-6 py-3 font-bold text-white">
          Continue
        </button>
      </div>
    );
  }

  return (
    <div className="pb-10 lg:mx-auto lg:max-w-md">
      <ScreenHeader title={mode === "in" ? "Log in" : "Create account"} />
      <p className="px-4 text-sm text-muted">
        {mode === "in" ? "Log in to order food, donate meals and track deliveries." : "It takes a few seconds. Then you can order and donate."}
      </p>

      <form onSubmit={submit} className="mt-5 space-y-3 px-4">
        {mode === "up" && (
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" maxLength={30} aria-label="Your name" className={field} />
        )}
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          autoComplete="email"
          aria-label="Email"
          className={field}
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          autoComplete={mode === "in" ? "current-password" : "new-password"}
          aria-label="Password"
          className={field}
        />
        {error && (
          <p role="alert" className="text-sm font-semibold text-red-700">
            {error}
          </p>
        )}
        {info && <p className="text-sm font-semibold text-forest">{info}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-brand py-3.5 text-base font-bold text-white hover:bg-brand-dark disabled:opacity-60">
          {busy ? "Please wait…" : mode === "in" ? "Log in" : "Create account"}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        {mode === "in" ? "New to Dobara?" : "Already have an account?"}{" "}
        <button
          onClick={() => {
            setMode(mode === "in" ? "up" : "in");
            setError("");
            setInfo("");
          }}
          className="font-bold text-brand"
        >
          {mode === "in" ? "Create an account" : "Log in"}
        </button>
      </p>

      <div className="mx-4 mt-6 rounded-2xl border border-dashed border-line p-4 text-center">
        <p className="text-xs text-muted">Just looking around? Try the demo account.</p>
        <button
          type="button"
          onClick={() => {
            setMode("in");
            setEmail("customer.demo@example.com");
            setPassword("Dobara#Demo26");
          }}
          className="mt-2 text-sm font-bold text-brand"
        >
          Fill in demo login
        </button>
      </div>
    </div>
  );
}
