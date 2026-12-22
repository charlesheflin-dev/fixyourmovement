import { useState, useEffect, useSyncExternalStore } from "react";
import {
  FunnelShell,
  FunnelHero,
  SavedProgressPanel,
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

// ARCHIVED (2026-12-22): the ORIGINAL /checkout — the 3-step upsell wizard, kept live at /checkout-legacy
//   so it can be restored if the new single-view chooser (Checkout.tsx) is pulled back. This is the exact
//   page that was live at /checkout before the redesign; to bring it back, point the /checkout route at
//   this component in App.tsx. Do NOT evolve this file — it is a frozen snapshot.
//
// /checkout — 3-step upsell wizard (SPEC-checkout-upsell-funnel-and-comms §6).
//   offer ($47/mo) -> upsell97 (add Dr-J messaging?) -> lifetime (own it for life?) -> Whop.
// Plans: $47/mo + $297 lifetime = NO doctor messaging; $97/mo + $497 lifetime = messaging.

const WORKER_URL = "https://fcs-archetype-worker.charles-heflin.workers.dev";

const PLAN_URLS = {
  "47mo": "https://whop.com/checkout/plan_89RParoVzvYz8",
  "97mo": "https://whop.com/checkout/plan_myAABQ8dqq8W3",
  "297life": "https://whop.com/checkout/plan_oJj9EDt0XArGD",
  "497life": "https://whop.com/checkout/plan_QSKUiZJdvkf1E",
} as const;

type PlanKey = keyof typeof PLAN_URLS;
type Step = "offer" | "upsell97" | "lifetime";
type Monthly = "base47" | "plus97";

// Analytics can NEVER block navigation: any gtag failure is swallowed.
function track(event: string, label?: string) {
  try {
    window.gtag?.("event", event, {
      event_category: "conversion",
      ...(label ? { event_label: label } : {}),
    });
  } catch {
    /* GA4 failure must not stop the checkout redirect */
  }
}

// Cold vs. trial-finisher audience for the step-1 hero (AI-discoverability item 20, 2026-11-16).
// /checkout was built for people who just finished the 7 free check-ins (they arrive from /results,
// the trial-results email, or AWeber emails: same-site or EMPTY referrer). A visitor is treated as
// COLD only when we know it: ?source=hsa (the /hsa-fsa page link) or a referrer from another site
// (search, AI answers, social). Everyone else keeps the approved trial-finisher copy unchanged.
// The server/prerender snapshot is the trial copy, so hydration matches the prerendered HTML and a
// cold visitor switches to the neutral hero right after hydration (no hydration error).
function isColdVisitor(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get("source") === "hsa") return true;
    const ref = document.referrer;
    if (!ref) return false;
    const host = new URL(ref).hostname;
    return !(host === "fixyourmovement.com" || host.endsWith(".fixyourmovement.com"));
  } catch {
    return false;
  }
}
const noSubscribe = () => () => {};

