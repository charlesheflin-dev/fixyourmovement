import type { ReactNode } from "react";
import { Calendar, Check, Lock, MessageCircle, Mic } from "lucide-react";
import logo from "@/assets/logo.png";
import bookCover from "@/assets/member-edition-cover.webp";

// Presentational building blocks for the /checkout wizard offer steps.
// Built for Step 1 ($47) to the approved mockup; Steps 2/3 can adopt them in a later pass.
// NO logic, routing, analytics or billing lives here — callers pass the handlers.
// Tokens: FCS blue #2563EB (blue-600 / tailwind `blue.DEFAULT`), navy #0F172A (slate-900,
// --foreground), muted #64748B (slate-500, --muted-foreground), panel #EFF6FF (blue-50 /
// `blue.light`). Font: Inter (site font). Sizes are explicit because the global body style
// sets 18px / line-height 1.7.

export function FunnelShell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[600px] px-4 max-[359px]:px-3 pt-7 pb-10 sm:px-6 sm:pt-12 flex flex-col gap-5">
      {children}
    </main>
  );
}

// `title` accepts nodes so a step can force deliberate line breaks (see TwoLines).
export function FunnelHero({ eyebrow, title, body }: { eyebrow: string; title: ReactNode; body: string }) {
  return (
    <header className="text-center">
      <p className="text-blue-600 text-xs font-bold uppercase tracking-[0.12em] leading-snug mb-2.5">
        {eyebrow}
      </p>
      <h1 className="text-slate-900 text-[28px] sm:text-4xl font-extrabold tracking-tight leading-[1.15] mb-3">
        {title}
      </h1>
      <p className="text-slate-600 text-base sm:text-[17px] leading-normal max-w-md mx-auto">{body}</p>
    </header>
  );
}

function ProgressBarsIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" className="text-blue-600">
      <rect x="3" y="13" width="4.5" height="8" rx="1.2" fill="currentColor" />
      <rect x="9.75" y="8.5" width="4.5" height="12.5" rx="1.2" fill="currentColor" />
      <rect x="16.5" y="3.5" width="4.5" height="17.5" rx="1.2" fill="currentColor" />
    </svg>
  );
}

export function SavedProgressPanel({ heading, body, closing }: { heading: string; body: string; closing: string }) {
  return (
    <section className="flex gap-4 rounded-2xl bg-blue-50 p-4 sm:p-5">
      <div className="w-12 h-12 shrink-0 rounded-xl bg-blue-100 flex items-center justify-center">
        <ProgressBarsIcon />
      </div>
      <div className="min-w-0">
        <p className="text-slate-900 text-lg font-bold leading-tight mb-1">{heading}</p>
        <p className="text-slate-600 text-[15px] leading-snug mb-1.5">{body}</p>
        <p className="text-blue-600 text-[15px] font-bold leading-snug">{closing}</p>
      </div>
    </section>
  );
}

export function BenefitChecklist({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        // Grid keeps wrapped lines aligned under the text, not the icon.
        <li key={item} className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-3 items-start">
          <span className="mt-px w-[22px] h-[22px] rounded-full bg-blue-600 flex items-center justify-center" aria-hidden="true">
            <Check className="w-3.5 h-3.5 text-white" strokeWidth={3.25} />
          </span>
          <span className="text-slate-800 text-[15px] leading-snug">{item}</span>
        </li>
      ))}
    </ul>
  );
}

// Calendar tile + title/support + right-aligned price (the $47 card header; reused by $297/$497).
// Below 320px CSS width (e.g. 200% zoom) the price drops to its own line instead of
// overlapping the title; at 320px and up the rendering is unchanged.
export function IconPlanHeader({ title, support, price, period }: { title: string; support: string; price: string; period: string }) {
  return (
    <div className="flex items-start gap-3 max-[359px]:gap-2.5 max-[319px]:flex-wrap">
      <div className="w-11 h-11 max-[359px]:w-9 max-[359px]:h-9 sm:w-12 sm:h-12 shrink-0 rounded-xl bg-blue-100 flex items-center justify-center" aria-hidden="true">
        <Calendar className="w-6 h-6 max-[359px]:w-5 max-[359px]:h-5 text-blue-600" strokeWidth={2} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-slate-900 text-lg sm:text-xl font-bold leading-tight">{title}</h2>
        <p className="text-slate-500 text-sm leading-snug mt-1">{support}</p>
      </div>
      <div className="shrink-0 text-right max-[319px]:basis-full max-[319px]:text-left">
        <p className="text-blue-600 text-[40px] max-[359px]:text-[34px] sm:text-[44px] font-extrabold leading-none tracking-tight">{price}</p>
        <p className="text-slate-500 text-sm leading-tight mt-1">{period}</p>
      </div>
    </div>
  );
}

