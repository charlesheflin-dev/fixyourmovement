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
  PlanHeader,
  CardDivider,
  SectionEyebrow,
  InsetPanel,
  FeatureIntro,
  FeatureRows,
  BenefitChecklist,
  PaymentSummary,
  PrimaryCta,
  ReassuranceLines,
  IconPlanHeader,
  IconInsetPanel,
  PriceComparison,
  CenteredNote,
  FeaturePanel,
  InsetNote,
  BookCompanionPanel,
  TitledChecklist,
} from "@/components/checkout/OfferPieces";

// /get-started — OPTIONAL "pay up front" path (SPEC-pay-upfront-direct-buy.md).
// Unlinked by design: no inbound <Link> anywhere; placement is decided later. It does NOT replace
// the free-trial flow — it is the same production machinery with the order changed.
//
// Two phases:
//   1. Email/name GATE (Charles's Steps 1-2): capture email -> create-trial-profile makes a trial
//      account (is_trial=true) and mints a one-time auto-login token (otl), stashed in localStorage.
//   2. COMPARE-ALL-PLANS page (Charles 2026-12-15): all four plans ($47 / $97 / $297 / $497) shown
//      at once as full benefit cards in the /checkout look, so an upfront buyer sees every option
//      before choosing. The cards reuse /checkout's shared OfferPieces building blocks and copy;
//      each has its own "Choose" CTA -> the BARE Whop checkout URL (Whop cannot accept an email
//      param). NOTE: this page is NOT the /checkout upsell wizard — it is a flat comparison, so the
//      $97/$497 bodies are composed here from the shared pieces (no Back/Decline steps). The copy is
//      mirrored from components/checkout/OfferCompositions.tsx; keep the two in step if that changes.
//
// Payment fires whop-webhook, which flips the now-existing profile to is_trial=false BY EMAIL MATCH;
// Whop then redirects to /thank-you, which carries the stashed otl onto its app button -> the app
// consumes fcs_otl at /install (Landing.tsx) and auto-logs the paid user in, same session.
// Checkout.tsx is untouched; this reuses its shared offer components only.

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
type Phase = "email" | "plans";

