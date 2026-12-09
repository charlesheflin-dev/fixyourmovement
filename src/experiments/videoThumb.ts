// ─── App walkthrough video: thumbnail per A/B variant ────────────────────────────
// Spec: SPEC-cold-start-app-video.md §5c (Matt 2026-12-08, built 2026-12-09).
// cs-video-01 runs on /lp/cold-start only: control = Thumbnail A (Daily Exercises, "More than
// another exercise video"), b = Thumbnail B (Onboarding, "Your plan, built around you").
// /lp/download runs no thumbnail test and calls videoThumb(null), so it always shows `control`.
// When cs-video-01 has a winner, make the winner the `control` entry here and both pages follow.
// Images are Cloudflare Images uploads (imagedelivery.net is already in CSP img-src).

// Must equal the registry id in functions/_data/experiments.js and lp_experiments.id.
export const CS_VIDEO_EXPERIMENT = "cs-video-01";

export type VideoThumb = { mobile: string; desktop: string; name: "a" | "b" };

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
  // Thumbnail B — Onboarding
  b: {
    mobile: IMG("48dbcfb6-7be6-4a79-d1ef-03f4f7b3f300"),
    desktop: IMG("0711b556-79db-4781-a6e5-f30efdb44100"),
    name: "b",
  },
};

// Unknown / absent variant → Thumbnail A.
export function videoThumb(variant: string | null | undefined): VideoThumb {
  return variant === "b" ? THUMBS.b : THUMBS.control;
}
