import {
  FunnelHero,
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
  DeclineLink,
  IconPlanHeader,
  PriceComparison,
  FeaturePanel,
  InsetNote,
  BookCompanionPanel,
  TitledChecklist,
} from "@/components/checkout/OfferPieces";

// Resilience Library line, shared by the $97 and $497 offers. The existing name "Foot Resilience
// Library" (the $497 early-adopter panel and $697 note) is kept so the two screens agree; the spec's
// "Future" is said by "when it becomes available" (Charles 2026-12-09: $97 includes it too).
const LIBRARY_TITLE = "Foot Resilience Library";
const LIBRARY_BODY =
  "Continue building strength, mobility, and confidence beyond your initial recovery with an expanding collection of guided video resources. Included when it becomes available.";

// Shared $97 Ownership and $497 Premium Lifetime offer compositions, used by both
// /checkout (Checkout.tsx) and /upgrade (Upgrade.tsx) so the approved copy lives in ONE
// place. Presentational only: callers pass every handler, and the per-page wording that
// differs between the two funnels (CTA label, reassurance lines, decline label) is passed
// in by the page. NO logic, routing, analytics or billing lives here.

// $97 Ownership offer card + the trailing HSA/FSA strip, guarantee and disclosure.
// Renders inside the caller's FunnelShell, after the caller's own hero.
export function Ownership97Offer({
  ctaLabel,
  onCta,
  reassurance,
  declineLabel,
  onDecline,
}: {
  ctaLabel: string;
  onCta: () => void;
  reassurance: string[];
  declineLabel: string;
  onDecline: () => void;
}) {
  return (
    <>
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
        <PrimaryCta label={ctaLabel} onClick={onCta} />
        <ReassuranceLines lines={reassurance} />
        <DeclineLink label={declineLabel} onClick={onDecline} />
      </OfferCardFrame>
      <HsaFsaStrip />
      <GuaranteeCard />
      <PlanDisclosure>
        Direct communication with Dr. Jonathan is available for the first 6 months and is limited to program-related guidance.
      </PlanDisclosure>
      <PlanDisclosure>
        Lifetime access requires all six monthly payments. If you cancel before completing ownership, in-app access to FCS and its exclusive member resources, including the Member Edition ebook, ends when your paid access expires.
      </PlanDisclosure>
    </>
  );
}

// $497 Premium Lifetime offer: hero + card + the trailing HSA/FSA strip, guarantee and
// disclosure. Renders inside the caller's FunnelShell, after the caller's own Back button.
// onChoose = the $497 CTA; onDecline = the "keep my $97 Ownership Plan" link.
export function Premium497Offer({ onChoose, onDecline }: { onChoose: () => void; onDecline: () => void }) {
  return (
    <>
      <FunnelHero
        eyebrow="BEFORE YOU FINALIZE YOUR PLAN"
        title={<TwoLines first="You've Chosen Lifetime." second="Now Make It Even Better." />}
        body="Everything you've chosen is included. Make one payment today, save $85, eliminate future monthly payments, and secure immediate lifetime ownership of your FCS Recovery Program."
      />
      <OfferCardFrame ribbon="SAVE $85 ON YOUR OWNERSHIP PLAN">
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
        <SectionEyebrow>EVERYTHING YOU'VE CHOSEN IS INCLUDED</SectionEyebrow>
        {/* Spec copy; "and future updates" and "your saved recovery history" kept from the old list. */}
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
        <PrimaryCta label="Choose My $497 Premium Lifetime Plan" onClick={onChoose} />
        <ReassuranceLines
          lock={false}
          lines={[
            "One secure payment. No monthly fees.",
            "Direct communication with Dr. Jonathan lasts 6 months.",
          ]}
        />
        <DeclineLink label="No thanks, I'll keep my $97 Ownership Plan." onClick={onDecline} />
      </OfferCardFrame>
      <HsaFsaStrip />
      <GuaranteeCard />
      <PlanDisclosure>
        Direct communication with Dr. Jonathan is available for the first 6 months and is limited to program-related guidance. Lifetime access to FCS and its exclusive digital member resources continues beyond that period. The Foot Resilience Library is included when available.
      </PlanDisclosure>
    </>
  );
}
