import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Play, RotateCcw } from "lucide-react";

// Results-page video (Progress-Page-Video-Build-Spec, approved by Matt 2026-12-06). Three parts played
// as ONE video in ONE <video> element, with one 3-part progress bar:
//   1 · Intro      Dr. Jonathan on camera (Cloudflare Stream, the same for everyone)
//   2 · Your week  this person's own numbers in Dr. Jonathan's cloned voice: fixed wording written and
//                  voiced by the app's journey-video-build, served (with short-lived audio URLs) by the
//                  public journey-video function
//   3 · What's next Dr. Jonathan on camera (Stream); freezes on his closing smile under the end card
// A 0.4 s gap at both joins (he talks from the first frame). Never autoplays: tap to play, with sound;
// the first play() happens inside the tap so iOS allows the later src changes. Captions on by default.
// Stream serves HLS (Safari / iOS / most Android play it natively); other browsers get the MP4 download
// URL, which works once MP4 downloads are enabled on both Stream videos. A part that cannot load is
// skipped, so the member still gets the rest.

export const JOURNEY_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/journey-video";
// The 3-part format. An answer without it (the old 5-scene function) is treated as "no video".
export const JOURNEY_FORMAT = 2;

const STREAM = "https://customer-hene8ngxxo3eajlj.cloudflarestream.com";
const INTRO = { id: "7155f23b1f5d250804908cba7e691247", seconds: 11.4, speechEnd: 11.2 };
const OUTRO = { id: "d307bbf06897ede739a4e2b0de7fff30", seconds: 30.3, speechEnd: 28.8 };
export const POSTER_URL = `${STREAM}/${OUTRO.id}/thumbnails/thumbnail.jpg?time=29.5s&height=1280`;
const JOIN_GAP_MS = 400;     // between Dr. Jonathan and the AI voice, both ways
const SCENE_GAP_MS = 600;    // between the "your week" slides
const DEFAULT_SCENE_S = 6;   // a slide whose clip length is unknown

// What Dr. Jonathan says (spec §1, Matt confirmed he read it as written). Caption timing is spread over
// his speaking time by length; Stream has no caption track for these clips.
const INTRO_LINES = [
  "You showed up.",
  "You put in the effort.",
  "And you've started building the habit that recovery is built on.",
  "You're exactly the kind of person I built the Foot Capacity System for.",
  "Let's look at what you've done.",
];
const OUTRO_LINES = [
  "Now you know where you're starting from.",
  "And it's only the beginning.",
  "The exercises you've been doing were built for where your foot is right now, not where we're taking it.",
  "From here, your program grows with you.",
  "New exercises as you get stronger.",
  "And on a tough day, it adjusts.",
  "The goal isn't just less pain.",
  "It's a foot you can trust again.",
  "Everything you've done so far is saved.",
  "You've already shown you'll put in the work.",
  "So, are you ready for what's next?",
];

interface Cue { start: number; end: number; text: string }
export function timedCues(lines: string[], speechEnd: number): Cue[] {
  const PAUSE = 10; // a sentence break counts as ~10 characters of time
  const weights = lines.map((l) => l.length + PAUSE);
  const total = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  return lines.map((text, i) => {
    const start = t;
    t += (weights[i] / total) * speechEnd;
    return { start, end: t, text };
  });
}
const INTRO_CUES = timedCues(INTRO_LINES, INTRO.speechEnd);
const OUTRO_CUES = timedCues(OUTRO_LINES, OUTRO.speechEnd);

export type PainResult = "down2" | "down1" | "same" | "up" | "none";
export interface JourneyScene { id: string; caption: string; voice: string; audioUrl: string | null }
// The spec §5 fields: one set of numbers for the video AND the rest of the page.
export interface JourneyData {
  checkIns: number;
  calendarDays: number;
  inARow: boolean;
  totalReps: number;
  minutesHeld: number;
  painFirst: number | null;
  painLast: number | null;
  painResult: PainResult;
  painByDay: Array<number | null>;
  checkInDates: string[];
  longestRun: number;
  sessions: number;
}
interface JourneyResponse { status: string; format?: number; scenes?: JourneyScene[]; data?: JourneyData; startedAt?: string }
export interface JourneyVideoData { scenes: JourneyScene[]; data: JourneyData }

