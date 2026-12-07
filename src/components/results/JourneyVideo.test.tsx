import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import JourneyVideo, { JOURNEY_URL, JourneyLoading, fetchJourneyVideo, timedCues, weekChips, type JourneyVideoData } from "./JourneyVideo";
import ProgressTop from "./ProgressTop";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = "11111111-2222-3333-4444-555555555555";
let root: Root | null = null;
let host: HTMLDivElement | null = null;

function stubFetch(response: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function mount(node: React.ReactNode) {
  const fetchMock = stubFetch({ ok: true });
  // jsdom has no media playback
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("maybe");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(node); });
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

const DATA = {
  checkIns: 7, calendarDays: 9, inARow: false, totalReps: 300, minutesHeld: 35,
  painFirst: 6, painLast: 4, painResult: "down2" as const, painByDay: [6, 5, 5, 4, 4, 4, 4],
  checkInDates: ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-05", "2026-11-06", "2026-11-08", "2026-11-09"],
  longestRun: 3, sessions: 7,
};
const READY = {
  status: "ready",
  format: 2,
  scenes: [
    { id: "checkins", caption: "7 of 7 check-ins", voice: "You completed all seven check-ins over 9 days, and you kept coming back every time.", audioUrl: null },
    { id: "handoff", caption: "Your first seven check-ins", voice: "That's your first seven check-ins, in your own numbers.", audioUrl: null },
  ],
  data: DATA,
};
const VIDEO: JourneyVideoData = { scenes: READY.scenes, data: DATA };

describe("JourneyVideo", () => {
  it("asks the journey-video function for this person only", async () => {
    const fetchMock = stubFetch({ status: "none" });
    await fetchJourneyVideo(USER);
    expect(fetchMock).toHaveBeenCalledWith(`${JOURNEY_URL}?userId=${USER}`);
  });

  it("maps the function's answer to ready / building / none (errors and the old format = none)", async () => {
    stubFetch({ status: "none" });
    expect((await fetchJourneyVideo(USER)).kind).toBe("none");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect((await fetchJourneyVideo(USER)).kind).toBe("none");
    stubFetch({ status: "building", startedAt: "2026-12-05T18:00:00Z" });
    expect(await fetchJourneyVideo(USER)).toEqual({ kind: "building", startedAt: "2026-12-05T18:00:00Z" });
    stubFetch(READY);
    expect((await fetchJourneyVideo(USER)).kind).toBe("ready");
    stubFetch({ ...READY, format: undefined });
    expect((await fetchJourneyVideo(USER)).kind).toBe("none");
  });

  it("shows a progress bar while the video is being built, covering the page", async () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root!.render(<JourneyLoading startedAt={new Date().toISOString()} />); });
    expect(host.textContent).toContain("Building your personal 7-day report");
    expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
    const overlay = host.querySelector('[role="dialog"][aria-modal="true"]') as HTMLElement;
    expect(overlay.className).toContain("fixed");
    expect(document.body.style.overflow).toBe("hidden");
    await act(async () => { root!.unmount(); });
    root = null;
    expect(document.body.style.overflow).toBe("");
  });

  it("shows Dr. Jonathan's cover, the 3-part bar and captions toggle, and never plays until tapped", async () => {
    const { host } = await mount(<JourneyVideo userId={USER} video={VIDEO} checkoutHref="/checkout" />);
    expect(host.textContent).toContain("Watch your week");
    expect(host.textContent).toContain("sound on");
    expect(host.textContent).toContain("Intro");
    expect(host.textContent).toContain("Your week");
    expect(host.textContent).toContain("What's next");
    expect(host.querySelector('img[src*="d307bbf06897ede739a4e2b0de7fff30/thumbnails"]')).not.toBeNull();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    const btn = host.querySelector('button[aria-label^="Play your week"]') as HTMLButtonElement;
    await act(async () => { btn.click(); });
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    const video = host.querySelector("video")!;
    expect(video.getAttribute("src")).toContain("7155f23b1f5d250804908cba7e691247"); // the intro first
    expect(host.textContent).toContain("You showed up."); // captions on by default
    expect(host.querySelector('button[aria-label^="Play your week"]')).toBeNull();
  });

  it("times Dr. Jonathan's captions across his speaking time, in order", () => {
    const cues = timedCues(["One.", "Two two.", "Three three three."], 10);
    expect(cues[0].start).toBe(0);
    expect(cues[2].end).toBeCloseTo(10);
    expect(cues[1].start).toBeCloseTo(cues[0].end);
  });

  it("drops the holds chip when there are no holds", () => {
    expect(weekChips(DATA).map((c) => c.label)).toEqual(["check-ins", "reps", "min of holds"]);
    expect(weekChips({ ...DATA, minutesHeld: 0 }).map((c) => c.label)).toEqual(["check-ins", "reps"]);
  });
});

describe("ProgressTop", () => {
  it("shows the badge, headline, AI label, chips and the button to /checkout", async () => {
    const { host } = await mount(<ProgressTop userId={USER} video={VIDEO} currentPhase={1} checkoutHref="/checkout" onCta={() => {}} />);
    const text = host.textContent ?? "";
    expect(text).toContain("7 check-ins complete");
    expect(text).toContain("Your first seven check-ins, in your own numbers");
    expect(text).toContain("narrated by an AI version of Dr. Jonathan's voice");
    expect(text).toContain("I'm Ready for More");
    expect(host.querySelector('a[href="/checkout"]')).not.toBeNull();
    expect(text).toContain("Reset");
    const here = host.querySelector('[aria-current="step"]')!;
    expect(here.textContent).toContain("Reset");
    expect(text).not.toContain("Calm");
  });

  it("puts a Calm step first and tags it for Calm Mode members", async () => {
    const { host } = await mount(<ProgressTop userId={USER} video={VIDEO} currentPhase={-1} checkoutHref="/checkout" onCta={() => {}} />);
    const here = host.querySelector('[aria-current="step"]')!;
    expect(here.textContent).toContain("Calm");
    expect(host.querySelectorAll("ol li").length).toBe(4);
  });
});
