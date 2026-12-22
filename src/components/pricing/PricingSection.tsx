import type { ReactNode } from "react";
import { Info } from "lucide-react";
import {
  BenefitChecklist,
  BookCompanionPanel,
  CardDivider,
  IconPlanHeader,
  PlanDisclosure,
  TitledChecklist,
} from "@/components/checkout/OfferPieces";

// Prices section of /foot-capacity-system (info box, lifetime line, 4 price cards, messaging footnote,
// HSA/FSA box). Extracted 2026-11-19 so the /lp/download + /lp/cold-start FAQ "How much does it cost"
// modal shows exactly what the pricing page shows. NO buy buttons, ever: the only purchase path is the
// in-app pay gate after 7 check-ins. Prices/terms must match the /checkout wizard + pay gate
// ($47; $97 x 6 = $582; $297; $497; messaging on $97/$497). Renders a fragment: the parent supplies the
// vertical gap (flex-col gap-5).

const LINK_CLASS = "text-blue-600 font-semibold hover:underline";

function Panel({ children }: { children: ReactNode }) {
  return <section className="rounded-2xl border border-slate-200 bg-white px-4 py-5 sm:px-6">{children}</section>;
}

const YOURS = "Yours to come back to, anytime your feet need it.";

// $97 + $497 only (FCS_Member_Edition_Implementation_v1.0, Charles 2026-12-09). Second extra is the FCS
// Comeback Program (renamed 2026-12-22 from the retired "Foot Resilience Library" to match the new
// /checkout); "when launched" marks it future (upcoming, not available now).
const PREMIUM_EXTRAS = [
  {
    title: "Exclusive Recovery Companion",
    body: "Member Edition ebook, 10 written appointments, 15 companion videos and the bonus Return to Barefoot series.",
  },
  {
    title: "The FCS Comeback Program",
    body: "Your next step after plantar fasciitis recovery: progressive strength, mobility, and balance programming to rebuild confidence in how you move. Included at no additional charge when launched.",
  },
];

const PLANS = [
  {
    title: "Recovery Plan",
    support: "The full program with the AI Coach.",
    price: "$47",
    period: "per month",
    lead: null,
    close: null,
    extras: null,
    lines: ["Billed monthly. Cancel anytime, right inside the app.", "Does not include direct messaging with Dr. Jonathan."],
  },
  {
    title: "Ownership Plan",
    support: "Pay over 6 months, then it's yours for life.",
    price: "$97",
    period: "per month",
    lead: YOURS,
    lines: [
      "$582 total over 6 payments, then no more monthly fees.",
      "Lifetime access requires all 6 monthly payments.",
      "Includes 6 months of direct messaging with Dr. Jonathan.",
    ],
    close: null,
    extras: PREMIUM_EXTRAS,
  },
  {
    title: "Lifetime",
    support: "The complete program, yours for life.",
    price: "$297",
    period: "one time",
    lead: YOURS,
    lines: ["One payment. No recurring fees.", "Includes the AI Coach, not direct messaging with Dr. Jonathan."],
    close: null,
    extras: null,
  },
  {
    title: "Premium Lifetime",
    support: "Immediate lifetime ownership, plus exclusive member benefits.",
    price: "$497",
    period: "one time",
    lead: YOURS,
    lines: [
      "Lifetime program access and future updates.",
      "6 months of direct messaging with Dr. Jonathan.",
      "The AI Coach and your saved recovery history.",
    ],
    close: "Save $85 compared to the 6-payment Ownership Plan.",
    extras: PREMIUM_EXTRAS,
  },
];

// The existing bold "lead" row, unchanged markup; also used for the $497 savings line.
function BoldRow({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={`${className} grid grid-cols-[22px_minmax(0,1fr)] gap-x-3 items-start`}>
      <span className="mt-px w-[22px] h-[22px] rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center" aria-hidden="true">✓</span>
      <span className="text-slate-900 text-[15px] font-bold leading-snug">{children}</span>
    </div>
  );
}

export default function PricingSection() {
  return (
    <>
      {/* 4a. Info box */}
      <section className="mt-4 flex gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:p-5">
        <Info className="w-6 h-6 shrink-0 text-blue-600 mt-0.5" strokeWidth={2} aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-slate-900 text-lg font-bold leading-tight">Your first 7 check-ins are free.</h2>
          <p className="mt-2 text-slate-700 text-[15px] leading-snug">
            Do the exercises, log how your foot feels, and see whether it's working. After your seventh check-in, you can pick a plan inside the app, or walk away and owe nothing.
          </p>
          <p className="mt-2 text-slate-900 text-[15px] font-bold leading-snug">
            See the prices now. Decide after you've tried it.
          </p>
        </div>
      </section>

      {/* 4b. Lifetime line */}
      <p className="text-slate-700 text-[15px] leading-snug px-1">
        <strong className="text-slate-900">Keep Dr. Jonathan's program in your pocket.</strong> This isn't a course you finish and lose. With an ownership or lifetime plan, it stays on your phone for whenever your feet need it: after a flare-up, before a new activity, or years from now.
      </p>

      {/* 4c. Price cards — no buttons */}
      {PLANS.map((plan) => (
        <Panel key={plan.title}>
          <IconPlanHeader title={plan.title} support={plan.support} price={plan.price} period={plan.period} />
          <CardDivider />
          {plan.lead && <BoldRow className="mb-2.5">{plan.lead}</BoldRow>}
          <BenefitChecklist items={plan.lines} />
          {plan.close && <BoldRow className="mt-2.5">{plan.close}</BoldRow>}
          {plan.extras && (
            <>
              <CardDivider />
              <TitledChecklist items={plan.extras} />
            </>
          )}
        </Panel>
      ))}
      <PlanDisclosure>
        Direct messaging with Dr. Jonathan is available for the first 6 months and is limited to program-related guidance.
      </PlanDisclosure>
      <PlanDisclosure>
        Lifetime access under the Ownership Plan requires all six monthly payments. If you cancel before completing ownership, in-app access to FCS and its exclusive member resources, including the Member Edition ebook, ends when your paid access expires.
      </PlanDisclosure>
      <PlanDisclosure>
        The FCS Comeback Program is an upcoming program included with the $97 and $497 plans at no additional charge when launched.
      </PlanDisclosure>

      {/* 4d. Member Edition book bonus: once, below the cards, above HSA/FSA. No link or button. */}
      <BookCompanionPanel
        plans="Included with the $97 Ownership and $497 Premium Lifetime plans."
        closing="Included at no extra cost with qualifying memberships."
      />

      {/* 5. HSA/FSA */}
      <section className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-center">
        <p className="flex items-center justify-center gap-2 text-slate-900 text-sm font-bold leading-snug">
          <span className="w-5 h-5 shrink-0 rounded bg-green-500 flex items-center justify-center text-white text-xs" aria-hidden="true">✓</span>
          HSA/FSA funds may be eligible*
        </p>
        <p className="mt-1 text-slate-600 text-[13px] leading-snug">
          When you choose a plan after your free check-ins, you'll receive a receipt with provider information to help with reimbursement. Check with your plan administrator to confirm eligibility.
        </p>
        <p className="mt-2 text-sm">
          <a href="/hsa-fsa" className={LINK_CLASS}>How HSA/FSA reimbursement works →</a>
        </p>
      </section>
    </>
  );
}
