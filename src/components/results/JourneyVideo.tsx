import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Play, RotateCcw } from "lucide-react";

// Results-page video (Charles 2026-12-06). The personal "your week" video is UNCHANGED: the app's
// journey-video-build still writes each member's scenes from their own first-week check-ins and voices
// them; the public journey-video function serves them with short-lived audio URLs. This player wraps it:
//   1 · Intro       Dr. Jonathan on camera (Cloudflare Stream, the same for everyone)
//       zoom in     his last frame pushes in while the first slide grows in
//   2 · Your week   the member's scenes s1-s5 with their slides and subtitles (the shared closing line s6
//                   is skipped: his outro closes instead)
//       zoom out    the last slide shrinks away and he comes back in
//   3 · What's next Dr. Jonathan on camera (Stream); freezes on his closing smile under the end card
//                   ("Keep going" + "Watch again", as before: no jump straight to checkout, Charles 2026-12-06)
// The intro and outro play only around a week voiced in his cloned voice (voiceId). Weeks voiced in the
// older narrator voice play alone, with s6, as before. ONE <video> element plays every part, so the first
// play() inside the tap unlocks sound for the rest on iOS. The end card's "Keep going" scrolls on down the page. Never autoplays; captions on, CC toggle.
// Stream serves HLS (Safari / iOS / most Android play it natively); other browsers get the MP4 download,
// which needs MP4 downloads enabled on both Stream videos. A part that cannot load is skipped.

export const JOURNEY_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/journey-video";
export const DJ_VOICE_ID = "WVtsss5JAmn2qko0w8bc"; // ElevenLabs clone of Dr. Jonathan (app journey-video-build VOICE_ID)

const STREAM = "https://customer-hene8ngxxo3eajlj.cloudflarestream.com";
// Louder re-uploads (Charles 2026-12-06): both at -21.5 LUFS, matching the narration.
const INTRO = { id: "190dfada7c6be21088a392133173fd94", seconds: 11.4, speechEnd: 11.2 };
const OUTRO = { id: "0f4ee7d273d5752b8486836731f9cba7", seconds: 30.3, speechEnd: 28.8 };
export const POSTER_URL = `${STREAM}/${OUTRO.id}/thumbnails/thumbnail.jpg?time=29.5s&height=1280`;
const ZOOM_MS = 800;         // the zoom in after the intro, and the zoom out before the outro
const ZOOM_SCALE = 1.15;     // how far Dr. Jonathan's frame pushes in
const SCENE_GAP_MS = 600;    // between the "your week" slides (as before)
const DEFAULT_SCENE_S = 6.5; // a slide whose clip length is unknown (as before)

// What Dr. Jonathan says in the two clips. Caption timing is spread over his speaking time by length;
// Stream has no caption track for these clips.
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

export interface JourneyScene { id: string; caption: string; voice: string; audioUrl: string | null }
export interface JourneyData {
  daysNow: number;
  painByDay: Array<number | null>; // the first 7 check-ins, index 0 = check-in 1
  longestRun: number;
  sessions: number;
  totalReps: number;
  minutesHeld: number;
  startPain: number | null;        // pain at the first check-in with a pain score
  latestPain: number | null;       // pain at the last of those check-ins
  lowestPain: number | null;
}
interface JourneyResponse { status: string; voiceId?: string | null; scenes?: JourneyScene[]; data?: JourneyData; startedAt?: string }
export interface JourneyVideoData { scenes: JourneyScene[]; data: JourneyData; voiceId?: string | null }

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
    const d: JourneyResponse = await r.json();
    if (d?.status === "ready" && d.scenes?.length && d.data) {
      return { kind: "ready", video: { scenes: d.scenes, data: d.data, voiceId: d.voiceId ?? null } };
    }
    if (d?.status === "building") return { kind: "building", startedAt: d.startedAt ?? new Date().toISOString() };
    return { kind: "none" };
  } catch {
    return { kind: "none" };
  }
}

/** Dr. Jonathan's intro and outro play only around a week voiced in his own cloned voice. */
export const hasDrJonathanParts = (video: JourneyVideoData) => video.voiceId === DJ_VOICE_ID;

/** The page's one set of week numbers, from the video's first-7-check-in facts. */
export function weekNumbers(data: JourneyData) {
  const checkIns = data.painByDay.length || Math.min(data.daysNow, 7);
  return {
    checkIns,
    inARow: checkIns > 0 && data.longestRun >= checkIns,
    painFirst: data.startPain,
    painLast: data.latestPain,
  };
}

