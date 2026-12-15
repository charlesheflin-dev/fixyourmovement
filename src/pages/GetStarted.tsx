import { useState } from "react";
import logo from "@/assets/logo.png";

// /get-started — OPTIONAL "pay up front" path (SPEC-pay-upfront-direct-buy.md).
// Unlinked by design: no inbound <Link> anywhere; placement is decided later. It does NOT
// replace the free-trial flow — it is the same production machinery with the order changed:
// create the (trial) account first, pay immediately, onboard after.
//
// Flow: collect first name + email -> create-trial-profile makes a trial account (is_trial=true)
// and mints a one-time auto-login token (otl) -> stash the otl in localStorage (survives the
// whop.com round-trip, same origin) -> redirect to the chosen plan's BARE Whop URL (Whop cannot
// accept an email param, confirmed). Payment fires whop-webhook, which flips the now-existing
// profile to is_trial=false and stamps the membership BY EMAIL MATCH; Whop then redirects to
// /thank-you, which carries the stashed otl onto its "Get Started in the App" button -> the app
// consumes fcs_otl at /install (Landing.tsx) and auto-logs the paid user in, same session.
// Reuses create-trial-profile + the webhook upgrade + the fcs_otl login unchanged. Checkout.tsx
// is untouched.

const CREATE_TRIAL_PROFILE_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/create-trial-profile";
const AWEBER_ENDPOINT = "https://www.aweber.com/scripts/addlead.pl";

// localStorage key read by ThankYou.tsx after the Whop round-trip (clear-on-read + ~1h TTL there).
const PENDING_OTL_KEY = "fcs_pending_otl";

// The four live plans (same IDs + prices as Checkout.tsx). Bare Whop URLs — NO email param.
const PLANS = [
  {
    key: "47mo",
    name: "Recovery Plan",
    price: "$47",
    period: "per month",
    blurb: "The full 3-phase program and the AI Coach. Cancel anytime.",
    whopUrl: "https://whop.com/checkout/plan_89RParoVzvYz8",
  },
  {
    key: "97mo",
    name: "Ownership Plan",
    price: "$97",
    period: "per month",
    blurb: "Six payments, then lifetime access — plus 6 months of direct messaging with Dr. Jonathan and his Member Edition book.",
    whopUrl: "https://whop.com/checkout/plan_myAABQ8dqq8W3",
  },
  {
    key: "297life",
    name: "Lifetime",
    price: "$297",
    period: "one time",
    blurb: "One payment, lifetime access. Includes the AI Coach (not direct messaging with Dr. Jonathan).",
    whopUrl: "https://whop.com/checkout/plan_oJj9EDt0XArGD",
  },
  {
    key: "497life",
    name: "Premium Lifetime",
    price: "$497",
    period: "one time",
    blurb: "One payment, lifetime access — plus 6 months of direct messaging with Dr. Jonathan and his Member Edition book.",
    whopUrl: "https://whop.com/checkout/plan_QSKUiZJdvkf1E",
  },
] as const;

type PlanKey = (typeof PLANS)[number]["key"];

// ─── Cookie + attribution helpers (same shape create-trial-profile's other callers send) ──
function getCookie(name: string): string | null {
  const match = document.cookie.split("; ").find((row) => row.startsWith(name + "="));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}
