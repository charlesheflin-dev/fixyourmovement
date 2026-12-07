import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { CheckCircle, TrendingUp, Map, Video, ArrowRight, Shield, Zap, Infinity } from "lucide-react";
import MemberStories from "@/components/MemberStories";
import MemberStoriesPreview, { PREVIEW_TESTIMONIAL_IDS } from "@/components/MemberStoriesPreview";
import { JourneyLoading, fetchJourneyVideo, weekNumbers, type JourneyData, type JourneyStatus } from "@/components/results/JourneyVideo";
import ProgressTop from "@/components/results/ProgressTop";
import logo from "@/assets/logo.png";

const GET_RESULTS_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/get-results-data";
const CHECKOUT_URL = "/checkout";
const APP_URL = "https://app.fixyourmovement.com/";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSIGHTS_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/generate-results-insights";

interface ResultsData {
  currentPhase: number;
  currentWeek: number;
  daysLogged: number;
  startingPain: number | null;
  latestPain: number | null;
  painDrop: number | null;
  faamBaseline: number | null;
  faamPhase2Start: number | null;
  currentStreak: number;
  trialSessionsCompleted: number;
  totalReps: number;
  painTimeline: { date: string; pain: number | null; capacity: number | null }[];
}

interface InsightsData {
  heroSubhead: string;
  trendInsight: string;
  accomplishmentsCopy: string;
  finalCtoCopy: string[];
}

const FALLBACK_INSIGHTS: InsightsData = {
  heroSubhead: "You showed up every day and did the work. That's what creates real change.",
  trendInsight: "Your foot is adapting to the structured load you've been giving it. Consistency over time is what drives lasting recovery.",
  accomplishmentsCopy: "Showing up consistently is the most important thing you built.",
  finalCtoCopy: [
    "You've already put in the work.",
    "You've established a starting point.",
    "You've built real consistency.",
    "Your next phase is ready.",
  ],
};

// --- One set of numbers (Progress-Page-Video-Build-Spec §4 Fix 1, 2026-12-06) ---
// When the person's video is ready, every number on the page comes from the video's facts (their first 7
// check-ins, pain on the first and last of them), not from the all-time counts and the signup pain answer:
// the page used to say 7 in the video, 8 check-in days further down, and 8 → 5 vs 5 → 5 for pain. The
// facts carry no dates, so the pain chart is labelled by check-in number.
function withVideoNumbers(d: ResultsData, v: JourneyData): ResultsData {
  const w = weekNumbers(v);
  return {
    ...d,
    currentWeek: 1,
    daysLogged: w.checkIns,
    startingPain: w.painFirst,
    latestPain: w.painLast,
    painDrop: w.painFirst != null && w.painLast != null ? w.painFirst - w.painLast : null,
    currentStreak: w.checkIns,
    trialSessionsCompleted: v.sessions,
    totalReps: v.totalReps,
    painTimeline: v.painByDay.map((pain, i) => ({ date: `Check-in ${i + 1}`, pain: pain ?? null, capacity: null })),
  };
}

// --- Foot-function (FAAM-ADL) before/after ---
// Single source of truth for the improvement gate so the flat-hero copy swap and
// the card never disagree. adl_score is 0-100; the pair is shown only when it
// improved by a whole rounded point (Option A: foot function appears only as a
// win, never flat or down. Phase-1 Promotion gates on pain/capacity, not FAAM, so
// some promoted users have a flat/negative delta and must not see a discouraging
// number on the upgrade page).
function faamGain(baseline: number | null, phase2Start: number | null): number | null {
  if (baseline == null || phase2Start == null) return null;
  const gain = Math.round(phase2Start) - Math.round(baseline);
  return gain >= 1 ? gain : null;
}

function FaamProgressCard({ baseline, phase2Start }: { baseline: number | null; phase2Start: number | null }) {
  const gain = faamGain(baseline, phase2Start);
  if (gain === null) return null;
  const before = Math.round(baseline as number);
  const after = Math.round(phase2Start as number);
  return (
    <div className="bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-5 mb-5">
      <p className="text-blue-200 text-[11px] font-semibold uppercase tracking-wide mb-3">
        Foot Function <span className="text-blue-300 normal-case font-normal">(out of 100)</span>
      </p>
      <div className="grid grid-cols-3 gap-4">
        <div className="text-center">
          <p className="text-blue-200 text-[11px] font-semibold uppercase tracking-wide mb-1">Starting</p>
          <p className="text-3xl font-bold text-white">{before}</p>
        </div>
        <div className="text-center border-x border-white/20">
          <p className="text-green-300 text-[11px] font-semibold uppercase tracking-wide mb-1">Improvement</p>
          <p className="text-3xl font-bold text-green-300">+{gain}</p>
          <p className="text-green-300 text-[10px] font-bold uppercase tracking-wide">Points</p>
        </div>
        <div className="text-center">
          <p className="text-blue-200 text-[11px] font-semibold uppercase tracking-wide mb-1">Now</p>
          <p className="text-3xl font-bold text-green-300">{after}</p>
        </div>
      </div>
    </div>
  );
}

// ── Section 1: Recovery Week Complete Hero ────────────────────────────────────