// Resilience Library line — mirrored from OfferCompositions.tsx so the $97 and $497 cards read the
// same as /checkout.
const LIBRARY_TITLE = "Foot Resilience Library";
const LIBRARY_BODY =
  "Continue building strength, mobility, and confidence beyond your initial recovery with an expanding collection of guided video resources. Included when it becomes available.";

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

  const emailValid = /\S+@\S+\.\S+/.test(email.trim());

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
      setPhase("plans");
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

  // ── Phase 1: COMPARE ALL PLANS — all four cards in the /checkout look, each with its own CTA. ──
  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
      <FunnelShell>
        <FunnelHero
          eyebrow="CHOOSE YOUR PLAN"
          title="Choose the Plan That Fits You."
          body="Every plan includes the full FCS recovery program and your AI Coach. Compare them below and choose the one that's right for you."
        />

        {/* ── $47 Recovery (monthly) ── */}
        <OfferCard
          ribbon="MONTHLY ACCESS"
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
          ctaLabel="Choose $47/month"
          onCta={() => goToWhop("47mo")}
          reassurance={[
            "No long-term commitment. Secure checkout.",
            "Cancel anytime, right inside the app.",
          ]}
        />

        {/* ── $97 Ownership (6 payments -> lifetime) — mirrors /checkout's Ownership97Offer, no decline ── */}
        <OfferCardFrame ribbon="YOUR PATH TO LIFETIME ACCESS">
          <PlanHeader title="Your Ownership Plan" price="$97" period="per month" />
          <div className="mt-5">
            <InsetPanel
              heading={<TwoLines first="Your Feet Change." second="FCS Responds." />}
              body="Heel pain can return, even after you're feeling better. If it does, simply log back in and record your pain. FCS responds with exercises based on your current symptoms, building on your saved recovery history."
            />
          </div>
          <CardDivider />
          <FeatureIntro
            eyebrow="PLUS, FOR YOUR FIRST 6 MONTHS"
            heading={<TwoLines first="Questions?" second="Ask the Person Who Built FCS." />}
            body="Wondering about an exercise, a recovery phase, or why the program works the way it does? Dr. Jonathan can explain the thinking behind FCS, helping you move forward with greater confidence."
          />
          <FeatureRows
            rows={[
              { icon: "message", label: "Two-way communication inside FCS" },
              { icon: "mic", label: "Personal voice replies from Dr. Jonathan" },
            ]}
          />
          <CardDivider />
          <BookCompanionPanel closing="Included at no extra cost." />
          <div className="mt-5">
            <TitledChecklist items={[{ title: LIBRARY_TITLE, body: LIBRARY_BODY }]} />
          </div>
          <CardDivider />
          <SectionEyebrow>YOUR OWNERSHIP BENEFITS</SectionEyebrow>
          <BenefitChecklist
            items={[
              "Lifetime FCS access after 6 payments",
              "Pain-responsive exercises whenever you need them",
              "The AI Coach stays with you",
              "Future FCS program updates included",
              "Continued access to your exclusive Recovery Companion",
              "Access to the Foot Resilience Library when available",
            ]}
          />
          <PaymentSummary
            headline="$97/month × 6"
            total="Total investment: $582"
            note="Then lifetime FCS access, with no more monthly fees."
          />
          <PrimaryCta label="Choose $97/month" onClick={() => goToWhop("97mo")} />
          <ReassuranceLines
            lines={[
              "Secure checkout. Cancel anytime, right inside the app.",
              "Lifetime access requires all 6 monthly payments.",
            ]}
          />
        </OfferCardFrame>

        {/* ── $297 Lifetime (one-time) — mirrors /checkout's $297 branch, no decline ── */}
        <OfferCardFrame ribbon="ONE-TIME LIFETIME">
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
          <PrimaryCta label="Choose $297 Lifetime" onClick={() => goToWhop("297life")} />
          <ReassuranceLines
            lock={false}
            lines={[
              "One payment. Secure checkout. No recurring fees.",
              "Includes the AI Coach, not direct personal communication with Dr. Jonathan.",
            ]}
          />
        </OfferCardFrame>

        {/* ── $497 Premium Lifetime (one-time) — mirrors /checkout's Premium497Offer, no hero/decline ── */}
        <OfferCardFrame ribbon="SAVE $85 ON LIFETIME ACCESS">
          <IconPlanHeader
            title="Premium Lifetime"
            support="One payment. Yours for life."
            price="$497"
            period="one time"
          />
          <div className="mt-5 mb-6">
            <PriceComparison
              heading="Same Benefits. Lower Total Cost."
              left={{ label: "$97 × 6", amount: "$582", note: "Ownership plan" }}
              right={{ label: "Pay once", amount: "$497", note: "Premium Lifetime" }}
              savings="You Save $85"
            />
          </div>
          <SectionEyebrow>EVERYTHING INCLUDED</SectionEyebrow>
          <TitledChecklist
            items={[
              { title: "Lifetime FCS Access", body: "Your adaptive recovery program and future updates, without ongoing monthly fees." },
              { title: "6 Months of Personal Communication", body: "Two-way communication and personal voice replies from Dr. Jonathan." },
              {
                title: "Exclusive Recovery Companion",
                body: "Dr. Jonathan's Member Edition ebook, 10 written appointments, 15 companion videos, and the bonus Return to Barefoot series.",
              },
              { title: LIBRARY_TITLE, body: LIBRARY_BODY },
              { title: "Your AI Coach", body: "Continued guidance inside FCS, with your saved recovery history." },
            ]}
          />
          <CardDivider />
          <FeaturePanel
            eyebrow="AN EARLY-ADOPTER BENEFIT"
            heading="Help Shape What's Next."
            paragraphs={[
              "Your FCS program focuses on plantar fasciitis recovery. Our upcoming Foot Resilience Library will take you beyond Phase 3, with resources designed to maintain strength, build resilience, and help you stay active doing the things you love.",
              "You'll be among the first invited to explore it, share your experiences, and help shape what we build. Your lifetime access to the new library is included at no additional charge.",
            ]}
            checks={[
              "Early previews and opportunities to share your ideas",
              "Grandfathered Foot Resilience Library access at no additional charge",
            ]}
          />
          <InsetNote>
            Premium Lifetime pricing will start at $697 when the Foot Resilience Library launches. As an early member, your $497 purchase includes the library at no additional charge.
          </InsetNote>
          <PrimaryCta label="Choose $497 Premium Lifetime" onClick={() => goToWhop("497life")} />
          <ReassuranceLines
            lock={false}
            lines={[
              "One secure payment. No monthly fees.",
              "Direct communication with Dr. Jonathan lasts 6 months.",
            ]}
          />
        </OfferCardFrame>

        <HsaFsaStrip />
        <GuaranteeCard />
        <PlanDisclosure>
          Direct communication with Dr. Jonathan is available for the first 6 months on the $97 Ownership and $497 Premium Lifetime plans and is limited to program-related guidance. The $47 and $297 plans include the AI Coach, not direct personal messaging.
        </PlanDisclosure>
        <PlanDisclosure>
          Lifetime access on the $97 Ownership plan requires all six monthly payments. If you cancel before completing ownership, in-app access to FCS and its exclusive member resources, including the Member Edition ebook, ends when your paid access expires.
        </PlanDisclosure>
      </FunnelShell>
    </div>
  );
}
