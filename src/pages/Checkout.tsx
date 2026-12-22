import { useEffect, useSyncExternalStore } from "react";
import {
  FunnelShell,
  FunnelHero,
  SavedProgressPanel,
  HsaFsaStrip,
  GuaranteeCard,
  PlanDisclosure,
} from "@/components/checkout/OfferPieces";
import { TierComparison } from "@/components/checkout/TierComparison";
import { ComebackExplainer } from "@/components/checkout/Comeback";
import { TierCarousel, type PlanKey } from "@/components/checkout/TierCarousel";

// /checkout — single-view chooser (FCS Plans & Pricing spec, 2026-12-22; replaces the old 3-step wizard).
//   TOP: a compact at-a-glance overview of all four tiers + the "Two Reasons to Go Premium" banner
//        (TierComparison), then the full FCS Comeback Program explainer (ComebackExplainer).
//   BELOW: the one-at-a-time plan chooser (TierCarousel) — $47, $97, $297, $497 — each tier's CTA routes
//          straight to its Whop plan via goToWhop.
// Plans: $47/mo + $297 lifetime = NO doctor messaging; $97/mo + $497 lifetime = messaging + Comeback.

const WORKER_URL = "https://fcs-archetype-worker.charles-heflin.workers.dev";

const PLAN_URLS = {
  "47mo": "https://whop.com/checkout/plan_89RParoVzvYz8",
  "97mo": "https://whop.com/checkout/plan_myAABQ8dqq8W3",
  "297life": "https://whop.com/checkout/plan_oJj9EDt0XArGD",
  "497life": "https://whop.com/checkout/plan_QSKUiZJdvkf1E",
} as const satisfies Record<PlanKey, string>;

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

// Cold vs. trial-finisher audience for the hero (AI-discoverability item 20, 2026-11-16).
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

export default function Checkout() {
  const cold = useSyncExternalStore(noSubscribe, isColdVisitor, () => false);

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

  // A tier CTA was chosen: fire the per-tier "select" event, keep the checkout_click event, then
  // redirect to that plan's Whop checkout. Both events are non-blocking (track swallows failures).
  function goToWhop(plan: PlanKey) {
    track("select", `tier_${plan}`);
    track("checkout_click", `checkout_bridge_${plan}`);
    window.location.assign(PLAN_URLS[plan]);
  }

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

        <TierComparison />
        <ComebackExplainer />
        <h2 className="mt-8 mb-1 text-center text-slate-900 text-[22px] sm:text-[26px] font-extrabold leading-tight tracking-tight">
          Choose Your Recovery Plan
        </h2>
        <TierCarousel onSelect={goToWhop} />

        <HsaFsaStrip />
        <GuaranteeCard />
        <PlanDisclosure>
          Includes the full FCS program and the AI Coach. Direct personal messaging with Dr. Jonathan is available for the first 6 months on the $97 and $497 plans.
        </PlanDisclosure>
      </FunnelShell>
    </div>
  );
}
