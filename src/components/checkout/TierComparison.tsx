import { Calendar, Check, Infinity as InfinityIcon, MessageCircle, MessagesSquare } from "lucide-react";
import type { LucideIcon } from "lucide-react";

// /checkout TOP overview — "ONE SYSTEM. FOUR WAYS IN." Four mini price tiles + the premium banner, above
// the chooser carousel. All copy is the approved FCS Plans & Pricing spec (2026-12-22): outcome headline,
// verbatim paragraph, the four tile lines, and the "Two Reasons to Go Premium" banner. No new tier claims.
// Em dashes avoided in this copy per the spec. The full-length FCS Comeback Program explainer renders as a
// separate section (ComebackExplainer) immediately beneath the banner, in Checkout.tsx.

function TierCard({
  name,
  price,
  period,
  priceSuffix,
  save,
  hook,
  support,
  messaging,
}: {
  name: string;
  price: string;
  period?: string;
  priceSuffix?: string;
  save?: string; // price-side indicator, e.g. "Save $85"
  hook: string; // bold bottom line
  support?: string; // supporting line under the hook
  messaging?: boolean; // blue premium treatment + Dr-J chat icon
}) {
  return (
    <div
      className={`relative flex h-full flex-col overflow-hidden rounded-xl border-2 bg-white ${
        messaging ? "border-blue-500" : "border-slate-200"
      }`}
    >
      {messaging && (
        <span
          className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-blue-600"
          title="Includes direct messaging with Dr. Jonathan"
          aria-label="Includes direct messaging with Dr. Jonathan"
        >
          <MessageCircle className="h-4 w-4 text-white" strokeWidth={2.5} aria-hidden="true" />
        </span>
      )}
      <div className="px-3.5 pt-3.5 pb-3 max-[359px]:px-3">
        <p className="pr-8 text-[16px] max-[359px]:text-[15px] font-bold leading-tight text-slate-900">{name}</p>
        <p className="mt-1 flex items-baseline flex-wrap gap-x-1.5 font-extrabold leading-none tracking-tight text-slate-900">
          <span className="text-[34px] max-[359px]:text-[30px] sm:text-[40px]">{price}</span>
          {period && <span className="text-[15px] font-bold text-slate-500">{period}</span>}
          {priceSuffix && (
            <span className="inline-block rounded-md bg-blue-100 px-1.5 py-0.5 text-[13px] max-[359px]:text-[12px] font-extrabold leading-none text-blue-700">
              {priceSuffix}
            </span>
          )}
          {save && (
            <span className="inline-block rounded-md bg-blue-100 px-1.5 py-0.5 text-[13px] max-[359px]:text-[12px] font-extrabold leading-none text-blue-700">
              {save}
            </span>
          )}
        </p>
      </div>
      <div
        className={`mt-auto border-t px-3.5 py-2.5 max-[359px]:px-3 ${
          messaging ? "border-blue-100 bg-blue-50" : "border-slate-100 bg-slate-50"
        }`}
      >
        <div className="flex items-start gap-2">
          <Check className="mt-[1px] h-4 w-4 shrink-0 text-blue-600" strokeWidth={3} aria-hidden="true" />
          <span className="text-[13px] max-[359px]:text-[12px] font-bold leading-snug text-slate-800">{hook}</span>
        </div>
        {support && (
          <p className="mt-1 pl-6 text-[12px] max-[359px]:text-[11px] leading-snug text-slate-500">{support}</p>
        )}
      </div>
    </div>
  );
}

function GroupHeader({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <div className="flex h-full items-end justify-center gap-2 pb-1 text-center">
      <Icon className="h-5 w-5 shrink-0 text-blue-600" strokeWidth={2.25} aria-hidden="true" />
      <span className="text-[13px] sm:text-[14px] font-bold uppercase tracking-[0.06em] leading-tight text-slate-900">{label}</span>
    </div>
  );
}

