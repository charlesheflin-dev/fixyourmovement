import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import bookCover from "@/assets/member-edition-cover.webp";

// Approved cover alt text (kept in step with OfferPieces' BOOK_COVER_ALT).
const BOOK_COVER_ALT =
  "Plantar Fasciitis: You Haven't Failed, Exclusive Member Edition by Dr. Jonathan Schutza, PT, DPT.";

// /checkout chooser — FOUR single-tier cards (one per plan), one in focus at a time (locked design
// 2026-12-21). The side-by-side comparison lives in the overview matrix ABOVE this; here each plan gets
// its own card so the buyer can step through them. Each card lists the plan's COMPLETE benefit set so a
// buyer sees the full value (and the upgrade) without a "see the plan below" pointer — the $97 and $497
// bullets are the lower tier's benefits spelled out PLUS that tier's extras. Every bullet is approved
// copy lifted verbatim from the live checkout screens (OfferCompositions.tsx $97/$497, GetStarted $47/$297
// cards, OfferPieces book/library constants); recombining them into one per-card list is the only change —
// NO new tier claims. Flag the assembled lists for a Charles/Dr-J eyeball before the main deploy.
//
// ONE-AT-A-TIME CHOOSER: exactly one card is shown; a left AND a right arrow (and the dots) move between
//   plans. The other three stay in the DOM but `hidden` (display:none) — no blur and no overlapping
//   behind-card, so a tall card can't bleed over the content below it (the earlier blurred stack did,
//   once the $97 list grew). Pure useState — the first render (active = card 0) is the correct static
//   markup, identical on server + client, so it hydrates with no mismatch and the prerenderer sees NO
//   <script> (scripts/prerender.mjs rejects any). All four cards ship in the prerendered HTML (the
//   inactive three display:none but present), so every tier's copy stays crawlable.

export type PlanKey = "47mo" | "97mo" | "297life" | "497life";

type Feature = {
  label: string;
  detail?: string;
  emphasize?: boolean; // the Dr-J messaging differentiator — drawn a touch stronger
};

type Tier = {
  key: PlanKey;
  price: string;
  priceSuffix?: string; // small "× 6" marker next to $97 so it reads as six payments, not one-time
  period: string;
  name: string;
  note: string;
  accent?: boolean; // blue highlight for the two direct-Dr-J-messaging tiers ($97, $497)
  features: Feature[];
  book?: boolean; // show the Member Edition cover graphic ($97 + $497 only)
  ctaLabel: string;
};

const MESSAGING: Feature = {
  label: "Direct messaging with Dr. Jonathan",
  detail: "Two-way messaging + personal voice replies · first 6 months",
  emphasize: true,
};

const TIERS: Tier[] = [
  {
    key: "47mo",
    price: "$47",
    period: "per month",
    name: "Recovery Plan",
    note: "Billed monthly — cancel anytime",
    features: [
      { label: "Complete 3-phase recovery program" },
      { label: "Daily guided exercises and video instruction" },
      { label: "Built-in guidance for flare-ups and tougher days" },
      { label: "Pain tracking and progress history" },
      { label: "The AI Coach to guide your program" },
      { label: "A plan that keeps progressing with you" },
    ],
    ctaLabel: "Choose $47/mo",
  },
  {
    key: "97mo",
    price: "$97",
    priceSuffix: "× 6",
    period: "per month",
    name: "Premium Ownership Plan",
    accent: true,
    note: "$582 over 6 months, then lifetime — no more monthly fees",
    features: [
      { label: "Complete 3-phase recovery program" },
      { label: "Daily guided exercises and video instruction" },
      { label: "Built-in guidance for flare-ups and tougher days" },
      { label: "Pain-responsive exercises whenever you need them" },
      { label: "Pain tracking and progress history" },
      { label: "The AI Coach stays with you" },
      MESSAGING,
      { label: "Lifetime FCS access after 6 payments — then no more monthly fees" },
      { label: "Future FCS program updates included" },
      { label: "Exclusive Recovery Companion — Member Edition ebook, 10 written appointments, 15 companion videos + the bonus Return to Barefoot series" },
      { label: "Access to the Foot Resilience Library when available" },
    ],
    book: true,
    ctaLabel: "Choose $97/mo",
  },
  {
    key: "297life",
    price: "$297",
    period: "one time",
    name: "Lifetime Plan",
    note: "One payment — lifetime access, no recurring fees",
    features: [
      { label: "Complete FCS plantar fasciitis recovery program" },
      { label: "Exercises for recovery, strength, and ongoing maintenance" },
      { label: "Pain tracking, progress history, and the AI Coach" },
      { label: "Lifetime access with no recurring payments" },
    ],
    ctaLabel: "Choose $297",
  },
  {
    key: "497life",
    price: "$497",
    period: "one time",
    name: "Premium Lifetime",
    accent: true,
    note: "One payment — $85 less than $582 over 6 months",
    features: [
      { label: "Complete FCS plantar fasciitis recovery program" },
      { label: "Exercises for recovery, strength, and ongoing maintenance" },
      { label: "Pain tracking, progress history, and the AI Coach" },
      { label: "Lifetime FCS access — your adaptive program and future updates, no ongoing monthly fees" },
      MESSAGING,
      { label: "Exclusive Recovery Companion — Member Edition ebook, 10 written appointments, 15 companion videos + the bonus Return to Barefoot series" },
      { label: "Foot Resilience Library — expanding guided video resources, included when available" },
      { label: "Early-adopter price — locked in before Premium Lifetime rises to $697" },
    ],
    book: true,
    ctaLabel: "Choose $497",
  },
];