export default function CheckoutLegacy() {
  const cold = useSyncExternalStore(noSubscribe, isColdVisitor, () => false);
  const [step, setStep] = useState<Step>("offer");
  // The $97 answer. null = not yet chosen (start, or after Back from the lifetime step).
  // The lifetime offer is DERIVED from this on every render — never stored.
  const [monthly, setMonthly] = useState<Monthly | null>(null);

  // Steps swap content within one route, so reset scroll on every step change
  // (forward and Back). Purely visual — no analytics, no flow changes.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  useEffect(() => {
    try {
      const match = document.cookie.split("; ").find((c) => c.startsWith("fcs_email="));
      if (!match) return;
      const email = decodeURIComponent(match.split("=")[1]);
      if (!email) return;
      fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, checkout_tag: "checkout_visited" }),
      }).catch(() => {});
    } catch {}
  }, []);

  // Final redirect: keep the checkout_click event (label checkout_bridge_<plan>).
  function goToWhop(plan: PlanKey) {
    track("checkout_click", `checkout_bridge_${plan}`);
    window.location.assign(PLAN_URLS[plan]);
  }

  // Back navigation — emits NO GA4 events (only forward choices are tracked).
  function goBack() {
    if (step === "upsell97") {
      setStep("offer");
    } else if (step === "lifetime") {
      // Clear the $97 answer so the member must re-choose; the lifetime offer is then
      // recomputed from the NEW answer on the next forward step.
      setMonthly(null);
      setStep("upsell97");
    }
  }

  function chooseUpsell97(yes: boolean) {
    track(yes ? "upsell_97_yes" : "upsell_97_no");
    setMonthly(yes ? "plus97" : "base47");
    setStep("lifetime");
  }

  const lifetime = monthly === "plus97"
    ? { plan: "497life" as PlanKey, price: "$497", body: "One payment. Keeps direct doctor messaging." }
    : { plan: "297life" as PlanKey, price: "$297", body: "One payment." };

  function chooseLifetime(yes: boolean) {
    if (monthly === null) {
      // Defensive: the lifetime step needs a $97 answer — send them back to choose.
      setStep("upsell97");
      return;
    }
    track(yes ? "lifetime_yes" : "lifetime_no");
    if (yes) {
      goToWhop(lifetime.plan);
    } else {
      goToWhop(monthly === "plus97" ? "97mo" : "47mo");
    }
  }

  // ── Step 1 ($47 offer) — approved mockup + approved copy (2026-10-30). ──
  // CTA keeps the existing step-advance handler: it moves to Step 2 and does NOT
  // redirect to Whop or charge anything. No analytics added (unchanged behavior).
  if (step === "offer") {
    return (
      <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
        <FunnelShell>
          {cold ? (
            // Cold-visitor hero — PENDING CHARLES APPROVAL (2026-11-16).
            <FunnelHero
              eyebrow="THE FOOT CAPACITY SYSTEM"
              title="Your At-Home Recovery Plan Starts Here."
              body="A guided program from Dr. Jonathan Schutza to rebuild foot and ankle strength from home, about 15 minutes a day, one check-in at a time."
            />
          ) : (
            <FunnelHero
              eyebrow="YOUR RECOVERY ROADMAP CONTINUES"
              title="Seven Check-Ins Down. Your Recovery Is Just Getting Started."
              body="You've put in the work and seen your progress. Now keep building the strength and confidence to get back to the life you love."
            />
          )}
          {!cold && (
            <SavedProgressPanel
              heading="Your progress is saved."
              body="Every exercise, pain score, and check-in you've logged is saved and ready when you are."
              closing="No starting over. Pick up right where you left off."
            />
          )}
          <OfferCard
            ribbon={cold ? "START YOUR RECOVERY" : "CONTINUE YOUR RECOVERY"}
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
            ctaLabel={cold ? "Start My Recovery for $47/month" : "Continue My Recovery for $47/month"}
            onCta={() => setStep("upsell97")}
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

  // ── Step 2 ($97 ownership upsell) — approved mockup + approved copy (2026-10-30). ──
  // Restyle + relabel only. Accept -> chooseUpsell97(true) (upsell_97_yes, $497 next);
  // decline link -> chooseUpsell97(false) (upsell_97_no, $297 next) — a FORWARD choice;
  // ← Back -> goBack() (Step 1, no analytics). No Whop redirect or charge on this step.
  if (step === "upsell97") {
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

  // ── Step 3, $297 branch (declined $97) — approved mockup + approved copy (2026-10-30). ──
  // Branch = the existing derived `lifetime` selector (unchanged). Restyle + relabel only:
  // CTA -> chooseLifetime(true), decline link -> chooseLifetime(false) (both TERMINAL Whop
  // redirects, unchanged), ← Back -> goBack() (Step 2 + clears the $97 answer). The $497
  // branch renders below. No bottom disclosure here (pending owner OK).
  if (step === "lifetime" && lifetime.plan === "297life") {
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

  // ── Step 3, $497 branch (accepted $97) — approved mockup + approved copy (2026-10-30). ──
  // Every earlier view returned above, so this is step "lifetime" with lifetime.plan
  // "497life" (the existing derived selector, unchanged). Restyle + relabel only:
  // CTA -> chooseLifetime(true) (lifetime_yes, $497 Whop), decline link -> chooseLifetime(false)
  // (lifetime_no, $97/mo Whop — keeps $97, not $47); both TERMINAL, unchanged.
  // ← Back -> goBack() (Step 2 + clears the $97 answer).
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