function sanitizeSlug(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim().slice(0, 200);
  return /^[A-Za-z0-9/_-]+$/.test(s) ? s : null;
}
function sanitizeClientId(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim();
  return /^[A-Za-z0-9._-]{1,64}$/.test(s) ? s : null;
}
function articleFields() {
  return {
    first_article: sanitizeSlug(getCookie("fcs_first_article")),
    last_article: sanitizeSlug(getCookie("fcs_last_article")),
  };
}
function sourceFields() {
  return {
    first_source: sanitizeSlug(getCookie("fcs_first_source")),
    last_source: sanitizeSlug(getCookie("fcs_last_source")),
  };
}
function clickIdFields() {
  return {
    gclid_first: sanitizeSlug(getCookie("fcs_first_gclid")),
    gclid_last: sanitizeSlug(getCookie("fcs_last_gclid")),
    fbclid_first: sanitizeSlug(getCookie("fcs_first_fbclid")),
    fbclid_last: sanitizeSlug(getCookie("fcs_last_fbclid")),
    ga_client_id: sanitizeClientId(getCookie("fcs_ga_client_id")),
  };
}
function metaMatchKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  const fbc = getCookie("_fbc");
  const fbp = getCookie("_fbp");
  if (fbc) out._fbc = fbc;
  if (fbp) out._fbp = fbp;
  return out;
}
function manychatFields(): { manychat_contact_id?: string } {
  const id = getCookie("fcs_mc_id");
  return id && /^\d{1,20}$/.test(id) ? { manychat_contact_id: id } : {};
}

