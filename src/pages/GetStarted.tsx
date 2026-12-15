import { useEffect, useState } from "react";
import {
  FunnelShell,
  FunnelHero,
  OfferCard,
  HsaFsaStrip,
  GuaranteeCard,
  PlanDisclosure,
  TwoLines,
  OfferCardFrame,
  CardDivider,
  SectionEyebrow,
  BenefitChecklist,
  PrimaryCta,
  ReassuranceLines,
  DeclineLink,
  IconPlanHeader,
  IconInsetPanel,
  PriceComparison,
  CenteredNote,
} from "@/components/checkout/OfferPieces";
import { Ownership97Offer, Premium497Offer } from "@/components/checkout/OfferCompositions";

// /get-started — OPTIONAL "pay up front" path (SPEC-pay-upfront-direct-buy.md).
// Unlinked by design: no inbound <Link> anywhere; placement is decided later. It does NOT replace
// the free-trial flow — it is the same production machinery with the order changed.
//
// It EXACTLY MIMICS /checkout's benefit wizard (Charles 2026-12-15), preceded by an email/name
// gate that is Charles's Steps 1-2: capture the email -> create-trial-profile makes a trial account
// (is_trial=true) and mints a one-time auto-login token (otl), which we stash in localStorage.
// Then the identical /checkout upsell wizard runs (offer $47 -> upsell $97 -> lifetime $297/$497),
// reusing the same OfferPieces / OfferCompositions so every plan shows its full benefits. Each
// terminal CTA goes to the BARE Whop checkout URL (Whop cannot accept an email param). Payment
// fires whop-webhook, which flips the now-existing profile to is_trial=false BY EMAIL MATCH; Whop
// then redirects to /thank-you, which carries the stashed otl onto its app button -> the app
// consumes fcs_otl at /install (Landing.tsx) and auto-logs the paid user in, same session.
// Checkout.tsx is untouched; this reuses its shared offer components.

const CREATE_TRIAL_PROFILE_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/create-trial-profile";
const AWEBER_ENDPOINT = "https://www.aweber.com/scripts/addlead.pl";

// localStorage key read by ThankYou.tsx after the Whop round-trip (clear-on-read + ~1h TTL there).
const PENDING_OTL_KEY = "fcs_pending_otl";

// Same plan IDs as Checkout.tsx. Bare Whop URLs — NO email param.
const PLAN_URLS = {
  "47mo": "https://whop.com/checkout/plan_89RParoVzvYz8",
  "97mo": "https://whop.com/checkout/plan_myAABQ8dqq8W3",
  "297life": "https://whop.com/checkout/plan_oJj9EDt0XArGD",
  "497life": "https://whop.com/checkout/plan_QSKUiZJdvkf1E",
} as const;

type PlanKey = keyof typeof PLAN_URLS;
type Phase = "email" | "offer" | "upsell97" | "lifetime";
type Monthly = "base47" | "plus97";

