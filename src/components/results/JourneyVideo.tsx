import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Play, RotateCcw } from "lucide-react";

// Paywall journey video (app repo context/library/specs/SPEC-paywall-journey-video.md §9).
// A personal "your first week" video drawn live from the person's own check-ins, narrated scene by
// scene. Data + short-lived audio URLs come from the app's public journey-video function, fetched by
// Results.tsx (fetchJourneyVideo) before the page renders: when a video is ready it REPLACES the
// pain-stats hero at the top of the page (Charles 2026-12-05: the hero repeated the video); while it
// is being built the same spot shows <JourneyLoading>; everyone without a video keeps the old hero.
// Never autoplays (Charles 2026-12-05): a poster invites the person to press play; playback is
// always with sound, subtitles on. One <audio> element is reused for every scene so the first tap
// unlocks sound on iOS.

export const JOURNEY_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/journey-video";

export interface JourneyScene { id: string; caption: string; voice: string; audioUrl: string | null }
export interface JourneyData {
  daysNow: number;
  painByDay: Array<number | null>;
  longestRun: number;
  sessions: number;
  totalReps: number;
  minutesHeld: number;
  startPain: number | null;
  latestPain: number | null;
  lowestPain: number | null;
}
interface JourneyResponse { status: string; scenes?: JourneyScene[]; data?: JourneyData }
export interface JourneyVideoData { scenes: JourneyScene[]; data: JourneyData }

// The video is built on demand the first time this page is opened after the 7th check-in (~25 s).
// "building" → show <JourneyLoading> and poll; "none" (or any error) → the page keeps its normal hero.
export type JourneyStatus =
  | { kind: "ready"; video: JourneyVideoData }
  | { kind: "building"; startedAt: string }
  | { kind: "none" };

export async function fetchJourneyVideo(userId: string): Promise<JourneyStatus> {
  try {
    const r = await fetch(`${JOURNEY_URL}?userId=${encodeURIComponent(userId)}`);
    if (!r.ok) return { kind: "none" };
    const d: JourneyResponse & { startedAt?: string } = await r.json();
    if (d?.status === "ready" && d.scenes?.length && d.data) return { kind: "ready", video: { scenes: d.scenes, data: d.data } };
    if (d?.status === "building") return { kind: "building", startedAt: d.startedAt ?? new Date().toISOString() };
    return { kind: "none" };
  } catch {
    return { kind: "none" };
  }
}

type Mode = "idle" | "sound" | "done";
const MIN_SCENE_MS = 4500;      // a scene with no clip stays up long enough to read the subtitle
const DEFAULT_SCENE_MS = 6500;  // when a clip's length is unknown
const GAP_AFTER_CLIP_MS = 600;  // breath between scenes

