import { useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import bookCover from "@/assets/member-edition-cover.webp";
import { ComebackCardPanel } from "./Comeback";

// Approved cover alt text (kept in step with OfferPieces' BOOK_COVER_ALT).
const BOOK_COVER_ALT =
  "Plantar Fasciitis: You Haven't Failed, Exclusive Member Edition by Dr. Jonathan Schutza, PT, DPT.";

// /checkout chooser — FOUR single-tier cards (one per plan), one in focus at a time. Content is the
// approved FCS Plans & Pricing spec (2026-12-22): $47 Recovery is UNCHANGED; $297 Lifetime, $97 Premium
// Ownership, and $497 Premium Lifetime are rebuilt to their approved mockups, with the FCS Comeback
// Program panel + the Member Edition ebook bonus on the two premium cards. No plan logic, SKU, price, or
// routing changes — CTAs still call the same per-plan Whop checkout. Order is fixed: $47, $97, $297, $497.
//
// ONE-AT-A-TIME CHOOSER: exactly one card is shown; left/right arrows (and the dots) move between plans.
//   The other three stay in the DOM but `hidden` (display:none) — no blur, no overlapping behind-card, so
//   a tall card can't bleed over the content below it. Pure useState — the first render (active = card 0)
//   is the correct static markup, identical on server + client, so it hydrates with no mismatch and the
//   prerenderer sees NO <script> (scripts/prerender.mjs rejects any). All four cards ship in the
//   prerendered HTML (the inactive three display:none but present), so every tier's copy stays crawlable.

export type PlanKey = "47mo" | "97mo" | "297life" | "497life";

// Carousel chrome metadata (order + the "2 of 4 · $X Name" label and dot aria-labels).
const CARD_META: { key: PlanKey; price: string; name: string }[] = [
  { key: "47mo", price: "$47", name: "Recovery Plan" },
  { key: "97mo", price: "$97", name: "Premium Ownership Plan" },
  { key: "297life", price: "$297", name: "Lifetime Plan" },
  { key: "497life", price: "$497", name: "Premium Lifetime Plan" },
];

// ---------------------------------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------------------------------

type Benefit = { label: string; detail?: string; strong?: boolean };

function BenefitList({ items }: { items: Benefit[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((f) => (
        <li key={f.label} className="grid grid-cols-[18px_minmax(0,1fr)] items-start gap-x-2.5">
          <Check className="mt-[2px] h-[18px] w-[18px] shrink-0 text-blue-600" strokeWidth={3} aria-hidden="true" />
          <span className="min-w-0">
            <span className={cn("block text-[14px] leading-snug", f.strong ? "font-bold text-slate-900" : "text-slate-700")}>
              {f.label}
            </span>
            {f.detail && <span className="mt-0.5 block text-[12px] font-semibold leading-tight text-blue-600">{f.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function CtaButton({ label, solid, onClick }: { label: string; solid: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "mt-5 flex w-full min-h-[52px] items-center justify-center rounded-xl px-3 py-3 text-center text-[15px] font-bold leading-snug transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2",
        solid
          ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-sm shadow-blue-900/25 hover:from-blue-700 hover:to-blue-600"
          : "border-2 border-blue-600 bg-white text-blue-600 hover:bg-blue-50",
      )}
    >
      <span>
        {label}
        <span aria-hidden="true">&nbsp;→</span>
      </span>
    </button>
  );
}

// The Member Edition ebook bonus box — shared by the $97 and $497 cards so they stay identical. The exact
// supplied cover art, uncropped (object-contain), with its approved alt text.
function EbookBonusPanel() {
  return (
    <div className="mt-5 grid grid-cols-[84px_minmax(0,1fr)] items-center gap-3.5 rounded-xl bg-blue-50 p-4 max-[359px]:grid-cols-[72px_minmax(0,1fr)] max-[359px]:p-3">
      <img
        src={bookCover}
        alt={BOOK_COVER_ALT}
        width={1024}
        height={1536}
        loading="lazy"
        className="h-auto w-full rounded-md object-contain shadow-md"
      />
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] leading-tight text-blue-600">Exclusive member bonus</p>
        <p className="mt-0.5 text-[15px] font-extrabold leading-tight text-slate-900">Your Personal Recovery Companion</p>
        <p className="mt-1 text-[12.5px] leading-snug text-slate-600">
          Member Edition ebook, 10 written appointments, 15 companion videos + the bonus Return to Barefoot series
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// $47 Recovery — UNCHANGED from the prior approved implementation (same bullets, note, CTA, styling).
// ---------------------------------------------------------------------------------------------------

const RECOVERY_BENEFITS: Benefit[] = [
  { label: "Complete 3-phase recovery program" },
  { label: "Daily guided exercises and video instruction" },
  { label: "Built-in guidance for flare-ups and tougher days" },
  { label: "Pain tracking and progress history" },
  { label: "The AI Coach to guide your program" },
  { label: "A plan that keeps progressing with you" },
];

function RecoveryCard({ onSelect }: { onSelect: (plan: PlanKey) => void }) {
  return (
    <div className="flex h-full flex-col rounded-2xl border-2 border-slate-200 bg-white p-5 max-[359px]:p-4 shadow-sm">
      <div className="text-center">
        <p className="flex items-baseline justify-center gap-1.5 leading-none">
          <span className="text-[40px] max-[359px]:text-[34px] font-extrabold tracking-tight text-blue-600">$47</span>
        </p>
        <p className="mt-1.5 text-[13px] leading-tight text-slate-500">per month</p>
        <p className="mt-2 text-[18px] font-bold leading-tight text-slate-900">Recovery Plan</p>
      </div>
      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-center text-[12px] font-semibold leading-snug text-slate-500">
        Billed monthly — cancel anytime
      </p>
      <div className="mt-4 flex-1">
        <BenefitList items={RECOVERY_BENEFITS} />
      </div>
      <CtaButton label="Choose $47/mo" solid={false} onClick={() => onSelect("47mo")} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// $297 Lifetime
// ---------------------------------------------------------------------------------------------------

const LIFETIME_BENEFITS: Benefit[] = [
  { label: "Complete FCS plantar fasciitis recovery program" },
  { label: "Guided exercises, pain tracking, and flare-up support" },
  { label: "Personalized progression and saved recovery history" },
  { label: "Ask Dr. Jonathan AI for program support" },
  { label: "Lifetime access with no recurring payments" },
];

function LifetimeCard({ onSelect }: { onSelect: (plan: PlanKey) => void }) {
  return (
    <div className="flex h-full flex-col rounded-2xl border-2 border-slate-200 bg-white p-5 max-[359px]:p-4 shadow-sm">
      <div className="text-center">
        <p className="text-[46px] max-[359px]:text-[38px] font-extrabold leading-none tracking-tight text-blue-600">$297</p>
        <p className="mt-1.5 text-[13px] leading-tight text-slate-500">one time</p>
        <p className="mt-2 text-[19px] font-extrabold leading-tight text-slate-900">Lifetime Plan</p>
      </div>
      <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-center text-[13px] font-bold leading-snug text-blue-900">
        One payment. FCS for life.
      </p>
      <p className="mt-3 text-center text-[13.5px] leading-snug text-slate-600">
        If you want the Foot Capacity System for the long haul without monthly payments, this plan gives you
        lifetime access to the plantar fasciitis recovery program you know today.
      </p>
      <div className="mt-4 flex-1">
        <BenefitList items={LIFETIME_BENEFITS} />
      </div>
      <div className="mt-4 flex items-start gap-3 rounded-xl bg-blue-50 p-3.5">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" strokeWidth={2.25} aria-hidden="true" />
        <p className="text-[12.5px] font-semibold leading-snug text-slate-700">
          Includes Ask Dr. Jonathan AI. Direct personal messaging with Dr. Jonathan and the FCS Comeback
          Program are exclusive to the premium plans.
        </p>
      </div>
      <CtaButton label="Choose My $297 Lifetime Plan" solid onClick={() => onSelect("297life")} />
      <p className="mt-2 text-center text-[12px] leading-snug text-slate-500">One secure payment. No recurring charges.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// $97 Premium Ownership + $497 Premium Lifetime — same structure, shared component, differ only in the
// price header, the blue pricing banner, one lifetime-access benefit line, and the CTA.
// ---------------------------------------------------------------------------------------------------

const PREMIUM_BENEFITS: Benefit[] = [
  { label: "Complete 3-phase recovery program" },
  { label: "Daily guided exercises and video instruction" },
  { label: "Built-in guidance for flare-ups and tougher days" },
  { label: "Pain tracking and progress history" },
  { label: "The AI Coach stays with you" },
];

type PremiumConfig = {
  planKey: PlanKey;
  price: string;
  subprice: string;
  title: string;
  banner: ReactNode;
  lifetimeBenefit: string; // the post-Comeback lifetime-access line (differs $97 vs $497)
  ctaLabel: string;
};

const OWNERSHIP_97: PremiumConfig = {
  planKey: "97mo",
  price: "$97",
  subprice: "/mo × 6",
  title: "Premium Ownership Plan",
  banner: (
    <span className="block text-[13.5px] font-bold leading-snug">
      6 payments of $97 ($582 total). Own FCS after all 6 payments.
    </span>
  ),
  lifetimeBenefit: "Lifetime FCS access after all 6 payments are completed.",
  ctaLabel: "Choose $97/mo Plan",
};

const PREMIUM_497: PremiumConfig = {
  planKey: "497life",
  price: "$497",
  subprice: "one-time payment",
  title: "Premium Lifetime Plan",
  banner: (
    <>
      <span className="block text-[14px] font-extrabold leading-snug">Save $85. Own FCS today.</span>
      <span className="mt-0.5 block text-[12px] font-semibold leading-snug text-blue-100">
        Everything in Premium Ownership. One payment instead of six.
      </span>
    </>
  ),
  lifetimeBenefit: "Immediate lifetime FCS access. One payment, no recurring fees.",
  ctaLabel: "Choose $497 Lifetime Plan",
};

function PremiumCard({ config, onSelect }: { config: PremiumConfig; onSelect: (plan: PlanKey) => void }) {
  const postComeback: Benefit[] = [
    {
      label: "Direct personal messaging with Dr. Jonathan",
      detail: "Two-way messaging + personal voice replies · first 6 months",
      strong: true,
    },
    { label: config.lifetimeBenefit, strong: true },
    { label: "Future FCS program updates included", strong: true },
  ];

  return (
    <div className="flex h-full flex-col rounded-2xl border-2 border-blue-500 bg-white p-5 max-[359px]:p-4 shadow-sm">
      <div className="text-center">
        <p className="text-[46px] max-[359px]:text-[38px] font-extrabold leading-none tracking-tight text-blue-600">
          {config.price}
        </p>
        <p className="mt-1.5 text-[13px] leading-tight text-slate-500">{config.subprice}</p>
        <p className="mt-2 px-6 text-[19px] max-[359px]:px-8 max-[359px]:text-[16px] font-extrabold leading-tight text-slate-900">
          {config.title}
        </p>
      </div>

      <div className="mt-3 rounded-xl bg-gradient-to-r from-blue-700 to-blue-500 px-3.5 py-2.5 text-center text-white shadow-sm shadow-blue-900/20">
        {config.banner}
      </div>

      <div className="mt-4">
        <BenefitList items={PREMIUM_BENEFITS} />
      </div>

      <div className="mt-5">
        <ComebackCardPanel />
      </div>

      <div className="mt-5 flex-1">
        <BenefitList items={postComeback} />
      </div>

      <EbookBonusPanel />

      <CtaButton label={config.ctaLabel} solid onClick={() => onSelect(config.planKey)} />
    </div>
  );
}

function renderCard(key: PlanKey, onSelect: (plan: PlanKey) => void) {
  switch (key) {
    case "47mo":
      return <RecoveryCard onSelect={onSelect} />;
    case "97mo":
      return <PremiumCard config={OWNERSHIP_97} onSelect={onSelect} />;
    case "297life":
      return <LifetimeCard onSelect={onSelect} />;
    case "497life":
      return <PremiumCard config={PREMIUM_497} onSelect={onSelect} />;
  }
}

// ---------------------------------------------------------------------------------------------------
// Carousel chrome — unchanged mechanics
// ---------------------------------------------------------------------------------------------------

// Prominent arrows that flip which card is in focus, either direction. Each renders only when there is a
// card to move to (prev = a card before, next = a card after).
function SideArrows({
  canPrev,
  canNext,
  onPrev,
  onNext,
}: {
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <>
      {canPrev && (
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous plan"
          className="absolute left-0 top-24 z-20 flex h-12 w-12 -translate-y-1/2 -translate-x-1/3 items-center justify-center rounded-full border-2 border-slate-200 bg-white text-slate-700 shadow-lg transition-colors hover:border-slate-300 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
        >
          <ArrowLeft className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}
      {canNext && (
        <button
          type="button"
          onClick={onNext}
          aria-label="Next plan"
          className="absolute right-0 top-24 z-20 flex h-14 w-14 -translate-y-1/2 translate-x-1/3 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/40 ring-4 ring-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-blue-300 focus-visible:ring-offset-2"
        >
          <ArrowRight className="h-7 w-7" strokeWidth={2.75} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

// "2 of 4" counter + a plan-name hint, and tappable dots to jump straight to a plan.
function Controls({
  active,
  onPick,
}: {
  active: number;
  onPick: (i: number) => void;
}) {
  return (
    <div className="mt-5 flex flex-col items-center gap-2.5">
      <p className="text-center text-sm font-bold tabular-nums text-slate-600" aria-live="polite">
        {active + 1} of {CARD_META.length} ·{" "}
        <span className="text-slate-900">
          {CARD_META[active].price} {CARD_META[active].name}
        </span>
      </p>
      <div className="flex items-center gap-2">
        {CARD_META.map((t, i) => (
          <button
            key={t.key}
            type="button"
            onClick={() => onPick(i)}
            aria-label={`Show the ${t.price} ${t.name}`}
            aria-current={i === active ? "true" : undefined}
            className={cn(
              "h-2.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300",
              i === active ? "w-6 bg-blue-600" : "w-2.5 bg-slate-300 hover:bg-slate-400",
            )}
          />
        ))}
      </div>
    </div>
  );
}

// One-at-a-time chooser: exactly ONE card is shown; the left/right arrows (and the dots) move between
// plans. The other three cards stay in the DOM but `hidden` (display:none) — no blur, no overlapping
// behind-card, so nothing bleeds over the content below — while their copy still ships in the prerendered
// HTML, so every tier stays crawlable. `hidden` also drops them from the a11y tree and tab order.
export function TierCarousel({ onSelect }: { onSelect: (plan: PlanKey) => void }) {
  const [active, setActive] = useState(0);
  const count = CARD_META.length;
  const canPrev = active > 0;
  const canNext = active < count - 1;

  return (
    <div role="region" aria-roledescription="carousel" aria-label="Membership plans">
      {/* Fills the FunnelShell content column (max-w-[600px]) on tablet/desktop; mobile stays viewport-width. */}
      <div className="relative mx-auto max-w-[540px]">
        {CARD_META.map((meta, i) => (
          <div
            key={meta.key}
            className={cn("mx-auto w-[88%] max-[359px]:w-[92%]", i === active ? "block" : "hidden")}
          >
            {renderCard(meta.key, onSelect)}
          </div>
        ))}
        <SideArrows
          canPrev={canPrev}
          canNext={canNext}
          onPrev={() => setActive((a) => Math.max(0, a - 1))}
          onNext={() => setActive((a) => Math.min(count - 1, a + 1))}
        />
      </div>
      <Controls active={active} onPick={setActive} />
    </div>
  );
}
