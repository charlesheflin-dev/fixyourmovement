import { describe, it, expect } from "vitest";
import { CS_VIDEO_EXPERIMENT, videoThumb } from "./videoThumb";

describe("videoThumb()", () => {
  it("control → Thumbnail A", () => {
    const t = videoThumb("control");
    expect(t.name).toBe("a");
    expect(t.mobile).toContain("f766c280-b33e-4040-7356-1fc5e95e0800");
    expect(t.desktop).toContain("a9f90669-9c63-43b0-e06a-8b761a6c0a00");
  });

  it("b → Thumbnail B", () => {
    const t = videoThumb("b");
    expect(t.name).toBe("b");
    expect(t.mobile).toContain("48dbcfb6-7be6-4a79-d1ef-03f4f7b3f300");
    expect(t.desktop).toContain("0711b556-79db-4781-a6e5-f30efdb44100");
  });

  it.each([null, undefined, "", "c", "B"])("unknown / absent variant %s → Thumbnail A", (v) => {
    expect(videoThumb(v as string | null | undefined)).toBe(videoThumb("control"));
  });

  it("every image is a Cloudflare Images URL (CSP img-src)", () => {
    for (const t of [videoThumb("control"), videoThumb("b")]) {
      for (const url of [t.mobile, t.desktop]) {
        expect(url).toMatch(/^https:\/\/imagedelivery\.net\/ZUbdF1A6bMNaR2l0OC84jw\/[0-9a-f-]{36}\/public$/);
      }
    }
  });

  it("experiment id matches the registry", () => {
    expect(CS_VIDEO_EXPERIMENT).toBe("cs-video-01");
  });
});
