import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import JourneyVideo, { DJ_VOICE_ID, JOURNEY_URL, JourneyLoading, fetchJourneyVideo, weekChips, weekNumbers, type JourneyVideoData } from "./JourneyVideo";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = "11111111-2222-3333-4444-555555555555";
let root: Root | null = null;
let host: HTMLDivElement | null = null;

function stubFetch(response: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function mountWith(video: JourneyVideoData) {
  const fetchMock = stubFetch({ ok: true });
  // jsdom has no media playback
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(<JourneyVideo userId={USER} video={video} onKeepGoing={() => {}} />); });
  await act(async () => { await Promise.resolve(); });
  return { host, fetchMock };
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DATA = { daysNow: 7, painByDay: [6, 5, 5, 4, 4, 4, 4], longestRun: 7, sessions: 6, totalReps: 300, minutesHeld: 30, startPain: 6, latestPain: 4, lowestPain: 4 };
const SCENES = [
  { id: "s1", caption: "Your first check-in", voice: "On day 1, your pain was at a 6.", audioUrl: "https://x.test/s1.mp3" },
  { id: "s4", caption: "Pain from 6 to 4", voice: "By day 6 it was a 4.", audioUrl: "https://x.test/s4.mp3" },
  { id: "s6", caption: "Day 7", voice: "Seven days in.", audioUrl: "https://x.test/s6.mp3" },
];
const READY: JourneyVideoData & { status: string } = { status: "ready", voiceId: DJ_VOICE_ID, scenes: SCENES, data: DATA };
const OLD_VOICE: JourneyVideoData = { voiceId: "OF8aycveTXJGiYWzf5IN", scenes: SCENES, data: DATA };