// The three number chips under the video: holds (and reps) dropped when 0.
export function weekChips(data: JourneyData): Array<{ n: number; label: string }> {
  return [
    { n: weekNumbers(data).checkIns, label: "check-ins" },
    { n: data.totalReps, label: "reps" },
    { n: data.minutesHeld, label: "min of holds" },
  ].filter((x) => x.label === "check-ins" || x.n > 0);
}

// ── The player ───────────────────────────────────────────────────────────────────────────────

type Mode = "idle" | "playing" | "paused" | "done";
type Zoom = "in" | "out" | null;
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
  userId, video, onKeepGoing,
}: {
  userId: string;
  video: JourneyVideoData;
  onKeepGoing: () => void; // end-card button: scrolls on down the page (as before), never straight to checkout
}) {
  const reduce = useReducedMotion();
  const withDJ = hasDrJonathanParts(video);
  const [mode, setMode] = useState<Mode>("idle");
  const [idx, setIdx] = useState(0);
  const [t, setT] = useState(0);             // current item's playback time (s)
  const [zoom, setZoom] = useState<Zoom>(null);
  const [cc, setCc] = useState(true);
  const [sceneSecs, setSceneSecs] = useState<Record<string, number>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<number | undefined>();
  const pendingRef = useRef<number | null>(null); // next item to start, when paused during a gap or zoom
  const modeRef = useRef<Mode>("idle");
  const playSentRef = useRef(false);
  const completeSentRef = useRef(false);
  modeRef.current = mode;

  // With Dr. Jonathan: intro, the week without the shared closing line (s6), outro. Without: the week as before.
  const weekScenes = useMemo(() => (withDJ ? video.scenes.filter((s) => s.id !== "s6") : video.scenes), [video, withDJ]);
  const items: Item[] = useMemo(() => {
    const week = weekScenes.map((scene) => ({ part: 1 as const, kind: "audio" as const, scene }));
    return withDJ
      ? [{ part: 0, kind: "video", streamId: INTRO.id, seconds: INTRO.seconds }, ...week, { part: 2, kind: "video", streamId: OUTRO.id, seconds: OUTRO.seconds }]
      : week;
  }, [weekScenes, withDJ]);

  // Clip lengths for the week (metadata only, nothing downloads in full until played).
  useEffect(() => {
    const probes: HTMLAudioElement[] = [];
    for (const s of weekScenes) {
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
  }, [weekScenes]);

  const secsOf = useCallback((s: JourneyScene) => sceneSecs[s.id] ?? DEFAULT_SCENE_S, [sceneSecs]);
  const weekSeconds = weekScenes.reduce((sum, s) => sum + secsOf(s), 0) + Math.max(0, weekScenes.length - 1) * SCENE_GAP_MS / 1000;
  const allKnown = weekScenes.every((s) => !s.audioUrl || sceneSecs[s.id] != null);
  const totalSeconds = weekSeconds + (withDJ ? INTRO.seconds + OUTRO.seconds + (2 * ZOOM_MS) / 1000 : 0);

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
    setZoom(null);
    if (!completeSentRef.current) { completeSentRef.current = true; sendEvent("complete"); }
  }, [sendEvent]);

  // Driver. Kept in refs (refreshed every render) because "play item i" and "go to the next item"
  // call each other, and the media event listeners must always see the current versions.
  const idxRef = useRef(0);
  const showItemRef = useRef<(i: number) => void>(() => {});
  const startMediaRef = useRef<(i: number) => void>(() => {});
  const goNextRef = useRef<(i: number) => void>(() => {});

  showItemRef.current = (i: number) => {
    idxRef.current = i;
    setIdx(i);
    setT(0);
  };

  // Start item i's clip on the one media element.
  startMediaRef.current = (i: number) => {
    const el = mediaRef.current;
    window.clearTimeout(timerRef.current);
    pendingRef.current = null;
    if (i >= items.length) { finish(); return; }
    showItemRef.current(i);
    setZoom(null);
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

  // After a wait, start item `next` (or hold it there, if paused meanwhile).
  const startAfter = (next: number, ms: number) => {
    timerRef.current = window.setTimeout(() => {
      if (modeRef.current === "paused") { pendingRef.current = next; return; }
      startMediaRef.current(next);
    }, ms);
  };

  // After item i ends: zoom in (intro → week), zoom out (week → outro), or the usual gap between slides.
  goNextRef.current = (i: number) => {
    window.clearTimeout(timerRef.current);
    const next = i + 1;
    if (next >= items.length) { finish(); return; }
    const from = items[i].part, to = items[next].part;
    if (from === 0 && to === 1) {
      // Zoom in: his frame pushes in and the first slide grows in, then its narration starts.
      showItemRef.current(next);
      setZoom("in");
      startAfter(next, reduce ? SCENE_GAP_MS : ZOOM_MS);
    } else if (from === 1 && to !== 1) {
      // Zoom out: the last slide shrinks away, then he comes back in.
      setZoom("out");
      startAfter(next, reduce ? SCENE_GAP_MS : ZOOM_MS);
    } else {
      startAfter(next, SCENE_GAP_MS);
    }
  };

  // Media events (one element for every part).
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
    startMediaRef.current(0);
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
      if (pendingRef.current != null) startMediaRef.current(pendingRef.current);
      else el?.play().catch(() => {});
    }
  };

  // Progress: with Dr. Jonathan three parts (widths by length); without, the week's slides.
  const item = items[idx];
  const weekIndex = items.slice(0, idx).filter((x) => x.part === 1).length;
  const partFill = (part: 0 | 1 | 2): number => {
    if (mode === "done") return 1;
    if (mode === "idle" || !item) return 0;
    if (item.part > part) return 1;
    if (item.part < part) return 0;
    if (zoom === "out") return 1;
    if (item.kind === "video") return Math.min(1, t / item.seconds);
    const before = weekScenes.slice(0, weekIndex).reduce((s, x) => s + secsOf(x) + SCENE_GAP_MS / 1000, 0);
    return Math.min(1, (before + t) / Math.max(weekSeconds, 1));
  };
  const parts: Array<{ label: string; seconds: number; part: 0 | 1 | 2 }> = [
    { label: "Intro", seconds: INTRO.seconds, part: 0 },
    { label: "Your week", seconds: weekSeconds, part: 1 },
    { label: "What's next", seconds: OUTRO.seconds, part: 2 },
  ];

  const active = mode === "playing" || mode === "paused";
  const inWeek = active && item?.kind === "audio";
  // His frame stays pushed in from the zoom in until the outro has started (then eases back out).
  const pushedIn = withDJ && (inWeek || zoom === "out");

  // Caption for this moment.
  let caption = "";
  if (active && item && zoom !== "out") {
    if (item.kind === "audio") caption = item.scene.voice;
    else caption = (item.part === 0 ? INTRO_CUES : OUTRO_CUES).find((c) => t >= c.start && t < c.end)?.text ?? "";
  }
  const light = inWeek || !withDJ; // slide colours behind the bar

  return (
    <div ref={rootRef} id="video" className="w-full max-w-[400px] mx-auto scroll-mt-4">
      <div className="relative aspect-[4/5] rounded-[20px] overflow-hidden shadow-xl shadow-blue-900/10 bg-slate-900">
        <video
          ref={mediaRef}
          playsInline
          preload="none"
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            objectPosition: "50% 22%",
            transform: pushedIn && !reduce ? `scale(${ZOOM_SCALE})` : "scale(1)",
            transition: reduce ? undefined : `transform ${ZOOM_MS}ms ease-in-out`,
          }}
          onClick={togglePause}
        />

        {/* 2 · Your week: the member's own slides, as before */}
        {inWeek && item.kind === "audio" && (
          <motion.div
            className="absolute inset-0 bg-gradient-to-b from-blue-50 to-white flex flex-col px-5 pt-11 pb-[104px]"
            initial={reduce ? false : { opacity: 0, scale: 0.85 }}
            animate={zoom === "out" && !reduce ? { opacity: 0, scale: 0.85 } : { opacity: 1, scale: 1 }}
            transition={{ duration: ZOOM_MS / 1000, ease: "easeInOut" }}
            onClick={togglePause}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={item.scene.id}
                className="flex-1 min-h-0"
                initial={reduce || zoom === "in" ? false : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -16 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              >
                <FitBox>
                  <p className="text-slate-900 font-bold text-lg leading-snug mb-3">{item.scene.caption}</p>
                  <SceneVisual id={item.scene.id} data={video.data} animate={!reduce} />
                </FitBox>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        )}

        {/* Progress + CC */}
        <div className={`absolute top-0 inset-x-0 z-10 p-3 flex items-start gap-3 pointer-events-none ${light ? "" : "bg-gradient-to-b from-black/35 to-transparent"}`}>
          {withDJ ? (
            <div className="flex-1 flex gap-1.5">
              {parts.map((p) => (
                <div key={p.label} style={{ flexGrow: p.seconds, flexBasis: 0 }}>
                  <div className={`h-1 rounded-full overflow-hidden ${light ? "bg-slate-200" : "bg-white/40"}`}>
                    <div className={`h-full ${light ? "bg-blue-600" : "bg-white"}`} style={{ width: `${partFill(p.part) * 100}%` }} />
                  </div>
                  <p
                    className={`text-[10px] font-semibold mt-1 whitespace-nowrap ${light ? "text-slate-500" : "text-white/90"}`}
                    style={light ? undefined : { textShadow: "0 1px 2px rgba(0,0,0,.5)" }}
                  >{p.label}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex gap-1 pt-1">
              {weekScenes.map((s, i) => (
                <div key={s.id} className="h-1 flex-1 rounded-full bg-slate-200 overflow-hidden">
                  <div className={`h-full bg-blue-600 ${i < weekIndex || mode === "done" ? "w-full" : i === weekIndex && active ? "w-1/2" : "w-0"}`} />
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setCc((v) => !v)}
            aria-pressed={cc}
            aria-label={cc ? "Turn captions off" : "Turn captions on"}
            className={`pointer-events-auto shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold border ${
              cc ? (light ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-900 border-white")
                 : (light ? "bg-white text-slate-600 border-slate-400" : "bg-black/30 text-white border-white/70")
            }`}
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
          <button type="button" onClick={togglePause} aria-label="Resume" className="absolute inset-0 z-20 flex items-center justify-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-white shadow-xl"><Play size={28} fill="currentColor" className="ml-1" /></span>
          </button>
        )}

        {/* Cover (until they press play) */}
        {mode === "idle" && (
          <button
            type="button"
            onClick={start}
            className="absolute inset-0 z-20 w-full h-full text-white"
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
                {allKnown ? `About ${fmtLength(totalSeconds)} · ` : ""}Tap to play · sound on
              </span>
            </span>
          </button>
        )}

        {/* End card: over his frozen closing smile (or the cover image, when he isn't in this video) */}
        {mode === "done" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center">
            {!withDJ && <img src={POSTER_URL} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: "50% 22%" }} />}
            <span className="absolute inset-0 bg-black/55" />
            <button
              type="button"
              onClick={onKeepGoing}
              className="relative w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg py-4 rounded-xl shadow-lg shadow-blue-600/30"
            >
              Keep going <ArrowRight size={20} />
            </button>
            <button type="button" onClick={start} className="relative mt-4 flex items-center gap-1.5 text-white/90 text-sm font-semibold">
              <RotateCcw size={14} /> Watch again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// The slides were drawn for a taller (9:16) frame: on a narrow phone the tallest ones are shrunk to fit
// the 4:5 frame instead of being cut off. Centred in the space between the bar and the captions.
function FitBox({ children }: { children: ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const outer = outerRef.current, inner = innerRef.current;
    if (!outer || !inner) return;
    const fit = () => {
      const room = outer.clientHeight, need = inner.offsetHeight;
      setScale(room > 0 && need > room ? room / need : 1);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outerRef} className="h-full flex items-center justify-center overflow-hidden">
      <div ref={innerRef} className="w-full shrink-0" style={scale < 1 ? { transform: `scale(${scale})` } : undefined}>{children}</div>
    </div>
  );
}

// ── Loading (while the 7-day video is being built, ~25 s) ───────────────────────────────────

const BUILD_EXPECTED_MS = 35_000;
const BUILD_STEPS = ["Reading your 7 check-ins", "Adding up the work you did", "Writing your overview", "Recording the narration", "Almost ready"];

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
            Your check-ins, the work you put in, and your pain trend, turned into a short video from Dr. Jonathan. This takes about 30 seconds.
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

// ── Scene visuals (unchanged from the 5-scene video; app look-alikes: blue #2563EB, green #16A34A) ──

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
              <p className="text-[10px]">{done && pain != null ? `pain ${pain}` : " "}</p>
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

function WorkCard({ data, animate }: { data: JourneyData; animate: boolean }) {
  // Calm Mode check-ins mostly store ticks without reps: lead with exercise days, never a big "0 reps".
  const daysFirst = data.totalReps === 0 && data.sessions > 0;
  return (
    <Card>
      <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Your work</p>
      <p className="text-5xl font-bold text-slate-900 mt-3"><CountUp to={daysFirst ? data.sessions : data.totalReps} animate={animate} /></p>
      <p className="text-slate-500 text-sm">{daysFirst ? "exercise days" : "reps completed"}</p>
      {(!daysFirst || data.minutesHeld > 0) && (
        <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between text-sm">
          <span className="text-slate-500">Holds &amp; stretches</span>
          <span className="font-bold text-slate-900">{data.minutesHeld} min</span>
        </div>
      )}
      {!daysFirst && data.sessions > 0 && (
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