// The middle part is built on demand the first time this page is opened after the 7th check-in.
// "building" → show <JourneyLoading> and poll; "none" (or any error) → the page keeps its normal hero.
export type JourneyStatus =
  | { kind: "ready"; video: JourneyVideoData }
  | { kind: "building"; startedAt: string }
  | { kind: "none" };

export async function fetchJourneyVideo(userId: string): Promise<JourneyStatus> {
  try {
    const r = await fetch(`${JOURNEY_URL}?userId=${encodeURIComponent(userId)}`);
    if (!r.ok) return { kind: "none" };
    const d: JourneyResponse = await r.json();
    if (d?.status === "ready" && d.format === JOURNEY_FORMAT && d.scenes?.length && d.data) {
      return { kind: "ready", video: { scenes: d.scenes, data: d.data } };
    }
    if (d?.status === "building") return { kind: "building", startedAt: d.startedAt ?? new Date().toISOString() };
    return { kind: "none" };
  } catch {
    return { kind: "none" };
  }
}

// ── The player ───────────────────────────────────────────────────────────────────────────────

type Mode = "idle" | "playing" | "paused" | "done";
type Item =
  | { part: 0 | 2; kind: "video"; streamId: string; seconds: number }
  | { part: 1; kind: "audio"; scene: JourneyScene };

function streamSrc(el: HTMLMediaElement, id: string): string {
  return el.canPlayType("application/vnd.apple.mpegurl")
    ? `${STREAM}/${id}/manifest/video.m3u8`
    : `${STREAM}/${id}/downloads/default.mp4`;
}

