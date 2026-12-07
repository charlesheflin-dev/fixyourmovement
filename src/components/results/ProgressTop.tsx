import { ArrowRight } from "lucide-react";
import JourneyVideo, { CompleteBadge, hasDrJonathanParts, weekChips, type JourneyVideoData } from "./JourneyVideo";

// New top of the Progress (Results) page, shown when the person's video is ready (look/feel from the
// Progress-Page-Video-Build-Spec §2, mockups approved by Matt 2026-12-06; Charles 2026-12-06 kept the
// video's own week unchanged and wrapped it in Dr. Jonathan's intro/outro). Replaces the blue band:
// a soft blue-to-white wash with the badge, headline, video, AI label and three number chips, then the
// "I'm Ready for More" button section. Phone first; on desktop the video sits left and everything else right.

// The app's own phase names and captions (app Onboarding.tsx / JourneyMap.tsx).
const PHASES = [
  { phase: 1, step: "Phase 1", name: "Reset", caption: "Build your foundation" },
  { phase: 2, step: "Phase 2", name: "Build", caption: "Rebuild capacity" },
  { phase: 3, step: "Phase 3", name: "Perform", caption: "Return to activity" },
];
const CALM = { phase: -1, step: "Start", name: "Calm", caption: "Settle symptoms" };

export const READY_SECTION_ID = "ready-for-more";

export default function ProgressTop({
  userId, video, currentPhase, checkoutHref, onCta,
}: {
  userId: string;
  video: JourneyVideoData;
  currentPhase: number;
  checkoutHref: string;
  onCta: (where: "top" | "end_card") => void;
}) {
  const chips = weekChips(video.data);
  const steps = currentPhase === -1 ? [CALM, ...PHASES] : PHASES;

  return (
    <section className="bg-gradient-to-b from-blue-50 to-white px-5 pt-6 pb-10 lg:pt-12 lg:pb-16" aria-label="Your first seven check-ins">
      <div className="max-w-lg lg:max-w-5xl mx-auto grid lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-x-14 lg:items-start">

        {/* Badge + headline */}
        <div className="text-center lg:text-left lg:col-start-2 lg:row-start-1">
          <CompleteBadge />
          <h1 className="mt-4 text-[25px] leading-[1.15] lg:text-4xl font-extrabold text-slate-900 tracking-tight">
            Your first seven check-ins, <span className="text-blue-600">in your own numbers</span>
          </h1>
          <p className="mt-2 text-slate-500 text-[15px]">A short video from Dr. Jonathan about your week.</p>
        </div>

        {/* Video + AI label */}
        <div className="mt-5 lg:mt-0 lg:col-start-1 lg:row-start-1 lg:row-span-3">
          <JourneyVideo
            userId={userId}
            video={video}
            checkoutHref={checkoutHref}
            onCtaClick={() => onCta("end_card")}
            readyTargetId={READY_SECTION_ID}
          />
          <p className="mt-3 text-center text-slate-500 text-xs leading-relaxed max-w-[400px] mx-auto">
            {hasDrJonathanParts(video)
              ? "Your week is narrated by an AI version of Dr. Jonathan's voice, using your own check-ins."
              : "Narrated by Dr. Jonathan's AI assistant, from your own check-ins."}
          </p>
        </div>

        {/* Number chips */}
        <div
          className="mt-5 lg:mt-6 grid gap-2.5 lg:col-start-2 lg:row-start-2"
          style={{ gridTemplateColumns: `repeat(${chips.length}, minmax(0, 1fr))` }}
        >
          {chips.map((c) => (
            <div key={c.label} className="rounded-xl bg-white border border-slate-200 py-2.5 text-center">
              <p className="text-xl font-bold text-slate-900">{c.n.toLocaleString()}</p>
              <p className="text-xs text-slate-500">{c.label}</p>
            </div>
          ))}
        </div>

        {/* Button section */}
        <div id={READY_SECTION_ID} className="mt-10 lg:mt-8 lg:col-start-2 lg:row-start-3 scroll-mt-6">
          <div className="text-center lg:text-left">
            <h2 className="text-xl font-extrabold text-slate-900">Your journey is just beginning.</h2>
            <p className="mt-1 text-slate-500 text-sm">You've started building the habit. Now let's build your capacity.</p>
          </div>

          <ol className="mt-5 grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
            {steps.map((s) => {
              const here = s.phase === currentPhase;
              return (
                <li
                  key={s.step}
                  className={`relative rounded-xl px-2 pt-3 pb-2.5 text-center ${here ? "border-2 border-blue-600 bg-blue-50" : "border border-slate-200 bg-white"}`}
                  aria-current={here ? "step" : undefined}
                >
                  {here && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-blue-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                      You're here
                    </span>
                  )}
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{s.step}</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{s.name}</p>
                  <p className="text-[11px] leading-tight text-slate-500 mt-0.5">{s.caption}</p>
                </li>
              );
            })}
          </ol>

          <p className="mt-7 text-center text-lg font-bold text-slate-900">Ready for what's next?</p>
          <a
            href={checkoutHref}
            onClick={() => onCta("top")}
            className="mt-3 flex w-full items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg py-4 rounded-xl transition-colors shadow-lg shadow-blue-600/25"
          >
            I'm Ready for More <ArrowRight size={20} />
          </a>
          <p className="mt-3 text-center text-slate-500 text-sm">Your progress is saved. Pick up where you left off.</p>
          <p className="mt-1 text-center text-slate-400 text-xs">
            Instant access &nbsp;·&nbsp; 30-Day Guarantee &nbsp;·&nbsp; Lifetime Access
          </p>
        </div>
      </div>
    </section>
  );
}
