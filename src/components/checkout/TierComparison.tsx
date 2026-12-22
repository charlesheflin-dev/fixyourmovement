import { Calendar, Check, Infinity as InfinityIcon, MessageCircle, MessagesSquare } from "lucide-react";
import type { LucideIcon } from "lucide-react";

// /checkout TOP overview — the "no-brainer" pitch above the chooser carousel (rework + mock restyle
// 2026-12-21). Leads with the outcome + the ONE real decision (how you pay + doctor-or-not), sells
// Dr-J access as the premium. All copy is from approved sources
// (benefit facts: the checkout cards; messaging: Ownership97Offer:62,73-74; guarantee: GuaranteeCard:440)
// EXCEPT the outcome headline below, which is PENDING DR. SCHUTZA SIGN-OFF (a clinical-ish claim).
// NO new tier claims.

function TierCard({
  name,
  price,
  period,
  priceSuffix,
  hook,
  messaging,
}: {
  name: string;
  price: string;
  period?: string;
  priceSuffix?: string;
  hook: string;
  messaging?: boolean;
}) {
  return (
    <div
      className={`relative flex h-full flex-col overflow-hidden rounded-xl border-2 bg-white ${
        messaging ? "border-blue-500" : "border-slate-200"
      }`}
    >
      {messaging && (
        <span
          className="absolute top-3 right-3 w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center"
          title="Includes direct messaging with Dr. Jonathan"
          aria-label="Includes direct messaging with Dr. Jonathan"
        >
          <MessageCircle className="w-4 h-4 text-white" strokeWidth={2.5} aria-hidden="true" />
        </span>
      )}
      <div className="px-3.5 pt-3.5 pb-3 max-[359px]:px-3">
        <p className="text-slate-900 text-[16px] max-[359px]:text-[15px] font-bold leading-tight pr-8">{name}</p>
        <p className="mt-1 text-slate-900 font-extrabold leading-none tracking-tight">
          <span className="text-[34px] max-[359px]:text-[30px] sm:text-[40px]">{price}</span>
          {period && <span className="text-slate-500 text-[15px] font-bold ml-0.5">{period}</span>}
          {priceSuffix && (
            <span className="ml-1.5 inline-block align-middle rounded-md bg-blue-100 px-1.5 py-0.5 text-blue-700 text-[13px] max-[359px]:text-[12px] font-extrabold leading-none">
              {priceSuffix}
            </span>
          )}
        </p>
      </div>
      <div
        className={`mt-auto flex items-center gap-2 border-t px-3.5 py-2.5 max-[359px]:px-3 ${
          messaging ? "border-blue-100 bg-blue-50" : "border-slate-100 bg-slate-50"
        }`}
      >
        <Check className="w-4 h-4 shrink-0 text-blue-600" strokeWidth={3} aria-hidden="true" />
        <span className="text-slate-800 text-[13px] max-[359px]:text-[12px] font-bold leading-snug">{hook}</span>
      </div>
    </div>
  );
}

function GroupHeader({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <div className="flex h-full items-end justify-center gap-2 pb-1 text-center">
      <Icon className="w-5 h-5 shrink-0 text-blue-600" strokeWidth={2.25} aria-hidden="true" />
      <span className="text-slate-900 text-[13px] sm:text-[14px] font-bold uppercase tracking-[0.06em] leading-tight">{label}</span>
    </div>
  );
}

export function TierComparison() {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white px-4 py-6 sm:px-6 shadow-sm">
      {/* Eyebrow with flanking rules */}
      <div className="flex items-center justify-center gap-3">
        <span className="h-0.5 w-6 rounded-full bg-blue-500" aria-hidden="true" />
        <span className="text-blue-600 text-xs font-bold uppercase tracking-[0.12em]">One system. Four ways in.</span>
        <span className="h-0.5 w-6 rounded-full bg-blue-500" aria-hidden="true" />
      </div>

      {/* Outcome headline — PENDING DR. SCHUTZA SIGN-OFF (clinical-ish claim). */}
      <h2 className="mt-3 text-center text-slate-900 text-[25px] sm:text-[30px] font-extrabold leading-[1.1] tracking-tight">
        Get back on your feet — and build the strength to <span className="text-blue-600">stay there.</span>
      </h2>

      <p className="mx-auto mt-3 max-w-[34rem] text-center text-slate-600 text-[13.5px] sm:text-[14px] leading-snug">
        Every plan is the complete Foot Capacity System — the full 3-phase program, daily exercises that adapt to your pain, progress tracking, and your AI Coach. The only question is how you pay — and whether Dr. Jonathan is personally in your corner.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 max-[359px]:gap-x-2.5">
        <GroupHeader icon={Calendar} label="Monthly" />
        <GroupHeader icon={InfinityIcon} label="Lifetime (one-time)" />
        <TierCard name="Recovery" price="$47" period="/mo" hook="Start today" />
        <TierCard name="Lifetime" price="$297" hook="Pay once, keep forever" />
        <TierCard name="Premium Ownership" price="$97" period="/mo" priceSuffix="× 6" hook="Own it + the doctor" messaging />
        <TierCard name="Premium Lifetime" price="$497" hook="Everything + the doctor" messaging />
      </div>

      {/* Dr-J differentiator — solid-blue callout */}
      <div className="mt-5 flex items-center gap-3 rounded-2xl bg-blue-600 px-4 py-4 text-white">
        <MessagesSquare className="w-8 h-8 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span className="h-10 w-px bg-white/30 shrink-0" aria-hidden="true" />
        <p className="text-[13px] sm:text-[13.5px] leading-snug">
          <span className="font-bold">Only on $97 &amp; $497:</span> message Dr. Jonathan directly for 6 months — two-way messages and personal voice replies from the person who built the program.
        </p>
      </div>
    </section>
  );
}