// One standalone tier card.
function TierCard({ tier, onSelect }: { tier: Tier; onSelect: (plan: PlanKey) => void }) {
  return (
    <div
      className={cn(
        "flex h-full flex-col rounded-2xl border-2 bg-white p-5 max-[359px]:p-4 shadow-sm",
        tier.accent ? "border-blue-500" : "border-slate-200",
      )}
    >
      <div className="text-center">
        <p className="flex items-baseline justify-center gap-1.5 leading-none">
          <span className="text-blue-600 text-[40px] max-[359px]:text-[34px] font-extrabold tracking-tight">{tier.price}</span>
          {tier.priceSuffix && (
            <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-blue-700 text-[16px] font-extrabold">{tier.priceSuffix}</span>
          )}
        </p>
        <p className="text-slate-500 text-[13px] leading-tight mt-1.5">{tier.period}</p>
        <p className="text-slate-900 text-[18px] font-bold leading-tight mt-2">{tier.name}</p>
      </div>
      <p
        className={cn(
          "mt-3 rounded-lg px-3 py-2 text-center text-[12px] font-semibold leading-snug",
          tier.accent ? "bg-blue-600 text-white" : "bg-slate-50 text-slate-500",
        )}
      >
        {tier.note}
      </p>
      <ul className="mt-4 flex-1 space-y-2.5">
        {tier.features.map((f) => (
          <li key={f.label} className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-2.5 items-start">
            <Check className="mt-[2px] h-[18px] w-[18px] shrink-0 text-blue-600" strokeWidth={3} aria-hidden="true" />
            <span className="min-w-0">
              <span className={cn("block text-[14px] leading-snug", f.emphasize ? "font-bold text-slate-900" : "text-slate-700")}>
                {f.label}
              </span>
              {f.detail && <span className="mt-0.5 block text-[12px] font-semibold leading-tight text-blue-600">{f.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
      {tier.book && (
        <div className="mt-4 grid grid-cols-[54px_minmax(0,1fr)] items-center gap-3 rounded-xl bg-blue-50 p-3">
          <img
            src={bookCover}
            alt={BOOK_COVER_ALT}
            width={1024}
            height={1536}
            loading="lazy"
            className="w-full h-auto rounded-md shadow-md"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] leading-tight text-blue-600">Exclusive member bonus</p>
            <p className="mt-0.5 text-[13.5px] font-bold leading-snug text-slate-900">Your Personal Recovery Companion</p>
            <p className="mt-0.5 text-[12px] leading-snug text-slate-600">Member Edition ebook, 10 appointments, 15 videos + the Return to Barefoot series</p>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => onSelect(tier.key)}
        className={cn(
          "mt-5 flex w-full min-h-[52px] items-center justify-center rounded-xl px-3 py-3 text-center text-[15px] font-bold leading-snug transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2",
          tier.accent
            ? "bg-blue-600 text-white hover:bg-blue-700"
            : "border-2 border-blue-600 bg-white text-blue-600 hover:bg-blue-50",
        )}
      >
        <span>
          {tier.ctaLabel}
          <span aria-hidden="true">&nbsp;→</span>
        </span>
      </button>
    </div>
  );
}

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
  tiers,
  active,
  onPick,
}: {
  tiers: Tier[];
  active: number;
  onPick: (i: number) => void;
}) {
  return (
    <div className="mt-5 flex flex-col items-center gap-2.5">
      <p className="text-center text-slate-600 text-sm font-bold tabular-nums" aria-live="polite">
        {active + 1} of {tiers.length} · <span className="text-slate-900">{tiers[active].price} {tiers[active].name}</span>
      </p>
      <div className="flex items-center gap-2">
        {tiers.map((t, i) => (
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
  const count = TIERS.length;
  const canPrev = active > 0;
  const canNext = active < count - 1;

  return (
    <div role="region" aria-roledescription="carousel" aria-label="Membership plans">
      <div className="relative mx-auto max-w-sm">
        {TIERS.map((tier, i) => (
          <div
            key={tier.key}
            className={cn("mx-auto w-[88%] max-[359px]:w-[92%]", i === active ? "block" : "hidden")}
          >
            <TierCard tier={tier} onSelect={onSelect} />
          </div>
        ))}
        <SideArrows
          canPrev={canPrev}
          canNext={canNext}
          onPrev={() => setActive((a) => Math.max(0, a - 1))}
          onNext={() => setActive((a) => Math.min(count - 1, a + 1))}
        />
      </div>
      <Controls tiers={TIERS} active={active} onPick={setActive} />
    </div>
  );
}