// Analytics can NEVER block navigation: any gtag failure is swallowed. Distinct getstarted_* labels
// keep this page's funnel separate from /checkout's.
function track(event: string, label?: string) {
  try {
    (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag?.("event", event, {
      event_category: "conversion",
      ...(label ? { event_label: label } : {}),
    });
  } catch {
    /* GA4 failure must not stop the flow */
  }
}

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
function attributionBody(email: string) {
  return {
    email,
    anon_id: getCookie("fcs_anon"),
    first_article: sanitizeSlug(getCookie("fcs_first_article")),
    last_article: sanitizeSlug(getCookie("fcs_last_article")),
    first_source: sanitizeSlug(getCookie("fcs_first_source")),
    last_source: sanitizeSlug(getCookie("fcs_last_source")),
    gclid_first: sanitizeSlug(getCookie("fcs_first_gclid")),
    gclid_last: sanitizeSlug(getCookie("fcs_last_gclid")),
    fbclid_first: sanitizeSlug(getCookie("fcs_first_fbclid")),
    fbclid_last: sanitizeSlug(getCookie("fcs_last_fbclid")),
    ga_client_id: sanitizeClientId(getCookie("fcs_ga_client_id")),
    ...(getCookie("_fbc") ? { _fbc: getCookie("_fbc") } : {}),
    ...(getCookie("_fbp") ? { _fbp: getCookie("_fbp") } : {}),
    ...(getCookie("fcs_mc_id") && /^\d{1,20}$/.test(getCookie("fcs_mc_id") || "")
      ? { manychat_contact_id: getCookie("fcs_mc_id") }
      : {}),
  };
}

// Verified account provisioning (mirrors DownloadApp.createTrialProfileVerified). Success = HTTP ok
// AND action in {created, resent}. A browser fetch resolves even on HTTP 500, so res.ok is checked
// explicitly. Idempotent server-side, so retrying is safe.
async function createTrialProfileVerified(email: string): Promise<{ ok: boolean; otlToken: string | null }> {
  const body = JSON.stringify(attributionBody(email));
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

// Background add to the AWeber main list (same list + web form as /lp/download), so an abandoner is
// a normal trial lead who gets trial nurture. Fire-and-forget, no-cors keepalive; never blocks.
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
  const [phase, setPhase] = useState<Phase>("email");

  // Email gate (Steps 1-2).
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [provisionError, setProvisionError] = useState(false);

  // Wizard state — mirrors Checkout.tsx. The $97 answer; null = not yet chosen (start, or after
  // Back from the lifetime step). The lifetime offer is DERIVED from this on every render.
  const [monthly, setMonthly] = useState<Monthly | null>(null);

  const emailValid = /\S+@\S+\.\S+/.test(email.trim());

  // Reset scroll on every phase change (forward and Back). Purely visual.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (!emailValid) {
      setProvisionError(true);
      return;
    }
    const em = email.trim().toLowerCase();
    setProvisionError(false);
    setSubmitting(true);
    track("getstarted_email_submitted");

    // Add to AWeber first so a paid-intent lead is never lost, regardless of provisioning outcome.
    aweberAdd(name.trim(), em);

    const provisioned = await createTrialProfileVerified(em);
    if (provisioned.ok) {
      if (provisioned.otlToken) stashOtl(provisioned.otlToken);
      track("getstarted_account_created");
      setSubmitting(false);
      setPhase("offer");
    } else {
      track("getstarted_provision_failed");
      setSubmitting(false);
      setProvisionError(true);
    }
  }

  // Final redirect — bare Whop URL (no email param), exactly like Checkout.tsx's goToWhop.
  function goToWhop(plan: PlanKey) {
    track("getstarted_click", `getstarted_bridge_${plan}`);
    window.location.assign(PLAN_URLS[plan]);
  }

  // Back navigation within the wizard — emits NO GA4 events (only forward choices are tracked).
  function goBack() {
    if (phase === "upsell97") {
      setPhase("offer");
    } else if (phase === "lifetime") {
      // Clear the $97 answer so the member must re-choose; the lifetime offer is recomputed from
      // the NEW answer on the next forward step.
      setMonthly(null);
      setPhase("upsell97");
    }
  }

  function chooseUpsell97(yes: boolean) {
    track(yes ? "getstarted_upsell_97_yes" : "getstarted_upsell_97_no");
    setMonthly(yes ? "plus97" : "base47");
    setPhase("lifetime");
  }

  const lifetime = monthly === "plus97"
    ? { plan: "497life" as PlanKey }
    : { plan: "297life" as PlanKey };

  function chooseLifetime(yes: boolean) {
    if (monthly === null) {
      // Defensive: the lifetime step needs a $97 answer — send them back to choose.
      setPhase("upsell97");
      return;
    }
    track(yes ? "getstarted_lifetime_yes" : "getstarted_lifetime_no");
    if (yes) {
      goToWhop(lifetime.plan);
    } else {
      goToWhop(monthly === "plus97" ? "97mo" : "47mo");
    }
  }

  // ── Phase 0: EMAIL + NAME GATE (Charles's Steps 1-2) ──────────────────────────
  if (phase === "email") {
    return (
      <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
        <FunnelShell>
          <FunnelHero
            eyebrow="THE FOOT CAPACITY SYSTEM"
            title="Start Today — Create Your Account."
            body="Enter your name and email to create your account. Next you'll choose your plan and check out, then go straight into the app to build your recovery plan with Dr. Jonathan."
          />

          <section className="relative mt-3 rounded-[18px] border-2 border-blue-600 bg-white px-4 max-[359px]:px-3.5 pt-6 pb-5 sm:px-6">
            <form onSubmit={handleEmailSubmit} className="space-y-3">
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
                  onChange={(e) => { setEmail(e.target.value); if (provisionError) setProvisionError(false); }}
                  placeholder="Email address"
                  autoComplete="email"
                  className="w-full pl-10 pr-4 py-4 rounded-xl border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <p className="text-slate-500 text-[13px] text-center leading-snug">
                Use this same email at checkout so your payment links to your account.
              </p>

              {provisionError && (
                <p className="text-red-600 text-sm text-center font-medium">
                  {emailValid
                    ? "Something went wrong creating your account. Please try again."
                    : "Please enter a valid email address above."}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full min-h-[54px] items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-center text-white text-base sm:text-lg font-bold leading-snug transition-colors hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2"
              >
                {submitting ? "Creating your account…" : <span>Continue<span aria-hidden="true">&nbsp;→</span></span>}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                No credit card to create your account. Your email stays private.
              </div>
            </form>
          </section>

          <PlanDisclosure>
            Prefer to try it free first?{" "}
            <a href="/lp/download" className="text-blue-600 font-semibold underline underline-offset-2 hover:text-blue-700">
              Start with 7 free check-ins
            </a>
            .
          </PlanDisclosure>
        </FunnelShell>
      </div>
    );
  }

  // ── Step 1 ($47 offer) — mirrors Checkout.tsx cold-visitor branch. CTA advances to Step 2. ──
  if (phase === "offer") {
    return (
      <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
        <FunnelShell>
          <FunnelHero
            eyebrow="YOUR RECOVERY PLAN"
            title="Your Recovery Plan Starts Here."
            body="A guided program from Dr. Jonathan Schutza to rebuild foot and ankle strength from home, about 15 minutes a day, one check-in at a time."
          />
          <OfferCard
            ribbon="START YOUR RECOVERY"
            title="Your Recovery Plan"
            support="The full FCS program with AI support."
            price="$47"
            period="per month"
            benefits={[
              "Complete 3-phase recovery program",
              "Daily guided exercises and video instruction",
              "Built-in guidance for flare-ups and tougher days",
              "Pain tracking and progress history",
              "The AI Coach for help with your program",
              "A plan that progresses with you",
            ]}
            ctaLabel="Start My Recovery for $47/month"
            onCta={() => setPhase("upsell97")}
            reassurance={[
              "No long-term commitment. Secure checkout.",
              "Cancel anytime, right inside the app.",
            ]}
          />
          <HsaFsaStrip />
          <GuaranteeCard />
          <PlanDisclosure>
            Includes the full FCS program and the AI Coach. Direct personal messaging with Dr. Jonathan is available through an upgraded plan.
          </PlanDisclosure>
        </FunnelShell>
      </div>
    );
  }

  // ── Step 2 ($97 ownership upsell) — mirrors Checkout.tsx. ──
  if (phase === "upsell97") {
    return (
      <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
        <FunnelShell>
          <button
            type="button"
            onClick={goBack}
            className="-mb-3 self-start min-h-[44px] -ml-1 px-1 text-slate-500 hover:text-slate-700 text-sm font-semibold rounded-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
          >
            ← Back
          </button>
          <FunnelHero
            eyebrow="BEFORE YOU CONTINUE, ONE MORE OPTION..."
            title={<TwoLines first="Six Payments." second="Then It's Yours to Keep." />}
            body="Secure lifetime access to your FCS Recovery Program, enjoy 6 months of personal communication with Dr. Jonathan, and unlock his exclusive Recovery Companion, all for just $50 more per month."
          />
          <Ownership97Offer
            ctaLabel="Choose My $97 Ownership Plan"
            onCta={() => chooseUpsell97(true)}
            reassurance={[
              "Secure checkout. Cancel anytime, right inside the app.",
              "Lifetime access requires all 6 monthly payments.",
            ]}
            declineLabel="No thanks, I'll keep my $47/month plan."
            onDecline={() => chooseUpsell97(false)}
          />
        </FunnelShell>
      </div>
    );
  }

  // ── Step 3, $297 branch (declined $97) — mirrors Checkout.tsx. ──
  if (phase === "lifetime" && lifetime.plan === "297life") {
    return (
      <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
        <FunnelShell>
          <button
            type="button"
            onClick={goBack}
            className="-mb-3 self-start min-h-[44px] -ml-1 px-1 text-slate-500 hover:text-slate-700 text-sm font-semibold rounded-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
          >
            ← Back
          </button>
          <FunnelHero
            eyebrow="YOUR LIFETIME OPTION"
            title={<TwoLines first="Take the Pressure Off" second="Your Recovery." />}
            body="Recovery takes time. You shouldn't feel rushed to make the most of your program before another monthly payment comes due. For $297, FCS is yours for life."
          />
          <OfferCardFrame ribbon="YOUR PATH TO LIFETIME ACCESS">
            <IconPlanHeader
              title="Your Lifetime FCS Plan"
              support="A complete recovery program yours for life."
              price="$297"
              period="one time"
            />
            <div className="mt-5 mb-6">
              <IconInsetPanel
                heading={<TwoLines first="No Rush." second="No Renewals." />}
                body="Follow your recovery program at the pace it was designed for. Keep building strength when you're feeling better. And if heel pain returns, your FCS program is ready whenever you are."
              />
            </div>
            <SectionEyebrow>YOURS FOR THE LONG HAUL</SectionEyebrow>
            <BenefitChecklist
              items={[
                "Complete FCS plantar fasciitis recovery program",
                "Exercises for recovery, strength, and ongoing maintenance",
                "Pain tracking, progress history, and the AI Coach",
                "Lifetime access with no recurring payments",
              ]}
            />
            <CardDivider />
            <SectionEyebrow>BY MONTH 7, LIFETIME COSTS LESS.</SectionEyebrow>
            <PriceComparison
              left={{ label: "$47 Monthly", amount: "$329", note: "7 monthly payments" }}
              right={{ label: "$297 Lifetime", amount: "$297", note: "One payment" }}
              footnote="And your lifetime access continues without another subscription charge."
            />
            <CenteredNote>
              As FCS expands, our pricing will increase. Secure lifetime access to the current plantar fasciitis program at today's $297 price.
            </CenteredNote>
            <PrimaryCta label="Choose My $297 Lifetime Plan" onClick={() => chooseLifetime(true)} />
            <ReassuranceLines
              lock={false}
              lines={[
                "One payment. Secure checkout. No recurring fees.",
                "Includes the AI Coach, not direct personal communication with Dr. Jonathan.",
              ]}
            />
            <DeclineLink label="No thanks, I'll keep my $47/month plan." onClick={() => chooseLifetime(false)} />
          </OfferCardFrame>
          <HsaFsaStrip />
          <GuaranteeCard />
        </FunnelShell>
      </div>
    );
  }

  // ── Step 3, $497 branch (accepted $97) — mirrors Checkout.tsx. ──
  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
      <FunnelShell>
        <button
          type="button"
          onClick={goBack}
          className="-mb-3 self-start min-h-[44px] -ml-1 px-1 text-slate-500 hover:text-slate-700 text-sm font-semibold rounded-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
        >
          ← Back
        </button>
        <Premium497Offer onChoose={() => chooseLifetime(true)} onDecline={() => chooseLifetime(false)} />
      </FunnelShell>
    </div>
  );
}