export function OfferCard({
  ribbon,
  title,
  support,
  price,
  period,
  benefits,
  ctaLabel,
  onCta,
  reassurance,
}: {
  ribbon: string;
  title: string;
  support: string;
  price: string;
  period: string;
  benefits: string[];
  ctaLabel: string;
  onCta: () => void;
  reassurance: string[];
}) {
  return (
    <section className="relative mt-3 rounded-[18px] border-2 border-blue-600 bg-white px-4 max-[359px]:px-3.5 pt-7 pb-5 sm:px-6">
      <span className="absolute -top-[13px] left-4 sm:left-5 rounded-full bg-blue-600 px-3 py-1 text-white text-[11px] sm:text-xs font-bold uppercase tracking-[0.08em] leading-none whitespace-nowrap">
        {ribbon}
      </span>

      <IconPlanHeader title={title} support={support} price={price} period={period} />

      <div className="my-4 h-px bg-slate-200" />

      <BenefitChecklist items={benefits} />

      <button
        type="button"
        onClick={onCta}
        className="mt-5 flex w-full min-h-[54px] items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-center text-white text-base sm:text-lg font-bold leading-snug transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2"
      >
        <span>
          {ctaLabel}
          <span aria-hidden="true">&nbsp;→</span>
        </span>
      </button>

      <div className="mt-3 text-center text-slate-500 text-[13px] max-[359px]:text-xs leading-snug space-y-0.5">
        {reassurance.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}

// ── Pieces added for Step 2 ($97 ownership upsell); reusable for Step 3. ──

// Two deliberate heading lines (block spans), e.g. "Six Payments." / "Then It's Yours to Keep."
export function TwoLines({ first, second }: { first: string; second: string }) {
  return (
    <>
      <span className="block">{first}</span>
      <span className="block">{second}</span>
    </>
  );
}

// Same border/radius/ribbon as OfferCard, but the body is composed by the caller.
// mt-6 (vs OfferCard's mt-3) gives ~30px visible clearance from the hero text to the ribbon.
// Below 320px CSS width (e.g. 200% zoom on a phone) the ribbon may wrap instead of overflowing
// the page; at 320px and up the rendering is unchanged.
export function OfferCardFrame({ ribbon, children }: { ribbon: string; children: ReactNode }) {
  return (
    <section className="relative mt-6 rounded-[18px] border-2 border-blue-600 bg-white px-4 max-[359px]:px-3.5 pt-7 max-[319px]:pt-11 pb-3 sm:px-6">
      <span className="absolute -top-[13px] left-4 sm:left-5 max-[319px]:left-3 max-[319px]:right-3 max-[319px]:text-center max-[319px]:leading-tight max-[319px]:whitespace-normal rounded-full bg-blue-600 px-3 py-1 text-white text-[11px] sm:text-xs font-bold uppercase tracking-[0.08em] leading-none whitespace-nowrap">
        {ribbon}
      </span>
      {children}
    </section>
  );
}

// Plan title left, price right — same type scale as OfferCard, no icon tile, no support line.
export function PlanHeader({ title, price, period }: { title: string; price: string; period: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <h2 className="min-w-0 pt-1.5 text-slate-900 text-lg sm:text-xl font-bold leading-tight">{title}</h2>
      <div className="shrink-0 text-right">
        <p className="text-blue-600 text-[40px] max-[359px]:text-[34px] sm:text-[44px] font-extrabold leading-none tracking-tight">{price}</p>
        <p className="text-slate-500 text-sm leading-tight mt-1">{period}</p>
      </div>
    </div>
  );
}

export function CardDivider() {
  return <div className="my-5 h-px bg-slate-200" aria-hidden="true" />;
}

export function SectionEyebrow({ children }: { children: ReactNode }) {
  return <p className="text-blue-600 text-xs font-bold uppercase tracking-[0.08em] leading-snug mb-3">{children}</p>;
}

// Pale-blue inset: ONE column, equal left/right padding, no icon gutter.
export function InsetPanel({ heading, body }: { heading: ReactNode; body: string }) {
  return (
    <section className="rounded-2xl bg-blue-50 px-5 py-5 max-[359px]:px-4">
      <h3 className="text-slate-900 text-xl font-bold leading-[1.2] mb-[13px]">{heading}</h3>
      <p className="text-slate-700 text-[15px] leading-normal">{body}</p>
    </section>
  );
}

// Eyebrow + two-line heading + paragraph (heading->body gap 13px).
export function FeatureIntro({ eyebrow, heading, body }: { eyebrow: string; heading: ReactNode; body: string }) {
  return (
    <div>
      <SectionEyebrow>{eyebrow}</SectionEyebrow>
      <h3 className="text-slate-900 text-xl font-bold leading-[1.2] mb-[13px]">{heading}</h3>
      <p className="text-slate-700 text-[15px] leading-normal">{body}</p>
    </div>
  );
}

const FEATURE_ICONS = { message: MessageCircle, mic: Mic } as const;

// Stacked icon rows in a pale-blue inset (never side-by-side).
export function FeatureRows({ rows }: { rows: { icon: keyof typeof FEATURE_ICONS; label: string }[] }) {
  return (
    <ul className="mt-4 rounded-2xl bg-blue-50 px-4 divide-y divide-blue-100">
      {rows.map(({ icon, label }) => {
        const Icon = FEATURE_ICONS[icon];
        return (
          <li key={label} className="grid grid-cols-[44px_minmax(0,1fr)] max-[359px]:grid-cols-[38px_minmax(0,1fr)] gap-x-3 items-center py-[15px]">
            <span className="w-11 h-11 max-[359px]:w-[38px] max-[359px]:h-[38px] rounded-full bg-blue-100 flex items-center justify-center" aria-hidden="true">
              <Icon className="w-[22px] h-[22px] text-blue-600" strokeWidth={2} />
            </span>
            <span className="text-slate-800 text-[15px] leading-snug max-[319px]:break-words">{label}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function PaymentSummary({ headline, total, note }: { headline: string; total: string; note: string }) {
  return (
    <section className="mt-6 rounded-2xl bg-blue-50 px-[18px] py-5 text-center">
      <p className="text-slate-900 text-[22px] font-extrabold leading-tight">{headline}</p>
      <p className="mt-1.5 text-slate-700 text-[15px] leading-snug">{total}</p>
      <p className="mt-1 text-slate-500 text-sm leading-snug">{note}</p>
    </section>
  );
}

// Same classes as the OfferCard CTA.
export function PrimaryCta({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3.5 flex w-full min-h-[54px] items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-center text-white text-base sm:text-lg font-bold leading-snug transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2"
    >
      <span>
        {label}
        <span aria-hidden="true">&nbsp;→</span>
      </span>
    </button>
  );
}

export function ReassuranceLines({ lines, lock = true }: { lines: string[]; lock?: boolean }) {
  return (
    <div className="mt-3.5 text-center text-slate-500 text-[13px] leading-snug space-y-0.5">
      {lines.map((line, i) => (
        <p key={line}>
          {lock && i === 0 && <Lock className="inline-block w-3.5 h-3.5 mr-1.5 -mt-0.5 text-slate-500" strokeWidth={2.25} aria-hidden="true" />}
          {line}
        </p>
      ))}
    </div>
  );
}

// ── Pieces added for Step 3 ($297 lifetime); reusable for $497. ──

// Pale-blue inset with the progress-bars tile on the left (same tile as SavedProgressPanel).
// Heading and body share one column to the right of the tile; equal outer padding.
export function IconInsetPanel({ heading, body }: { heading: ReactNode; body: string }) {
  return (
    <section className="grid grid-cols-[48px_minmax(0,1fr)] max-[359px]:grid-cols-[40px_minmax(0,1fr)] gap-x-4 max-[359px]:gap-x-3 rounded-2xl bg-blue-50 px-5 py-5 max-[359px]:px-4">
      <div className="w-12 h-12 max-[359px]:w-10 max-[359px]:h-10 rounded-xl bg-blue-100 flex items-center justify-center" aria-hidden="true">
        <ProgressBarsIcon />
      </div>
      <div className="min-w-0">
        <h3 className="text-slate-900 text-xl font-bold leading-[1.2] mb-[13px]">{heading}</h3>
        <p className="text-slate-700 text-[15px] leading-normal">{body}</p>
      </div>
    </section>
  );
}

type PriceColumn = { label: string; amount: string; note: string };

// Two equal columns in one pale-blue inset; stacks under 360px rather than truncating.
// `highlight` is the recommended column (blue); the other is muted navy.
// Optional (added for $497): a centered `heading` above the columns, and a green `savings`
// banner below them. $297 passes neither, so its output is unchanged.
export function PriceComparison({
  left,
  right,
  footnote,
  heading,
  savings,
}: {
  left: PriceColumn;
  right: PriceColumn;
  footnote?: string;
  heading?: string;
  savings?: string;
}) {
  const col = (c: PriceColumn, highlight: boolean, extra: string) => (
    <div className={`text-center px-2 py-1 ${extra}`}>
      <p className="text-slate-900 text-[15px] font-semibold leading-snug">{c.label}</p>
      <p className={`mt-1 text-[34px] font-extrabold leading-none tracking-tight ${highlight ? "text-blue-600" : "text-slate-800"}`}>{c.amount}</p>
      <p className="mt-1.5 text-slate-500 text-[13px] leading-snug">{c.note}</p>
    </div>
  );
  return (
    <section className="rounded-2xl bg-blue-50 px-4 py-4">
      {heading && <h3 className="mb-3.5 text-center text-blue-600 text-lg font-bold leading-snug">{heading}</h3>}
      <div className="grid grid-cols-2 max-[359px]:grid-cols-1">
        {col(left, false, "max-[359px]:pb-3")}
        {col(right, true, "border-l border-blue-200 max-[359px]:border-l-0 max-[359px]:border-t max-[359px]:pt-3")}
      </div>
      {savings && (
        <p className="mt-3.5 rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-center text-green-700 text-lg font-bold leading-snug">
          {savings}
        </p>
      )}
      {footnote && <p className="mt-3.5 text-center text-slate-600 text-[13px] leading-snug">{footnote}</p>}
    </section>
  );
}

// ── Pieces added for Step 3 ($497 premium lifetime). ──

// Pale-blue inset: eyebrow, progress-bars tile ABOVE the heading (no icon gutter), heading,
// paragraphs and checks all on one left edge. Gaps: heading->para 13px, para->para 14px,
// last para->checks 16px. Equal left/right padding.
export function FeaturePanel({
  eyebrow,
  heading,
  paragraphs,
  checks,
}: {
  eyebrow: string;
  heading: string;
  paragraphs: string[];
  checks: string[];
}) {
  return (
    <section className="rounded-2xl bg-blue-50 px-5 py-5 max-[359px]:px-4">
      <SectionEyebrow>{eyebrow}</SectionEyebrow>
      <div className="mb-3 w-12 h-12 max-[359px]:w-10 max-[359px]:h-10 rounded-xl bg-blue-100 flex items-center justify-center" aria-hidden="true">
        <ProgressBarsIcon />
      </div>
      <h3 className="text-slate-900 text-xl font-bold leading-[1.2] mb-[13px]">{heading}</h3>
      <div className="space-y-3.5">
        {paragraphs.map((p) => (
          <p key={p} className="text-slate-700 text-[15px] leading-normal">{p}</p>
        ))}
      </div>
      <div className="mt-4">
        <BenefitChecklist items={checks} />
      </div>
    </section>
  );
}

// Centered note in a soft pale-blue inset (the $497 future-price statement).
export function InsetNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-5 mb-5 rounded-2xl bg-blue-50 px-4 py-4 text-center text-slate-600 text-sm leading-normal">
      {children}
    </p>
  );
}

export function CenteredNote({ children }: { children: ReactNode }) {
  return <p className="mt-5 mb-1 px-1 text-center text-slate-600 text-sm leading-normal">{children}</p>;
}

// Quiet underlined decline — a FORWARD choice (caller passes the handler), not Back.
export function DeclineLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="mt-4 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        className="min-h-[44px] px-3 text-center text-blue-600 text-sm font-medium underline underline-offset-2 hover:text-blue-700 rounded-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
      >
        {label}
      </button>
    </div>
  );
}

export function HsaFsaStrip() {
  return (
    <section className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-center">
      <p className="flex items-center justify-center gap-2 text-slate-900 text-sm font-bold leading-snug">
        <span className="w-5 h-5 shrink-0 rounded bg-green-500 flex items-center justify-center" aria-hidden="true">
          <Check className="w-3.5 h-3.5 text-white" strokeWidth={3.25} />
        </span>
        HSA/FSA funds may be eligible*
      </p>
      <p className="mt-1 text-slate-500 text-[13px] leading-snug">
        Check with your plan administrator to determine your eligibility.
      </p>
    </section>
  );
}

export function GuaranteeCard() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="w-12 h-12 shrink-0 rounded-full bg-blue-600 flex items-center justify-center" aria-hidden="true">
          {/* Same shield glyph as the existing checkout guarantee. */}
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <polyline points="9 12 11 14 15 10" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-slate-900 text-base font-bold leading-snug">30-Day Money-Back Guarantee</p>
          <p className="text-blue-600 text-sm font-semibold leading-snug">On every plan</p>
        </div>
        {/* Existing FCS logo asset, unchanged (src/assets/logo.png — same file the live checkout uses). */}
        <img src={logo} alt="FCS" className="h-10 w-auto shrink-0" />
      </div>
      <p className="mt-3 text-center text-slate-600 text-sm leading-relaxed">
        Try the Foot Capacity System for 30 days. If it's not the right fit, simply email us within 30 days and we'll refund your investment. No complicated forms. No hoops to jump through.
      </p>
    </section>
  );
}

// ── Member Edition book bonus ($97 + $497 only; FCS_Member_Edition_Implementation_v1.0, 2026-12-09). ──

// Same check icon + grid as BenefitChecklist, with a bold title and a line of detail per row.
export function TitledChecklist({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ul className="space-y-3">
      {items.map(({ title, body }) => (
        <li key={title} className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-3 items-start">
          <span className="mt-px w-[22px] h-[22px] rounded-full bg-blue-600 flex items-center justify-center" aria-hidden="true">
            <Check className="w-3.5 h-3.5 text-white" strokeWidth={3.25} />
          </span>
          <span className="text-[15px] leading-snug">
            <span className="block text-slate-900 font-bold">{title}</span>
            <span className="block text-slate-700">{body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export const BOOK_COVER_ALT =
  "Plantar Fasciitis: You Haven't Failed, Exclusive Member Edition by Dr. Jonathan Schutza, PT, DPT.";

export const BOOK_BULLETS = [
  "10 written appointments answering your biggest recovery questions",
  "15 companion videos with Dr. Jonathan, including 12 guided exercise demonstrations",
  "Know what to do on painful mornings and during flare-ups",
  "Learn when and how to progress",
  "Bonus Return to Barefoot video series",
];

// Pale-blue inset (same shell as InsetPanel): the approved cover, uncropped at its 2:3 ratio,
// beside the title on every width. No link, button or download: the book is read in the app.
// `plans` is the public page's "Included with..." line; `closing` differs per surface.
export function BookCompanionPanel({ plans, closing }: { plans?: string; closing: string }) {
  return (
    <section className="rounded-2xl bg-blue-50 px-5 py-5 max-[359px]:px-4">
      <SectionEyebrow>EXCLUSIVE MEMBER BONUS</SectionEyebrow>
      <h3 className="text-slate-900 text-xl font-bold leading-[1.2] mb-4">Your Personal Recovery Companion</h3>
      <div className="grid grid-cols-[96px_minmax(0,1fr)] sm:grid-cols-[120px_minmax(0,1fr)] gap-x-4 items-start">
        <img
          src={bookCover}
          alt={BOOK_COVER_ALT}
          width={1024}
          height={1536}
          loading="lazy"
          className="w-full h-auto rounded-md shadow-md"
        />
        <div className="min-w-0">
          <p className="text-slate-900 text-[17px] font-bold leading-snug">Plantar Fasciitis: You Haven't Failed</p>
          <p className="mt-1 text-slate-500 text-sm leading-snug">Member Edition by Dr. Jonathan Schutza</p>
          {plans && <p className="mt-2 text-slate-900 text-[15px] font-bold leading-snug">{plans}</p>}
        </div>
      </div>
      <p className="mt-4 mb-4 text-slate-700 text-[15px] leading-normal">
        Understand why your foot hurts, what to expect during recovery, and how to move forward with greater confidence.
      </p>
      <BenefitChecklist items={BOOK_BULLETS} />
      <p className="mt-4 text-slate-700 text-[15px] leading-normal">Read, watch, and revisit anytime, directly inside FCS.</p>
      <p className="mt-1.5 text-blue-600 text-[15px] font-bold leading-snug">{closing}</p>
    </section>
  );
}

export function PlanDisclosure({ children }: { children: ReactNode }) {
  return <p className="px-2 text-center text-slate-500 text-[13px] leading-snug">{children}</p>;
}