// The three premium benefits for the "Three Reasons to Go Premium" callout (approved amendment 2026-12-22,
// copy verbatim). The Comeback line keeps "when launched" (it is upcoming, not available now).
const PREMIUM_REASONS: { title: string; body: string }[] = [
  {
    title: "Personal access to Dr. Jonathan.",
    body: "6 months of direct, two-way messaging and personal voice replies.",
  },
  {
    title: "The FCS Comeback Program.",
    body: "Your next step after plantar fasciitis recovery, with progressive strength, mobility, and balance programming. Included at no extra cost when launched.",
  },
  {
    title: "Your Personal Recovery Companion.",
    body: "Exclusive Member Edition ebook, 10 written appointments, 15 companion videos, and the Return to Barefoot series.",
  },
];

export function TierComparison() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white px-4 py-6 shadow-sm sm:px-6">
      {/* Eyebrow with flanking rules */}
      <div className="flex items-center justify-center gap-3">
        <span className="h-0.5 w-6 rounded-full bg-blue-500" aria-hidden="true" />
        <span className="text-xs font-bold uppercase tracking-[0.12em] text-blue-600">One system. Four ways in.</span>
        <span className="h-0.5 w-6 rounded-full bg-blue-500" aria-hidden="true" />
      </div>

      <h2 className="mt-3 text-center text-[25px] sm:text-[30px] font-extrabold leading-[1.1] tracking-tight text-slate-900">
        Get back on your feet, and build the strength to <span className="text-blue-600">stay there.</span>
      </h2>

      <p className="mx-auto mt-3 max-w-[34rem] text-center text-[13.5px] sm:text-[14px] leading-snug text-slate-600">
        Every plan includes the complete Foot Capacity System, the full 3-phase program, daily exercises that
        adapt to your pain, progress tracking, and your AI Coach. Choose the plan that's right for you.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 max-[359px]:gap-x-2.5">
        <GroupHeader icon={Calendar} label="Monthly" />
        <GroupHeader icon={InfinityIcon} label="Lifetime (one-time)" />
        <TierCard name="Recovery" price="$47" period="/mo" hook="Stay flexible. Cancel anytime." />
        <TierCard
          name="Lifetime"
          price="$297"
          hook="One payment. FCS for life."
          support="Includes the complete FCS program and AI Coach."
        />
        <TierCard
          name="Premium Ownership"
          price="$97"
          period="/mo"
          priceSuffix="× 6"
          hook="Own FCS after all 6 payments."
          support="Includes 6 months with Dr. Jonathan and the FCS Comeback Program."
          messaging
        />
        <TierCard
          name="Premium Lifetime"
          price="$497"
          save="Save $85"
          hook="Own it now. Everything included."
          support="Includes 6 months with Dr. Jonathan and the FCS Comeback Program."
          messaging
        />
      </div>

      {/* Three Reasons to Go Premium — gradient callout (before the Comeback explainer) */}
      <div className="mt-5 rounded-2xl bg-gradient-to-br from-blue-700 to-blue-500 px-5 py-5 sm:px-6 sm:py-6 text-white shadow-sm shadow-blue-900/20">
        <div className="flex items-center gap-3">
          <MessagesSquare className="h-8 w-8 shrink-0" strokeWidth={2} aria-hidden="true" />
          <h3 className="text-[20px] sm:text-[22px] font-extrabold leading-tight tracking-tight">Three Reasons to Go Premium</h3>
        </div>
        <ul className="mt-4 space-y-4">
          {PREMIUM_REASONS.map((r) => (
            <li key={r.title} className="grid grid-cols-[22px_minmax(0,1fr)] items-start gap-x-3">
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-white" strokeWidth={3} aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[15px] sm:text-[16px] font-bold leading-snug">{r.title}</p>
                <p className="mt-0.5 text-[14px] sm:text-[14.5px] leading-relaxed text-blue-50">{r.body}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-white/25 pt-3">
          <p className="text-center text-[14px] sm:text-[14.5px] font-semibold leading-snug">
            All three benefits included with the $97 and $497 premium plans.
          </p>
        </div>
      </div>
    </section>
  );
}
