import type React from "react";
import { ArrowRight, CalendarCheck, ChartNoAxesColumnIncreasing, Check, ClipboardList } from "lucide-react";
import "./rebuild-section.css";

// /lp/download second section, "Stop Guessing. Start Rebuilding." (Matt's
// FCS_Download_Page_Section_2_Implementation_v1.0, 2026-12-10). Used only by DownloadApp.tsx;
// every style is scoped under .dl-rebuild. Static: no links, CTAs or tracking.
// Phone art: Matt's three approved screens, transparent margins trimmed, saved as WebP.

const BENEFITS = [
  "Just 10–20 minutes a day",
  "From the comfort of home",
  "Guidance that adapts to your foot",
  "No referrals or insurance approval",
  "No appointments or travel",
  "No rearranging your life",
];

const STEPS = [
  {
    title: "Find Your Starting Point",
    body: "Answer a few questions so your recovery plan starts where you are.",
    Icon: ClipboardList,
  },
  {
    title: "Follow Your Plan",
    body: "Know what to do each day, with guidance that adapts to how your foot feels.",
    Icon: CalendarCheck,
  },
  {
    title: "See Your Progress",
    body: "Track changes in pain and function. Progress when your foot is ready, not the calendar.",
    Icon: ChartNoAxesColumnIncreasing,
  },
];

const PHONES = [
  { src: "/images/download/phone-assessment.webp", w: 310, alt: "The app's functional assessment screen", center: false },
  { src: "/images/download/phone-exercises.webp", w: 319, alt: "The app's daily plan: morning pain and today's exercises", center: true },
  { src: "/images/download/phone-progress.webp", w: 314, alt: "The app's progress screen: pain and foot function over time", center: false },
];

export default function RebuildSection() {
  return (
    <section className="dl-rebuild" aria-labelledby="dl-rebuild-heading">
      <h2 id="dl-rebuild-heading" className="dl-rebuild__title">
        <span className="dl-rebuild__title-a">Stop Guessing.</span>{" "}
        <span className="dl-rebuild__title-b">Start Rebuilding.</span>
      </h2>
      <p className="dl-rebuild__sub">A structured, at-home recovery plan for lasting foot and heel pain relief.</p>

      <div className="dl-rebuild__grid">
        <div className="dl-rebuild__phones">
          {PHONES.map((p) => (
            <img
              key={p.src}
              src={p.src}
              alt={p.alt}
              width={p.w}
              height={640}
              loading="lazy"
              decoding="async"
              draggable={false}
              className={p.center ? "dl-rebuild__phone dl-rebuild__phone--center" : "dl-rebuild__phone"}
              style={{ "--ar": p.w / 640 } as React.CSSProperties}
            />
          ))}
        </div>

        <ul className="dl-rebuild__benefits">
          {BENEFITS.map((b) => (
            <li key={b} className="dl-rebuild__benefit">
              <span className="dl-rebuild__check" aria-hidden="true">
                <Check strokeWidth={3.25} />
              </span>
              <span>{b}</span>
            </li>
          ))}
        </ul>

        <ol className="dl-rebuild__steps">
          {STEPS.map(({ title, body, Icon }, i) => (
            <li key={title} className="dl-rebuild__step">
              <div className="dl-rebuild__step-head">
                <span className="dl-rebuild__num" aria-hidden="true">{i + 1}</span>
                <Icon className="dl-rebuild__icon" aria-hidden="true" strokeWidth={1.75} />
                <h3 className="dl-rebuild__step-title">{title}</h3>
              </div>
              <p className="dl-rebuild__step-body">{body}</p>
              {i < STEPS.length - 1 && <ArrowRight className="dl-rebuild__arrow" aria-hidden="true" strokeWidth={2} />}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
