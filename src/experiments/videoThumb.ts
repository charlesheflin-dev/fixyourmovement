// ─── App walkthrough video: thumbnail per A/B variant ────────────────────────────
// Spec: SPEC-cold-start-thumbnail-C-dj-face.md (Matt 2026-12-15); first test SPEC-cold-start-app-video.md §5c.
// cs-video-02 runs on /lp/cold-start only: control = Thumbnail A (Daily Exercises, "More than
// another exercise video" — the cs-video-01 winner), b = Thumbnail C (Dr. Jonathan's face, "Tour the app").
// cs-video-01 closed 2026-12-15: A won; B/Onboarding failed the signup guardrail (33.0% vs 42.0%, z≈2.7).
// /lp/download runs no thumbnail test and calls videoThumb(null), so it always shows `control` (A).
// When cs-video-02 has a winner, make the winner the `control` entry here and both pages follow.
// Images are Cloudflare Images uploads (imagedelivery.net is already in CSP img-src).

// Must equal the registry id in functions/_data/experiments.js and lp_experiments.id.
export const CS_VIDEO_EXPERIMENT = "cs-video-02";

export type VideoThumb = { mobile: string; desktop: string; name: "a" | "b" | "c" };

const IMG = (id: string) => `https://imagedelivery.net/ZUbdF1A6bMNaR2l0OC84jw/${id}/public`;

// Mapped by what each image SHOWS (checked 2026-12-09), not by its upload label: the uploads
// labelled "a" are the Onboarding images and the ones labelled "b" are Daily Exercises.
const THUMBS: { control: VideoThumb; b: VideoThumb } = {
  // Thumbnail A — Daily Exercises
  control: {
    mobile: IMG("f766c280-b33e-4040-7356-1fc5e95e0800"),
    desktop: IMG("a9f90669-9c63-43b0-e06a-8b761a6c0a00"),
    name: "a",
  },
  // Thumbnail C — Dr. Jonathan's face, "Tour the app" (replaced Onboarding/B for cs-video-02)
  b: {
    mobile: IMG("c9f12986-57c6-4abe-3866-ebf9d968f700"),
    desktop: IMG("1856c1f0-0bf1-420a-2e36-4ae621044200"),
    name: "c",
  },
};

// Unknown / absent variant → Thumbnail A.
export function videoThumb(variant: string | null | undefined): VideoThumb {
  return variant === "b" ? THUMBS.b : THUMBS.control;
}
