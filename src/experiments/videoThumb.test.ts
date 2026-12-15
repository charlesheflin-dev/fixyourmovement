import { describe, it, expect } from "vitest";
import { CS_VIDEO_EXPERIMENT, videoThumb } from "./videoThumb";

describe("videoThumb()", () => {
  it("control → Thumbnail A", () => {
    const t = videoThumb("control");
    expect(t.name).toBe("a");
    expect(t.mobile).toContain("f766c280-b33e-4040-7356-1fc5e95e0800");
    expect(t.desktop).toContain("a9f90669-9c63-43b0-e06a-8b761a6c0a00");
  });

  it("b → Thumbnail C (Dr. J face)", () => {
    const t = videoThumb("b");
    expect(t.name).toBe("c");
    expect(t.mobile).toContain("c9f12986-57c6-4abe-3866-ebf9d968f700");
    expect(t.desktop).toContain("1856c1f0-0bf1-420a-2e36-4ae621044200");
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
    expect(CS_VIDEO_EXPERIMENT).toBe("cs-video-02");
  });
});