export default function JourneyVideo({ userId, video, onKeepGoing }: { userId: string; video: JourneyVideoData; onKeepGoing: () => void }) {
  const [mode, setMode] = useState<Mode>("idle");
  const [index, setIndex] = useState(0);
  const [totalSec, setTotalSec] = useState<number | null>(null);
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const durationsRef = useRef<Record<string, number>>({});
  const playSentRef = useRef(false);
  const completeSentRef = useRef(false);

  // One reusable player + clip lengths (metadata only, nothing downloads in full until played).
  useEffect(() => {
    if (!video) return;
    playerRef.current = new Audio();
    const probes: HTMLAudioElement[] = [];
    for (const s of video.scenes) {
      if (!s.audioUrl) continue;
      const a = new Audio();
      a.preload = "metadata";
      a.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(a.duration)) durationsRef.current[s.id] = a.duration * 1000;
        const known = Object.values(durationsRef.current);
        if (known.length === probes.length) setTotalSec(Math.round(known.reduce((t, ms) => t + ms + GAP_AFTER_CLIP_MS, 0) / 1000));
      });
      a.src = s.audioUrl;
      probes.push(a);
    }
    return () => {
      probes.forEach((a) => { a.src = ""; });
      if (playerRef.current) { playerRef.current.pause(); playerRef.current.onended = null; }
    };
  }, [video]);

  // Deep link from the wall / DM: /results/{id}#video
  useEffect(() => {
    if (!video || window.location.hash !== "#video") return;
    // Wait a beat: the page above (hero, fonts) is still settling when the video first renders.
    const t = window.setTimeout(() => {
      rootRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }, 400);
    return () => window.clearTimeout(t);
  }, [video, reduce]);

  const sendEvent = useCallback((event: "play" | "complete") => {
    fetch(JOURNEY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, event }),
    }).catch(() => { /* counters are best-effort */ });
  }, [userId]);

  const scenes = video.scenes;
  const scene = scenes[index];

  const finish = useCallback(() => {
    if (mode === "sound" && !completeSentRef.current) { completeSentRef.current = true; sendEvent("complete"); }
    setMode("done");
  }, [mode, sendEvent]);

  const advance = useCallback(() => {
    if (index + 1 < scenes.length) setIndex(index + 1);
    else finish();
  }, [index, scenes.length, finish]);

  // Scene driver: follows each clip; a scene without a clip (or a blocked play) follows a timer.
  useEffect(() => {
    if (!scene || mode !== "sound") return;
    let timer: number | undefined;
    let stopped = false;
    const go = () => { if (!stopped) { stopped = true; advance(); } };
    const startTimer = () => {
      const ms = Math.max(durationsRef.current[scene.id] ?? DEFAULT_SCENE_MS, MIN_SCENE_MS);
      timer = window.setTimeout(go, ms + GAP_AFTER_CLIP_MS);
    };
    const player = playerRef.current;
    if (player && scene.audioUrl) {
      player.onended = () => { timer = window.setTimeout(go, GAP_AFTER_CLIP_MS); };
      if (player.src !== scene.audioUrl) player.src = scene.audioUrl;
      if (player.paused) player.play().catch(() => { player.onended = null; startTimer(); });
    } else {
      startTimer();
    }
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      if (player) player.onended = null;
    };
  }, [scene, mode, advance]);

  useEffect(() => {
    if (mode !== "sound") playerRef.current?.pause();
  }, [mode]);

  // Called from the tap itself, so the first play() happens inside the user gesture (iOS).
  const startSound = () => {
    const player = playerRef.current;
    const first = scenes[0];
    if (player && first?.audioUrl) {
      player.pause();
      player.src = first.audioUrl;
      player.currentTime = 0;
      player.play().catch(() => { /* the driver falls back to a timer */ });
    }
    setIndex(0);
    setMode("sound");
    if (!playSentRef.current) { playSentRef.current = true; sendEvent("play"); }
  };

  if (!scene) return null;
  const { data } = video;

  return (
    <section id="video" ref={rootRef} className="relative bg-gradient-to-b from-blue-600 to-blue-800 pt-8 pb-20 px-6" aria-label="Your personal results overview">
      <div className="max-w-[400px] mx-auto">
        <div className="text-center mb-5">
          <span className="inline-flex items-center gap-2 bg-green-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full">
            <Check size={14} /> Recovery Week Complete
          </span>
          <p className="text-blue-100 text-xs font-bold uppercase tracking-widest mt-4">Your Personal Results Overview</p>
        </div>

        <div className="relative aspect-[9/16] rounded-3xl bg-white shadow-2xl ring-1 ring-white/30 overflow-hidden flex flex-col">
          {/* Scene progress */}
          <div className="flex gap-1 px-4 pt-4">
            {scenes.map((s, i) => (
              <div key={s.id} className="h-1 flex-1 rounded-full bg-slate-200 overflow-hidden">
                <div className={`h-full bg-blue-600 transition-all duration-300 ${i < index || mode === "done" ? "w-full" : i === index && mode !== "idle" ? "w-1/2" : "w-0"}`} />
              </div>
            ))}
          </div>

          {/* Visual */}
          <div className="flex-1 flex items-center justify-center px-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${scene.id}-${mode === "sound" ? "s" : "q"}`}
                className="w-full"
                initial={reduce ? false : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -16 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              >
                <SceneVisual id={scene.id} data={data} animate={!reduce && mode !== "idle"} />
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Caption + subtitle */}
          <div className="px-5 pb-5 min-h-[150px]">
            <p className="text-slate-900 font-bold text-lg leading-snug">{scene.caption}</p>
            <p className="text-slate-600 text-sm leading-relaxed mt-1">{scene.voice}</p>
          </div>

          {/* Controls */}
          {mode === "idle" && <Poster data={data} totalSec={totalSec} pulse={!reduce} onPlay={startSound} />}
          {mode === "done" && (
            <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-white via-white to-white/0 pt-16 flex flex-col gap-2">
              <button
                type="button"
                onClick={onKeepGoing}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-lg"
              >
                Keep going <ArrowRight size={18} />
              </button>
              <button type="button" onClick={startSound} className="flex items-center justify-center gap-1.5 text-slate-500 text-sm py-1">
                <RotateCcw size={14} /> Watch again
              </button>
            </div>
          )}
        </div>

        <p className="text-blue-200 text-xs text-center mt-3">Narrated by Dr. Jonathan's AI assistant, from your own check-ins.</p>
      </div>

      {/* Wave bottom edge (same as the hero it replaces) */}
      <div className="absolute bottom-0 left-0 right-0 overflow-hidden leading-none">
        <svg viewBox="0 0 1440 60" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" className="w-full h-12">
          <path d="M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z" fill="white" />
        </svg>
      </div>
    </section>
  );
}