const fmtLength = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export default function JourneyVideo({
  userId, video, checkoutHref, onCtaClick, readyTargetId,
}: {
  userId: string;
  video: JourneyVideoData;
  checkoutHref: string;
  onCtaClick?: (where: "end_card") => void;
  readyTargetId?: string; // scrolled into view if the video ends while the player is off screen
}) {
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>("idle");
  const [idx, setIdx] = useState(0);
  const [t, setT] = useState(0);            // current item's playback time (s)
  const [cc, setCc] = useState(true);
  const [sceneSecs, setSceneSecs] = useState<Record<string, number>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<number | undefined>();
  const pendingRef = useRef<number | null>(null);   // next item, when paused during a gap
  const modeRef = useRef<Mode>("idle");
  const playSentRef = useRef(false);
  const completeSentRef = useRef(false);
  modeRef.current = mode;

  const items: Item[] = useMemo(() => [
    { part: 0, kind: "video", streamId: INTRO.id, seconds: INTRO.seconds },
    ...video.scenes.map((scene) => ({ part: 1 as const, kind: "audio" as const, scene })),
    { part: 2, kind: "video", streamId: OUTRO.id, seconds: OUTRO.seconds },
  ], [video]);

  // Clip lengths for the middle part (metadata only).
  useEffect(() => {
    const probes: HTMLAudioElement[] = [];
    for (const s of video.scenes) {
      if (!s.audioUrl) continue;
      const a = new Audio();
      a.preload = "metadata";
      a.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(a.duration)) setSceneSecs((prev) => ({ ...prev, [s.id]: a.duration }));
      });
      a.src = s.audioUrl;
      probes.push(a);
    }
    return () => { probes.forEach((a) => { a.src = ""; }); };
  }, [video]);

  const secsOf = useCallback((s: JourneyScene) => sceneSecs[s.id] ?? DEFAULT_SCENE_S, [sceneSecs]);
  const weekSeconds = video.scenes.reduce((sum, s) => sum + secsOf(s), 0) + Math.max(0, video.scenes.length - 1) * SCENE_GAP_MS / 1000;
  const allKnown = video.scenes.every((s) => !s.audioUrl || sceneSecs[s.id] != null);
  const totalSeconds = INTRO.seconds + weekSeconds + OUTRO.seconds + (2 * JOIN_GAP_MS) / 1000;

  // Deep link from the wall / DM: /results/{id}#video
  useEffect(() => {
    if (window.location.hash !== "#video") return;
    const tm = window.setTimeout(() => rootRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 400);
    return () => window.clearTimeout(tm);
  }, [reduce]);

  const sendEvent = useCallback((event: "play" | "complete") => {
    fetch(JOURNEY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, event }),
    }).catch(() => { /* counters are best-effort */ });
  }, [userId]);

  const finish = useCallback(() => {
    modeRef.current = "done";
    setMode("done");
    if (!completeSentRef.current) { completeSentRef.current = true; sendEvent("complete"); }
    const r = rootRef.current?.getBoundingClientRect();
    if (r && readyTargetId && (r.bottom < 0 || r.top > window.innerHeight)) {
      document.getElementById(readyTargetId)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    }
  }, [sendEvent, readyTargetId, reduce]);

  // Driver. Kept in refs (refreshed every render) because "play item i" and "go to the next item"
  // call each other, and the media event listeners must always see the current versions.
  const idxRef = useRef(0);
  const playItemRef = useRef<(i: number) => void>(() => {});
  const goNextRef = useRef<(i: number) => void>(() => {});

  // Start item i on the one media element.
  playItemRef.current = (i: number) => {
    const el = mediaRef.current;
    window.clearTimeout(timerRef.current);
    pendingRef.current = null;
    if (i >= items.length) { finish(); return; }
    idxRef.current = i;
    setIdx(i);
    setT(0);
    const it = items[i];
    const src = !el ? null : it.kind === "video" ? streamSrc(el, it.streamId) : it.scene.audioUrl;
    if (!el || !src) {
      // No clip: hold the slide for its subtitle, then move on.
      timerRef.current = window.setTimeout(() => goNextRef.current(i), DEFAULT_SCENE_S * 1000);
      return;
    }
    el.src = src;
    el.play().catch(() => { /* a part that cannot load is skipped by the error listener */ });
  };

  // After item i ends: gap, then the next one (or wait there, if paused during the gap).
  goNextRef.current = (i: number) => {
    window.clearTimeout(timerRef.current);
    const next = i + 1;
    if (next >= items.length) { finish(); return; }
    const gap = items[next].part !== items[i].part ? JOIN_GAP_MS : SCENE_GAP_MS;
    timerRef.current = window.setTimeout(() => {
      if (modeRef.current === "paused") { pendingRef.current = next; return; }
      playItemRef.current(next);
    }, gap);
  };

  // Media events (one element for all three parts).
  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    const onEnded = () => { if (modeRef.current === "playing" || modeRef.current === "paused") goNextRef.current(idxRef.current); };
    const onError = () => { if (modeRef.current === "playing" && el.getAttribute("src")) goNextRef.current(idxRef.current); };
    const onTime = () => setT(el.currentTime || 0);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    el.addEventListener("timeupdate", onTime);
    return () => {
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
      el.removeEventListener("timeupdate", onTime);
    };
  }, []);

  useEffect(() => () => { window.clearTimeout(timerRef.current); mediaRef.current?.pause(); }, []);

  // Called from the tap itself, so the first play() is inside the user gesture (iOS).
  const start = () => {
    modeRef.current = "playing";
    setMode("playing");
    if (!playSentRef.current) { playSentRef.current = true; sendEvent("play"); }
    playItemRef.current(0);
  };
  const togglePause = () => {
    const el = mediaRef.current;
    if (mode === "playing") {
      modeRef.current = "paused";
      el?.pause();
      setMode("paused");
    } else if (mode === "paused") {
      modeRef.current = "playing";
      setMode("playing");
      if (pendingRef.current != null) playItemRef.current(pendingRef.current);
      else el?.play().catch(() => {});
    }
  };

  // Progress: three parts, widths by length.
  const item = items[idx];
  const partFill = (part: 0 | 1 | 2): number => {
    if (mode === "done") return 1;
    if (mode === "idle") return 0;
    if (item.part > part) return 1;
    if (item.part < part) return 0;
    if (item.kind === "video") return Math.min(1, t / item.seconds);
    const before = items.slice(0, idx).filter((x): x is Extract<Item, { part: 1 }> => x.part === 1)
      .reduce((s, x) => s + secsOf(x.scene) + SCENE_GAP_MS / 1000, 0);
    return Math.min(1, (before + t) / Math.max(weekSeconds, 1));
  };
  const parts: Array<{ label: string; seconds: number; part: 0 | 1 | 2 }> = [
    { label: "Intro", seconds: INTRO.seconds, part: 0 },
    { label: "Your week", seconds: weekSeconds, part: 1 },
    { label: "What's next", seconds: OUTRO.seconds, part: 2 },
  ];

  // Caption for this moment.
  let caption = "";
  if (mode === "playing" || mode === "paused") {
    if (item.kind === "audio") caption = item.scene.voice;
    else caption = (item.part === 0 ? INTRO_CUES : OUTRO_CUES).find((c) => t >= c.start && t < c.end)?.text ?? "";
  }
  const inWeek = mode !== "idle" && mode !== "done" && item.kind === "audio";

  return (
    <div ref={rootRef} id="video" className="w-full max-w-[400px] mx-auto scroll-mt-4">
      <div className="relative aspect-[4/5] rounded-[20px] overflow-hidden shadow-xl shadow-blue-900/10 bg-slate-900">
        <video
          ref={mediaRef}
          playsInline
          preload="none"
          className="absolute inset-0 w-full h-full object-cover"
          style={{ objectPosition: "50% 22%" }}
          onClick={togglePause}
        />

        {/* 2 · Your week: the person's own numbers */}
        {inWeek && item.kind === "audio" && (
          <div className="absolute inset-0 bg-gradient-to-b from-blue-50 to-white flex items-center justify-center px-6 pt-14 pb-28" onClick={togglePause}>
            <AnimatePresence mode="wait">
              <motion.div
                key={item.scene.id}
                className="w-full"
                initial={reduce ? false : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -16 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              >
                <WeekSlide id={item.scene.id} caption={item.scene.caption} data={video.data} animate={!reduce} />
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {/* Progress (3 parts) + CC */}
        <div className={`absolute top-0 inset-x-0 z-10 p-3 flex items-start gap-3 pointer-events-none ${inWeek ? "" : "bg-gradient-to-b from-black/35 to-transparent"}`}>
          <div className="flex-1 flex gap-1.5">
            {parts.map((p) => (
              <div key={p.label} style={{ flexGrow: p.seconds, flexBasis: 0 }}>
                <div className={`h-1 rounded-full overflow-hidden ${inWeek ? "bg-slate-200" : "bg-white/40"}`}>
                  <div className={`h-full ${inWeek ? "bg-blue-600" : "bg-white"}`} style={{ width: `${partFill(p.part) * 100}%` }} />
                </div>
                <p
                  className={`text-[10px] font-semibold mt-1 whitespace-nowrap ${inWeek ? "text-slate-500" : "text-white/90"}`}
                  style={inWeek ? undefined : { textShadow: "0 1px 2px rgba(0,0,0,.5)" }}
                >{p.label}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCc((v) => !v)}
            aria-pressed={cc}
            aria-label={cc ? "Turn captions off" : "Turn captions on"}
            className={`pointer-events-auto shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold border ${cc ? "bg-white text-slate-900 border-white" : "bg-black/30 text-white border-white/70"}`}
          >
            CC
          </button>
        </div>

        {/* Captions */}
        {cc && caption && (
          <div className="absolute inset-x-0 bottom-0 z-10 p-3 pointer-events-none">
            <p className="mx-auto w-fit max-w-full rounded-lg bg-black/70 px-3 py-2 text-center text-[15px] leading-snug text-white">{caption}</p>
          </div>
        )}

        {/* Paused */}
        {mode === "paused" && (
          <button type="button" onClick={togglePause} aria-label="Resume" className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-white shadow-xl"><Play size={28} fill="currentColor" className="ml-1" /></span>
          </button>
        )}

        {/* Cover (until they press play) */}
        {mode === "idle" && (
          <button
            type="button"
            onClick={start}
            className="absolute inset-0 w-full h-full text-white"
            aria-label="Play your week, a short video from Dr. Jonathan, with sound"
          >
            <img src={POSTER_URL} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: "50% 22%" }} />
            <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
            <span className="absolute inset-x-0 top-[62%] flex flex-col items-center">
              <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 ring-8 ring-blue-500/25 shadow-xl">
                {!reduce && <span className="absolute inset-0 rounded-full bg-blue-500/30 animate-ping" />}
                <Play size={28} fill="currentColor" className="relative ml-1" />
              </span>
              <span className="mt-3 text-lg font-bold" style={{ textShadow: "0 1px 3px rgba(0,0,0,.5)" }}>Watch your week</span>
              <span className="text-sm text-white/90" style={{ textShadow: "0 1px 3px rgba(0,0,0,.5)" }}>
                About {allKnown ? fmtLength(totalSeconds) : "1:15"} · sound on
              </span>
            </span>
          </button>
        )}

        {/* End card: frozen on the closing smile */}
        {mode === "done" && (
          <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center px-6 text-center">
            <p className="text-white text-2xl font-extrabold leading-tight">Ready for what's next?</p>
            <a
              href={checkoutHref}
              onClick={() => onCtaClick?.("end_card")}
              className="mt-5 w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg py-4 rounded-xl shadow-lg shadow-blue-600/30"
            >
              I'm Ready for More <ArrowRight size={20} />
            </a>
            <button type="button" onClick={start} className="mt-4 flex items-center gap-1.5 text-white/90 text-sm font-semibold">
              <RotateCcw size={14} /> Watch again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Loading (while the "your week" part is being built) ──────────────────────────────────────

const BUILD_EXPECTED_MS = 25_000;
const BUILD_STEPS = ["Reading your 7 check-ins", "Adding up the work you did", "Recording your week", "Almost ready"];

export function JourneyLoading({ startedAt }: { startedAt: string }) {
  const started = Date.parse(startedAt) || Date.now();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tm = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(tm);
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
      className="fixed inset-0 z-[1000] overflow-hidden bg-gradient-to-b from-blue-50 to-white flex items-center justify-center px-6"
    >
      <div className="w-full max-w-[400px]">
        <div className="text-center mb-5">
          <CompleteBadge />
        </div>
        <div className="rounded-3xl bg-white border border-slate-200 shadow-xl shadow-blue-900/10 p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-600">Made just for you</p>
          <p className="text-2xl font-bold text-slate-900 leading-tight mt-2">Building your personal 7-day report</p>
          <p className="text-slate-500 text-sm leading-relaxed mt-3">
            Your check-ins and the work you put in, turned into a short video from Dr. Jonathan. This takes about 20 seconds.
          </p>
          <div className="mt-6 h-3 rounded-full bg-blue-50 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <div className="h-full rounded-full bg-blue-600 transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-sm font-semibold text-slate-700 mt-3" aria-live="polite">{step}…</p>
        </div>
        <p className="text-slate-500 text-xs text-center mt-3">Stay on this page. Your report opens by itself when it's ready.</p>
      </div>
    </div>
  );
}

export function CompleteBadge() {
  return (
    <span className="inline-flex items-center gap-2 bg-white border border-blue-200 text-blue-700 text-[11px] font-bold uppercase tracking-widest pl-1.5 pr-3.5 py-1.5 rounded-full">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white"><Check size={12} strokeWidth={3} /></span>
      7 check-ins complete
    </span>
  );
}

// ── "Your week" slides (4:5) ─────────────────────────────────────────────────────────────────

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-5">{children}</div>;
}

function WeekSlide({ id, caption, data, animate }: { id: string; caption: string; data: JourneyData; animate: boolean }) {
  switch (id) {
    case "checkins": return <CheckInsSlide data={data} animate={animate} />;
    case "work": return <WorkSlide data={data} animate={animate} />;
    case "pain": return <PainSlide data={data} animate={animate} />;
    case "handoff": return <HandoffSlide data={data} />;
    default: return <Card><p className="text-slate-900 font-bold text-lg">{caption}</p></Card>;
  }
}

function CheckInsSlide({ data, animate }: { data: JourneyData; animate: boolean }) {
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Your check-ins</p>
      <div className="flex justify-between mt-4">
        {Array.from({ length: 7 }, (_, i) => (
          <motion.span
            key={i}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white"
            initial={animate ? { opacity: 0, scale: 0.5 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, delay: animate ? 0.2 + i * 0.22 : 0 }}
          >
            <Check size={16} strokeWidth={3} />
          </motion.span>
        ))}
      </div>
      <p className="text-3xl font-extrabold text-slate-900 mt-5">7 of 7 check-ins</p>
      <p className="text-slate-500 text-sm mt-1">{data.inARow ? "7 days in a row" : `Over ${data.calendarDays} days`}</p>
    </Card>
  );
}

function CountUp({ to, animate }: { to: number; animate: boolean }) {
  const [n, setN] = useState(animate ? 0 : to);
  useEffect(() => {
    if (!animate) { setN(to); return; }
    let raf = 0;
    const startAt = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - startAt) / 1600);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, animate]);
  return <>{n.toLocaleString()}</>;
}

function WorkSlide({ data, animate }: { data: JourneyData; animate: boolean }) {
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">The work</p>
      {data.totalReps > 0 && (
        <>
          <p className="text-5xl font-extrabold text-slate-900 mt-3"><CountUp to={data.totalReps} animate={animate} /></p>
          <p className="text-slate-500 text-sm">reps</p>
        </>
      )}
      {data.minutesHeld > 0 && (
        <div className={`${data.totalReps > 0 ? "mt-4 pt-4 border-t border-slate-100" : "mt-3"} flex items-baseline gap-2`}>
          <span className="text-2xl font-bold text-slate-900"><CountUp to={data.minutesHeld} animate={animate} /></span>
          <span className="text-slate-500 text-sm">min of holds and stretches</span>
        </div>
      )}
    </Card>
  );
}