function HeroSection({ data, insights, insightsLoading }: { data: ResultsData; insights: InsightsData; insightsLoading: boolean }) {
  const hasPainDrop = data.painDrop !== null && data.painDrop > 0;

  return (
    <section className="relative bg-gradient-to-b from-blue-600 to-blue-800 pt-10 pb-20 px-6">
      <div className="max-w-lg mx-auto text-center">

        {/* Badge */}
        <div className="inline-flex items-center gap-2 bg-green-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full mb-8">
          <CheckCircle size={14} />
          Recovery Week Complete
        </div>

        {/* Headline */}
        <h1 className="text-4xl sm:text-5xl font-bold text-white leading-tight mb-4">
          You Started.<br />
          You Showed Up.<br />
          You Made Progress.
        </h1>

        {/* Subhead */}
        <p className="text-blue-100 text-base leading-relaxed mb-8">
          {insightsLoading
            ? <span className="inline-block bg-white/20 rounded animate-pulse w-64 h-5" />
            : insights.heroSubhead}
        </p>

        {/* Pain stats card */}
        {hasPainDrop && (
          <div className="bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-5 mb-5">
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center">
                <p className="text-blue-200 text-[11px] font-semibold uppercase tracking-wide mb-1">Starting Pain</p>
                <p className="text-3xl font-bold text-white">{data.startingPain}<span className="text-lg font-normal text-blue-200">/10</span></p>
              </div>
              <div className="text-center border-x border-white/20">
                <p className="text-green-300 text-[11px] font-semibold uppercase tracking-wide mb-1">Improvement</p>
                <p className="text-3xl font-bold text-green-300">&#8722;{data.painDrop}</p>
                <p className="text-green-300 text-[10px] font-bold uppercase tracking-wide">Points</p>
              </div>
              <div className="text-center">
                <p className="text-blue-200 text-[11px] font-semibold uppercase tracking-wide mb-1">Pain Today</p>
                <p className="text-3xl font-bold text-green-300">{data.latestPain}<span className="text-lg font-normal text-blue-200">/10</span></p>
              </div>
            </div>
          </div>
        )}

        <FaamProgressCard baseline={data.faamBaseline} phase2Start={data.faamPhase2Start} />

        {/* Accomplishment row */}
        <div className="grid grid-cols-3 gap-3 mb-8">
          {[
            { icon: "📅", value: data.daysLogged, label: "Days Logged" },
            { icon: "👟", value: data.trialSessionsCompleted, label: "Recovery Sessions" },
            { icon: "🔥", value: data.currentStreak, label: "Days Checked In" },
          ].map((item, i) => (
            <div key={i} className="bg-white/10 backdrop-blur border border-white/20 rounded-xl p-3 text-center">
              <p className="text-2xl mb-1">{item.icon}</p>
              <p className="text-2xl font-bold text-white">{item.value}</p>
              <p className="text-blue-200 text-[10px] font-semibold uppercase tracking-wide leading-tight mt-0.5">{item.label}</p>
            </div>
          ))}
        </div>

        {/* Success card */}
        <div className="bg-white/10 backdrop-blur border border-white/20 rounded-xl px-4 py-3 flex items-center gap-3 mb-8 text-left">
          <CheckCircle size={20} className="text-green-300 shrink-0" />
          <div>
            <p className="text-white font-semibold text-sm">Your progress has been saved.</p>
            <p className="text-blue-200 text-xs">Your next progression is ready.</p>
          </div>
        </div>

      </div>

      {/* Wave bottom edge */}
      <div className="absolute bottom-0 left-0 right-0 overflow-hidden leading-none">
        <svg viewBox="0 0 1440 60" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" className="w-full h-12">
          <path d="M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z" fill="white" />
        </svg>
      </div>
    </section>
  );
}

// ── Section 2: Progress Trend ─────────────────────────────────────────────────

function ProgressTrendSection({ data, insights, insightsLoading, video }: { data: ResultsData; insights: InsightsData; insightsLoading: boolean; video?: JourneyData }) {
  const hasTimeline = data.painTimeline && data.painTimeline.length >= 2;
  // Spec §4 Fix 3: with the video's numbers, when check-in 7 pain is not lower than check-in 1 the
  // "right direction" headline and the AI trend line are replaced (they claimed relief that isn't there).
  const notLower = !!video && !(video.startPain != null && video.latestPain != null && video.latestPain < video.startPain);

  if (!hasTimeline) return null;

  const chartData = data.painTimeline.map((p) => ({
    date: /^\d{4}-/.test(p.date) ? p.date.slice(5) : p.date, // MM-DD, or "Check-in N" from the video's facts
    pain: p.pain,
    capacity: p.capacity !== null ? Math.round(p.capacity * 10) / 10 : null,
  }));

  // Hide capacity line if more than 80% of values are identical (legacy flat-line detection)
  const capacityValues = chartData.map((d) => d.capacity).filter((v) => v !== null);
  const mostCommonCapacity = capacityValues.length > 0
    ? capacityValues.sort((a, b) =>
        capacityValues.filter((v) => v === a).length - capacityValues.filter((v) => v === b).length
      ).pop()
    : null;
  const flatCapacityCount = capacityValues.filter((v) => v === mostCommonCapacity).length;
  const showCapacity = capacityValues.length > 0 && flatCapacityCount / capacityValues.length < 0.8;

  return (
    <section id="progress-trend" className="scroll-mt-16 py-10 px-6 bg-white border-t border-slate-100">
      <div className="max-w-lg mx-auto">

        {/* Label */}
        <div className="flex items-center gap-2 mb-3">
          <TrendingUp size={14} className="text-blue-600" />
          <p className="text-blue-600 text-xs font-bold uppercase tracking-widest">Your Progress Trend</p>
        </div>

        {/* Headline */}
        <h2 className="text-2xl font-bold text-slate-900 leading-tight mb-3">
          {notLower ? "You've Built the Habit Recovery Starts With." : "You've Already Started Moving in the Right Direction."}
        </h2>

        <p className="text-slate-500 text-sm leading-relaxed mb-6">
          Your progress tells a story.
        </p>

        {/* Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 mb-4">
          <div className="flex items-center gap-4 mb-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-blue-500 inline-block rounded" /> Pain Score (0–10)</span>
            {showCapacity && <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-green-500 inline-block rounded" /> Capacity Score (0–10)</span>}
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#94A3B8" }} tickLine={false} />
              <YAxis domain={[0, 10]} tick={{ fontSize: 10, fill: "#94A3B8" }} tickLine={false} />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #E2E8F0" }}
                labelStyle={{ color: "#475569", fontWeight: 600 }}
              />
              <Line type="monotone" dataKey="pain" stroke="#3B82F6" strokeWidth={2} dot={{ r: 3, fill: "#3B82F6" }} name="Pain" connectNulls />
              {showCapacity && <Line type="monotone" dataKey="capacity" stroke="#22C55E" strokeWidth={2} dot={{ r: 3, fill: "#22C55E" }} name="Capacity" connectNulls />}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Progress insight card — always shown, AI-driven */}
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-4 flex items-start gap-3 mb-5">
          <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center shrink-0 mt-0.5">
            <TrendingUp size={14} className="text-green-600" />
          </div>
          <div>
            {notLower
              ? <p className="text-green-700 text-sm leading-relaxed">You built the consistency your recovery is built on.</p>
              : insightsLoading
              ? <div className="space-y-2"><div className="bg-green-200 rounded animate-pulse h-4 w-48" /><div className="bg-green-100 rounded animate-pulse h-3 w-64" /></div>
              : <p className="text-green-700 text-sm leading-relaxed">{insights.trendInsight}</p>
            }
          </div>
        </div>

        {/* Transition line */}
        <p className="text-slate-400 text-sm text-center leading-relaxed">
          The goal isn't temporary relief.<br />It's building the capacity to keep moving forward.
        </p>

      </div>
    </section>
  );
}