// ── Loading (while the 7-day video is being built, ~25 s) ───────────────────────────────────

const BUILD_EXPECTED_MS = 35_000;
const BUILD_STEPS = ["Reading your 7 check-ins", "Adding up the work you did", "Writing your overview", "Recording the narration", "Almost ready"];

export function JourneyLoading({ startedAt }: { startedAt: string }) {
  const started = Date.parse(startedAt) || Date.now();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);
  const elapsed = Math.max(0, now - started);
  // Eases toward 95% over the expected build time, then creeps; never claims 100% until it is ready.
  const pct = Math.min(95, 95 * (1 - Math.exp(-2.2 * elapsed / BUILD_EXPECTED_MS)));
  const step = BUILD_STEPS[Math.min(BUILD_STEPS.length - 1, Math.floor((elapsed / BUILD_EXPECTED_MS) * (BUILD_STEPS.length - 1)))];
  // Full-screen and blocking (Charles 2026-12-05): the report page stays hidden and unscrollable until the
  // video is ready. Results unmounts this when the status turns ready (or gives up after 90 s → normal page).
  useEffect(() => {
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    window.scrollTo(0, 0);
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
      window.scrollTo(0, 0);
    };
  }, []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your personal results overview is being prepared"
      aria-busy="true"
      className="fixed inset-0 z-[1000] overflow-hidden bg-gradient-to-b from-blue-600 to-blue-800 flex items-center justify-center px-6"
    >
      <div className="w-full max-w-[400px]">
        <div className="text-center mb-5">
          <span className="inline-flex items-center gap-2 bg-green-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full">
            <Check size={14} /> Recovery Week Complete
          </span>
          <p className="text-blue-100 text-xs font-bold uppercase tracking-widest mt-4">Your Personal Results Overview</p>
        </div>
        <div className="rounded-3xl bg-white shadow-2xl p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-600">Made just for you</p>
          <p className="text-2xl font-bold text-slate-900 leading-tight mt-2">Building your personal 7-day report</p>
          <p className="text-slate-500 text-sm leading-relaxed mt-3">
            Your check-ins, the work you put in, and your pain trend, turned into a short narrated overview. This takes about 30 seconds.
          </p>
          <div className="mt-6 h-3 rounded-full bg-blue-50 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <div className="h-full rounded-full bg-blue-600 transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-sm font-semibold text-slate-700 mt-3" aria-live="polite">{step}…</p>
        </div>
        <p className="text-blue-200 text-xs text-center mt-3">Stay on this page. Your report opens by itself when it's ready.</p>
      </div>
    </div>
  );
}

// ── Poster (shown until they press play) ─────────────────────────────────────────────────────

function Poster({ data, totalSec, pulse, onPlay }: { data: JourneyData; totalSec: number | null; pulse: boolean; onPlay: () => void }) {
  const stats = [
    { n: data.daysNow, label: "check-in days" },
    { n: data.totalReps, label: "reps done" },
    { n: data.minutesHeld, label: "min of holds" },
  ].filter((x) => x.n > 0);
  const length = totalSec ? ` · ${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, "0")}` : "";
  return (
    <button
      type="button"
      onClick={onPlay}
      className="absolute inset-0 w-full h-full text-left bg-white text-slate-900 flex flex-col p-6"
      aria-label="Play your personal first-week results overview, with sound"
    >
      <span className="block text-xs font-bold uppercase tracking-widest text-blue-600">Made just for you</span>
      <span className="block text-3xl font-bold leading-tight mt-2">Your first week,<br />in your own numbers</span>
      <span className="block text-slate-500 text-sm leading-relaxed mt-3">
        A short narrated walkthrough of your check-ins: where you started, the work you put in, and what comes next.
      </span>
      <span className="flex-1 flex items-center justify-center">
        <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-blue-600 text-white shadow-xl shadow-blue-600/30">
          {pulse && <span className="absolute inset-0 rounded-full bg-blue-500/30 animate-ping" />}
          <Play size={40} fill="currentColor" className="relative ml-1" />
        </span>
      </span>
      {stats.length > 0 && (
        <span className="grid gap-2 text-center" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
          {stats.map((x) => (
            <span key={x.label} className="block rounded-xl bg-blue-50 py-2">
              <span className="block text-xl font-bold text-blue-700">{x.n.toLocaleString()}</span>
              <span className="block text-[11px] text-slate-500">{x.label}</span>
            </span>
          ))}
        </span>
      )}
      <span className="block text-center text-sm font-semibold text-slate-700 mt-4">Tap to play · sound on{length}</span>
    </button>
  );
}