describe("JourneyVideo", () => {
  it("asks the journey-video function for this person only", async () => {
    const fetchMock = stubFetch({ status: "none" });
    await fetchJourneyVideo(USER);
    expect(fetchMock).toHaveBeenCalledWith(`${JOURNEY_URL}?userId=${USER}`);
  });

  it("maps the function's answer to ready / building / none (errors = none, so the page keeps its hero)", async () => {
    stubFetch({ status: "none" });
    expect((await fetchJourneyVideo(USER)).kind).toBe("none");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect((await fetchJourneyVideo(USER)).kind).toBe("none");
    stubFetch({ status: "building", startedAt: "2026-12-05T18:00:00Z" });
    expect(await fetchJourneyVideo(USER)).toEqual({ kind: "building", startedAt: "2026-12-05T18:00:00Z" });
    stubFetch(READY);
    expect((await fetchJourneyVideo(USER)).kind).toBe("ready");
  });

  it("shows a progress bar while the video is being built", async () => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root!.render(<JourneyLoading startedAt={new Date().toISOString()} />); });
    expect(host.textContent).toContain("Building your personal 7-day report");
    expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it("covers the page and blocks scrolling while building, then gives the page back", async () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root!.render(<JourneyLoading startedAt={new Date().toISOString()} />); });
    const overlay = host.querySelector('[role="dialog"][aria-modal="true"]') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.className).toContain("fixed");
    expect(overlay.className).toContain("inset-0");
    expect(document.body.style.overflow).toBe("hidden");
    await act(async () => { root!.unmount(); });
    root = null;
    expect(document.body.style.overflow).toBe("");
  });

  it("passes on which voice built the week (older function without the field = no intro/outro)", async () => {
    stubFetch(READY);
    const r = await fetchJourneyVideo(USER);
    expect(r.kind === "ready" && r.video.voiceId).toBe(DJ_VOICE_ID);
    stubFetch({ ...READY, voiceId: undefined });
    const old = await fetchJourneyVideo(USER);
    expect(old.kind === "ready" && old.video.voiceId).toBeNull();
  });

  it("shows a cover with a play button, and no price", async () => {
    const { host } = await mountWith(READY as JourneyVideoData);
    expect(host.querySelector("#video")).not.toBeNull();
    expect(host.textContent).toContain("Watch your week");
    expect(host.textContent).toContain("Tap to play");
    expect(host.textContent).not.toMatch(/\$|price/i);
  });

  it("never plays until the person presses play", async () => {
    const { host } = await mountWith(READY as JourneyVideoData);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    const btn = host.querySelector('button[aria-label^="Play your week"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    await act(async () => { btn.click(); });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(host.querySelector('button[aria-label^="Play your week"]')).toBeNull();
  });

  it("in Dr. Jonathan's voice: starts with his intro, 3-part bar, caption on", async () => {
    const { host } = await mountWith(READY as JourneyVideoData);
    await act(async () => { (host.querySelector('button[aria-label^="Play your week"]') as HTMLButtonElement).click(); });
    const v = host.querySelector("video") as HTMLVideoElement;
    expect(v.getAttribute("src")).toContain("190dfada7c6be21088a392133173fd94");
    expect(host.textContent).toContain("Intro");
    expect(host.textContent).toContain("Your week");
    expect(host.textContent).toContain("What's next");
    expect(host.textContent).toContain("You showed up.");
  });

  it("in Dr. Jonathan's voice: zooms into the week's first slide, then plays its narration; s6 is skipped", async () => {
    vi.useFakeTimers();
    try {
      const { host } = await mountWith(READY as JourneyVideoData);
      await act(async () => { (host.querySelector('button[aria-label^="Play your week"]') as HTMLButtonElement).click(); });
      const v = host.querySelector("video") as HTMLVideoElement;
      await act(async () => { v.dispatchEvent(new Event("ended")); });
      // during the zoom: first slide is up, its clip has not started yet
      expect(host.textContent).toContain("Your first check-in");
      expect(v.getAttribute("src")).toContain("190dfada");
      await act(async () => { vi.advanceTimersByTime(800); });
      expect(v.getAttribute("src")).toBe("https://x.test/s1.mp3");
      await act(async () => { v.dispatchEvent(new Event("ended")); vi.advanceTimersByTime(600); });
      expect(v.getAttribute("src")).toBe("https://x.test/s4.mp3");
      // after s4: zoom out, then the outro (not s6)
      await act(async () => { v.dispatchEvent(new Event("ended")); vi.advanceTimersByTime(800); });
      expect(v.getAttribute("src")).toContain("0f4ee7d273d5752b8486836731f9cba7");
      await act(async () => { v.dispatchEvent(new Event("ended")); });
      expect(host.textContent).toContain("Keep going");
      expect(host.textContent).toContain("Watch again");
      expect(host.querySelector('#video a[href*="checkout"]')).toBeNull(); // end card never jumps to checkout
    } finally {
      vi.useRealTimers();
    }
  });

  it("in the older narrator voice: the week plays alone, as before (no intro, keeps s6)", async () => {
    vi.useFakeTimers();
    try {
      const { host } = await mountWith(OLD_VOICE);
      await act(async () => { (host.querySelector('button[aria-label^="Play your week"]') as HTMLButtonElement).click(); });
      const v = host.querySelector("video") as HTMLVideoElement;
      expect(v.getAttribute("src")).toBe("https://x.test/s1.mp3");
      expect(host.textContent).not.toContain("Intro");
      await act(async () => { v.dispatchEvent(new Event("ended")); vi.advanceTimersByTime(600); });
      await act(async () => { v.dispatchEvent(new Event("ended")); vi.advanceTimersByTime(600); });
      expect(v.getAttribute("src")).toBe("https://x.test/s6.mp3");
    } finally {
      vi.useRealTimers();
    }
  });

  it("exercise slide leads with exercise days when the check-ins have ticks but no reps (Calm Mode)", async () => {
    const calm: JourneyVideoData = {
      voiceId: "OF8aycveTXJGiYWzf5IN",
      scenes: [{ id: "s3", caption: "7 exercise days", voice: "You did your exercises on 7 of your check-in days.", audioUrl: "https://x.test/s3.mp3" }],
      data: { ...DATA, totalReps: 0, minutesHeld: 0, sessions: 7 },
    };
    const { host } = await mountWith(calm);
    await act(async () => { (host.querySelector('button[aria-label^="Play your week"]') as HTMLButtonElement).click(); });
    expect(host.textContent).toContain("exercise days");
    expect(host.textContent).not.toContain("reps completed");
  });

  it("gives the page one set of week numbers", () => {
    expect(weekNumbers(DATA)).toEqual({ checkIns: 7, inARow: true, painFirst: 6, painLast: 4 });
    expect(weekNumbers({ ...DATA, longestRun: 4 }).inARow).toBe(false);
    expect(weekChips({ ...DATA, minutesHeld: 0 }).map((c) => c.label)).toEqual(["check-ins", "reps"]);
  });
});