// ── Section 3: What You Accomplished ─────────────────────────────────────────

function AccomplishmentsSection({ data, insights, insightsLoading, video }: { data: ResultsData; insights: InsightsData; insightsLoading: boolean; video?: JourneyData }) {
  // With the video's numbers: "every day" only when the 7 check-ins were 7 days in a row.
  const loggedLine = video && !weekNumbers(video).inARow ? "You logged your pain and symptoms at every check-in." : "You logged your pain and symptoms every day.";
  return (
    <section className="py-10 px-6 bg-slate-50 border-t border-slate-100">
      <div className="max-w-lg mx-auto">

        {/* Label */}
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="text-base">🏆</span>
          <p className="text-blue-600 text-xs font-bold uppercase tracking-widest">What You Accomplished This Week</p>
        </div>

        {/* Headline */}
        <h2 className="text-2xl font-bold text-slate-900 leading-tight text-center mb-3">
          You Showed Up.<br />That's Something To Be Proud Of.
        </h2>

        {/* Supporting copy */}
        <p className="text-slate-500 text-sm text-center leading-relaxed mb-7">
          {insightsLoading
            ? <span className="inline-block bg-slate-200 rounded animate-pulse w-56 h-4" />
            : insights.accomplishmentsCopy}
        </p>

        {/* Achievement grid — 2x2 */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          {[
            { icon: "📅", value: data.trialSessionsCompleted, label: "Recovery Sessions", sub: `You completed ${data.trialSessionsCompleted} guided recovery sessions.` },
            { icon: "📊", value: data.daysLogged, label: "Symptom Check-ins", sub: loggedLine },
            { icon: "💪", value: data.totalReps > 0 ? data.totalReps : "—", label: "Exercise Reps", sub: "You put in the reps and gave your foot what it needs." },
            { icon: "🔥", value: data.currentStreak, label: "Days Checked In", sub: "You kept showing up and checking in." },
          ].map((item, i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 text-center shadow-sm">
              <p className="text-2xl mb-2">{item.icon}</p>
              <p className="text-3xl font-bold text-blue-600 mb-1">{item.value}</p>
              <p className="text-slate-700 text-xs font-bold uppercase tracking-wide mb-1">{item.label}</p>
              <p className="text-slate-400 text-xs leading-snug">{item.sub}</p>
            </div>
          ))}
        </div>

        {/* Success card */}
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <CheckCircle size={18} className="text-green-500 shrink-0" />
          <div>
            <p className="text-green-800 text-sm font-bold">You're not starting from scratch.</p>
            <p className="text-green-700 text-xs">You've already built momentum. Now it's time to keep building.</p>
          </div>
        </div>

      </div>
    </section>
  );
}

// ── Section 4: Recovery Roadmap ───────────────────────────────────────────────

function RoadmapSection({ data, hideWeek }: { data: ResultsData; hideWeek?: boolean }) {
  const { currentPhase, currentWeek } = data;

  // Build phase list — only include Calm Mode if user is currently in it
  const allPhases: {
    key: string;
    phaseNum: number;
    label: string;
    name: string;
    caption?: string;
    weeks?: string;
    bullets: string[];
    state: "completed" | "active" | "upcoming";
    weekLabel?: string;
  }[] = [];

  if (currentPhase === -1) {
    allPhases.push({
      key: "calm",
      phaseNum: -1,
      label: "Calm Mode",
      name: "Calm Mode",
      bullets: ["Reducing Load", "Managing Flare-Up", "Building Baseline"],
      state: "active",
      weekLabel: `Week ${currentWeek}`,
    });
  }

  allPhases.push({
    key: "phase1",
    phaseNum: 1,
    label: "Phase 1",
    name: "Reset",
    caption: "Build your foundation",
    weeks: "Weeks 1–4",
    bullets: ["Strength", "Stability", "Movement Quality"],
    state: currentPhase > 1 ? "completed" : currentPhase === 1 ? "active" : "upcoming",
    weekLabel: currentPhase === 1 ? `Week ${currentWeek}` : undefined,
  });

  allPhases.push({
    key: "phase2",
    phaseNum: 2,
    label: "Phase 2",
    name: "Build",
    caption: "Rebuild capacity",
    weeks: "Weeks 5–8",
    bullets: ["Load Tolerance", "Confidence", "Resilience"],
    state: currentPhase > 2 ? "completed" : currentPhase === 2 ? "active" : "upcoming",
    weekLabel: currentPhase === 2 ? `Week ${currentWeek}` : undefined,
  });

  allPhases.push({
    key: "phase3",
    phaseNum: 3,
    label: "Phase 3",
    name: "Perform",
    caption: "Return to activity",
    weeks: "Weeks 9–12",
    bullets: ["Move More", "Do More", "Trust Your Foot Again"],
    state: currentPhase > 3 ? "completed" : currentPhase === 3 ? "active" : "upcoming",
    weekLabel: currentPhase === 3 ? `Week ${currentWeek}` : undefined,
  });

  return (
    <section className="py-10 px-6 bg-white border-t border-slate-100">
      <div className="max-w-lg mx-auto">

        {/* Label */}
        <div className="flex items-center justify-center gap-2 mb-3">
          <Map size={14} className="text-blue-600" />
          <p className="text-blue-600 text-xs font-bold uppercase tracking-widest">Your Recovery Roadmap</p>
        </div>

        {/* Headline */}
        <h2 className="text-2xl font-bold text-slate-900 leading-tight text-center mb-3">
          Here's What Comes Next.<br />You're Right On Track.
        </h2>

        <p className="text-slate-500 text-sm text-center leading-relaxed mb-8">
          Recovery happens in phases. You've already completed the first step.
        </p>

        {/* Vertical timeline */}
        <div className="relative">
          {/* Connecting line */}
          <div className="absolute left-5 top-6 bottom-6 w-0.5 bg-slate-200" />

          <div className="space-y-4">
            {allPhases.map((phase, i) => (
              <div key={phase.key} className="relative flex gap-4">
                {/* Node */}
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 z-10 border-2 ${
                  phase.state === "completed"
                    ? "bg-green-500 border-green-500"
                    : phase.state === "active"
                    ? "bg-blue-600 border-blue-600"
                    : "bg-white border-slate-300"
                }`}>
                  {phase.state === "completed"
                    ? <CheckCircle size={18} className="text-white" />
                    : phase.state === "active"
                    ? <span className="text-white text-sm font-bold">{i + 1}</span>
                    : <span className="text-slate-400 text-sm font-bold">{i + 1}</span>
                  }
                </div>

                {/* Card */}
                <div className={`flex-1 rounded-xl border px-4 py-4 mb-1 ${
                  phase.state === "completed"
                    ? "bg-green-50 border-green-200"
                    : phase.state === "active"
                    ? "bg-blue-50 border-blue-200"
                    : "bg-white border-slate-200 opacity-80"
                }`}>
                  <p className={`text-xs font-bold uppercase tracking-widest mb-0.5 ${
                    phase.state === "completed" ? "text-green-600"
                    : phase.state === "active" ? "text-blue-600"
                    : "text-slate-400"
                  }`}>{phase.label}</p>
                  <p className={`font-bold text-base mb-0.5 ${
                    phase.state === "completed" ? "text-green-800"
                    : phase.state === "active" ? "text-slate-900"
                    : "text-slate-400"
                  }`}>{phase.name}</p>
                  {phase.caption && (
                    <p className={`text-xs mb-1 ${phase.state === "upcoming" ? "text-slate-400" : "text-slate-500"}`}>{phase.caption}</p>
                  )}
                  {phase.weeks && phase.state !== "active" && (
                    <p className="text-slate-400 text-xs mb-2">{phase.weeks}</p>
                  )}
                  {phase.state === "completed" && (
                    <span className="inline-block bg-green-500 text-white text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full mb-2">
                      Complete
                    </span>
                  )}
                  {phase.state === "active" && (
                    <span className="inline-block bg-blue-600 text-white text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full mb-2">
                      {hideWeek || !phase.weekLabel ? "You Are Here" : <>You Are Here — {phase.weekLabel}</>}
                    </span>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {phase.bullets.map((b, j) => (
                      <span key={j} className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        phase.state === "completed"
                          ? "bg-green-100 text-green-700"
                          : phase.state === "active"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-100 text-slate-400"
                      }`}>{b}</span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reassurance card */}
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center gap-3 mt-6">
          <CheckCircle size={18} className="text-green-500 shrink-0" />
          <div>
            <p className="text-green-800 text-sm font-bold">You're not starting over.</p>
            <p className="text-green-700 text-xs">You've already laid the groundwork. Your next phase is ready.</p>
          </div>
        </div>

      </div>
    </section>
  );
}

// ── Section 5: Personal Message from Dr. Jonathan ────────────────────────────

// showVideo = false when the new video is at the top of the page (spec: it replaces this older
// Stream message); the section's words stay.
function DrJonathanSection({ showVideo = true }: { showVideo?: boolean }) {
  const [posterVisible, setPosterVisible] = useState(true);
  return (
    <section className="py-10 px-6 bg-slate-50 border-t border-slate-100">
      <div className="max-w-lg mx-auto">

        {/* Label */}
        <div className="flex items-center justify-center gap-2 mb-3">
          <Video size={14} className="text-blue-600" />
          <p className="text-blue-600 text-xs font-bold uppercase tracking-widest">A Personal Message From Dr. Jonathan</p>
        </div>

        {/* Headline */}
        <h2 className="text-2xl font-bold text-slate-900 leading-tight text-center mb-5">
          You Made It Through Recovery Week.
        </h2>

        {/* Supporting copy */}
        <div className="text-center text-slate-500 text-sm leading-relaxed mb-6 space-y-1">
          <p>Most people never make it this far.</p>
          <p>You showed up.</p>
          <p>You stayed consistent.</p>
          <p>You started building momentum.</p>
        </div>

        {showVideo && <>
        <div className="rounded-2xl overflow-hidden shadow-lg mb-3" style={{ position: "relative", paddingTop: "56.25%" }}>
          <iframe
            src={`https://customer-hene8ngxxo3eajlj.cloudflarestream.com/7e581f9df0bbb0e4ee02287983d4f31b/iframe${!posterVisible ? "?autoplay=true" : ""}`}
            style={{ border: "none", position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
          {posterVisible && (
          <div
            onClick={() => setPosterVisible(false)}
            style={{
              position: "absolute", top: 0, left: 0, width: "100%", height: "100%",
              backgroundImage: "url(https://imagedelivery.net/ZUbdF1A6bMNaR2l0OC84jw/0a87b6a7-6fb2-48dc-9e26-aa5c134c0200/public)",
              backgroundSize: "cover", backgroundPosition: "center",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center"
            }}
          >
            <div style={{
              width: 64, height: 64, borderRadius: "50%",
              backgroundColor: "rgba(255,255,255,0.9)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 4px 24px rgba(0,0,0,0.3)"
            }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#2563EB">
                <polygon points="5,3 19,12 5,21" />
              </svg>
            </div>
          </div>
          )}
        </div>
        <p className="text-slate-400 text-xs text-center mb-6">A message from Dr. Jonathan</p>
        </>}

        {/* Encouragement card */}
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-4 text-center">
          <CheckCircle size={18} className="text-green-500 mx-auto mb-2" />
          <p className="text-green-800 text-sm font-bold mb-1">You've already proven that you can be consistent.</p>
          <p className="text-green-700 text-sm">That's what creates real change. Keep going.</p>
        </div>

      </div>
    </section>
  );
}

// ── Section 6: Your Next Step (Offer) ────────────────────────────────────────

function NextStepSection() {
  return (
    <section className="py-10 px-6 bg-white border-t border-slate-100">
      <div className="max-w-lg mx-auto">

        {/* Label */}
        <div className="flex items-center justify-center gap-2 mb-3">
          <ArrowRight size={14} className="text-blue-600" />
          <p className="text-blue-600 text-xs font-bold uppercase tracking-widest">Your Next Step</p>
        </div>

        {/* Headline */}
        <h2 className="text-2xl font-bold text-slate-900 leading-tight text-center mb-3">
          Your Next Phase Is Ready.<br />Let's Keep The Momentum Going.
        </h2>

        <p className="text-slate-500 text-sm text-center leading-relaxed mb-6">
          You've built a strong foundation. Your personalized Phase 1 plan is ready.
        </p>

        {/* Primary CTA */}
        <a
          href={CHECKOUT_URL}
          onClick={() => window.gtag?.("event", "checkout_click", { event_category: "conversion", event_label: "results_offer_cta" })}
          className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg text-center py-4 rounded-xl transition-colors shadow-lg mb-4"
        >
          Continue My Recovery &#8594;
        </a>

        {/* Trust row */}
        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { icon: <Shield size={16} className="text-blue-500 mx-auto mb-1" />, label: "30-Day Guarantee" },
            { icon: <Zap size={16} className="text-blue-500 mx-auto mb-1" />, label: "Instant Access" },
            { icon: <Infinity size={16} className="text-blue-500 mx-auto mb-1" />, label: "Lifetime Access" },
          ].map((item, i) => (
            <div key={i} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
              {item.icon}
              <p className="text-slate-600 text-xs font-semibold leading-tight">{item.label}</p>
            </div>
          ))}
        </div>

        {/* Member Stories preview (2026-11-16) — named stories; replaces the aliased carousel */}
        <div className="mt-8">
          <p className="text-blue-600 text-[13px] font-semibold uppercase tracking-widest mb-2 text-center">Real Member Stories</p>
          <p className="text-slate-500 text-sm text-center mb-5">In their own words, shared with permission.</p>
          <MemberStoriesPreview moreTargetId="member-stories" />
        </div>

      </div>
    </section>
  );
}

// ── Section 7: Don't Start Over. Keep Going. ─────────────────────────────────

function FinalCtaSection({ insights, insightsLoading }: { insights: InsightsData; insightsLoading: boolean }) {
  const checkoutHref = CHECKOUT_URL;
  return (
    <section className="py-12 px-6 bg-slate-50 border-t border-slate-100">
      <div className="max-w-lg mx-auto text-center">

        {/* Icon */}
        <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mx-auto mb-6">
          <ArrowRight size={24} className="text-blue-600" />
        </div>

        {/* Headline */}
        <h2 className="text-3xl font-bold text-slate-900 leading-tight mb-2">
          Don't Start Over.
        </h2>
        <h2 className="text-3xl font-bold text-slate-900 leading-tight mb-6">
          Keep Going.
        </h2>
        <div className="w-12 h-1 bg-blue-600 rounded-full mx-auto mb-6" />

        {/* Body */}
        <div className="text-slate-500 text-sm leading-loose mb-8 space-y-1">
          {insightsLoading
            ? [1,2,3,4].map((i) => <div key={i} className="bg-slate-200 rounded animate-pulse h-4 w-48 mx-auto mb-1" />)
            : (insights.finalCtoCopy ?? FALLBACK_INSIGHTS.finalCtoCopy).map((line, i) => <p key={i}>{line}</p>)
          }
        </div>

        {/* Success card */}
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-4 flex items-center gap-3 text-left mb-8">
          <CheckCircle size={20} className="text-green-500 shrink-0" />
          <div>
            <p className="text-green-800 text-sm font-bold">Everything you've completed has been saved.</p>
            <p className="text-green-700 text-xs mt-0.5">Your next progression is ready.</p>
          </div>
        </div>

        {/* Final CTA */}
        <a
          href={checkoutHref}
          onClick={() => window.gtag?.("event", "checkout_click", { event_category: "conversion", event_label: "results_final_cta" })}
          className="block w-full bg-green-500 hover:bg-green-600 text-white font-bold text-lg py-5 rounded-xl transition-colors shadow-lg mb-3"
        >
          Continue My Recovery &#8594;
        </a>

        {/* Reassurance row */}
        <p className="text-slate-400 text-xs mb-8">
          Instant access &nbsp;·&nbsp; 30-Day Guarantee &nbsp;·&nbsp; Lifetime Access
        </p>


      </div>
    </section>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

// Slice C: data-quality heroes

// Shown when the user has zero logged days — no progress to report yet, so we
// reframe honestly instead of showing results. The page then continues to the
// same standard offer as every mode (NextStepSection + FinalCtaSection ->
// /checkout); the free week this used to route to was removed 2026-10-03.
function NoLogsHeroSection() {
  return (
    <section className="relative bg-gradient-to-b from-blue-600 to-blue-800 pt-10 pb-20 px-6">
      <div className="max-w-lg mx-auto text-center">
        <div className="inline-flex items-center gap-2 bg-blue-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full mb-8">
          <CheckCircle size={14} />
          Your Trial
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold text-white leading-tight mb-4">
          Your Results Start<br />With Your First Log.
        </h1>
        <p className="text-blue-100 text-base leading-relaxed mb-8">
          We don&apos;t have any logged days for you yet, and that&apos;s okay. The Foot Capacity System builds your results from how your foot responds day to day. Log a few days inside the app and your real, personalized progress will show up right here.
        </p>
      </div>
      <div className="absolute bottom-0 left-0 right-0 overflow-hidden leading-none">
        <svg viewBox="0 0 1440 60" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" className="w-full h-12">
          <path d="M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z" fill="white" />
        </svg>
      </div>
    </section>
  );
}

// Shown when the user logged days but pain has not improved yet. Validate the
// effort (never fabricate progress). The page then continues to the same
// standard offer as every mode (NextStepSection + FinalCtaSection -> /checkout).
function FlatHeroSection({ data }: { data: ResultsData }) {
  const faamImproved = faamGain(data.faamBaseline, data.faamPhase2Start) !== null;
  return (
    <section className="relative bg-gradient-to-b from-blue-600 to-blue-800 pt-10 pb-20 px-6">
      <div className="max-w-lg mx-auto text-center">
        <div className="inline-flex items-center gap-2 bg-green-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full mb-8">
          <CheckCircle size={14} />
          Recovery Week Complete
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold text-white leading-tight mb-4">
          Recovery Isn&apos;t<br />a Straight Line.
        </h1>
        <p className="text-blue-100 text-base leading-relaxed mb-8">
          {faamImproved
            ? "One week in, your pain hasn't dropped yet — and that's completely normal. But your foot function is already measurably stronger. That's real progress, and showing up is what builds on it."
            : "One week in, the numbers don't always move yet, and that's completely normal. What matters most right now is that you showed up and did the work — that consistency is exactly what recovery is built on."}
        </p>

        <FaamProgressCard baseline={data.faamBaseline} phase2Start={data.faamPhase2Start} />

        <div className="grid grid-cols-3 gap-3 mb-8">
          {[
            { icon: "📅", value: data.daysLogged, label: "Days Logged" },
            { icon: "👟", value: data.trialSessionsCompleted, label: "Recovery Sessions" },
            { icon: "🔥", value: data.currentStreak, label: "Days Checked In" },
          ].map((item, i) => (
            <div key={i} className="bg-white/10 backdrop-blur border border-white/20 rounded-xl p-3 text-center">
              <p className="text-2xl mb-1">{item.icon}</p>
              <p className="text-2xl font-bold text-white">{item.value}</p>
              <p className="text-blue-200 text-[10px] font-semibold uppercase tracking-wide leading-tight mt-0.5">{item.label}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 overflow-hidden leading-none">
        <svg viewBox="0 0 1440 60" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" className="w-full h-12">
          <path d="M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z" fill="white" />
        </svg>
      </div>
    </section>
  );
}

function MemberReviewsSection() {
  const reviews = [
    {
      name: "Carol-Anne",
      body: "The best strength building course I have ever done for my plantar fasciitis issues. Issues that I have had for 5+ years. I have tried so many things. Some helped a bit but Dr Schutza's strength building programme is outstanding and in a league of its own. I am in weeks 4 and have experienced a massive difference in my feet. Dr Schutza has designed an amazing app with superb exercises. He provides oversight on one's progress allowing one to proceed with confidence. Simply outstanding. If I could give a score of 10 stars I would!",
    },
    {
      name: "Karen",
      body: "Dealing with plantar fasciitis pain since October, seeing a doctor, going to PT, I was fed up. I searched online for exercises and came across Dr. Jonathan's site. I started following his exercise suggestions before the Foot Capacity System because I liked his demeanor. When he presented the system, I admit, I was skeptical; I gave the Trial a chance and was impressed. Along with the progression of exercises, it's the accountability and consistency that are making a big difference. My pain is minimal compared to where I started. Currently in Phase 2 - week 4, and seeing my strength and mobility improve is encouraging. I am impressed with the option to continue with this program, or never really leave, should the pain and limitations return. I feel confident that this is the right approach for me. Thank you so much for this program!",
    },
    {
      name: "Brittany",
      body: "I am so happy that I found Dr Jonathan's program and app! I have been at it 3 weeks and have had so much progress already. I have gone from hobbling around all day everyday for the last 4 months to walking normally with very little pain. I was constantly looking online for exercises and tricks to help my foot feel better - there is so much out there and so much conflicting advice. It wasn't until I started using The Foot Capacity System that I really started getting better. The app is clear and straightforward and adjusts to how my foot feels each day. I do my exercises each day and then move on with my day knowing I've done what I need to so that I keep progressing. I have gained so much confidence and strength already. I know I am going to be able to meet my goal. Thank you Dr. Jonathan!",
    },
  ];
  return (
    <section className="py-10 px-6 bg-white border-t border-slate-100">
      <div className="max-w-lg mx-auto">
        <h2 className="text-xl font-bold text-slate-900 text-center mb-6">What Members Are Saying</h2>
        <div className="space-y-4">
          {reviews.map((r, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 shadow-sm px-6 py-6">
              <p className="text-slate-900 text-sm font-bold">{r.name}</p>
              <p className="text-amber-400 text-sm tracking-wide mb-3">★★★★★</p>
              <p className="text-slate-600 text-sm leading-relaxed">{r.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// Page chrome — shared by the results page and the fallback below.
function ResultsHeader() {
  return (
    <>
      {/* Header — logo only, no CTA per spec */}
      <header className="border-b border-slate-100 py-4 px-6 bg-white">
        <div className="max-w-lg mx-auto">
          <div className="flex items-center gap-3">
            <img src={logo} alt="FCS" className="h-8 w-auto" />
            <span className="text-slate-900 font-bold text-base leading-tight tracking-tight">The Foot Capacity System</span>
          </div>
        </div>
      </header>
    </>
  );
}

function ResultsFooter() {
  return (
    <>
      {/* Footer */}
      <footer className="py-10 border-t border-slate-100">
        <div className="max-w-lg mx-auto px-6 text-center">
          <p className="text-slate-400 text-sm">&#169; {new Date().getFullYear()} The Foot Capacity System by Dr. Jonathan Schutza, PT, DPT. All rights reserved.</p>
          <div className="mt-4 flex items-center justify-center gap-6 text-sm text-slate-400 flex-wrap">
            <a href="/privacy-policy" className="hover:text-slate-600 transition-colors">Privacy Policy</a>
            <a href="/terms-of-service" className="hover:text-slate-600 transition-colors">Terms of Service</a>
            <a href="/refund-policy" className="hover:text-slate-600 transition-colors">Refund Policy</a>
            <a href="/contact" className="hover:text-slate-600 transition-colors">Contact</a>
          </div>
          <p className="mt-4 text-xs text-slate-300 max-w-lg mx-auto">
            This program is for educational purposes and is not a substitute for personalized medical advice. Consult your healthcare provider before beginning any exercise program.
          </p>
          <p className="mt-2 text-xs text-slate-400">
            <a href="/when-to-get-seen-in-person" className="underline hover:text-slate-600 transition-colors">When to get seen in person</a>
          </p>
        </div>
      </footer>
    </>
  );
}

// Release 2c-A: shown when the link has no valid id or the lookup fails —
// replaces the old redirect to the download landing page.
function ResultsFallback() {
  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>
      <ResultsHeader />
      <main>
        <section className="py-16 px-6 bg-white">
          <div className="max-w-lg mx-auto text-center">
            <h1 className="text-3xl font-bold text-slate-900 leading-tight mb-4">
              Your progress lives in your app
            </h1>
            <p className="text-slate-500 text-base leading-relaxed mb-8">
              This link didn&apos;t open your results. Open the app to see your pain trend, the days you&apos;ve logged, and where you are in the program.
            </p>
            <a
              href={APP_URL}
              className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg text-center py-4 rounded-xl transition-colors shadow-lg mb-4"
            >
              Open My App
            </a>
            <a href={CHECKOUT_URL} className="text-blue-600 hover:text-blue-700 text-sm font-semibold underline">
              See membership options
            </a>
          </div>
        </section>
      </main>
      <ResultsFooter />
    </div>
  );
}

export default function Results() {
  const { userId } = useParams<{ userId: string }>();
  const validId = userId && UUID_RE.test(userId) ? userId : null;
  // EMAIL-LINK SUNSET 2027-01-11: ?email= lookups kept for old emails already in
  // inboxes (operator decision 2026-11-12). On/after 2027-01-11 remove the email
  // path here and deploy get-results-data id-only.
  // Release 2a: index.html strips ?email= from the address bar before analytics load and stashes it per-tab.
  const [searchParams] = useSearchParams();
  const stashedEmail = (() => { try { return sessionStorage.getItem("fcs_results_email"); } catch { return null; } })();
  const emailParam = (searchParams.get("email") ?? stashedEmail)?.replace(/ /g, "+") || null;
  const [data, setData] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [insights, setInsights] = useState<InsightsData>(FALLBACK_INSIGHTS);
  const [insightsLoading, setInsightsLoading] = useState(true);
  // Journey video: undefined = still checking. Checked before the page renders so the top of the page
  // doesn't swap from the hero to the video; the first check is capped at 3 s (then the hero). While
  // the video is being built (~25 s, first visit after the 7th check-in) the top shows a loading bar
  // and the page polls every 3 s; after 90 s of building it gives up and shows the hero.
  const [journey, setJourney] = useState<JourneyStatus | undefined>(validId ? undefined : { kind: "none" });
  useEffect(() => {
    if (!validId) { setJourney({ kind: "none" }); return; }
    let stopped = false;
    let firstDone = false;
    let pollTimer: number | undefined;
    let buildingSince: number | null = null;
    const cap = window.setTimeout(() => { if (!firstDone) { firstDone = true; setJourney({ kind: "none" }); } }, 3000);
    const check = async (first: boolean) => {
      const st = await fetchJourneyVideo(validId);
      if (stopped) return;
      if (first) { if (firstDone) return; firstDone = true; window.clearTimeout(cap); }
      if (st.kind === "building") {
        buildingSince ??= Date.now();
        if (Date.now() - buildingSince > 90_000) { setJourney({ kind: "none" }); return; }
        setJourney((prev) => (prev?.kind === "building" ? prev : st));
        pollTimer = window.setTimeout(() => check(false), 3000);
      } else {
        setJourney(st);
      }
    };
    check(true);
    return () => { stopped = true; window.clearTimeout(cap); if (pollTimer) window.clearTimeout(pollTimer); };
  }, [validId]);

  // EMAIL-LINK SUNSET 2027-01-11: backstop for the index.html R2a stopgap (same
  // logic) — if an email key is still in the address bar, stash it per-tab and
  // strip it from the visible URL so it stays out of analytics.
  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      const keys: string[] = [];
      u.searchParams.forEach((v, k) => { if (k.toLowerCase() === "email") keys.push(k); });
      if (keys.length) {
        let stashed = false;
        try { sessionStorage.setItem("fcs_results_email", u.searchParams.get(keys[0]) || ""); stashed = true; } catch {}
        if (stashed) {
          keys.forEach((k) => u.searchParams.delete(k));
          history.replaceState(history.state, "", u.pathname + u.search + u.hash);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!validId && !emailParam) { setNotFound(true); setLoading(false); return; }
    const fetchUrl = validId
      ? `${GET_RESULTS_URL}?userId=${encodeURIComponent(validId)}`
      : `${GET_RESULTS_URL}?email=${encodeURIComponent(emailParam!)}`;
    fetch(fetchUrl)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          setNotFound(true);
          setLoading(false);
        } else {
          setData(d);
          setLoading(false);
        }
      })
      .catch(() => { setNotFound(true); setLoading(false); });
  }, [validId, emailParam]);

  // The video's facts, when it is ready: the one set of numbers for the whole page (spec §4 Fix 1).
  const videoData = journey?.kind === "ready" ? journey.video.data : undefined;
  const pageData = data && videoData ? withVideoNumbers(data, videoData) : data;

  // Insights generation (non-fatal), once the video question is settled, so the AI copy is written from
  // the same numbers as the rest of the page.
  const insightsReady = !!pageData && journey !== undefined && journey.kind !== "building";
  useEffect(() => {
    if (!insightsReady || !pageData) return;
    const d = pageData;
    fetch(INSIGHTS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        daysLogged: d.daysLogged,
        startingPain: d.startingPain,
        latestPain: d.latestPain,
        painDrop: d.painDrop,
        trialSessionsCompleted: d.trialSessionsCompleted,
        totalReps: d.totalReps,
        currentStreak: d.currentStreak,
        currentPhase: d.currentPhase,
        currentWeek: d.currentWeek,
        painTimeline: d.painTimeline,
      }),
    })
      .then((r) => r.json())
      .then((ins) => {
        if (ins.heroSubhead) setInsights(ins);
      })
      .catch(() => {/* keep fallback */})
      .finally(() => setInsightsLoading(false));
  }, [insightsReady]); // eslint-disable-line react-hooks/exhaustive-deps -- once per page load

  if (loading || journey === undefined) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-500 text-sm">Loading your recovery profile…</p>
        </div>
      </div>
    );
  }

  if (notFound || !data) return <ResultsFallback />;

  // Slice C — render by data quality. daysLogged 0 -> nologs; logged but no pain
  // improvement -> flat; otherwise improved.
  const resultsMode =
    data.daysLogged === 0
      ? "nologs"
      : (data.painDrop === null || data.painDrop <= 0)
        ? "flat"
        : "improved";
  // All users see the standard offer (2026-10-08). The $47/save50 routing
  // (gentle path + survey branch) was retired along with the post-trial survey.

  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "Inter, sans-serif" }}>

      <ResultsHeader />

      <main>
        {/* Progress-page video (2026-12-06): when this person's video is ready, the new top (badge, headline, video, chips, "I'm Ready for More") replaces the blue
            hero, and every number below comes from the video's fields. Everyone else: unchanged. */}
        {journey?.kind === "building" ? (
          <JourneyLoading startedAt={journey.startedAt} />
        ) : journey?.kind === "ready" && validId && pageData ? (
          <ProgressTop
            userId={validId}
            video={journey.video}
            currentPhase={pageData.currentPhase}
            checkoutHref={CHECKOUT_URL}
            onCta={() => window.gtag?.("event", "checkout_click", { event_category: "conversion", event_label: "results_ready_for_more" })}
            onKeepGoing={() => (document.getElementById("progress-trend") ?? document.getElementById("next-step"))?.scrollIntoView({ behavior: "smooth", block: "start" })}
          />
        ) : (
          <>
            {resultsMode === "improved" && <HeroSection data={data} insights={insights} insightsLoading={insightsLoading} />}
            {resultsMode === "flat" && <FlatHeroSection data={data} />}
            {resultsMode === "nologs" && <NoLogsHeroSection />}
          </>
        )}
        {videoData && pageData ? (
          <>
            <ProgressTrendSection data={pageData} insights={insights} insightsLoading={insightsLoading} video={videoData} />
            <AccomplishmentsSection data={pageData} insights={insights} insightsLoading={insightsLoading} video={videoData} />
            <RoadmapSection data={pageData} hideWeek />
          </>
        ) : (
          <>
            {resultsMode === "improved" && <ProgressTrendSection data={data} insights={insights} insightsLoading={insightsLoading} />}
            {resultsMode === "improved" && <AccomplishmentsSection data={data} insights={insights} insightsLoading={insightsLoading} />}
            {resultsMode === "improved" && <RoadmapSection data={data} />}
          </>
        )}
        <DrJonathanSection showVideo={!videoData} />
        <MemberReviewsSection />
        <div id="next-step"><NextStepSection /></div>
        <FinalCtaSection insights={insights} insightsLoading={insightsLoading} />
        {/* Member Stories (2026-11-16) — every mode, after the final CTA; same /checkout target + label */}
        <MemberStories excludeIds={PREVIEW_TESTIMONIAL_IDS} cta={{ label: "Continue My Recovery →", href: CHECKOUT_URL, onClick: () => window.gtag?.("event", "checkout_click", { event_category: "conversion", event_label: "results_stories_cta" }) }} />
      </main>

      <ResultsFooter />

    </div>
  );
}