function PainSlide({ data, animate }: { data: JourneyData; animate: boolean }) {
  const pains = data.painByDay.slice(0, 7);
  const W = 280, H = 140, PAD = 22;
  const pts = pains
    .map((p, i) => (p == null ? null : { i, p, x: PAD + (i * (W - PAD * 2)) / 6, y: PAD + ((10 - p) * (H - PAD * 2)) / 10 }))
    .filter((v): v is { i: number; p: number; x: number; y: number } => v !== null);
  const d = pts.map((v, k) => `${k === 0 ? "M" : "L"}${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(" ");
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Morning pain</p>
      <p className="text-3xl font-extrabold text-slate-900 mt-2">{data.painFirst} <span className="text-slate-400">→</span> {data.painLast}<span className="text-base font-medium text-slate-400"> / 10</span></p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full mt-2" role="img" aria-label={`Morning pain by check-in: ${pains.map((p) => p ?? "none").join(", ")}`}>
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
            d={d} fill="none" stroke="#2563EB" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
            initial={animate ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.6, ease: "easeInOut", delay: 0.3 }}
          />
        )}
        {pts.map((v) => {
          const end = v.i === 0 || v.i === 6;
          return (
            <g key={v.i}>
              <circle cx={v.x} cy={v.y} r={end ? 5.5 : 3.5} fill="#2563EB" stroke="#fff" strokeWidth={2} />
              {end && <text x={v.x} y={v.y - 10} fontSize={11} textAnchor="middle" fill="#0F172A" fontWeight={700}>{v.p}</text>}
            </g>
          );
        })}
        <text x={PAD} y={H - 3} fontSize={9} textAnchor="start" fill="#94A3B8">Check-in 1</text>
        <text x={W - PAD} y={H - 3} fontSize={9} textAnchor="end" fill="#94A3B8">Check-in 7</text>
      </svg>
    </Card>
  );
}

function HandoffSlide({ data }: { data: JourneyData }) {
  const stats = weekChips(data);
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Your week</p>
      <p className="text-2xl font-extrabold text-slate-900 leading-tight mt-2">Your first seven check-ins, <span className="text-blue-600">in your own numbers</span></p>
      <div className="grid gap-2 mt-4" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-blue-50 py-2 text-center">
            <p className="text-xl font-bold text-slate-900">{s.n.toLocaleString()}</p>
            <p className="text-[11px] text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

// The three number chips (spec §2 item 7): holds dropped when 0 (and reps, if none were logged).
export function weekChips(data: JourneyData): Array<{ n: number; label: string }> {
  return [
    { n: 7, label: "check-ins" },
    { n: data.totalReps, label: "reps" },
    { n: data.minutesHeld, label: "min of holds" },
  ].filter((x) => x.label === "check-ins" || x.n > 0);
}