// ─── Verified account provisioning (mirrors DownloadApp.createTrialProfileVerified) ──
// Success = HTTP ok AND action in {created, resent}. A browser fetch resolves even on HTTP 500,
// so res.ok is checked explicitly. Idempotent server-side, so retrying is safe.
async function createTrialProfileVerified(value: string): Promise<{ ok: boolean; otlToken: string | null }> {
  const body = JSON.stringify({
    email: value,
    anon_id: getCookie("fcs_anon"),
    ...articleFields(),
    ...sourceFields(),
    ...clickIdFields(),
    ...metaMatchKeys(),
    ...manychatFields(),
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(CREATE_TRIAL_PROFILE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const action = data && typeof data.action === "string" ? data.action : null;
        if (action === "created" || action === "resent") {
          const otlToken = data && typeof data.otl_token === "string" && data.otl_token ? data.otl_token : null;
          return { ok: true, otlToken };
        }
      }
    } catch (err) {
      console.error("[GetStarted] create-trial-profile attempt failed:", err);
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
  }
  return { ok: false, otlToken: null };
}

// Stash the one-time auto-login token so ThankYou.tsx can hand it to the app after Whop.
function stashOtl(token: string) {
  try {
    localStorage.setItem(PENDING_OTL_KEY, JSON.stringify({ token, ts: Date.now() }));
  } catch {
    // Storage blocked — the user falls back to the OTP / welcome-email sign-in, nothing breaks.
  }
}

// Background add to the AWeber main list (same list + web form as /lp/download), so an abandoner
// is a normal trial lead who gets trial nurture. Fire-and-forget, no-cors keepalive; never blocks.
function aweberAdd(name: string, email: string) {
  try {
    const params = new URLSearchParams();
    params.append("meta_web_form_id", "356574860");
    params.append("listname", "awlist6958674");
    params.append("meta_adtracking", "FCS_Direct_Buy_Upfront");
    params.append("meta_message", "1");
    params.append("name", name);
    params.append("email", email);
    fetch(AWEBER_ENDPOINT, { method: "POST", body: params, mode: "no-cors", keepalive: true }).catch(() => {});
  } catch {
    // Non-fatal
  }
}

export default function GetStarted() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState<PlanKey | null>(null);
  const [error, setError] = useState(false);

  const emailValid = /\S+@\S+\.\S+/.test(email.trim());

  async function choosePlan(plan: (typeof PLANS)[number]) {
    if (pending) return;
    const em = email.trim().toLowerCase();
    if (!emailValid) {
      setError(true);
      return;
    }
    setError(false);
    setPending(plan.key);

    // Add to AWeber first so a paid-intent lead is never lost, regardless of provisioning outcome.
    aweberAdd(name.trim(), em);

    const provisioned = await createTrialProfileVerified(em);
    if (provisioned.ok) {
      if (provisioned.otlToken) stashOtl(provisioned.otlToken);
      // Bare Whop checkout — no email param (Whop cannot accept one). Mimics Checkout.tsx.
      window.location.assign(plan.whopUrl);
    } else {
      setPending(null);
      setError(true);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col" style={{ fontFamily: "Inter, sans-serif" }}>
      {/* Header — matches /lp/download */}
      <header className="w-full bg-white border-b border-slate-200 py-2 md:py-3 px-4 md:px-5">
        <div className="max-w-3xl mx-auto flex items-center gap-2.5 min-w-0">
          <img src={logo} alt="The Foot Capacity System" className="h-8 md:h-9 w-auto" />
          <p className="font-bold text-slate-900 text-sm sm:text-base leading-tight">Foot Capacity System</p>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-6 py-10">
        {/* Hero */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-7 md:px-8 md:py-8 mb-4 text-center">
          <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 leading-tight mb-3">
            Start today — choose your plan.
          </h1>
          <p className="text-slate-600 text-base md:text-lg leading-relaxed max-w-xl mx-auto">
            Enter your name and email, choose a plan, and you'll go straight into the app to build your
            recovery plan with Dr. Jonathan — no free-trial wait.
          </p>
          <p className="text-slate-500 text-sm mt-3">
            Prefer to try it free first? <a href="/lp/download" className="text-blue-600 font-semibold hover:underline">Start with 7 free check-ins</a>.
          </p>
        </div>

        {/* Name + email */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-6 md:px-8 md:py-7 mb-4">
          <div className="space-y-3 max-w-md mx-auto">
            <div className="relative">
              <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
              </svg>
              <input
                type="text"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="First name"
                autoComplete="given-name"
                className="w-full pl-10 pr-4 py-4 rounded-xl border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div className="relative">
              <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" />
              </svg>
              <input
                type="email"
                name="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (error) setError(false); }}
                placeholder="Email address"
                autoComplete="email"
                className="w-full pl-10 pr-4 py-4 rounded-xl border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <p className="text-slate-500 text-xs text-center leading-relaxed">
              Use this same email at checkout so your payment links to your account.
            </p>
            {error && (
              <p className="text-red-600 text-sm text-center font-medium">
                {emailValid
                  ? "Something went wrong creating your account. Please try again."
                  : "Please enter a valid email address above, then choose a plan."}
              </p>
            )}
          </div>
        </div>

        {/* Plan cards */}
        <div className="space-y-3">
          {PLANS.map((plan) => (
            <div key={plan.key} className="bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-6 md:px-8 md:py-7">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2 mb-1">
                    <p className="text-slate-900 font-extrabold text-lg">{plan.name}</p>
                    <p className="text-slate-900 font-extrabold text-lg">{plan.price}</p>
                    <span className="text-slate-500 text-sm">{plan.period}</span>
                  </div>
                  <p className="text-slate-600 text-sm leading-relaxed">{plan.blurb}</p>
                </div>
                <button
                  type="button"
                  onClick={() => choosePlan(plan)}
                  disabled={pending !== null}
                  className="shrink-0 bg-blue-600 hover:bg-blue-700 text-white font-bold text-base px-6 py-3.5 rounded-xl transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {pending === plan.key ? "Creating your account…" : `Choose ${plan.name} →`}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Reassurance */}
        <div className="flex items-center justify-center gap-2 py-6">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <p className="text-slate-400 text-xs text-center">
            Secure checkout processed by Whop. 30-day money-back guarantee on every plan.
          </p>
        </div>
      </main>

      {/* Footer */}
      <div className="border-t border-slate-200 bg-white py-6 px-6 text-center">
        <p className="text-slate-400 text-xs">
          &copy; {new Date().getFullYear()} The Foot Capacity System &middot;{" "}
          <a href="/privacy-policy" className="hover:underline">Privacy Policy</a>
          {" "}&middot;{" "}
          <a href="/terms-of-service" className="hover:underline">Terms</a>
        </p>
      </div>
    </div>
  );
}