// ── Scene visuals (app look-alikes: blue #2563EB, green #16A34A) ─────────────────────────────

function SceneVisual({ id, data, animate }: { id: string; data: JourneyData; animate: boolean }) {
  switch (id) {
    case "s1": return <CheckInCard pain={data.painByDay[0] ?? data.startPain} animate={animate} />;
    case "s2": return <DayTiles data={data} days={Math.min(data.painByDay.length, 6)} animate={animate} />;
    case "s3": return <WorkCard data={data} animate={animate} />;
    case "s4": return <PainChart pains={data.painByDay} animate={animate} />;
    case "s5": return <NextPath days={Math.min(data.painByDay.length, 6)} />;
    case "s6": return <DayTiles data={data} days={7} animate={animate} highlightLast />;
    default: return null;
  }
}

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5">{children}</div>;
}

function CheckInCard({ pain, animate }: { pain: number | null; animate: boolean }) {
  const pct = pain == null ? 0 : Math.max(0, Math.min(10, pain)) * 10;
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Check-in · Day 1</p>
      <p className="text-slate-900 font-bold mt-1">Morning pain</p>
      <div className="mt-5 relative h-2 rounded-full bg-slate-200">
        <motion.div
          className="absolute left-0 top-0 h-2 rounded-full bg-blue-600"
          initial={animate ? { width: "0%" } : false}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
        />
        <motion.div
          className="absolute -top-2 h-6 w-6 rounded-full bg-white border-2 border-blue-600 shadow"
          style={{ marginLeft: -12 }}
          initial={animate ? { left: "0%" } : false}
          animate={{ left: `${pct}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-slate-400 mt-3"><span>0</span><span>10</span></div>
      <p className="text-4xl font-bold text-slate-900 text-center mt-3">{pain ?? "–"}<span className="text-base text-slate-400 font-medium"> / 10</span></p>
    </Card>
  );
}

function DayTiles({ data, days, animate, highlightLast }: { data: JourneyData; days: number; animate: boolean; highlightLast?: boolean }) {
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Your check-ins</p>
      <div className="grid grid-cols-4 gap-2 mt-3">
        {Array.from({ length: 7 }, (_, i) => {
          const done = i < days;
          const pain = data.painByDay[i];
          const last = highlightLast && i === 6;
          return (
            <motion.div
              key={i}
              className={`rounded-xl p-2 text-center border ${done ? (last ? "bg-green-600 border-green-600 text-white" : "bg-green-50 border-green-200 text-green-700") : "border-dashed border-slate-300 text-slate-400"}`}
              initial={animate && done ? { opacity: 0, scale: 0.7 } : false}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, delay: animate ? (last ? 0.9 : 0.15 + i * 0.25) : 0 }}
            >
              <p className="text-[10px] font-semibold">Day {i + 1}</p>
              {done ? <Check size={16} className="mx-auto my-0.5" /> : <div className="h-5" />}
              <p className="text-[10px]">{done && pain != null ? `pain ${pain}` : " "}</p>
            </motion.div>
          );
        })}
      </div>
      <p className="text-sm text-slate-600 mt-4">
        {days >= 7
          ? "7 check-in days"
          : <>{days} check-in days · longest run <span className="font-bold text-slate-900">{data.longestRun} in a row</span></>}
      </p>
    </Card>
  );
}

function CountUp({ to, animate }: { to: number; animate: boolean }) {
  const [n, setN] = useState(animate ? 0 : to);
  useEffect(() => {
    if (!animate) { setN(to); return; }
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 1600);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, animate]);
  return <>{n.toLocaleString()}</>;
}

function WorkCard({ data, animate }: { data: JourneyData; animate: boolean }) {
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Your work</p>
      <p className="text-5xl font-bold text-slate-900 mt-3"><CountUp to={data.totalReps} animate={animate} /></p>
      <p className="text-slate-500 text-sm">reps completed</p>
      <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between text-sm">
        <span className="text-slate-500">Holds &amp; stretches</span>
        <span className="font-bold text-slate-900">{data.minutesHeld} min</span>
      </div>
      {data.sessions > 0 && (
        <div className="mt-2 flex justify-between text-sm">
          <span className="text-slate-500">Exercise days</span>
          <span className="font-bold text-slate-900">{data.sessions}</span>
        </div>
      )}
    </Card>
  );
}

function PainChart({ pains, animate }: { pains: Array<number | null>; animate: boolean }) {
  const W = 280, H = 160, PAD = 24;
  const n = Math.max(pains.length, 2);
  const pts = pains
    .map((p, i) => (p == null ? null : { i, p, x: PAD + (i * (W - PAD * 2)) / (n - 1), y: PAD + ((10 - p) * (H - PAD * 2)) / 10 }))
    .filter((v): v is { i: number; p: number; x: number; y: number } => v !== null);
  // Highlight one lowest point (the latest one) — and none when the line is flat.
  const minP = Math.min(...pts.map((v) => v.p));
  const maxP = Math.max(...pts.map((v) => v.p));
  const lowestIdx = pts.length && minP < maxP ? [...pts].reverse().find((v) => v.p === minP)!.i : -1;
  const d = pts.map((v, k) => `${k === 0 ? "M" : "L"}${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(" ");
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Pain, check-in by check-in</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full mt-2" role="img" aria-label={`Pain by check-in day: ${pains.map((p) => p ?? "none").join(", ")}`}>
        {[0, 5, 10].map((g) => {
          const y = PAD + ((10 - g) * (H - PAD * 2)) / 10;
          return (
            <g key={g}>
              <line x1={PAD} x2={W - PAD} y1={y} y2={y} stroke="#E2E8F0" strokeWidth={1} />
              <text x={4} y={y + 3} fontSize={9} fill="#94A3B8">{g}</text>
            </g>
          );
        })}
        {pts.length > 1 && (
          <motion.path
            d={d}
            fill="none"
            stroke="#2563EB"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={animate ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.6, ease: "easeInOut", delay: 0.3 }}
          />
        )}
        {pts.map((v) => (
          <g key={v.i}>
            <circle cx={v.x} cy={v.y} r={v.i === lowestIdx ? 6 : 4} fill={v.i === lowestIdx ? "#16A34A" : "#2563EB"} stroke="#fff" strokeWidth={2} />
            <text x={v.x} y={v.y - 10} fontSize={10} textAnchor="middle" fill="#334155" fontWeight={600}>{v.p}</text>
          </g>
        ))}
        {pts.length > 0 && (
          <>
            <text x={pts[0].x} y={H - 4} fontSize={9} textAnchor="middle" fill="#94A3B8">Day {pts[0].i + 1}</text>
            <text x={pts[pts.length - 1].x} y={H - 4} fontSize={9} textAnchor="middle" fill="#94A3B8">Day {pts[pts.length - 1].i + 1}</text>
          </>
        )}
      </svg>
    </Card>
  );
}

function NextPath({ days }: { days: number }) {
  return (
    <Card>
      <div className="flex items-start gap-3">
        <div className="h-8 w-8 shrink-0 rounded-full bg-green-600 text-white flex items-center justify-center"><Check size={18} /></div>
        <div>
          <p className="font-bold text-slate-900">Habit started</p>
          <p className="text-sm text-slate-500">{days} check-in days</p>
        </div>
      </div>
      <div className="ml-4 h-6 border-l-2 border-dashed border-slate-300" />
      <div className="flex items-start gap-3">
        <div className="h-8 w-8 shrink-0 rounded-full bg-blue-600 text-white flex items-center justify-center ring-4 ring-blue-100"><ArrowRight size={18} /></div>
        <div>
          <p className="font-bold text-blue-700">Next phase</p>
          <p className="text-sm text-slate-500">Builds on what you started</p>
        </div>
      </div>
    </Card>
  );
}
