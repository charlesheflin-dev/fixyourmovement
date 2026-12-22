import { Check, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import runningIcon from "@/assets/comeback-running.webp";
import strengthIcon from "@/assets/comeback-strength.webp";
import mobilityIcon from "@/assets/comeback-mobility.webp";
import balanceIcon from "@/assets/comeback-balance.webp";

// FCS Comeback Program brand pieces (approved spec 2026-12-22). Two renderings share the same approved
// art + copy so the premium cards and the full explainer never drift:
//   - ComebackExplainer  → the full-length section under the "Two Reasons to Go Premium" banner.
//   - ComebackCardPanel  → the compact "INTRODUCING THE" panel inside the $97 and $497 carousel cards.
// Approach = recreated graphics + real HTML text: the four badge images (running + 3 pillars) are the EXACT
// supplied brand art (cropped + circle-masked, never redrawn); the pale-blue gradient, the wave band, and
// the dark-blue tagline ribbon are recreated as CSS + SVG so they stay crisp and responsive; all copy is
// native HTML text for mobile legibility. No "12-week", launch date, or guaranteed-outcome claim appears
// anywhere here: the program is upcoming and included with the two premium plans when launched, at no
// additional charge.

const PILLARS = [
  { icon: strengthIcon, label: "STRENGTH" },
  { icon: mobilityIcon, label: "MOBILITY" },
  { icon: balanceIcon, label: "BALANCE" },
] as const;

// Recreated wave band (SVG) — the signature light-blue swoosh behind the pillars, rebuilt as vector so it
// scales to any width without pixelating. Colour comes from the `text-*` class on the element.
function Wave({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 70"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-x-0 bottom-0 w-full", className)}
    >
      <path d="M0,42 C70,14 150,58 230,36 C300,17 360,46 400,32 L400,70 L0,70 Z" fill="currentColor" opacity="0.4" />
      <path d="M0,54 C90,30 170,66 260,47 C320,34 372,55 400,46 L400,70 L0,70 Z" fill="currentColor" opacity="0.75" />
    </svg>
  );
}

// The three pillar badges with their labels. `size` tunes the badge diameter for the compact card panel
// (sm) vs the full explainer (md). Labels are decorative repeats of the badge meaning, so the badge image
// itself is aria-hidden and the visible label text carries the meaning.
function PillarRow({ size }: { size: "sm" | "md" }) {
  const dim = size === "md" ? "h-[68px] w-[68px]" : "h-[52px] w-[52px]";
  return (
    <ul className="flex items-start justify-center gap-2 max-[359px]:gap-1.5">
      {PILLARS.map((p) => (
        <li key={p.label} className="flex flex-1 flex-col items-center gap-1.5">
          <img src={p.icon} alt="" aria-hidden="true" className={cn(dim, "object-contain drop-shadow-sm")} />
          <span className="rounded-full bg-white px-2.5 py-1 text-[12px] max-[359px]:px-2 max-[359px]:text-[11px] font-bold tracking-[0.04em] text-slate-900 shadow-sm">
            {p.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

function TaglineRibbon({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "mx-auto w-fit max-w-full rounded-full bg-gradient-to-r from-blue-800 to-blue-600 px-5 py-2 text-center font-bold italic leading-snug text-white shadow-sm shadow-blue-900/25",
        className,
      )}
    >
      Rebuild what pain put on hold.
    </p>
  );
}

// Compact Comeback panel for inside the two premium cards. Intentionally more prominent than the ebook
// bonus box, while staying a native element of the white pricing card.
export function ComebackCardPanel() {
  return (
    <div className="relative overflow-hidden rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50 to-white p-4 max-[359px]:p-3">
      <p className="text-center text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">Introducing the</p>
      <p className="mt-0.5 text-center text-[21px] max-[359px]:text-[19px] font-extrabold italic leading-tight tracking-tight text-slate-900">
        FCS Comeback Program
      </p>
      <p className="mt-1 text-center text-[12.5px] leading-snug text-slate-600">
        Your next chapter after plantar fasciitis recovery.
      </p>
      <div className="relative mt-3 pb-1">
        <Wave className="h-14 text-blue-200/70" />
        <div className="relative">
          <PillarRow size="sm" />
          <TaglineRibbon className="mt-3.5 px-4 py-1.5 text-[13px]" />
        </div>
      </div>
    </div>
  );
}

const EXPLAINER_BULLETS: { bold: string; rest: string }[] = [
  { bold: "Progressive, follow-along program", rest: " to build strength, mobility, and balance at your pace." },
  { bold: "Regain confidence", rest: " for daily life, work, travel, and the activities you enjoy most." },
  { bold: "A natural next step", rest: " after your plantar fasciitis recovery." },
  {
    bold: "Included with the $97 Premium Ownership and $497 Premium Lifetime plans",
    rest: " at no additional charge when launched.",
  },
];

// Full-length Comeback explainer, placed immediately beneath the "Two Reasons to Go Premium" banner and
// above the plan carousel. Replaces the old "Beyond Recovery" section in full. Stacks in natural reading
// order on mobile; the tall reference graphic is rebuilt as native text plus the supplied badge art.
export function ComebackExplainer() {
  return (
    <section className="relative mt-5 overflow-hidden rounded-2xl border-2 border-blue-200 bg-gradient-to-b from-blue-50 to-white px-4 py-6 sm:px-6">
      <p className="text-center text-[11px] sm:text-xs font-bold uppercase tracking-[0.1em] text-blue-600">
        Included with Premium Ownership and Premium Lifetime
      </p>
      <h3 className="mt-1 text-center text-[24px] sm:text-[30px] font-extrabold italic leading-tight tracking-tight text-slate-900">
        The FCS Comeback Program
      </h3>

      <img src={runningIcon} alt="" aria-hidden="true" className="mx-auto mt-4 h-24 w-24 object-contain drop-shadow" />

      <p className="mx-auto mt-4 max-w-[34rem] text-[15px] leading-relaxed text-slate-700">
        Plantar fasciitis may have slowed you down. The FCS Comeback Program is what comes next: progressive
        strength, mobility, and balance programming designed to help you rebuild, regain confidence in how you
        move, and get back to the activities you've been missing.
      </p>

      <div className="relative mt-5 pb-2">
        <Wave className="h-16 text-blue-200/70" />
        <div className="relative">
          <PillarRow size="md" />
          <TaglineRibbon className="mt-5 px-5 py-2 text-[15px] sm:text-[16px]" />
        </div>
      </div>

      <ul className="mt-5 space-y-3">
        {EXPLAINER_BULLETS.map((b) => (
          <li key={b.bold} className="grid grid-cols-[20px_minmax(0,1fr)] items-start gap-x-2.5">
            <Check className="mt-[2px] h-5 w-5 shrink-0 text-blue-600" strokeWidth={3} aria-hidden="true" />
            <span className="text-[14.5px] leading-snug text-slate-700">
              <span className="font-bold text-slate-900">{b.bold}</span>
              {b.rest}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex items-start gap-3 rounded-xl bg-blue-100/70 p-4">
        <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-blue-600" strokeWidth={2.25} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[17px] font-extrabold leading-tight text-slate-900">Your next chapter is included.</p>
          <p className="mt-1 text-[14px] leading-snug text-slate-700">
            The FCS Comeback Program is part of our expanded paid offering. Premium Ownership and Premium
            Lifetime members receive it when launched at no additional charge.
          </p>
        </div>
      </div>
    </section>
  );
}
