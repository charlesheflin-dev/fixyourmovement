import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import JourneyVideo, { JOURNEY_URL } from "./JourneyVideo";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = "11111111-2222-3333-4444-555555555555";
let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function mountWith(response: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
  vi.stubGlobal("fetch", fetchMock);
  // jsdom has no media playback
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(<JourneyVideo userId={USER} onKeepGoing={() => {}} />); });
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

const READY = {
  status: "ready",
  scenes: [
    { id: "s1", caption: "Your first check-in", voice: "On day 1, your pain was at a 6.", audioUrl: null },
    { id: "s4", caption: "Pain from 6 to 4", voice: "By day 6 it was a 4.", audioUrl: null },
  ],
  data: { daysNow: 6, painByDay: [6, 5, 5, 4, 4, 4], longestRun: 6, sessions: 6, totalReps: 300, minutesHeld: 30, startPain: 6, latestPain: 4, lowestPain: 4 },
};

describe("JourneyVideo", () => {
  it("asks the journey-video function for this person only", async () => {
    const { fetchMock } = await mountWith({ status: "none" });
    expect(fetchMock).toHaveBeenCalledWith(`${JOURNEY_URL}?userId=${USER}`);
  });

  it("renders nothing when there is no ready video", async () => {
    const { host } = await mountWith({ status: "none" });
    expect(host.innerHTML).toBe("");
  });

  it("shows the first scene with its subtitle and a play button when ready", async () => {
    const { host } = await mountWith(READY);
    expect(host.querySelector("#video")).not.toBeNull();
    expect(host.textContent).toContain("Your first check-in");
    expect(host.textContent).toContain("On day 1, your pain was at a 6.");
    expect(host.textContent).toContain("Tap to play");
    expect(host.textContent).toContain("in your own numbers");
    expect(host.textContent).toContain("300"); // their reps on the poster
    expect(host.textContent).not.toMatch(/\$|price|checkout/i);
  });

  it("never plays until the person presses play", async () => {
    const { host } = await mountWith(READY);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    const btn = host.querySelector('button[aria-label^="Play your personal"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    await act(async () => { btn.click(); });
    expect(host.querySelector('button[aria-label^="Play your personal"]')).toBeNull();
  });
});
