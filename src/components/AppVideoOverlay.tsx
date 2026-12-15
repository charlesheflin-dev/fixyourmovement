import { useEffect, useRef, useState } from "react";

// ─── App walkthrough video: full-screen overlay ──────────────────────────────────
// Spec: SPEC-cold-start-app-video.md §3/§4 (Matt 2026-12-08, built 2026-12-09). Shared by
// /lp/cold-start and /lp/download.
// - Picks the video when it opens: vertical below `md` (768px), horizontal from `md` up.
// - The Stream iframe exists only while open, so nothing loads before a tap and the audio
//   stops on close. No `muted`: the visitor tapped to watch.
// - Closes on ✕, Esc and Back. Opening pushes one history entry, so Android Back and the
//   Instagram/Facebook in-app back button close the video instead of leaving the page.
//   A backdrop tap does NOT close it (accidental closes are too easy).
// - z-[60]: above cold-start's sticky phone bar (z-40) and Ask the Coach (z-50).
// - No `poster` on the player (Charles 2026-12-09): with one, the thumbnail the visitor just tapped
//   flashed up again for a second inside the overlay before playback. Without it the video starts
//   straight away. If a browser blocks autoplay with sound, the player shows its own play button
//   over the video's first frame (a plain dark-blue screen) and one more tap plays it.
const STREAM = "https://customer-hene8ngxxo3eajlj.cloudflarestream.com";
const VIDEO_MOBILE_ID = "be4ac8dcfd205d38900c7a6929404230"; // vertical, 1080×1920, 74.7 s
const VIDEO_DESKTOP_ID = "278004c4248b8aba7263763c1632d326"; // horizontal, 1920×1080, 74.7 s

export function isDesktopLayout(): boolean {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(min-width: 768px)").matches;
  } catch {
    return false;
  }
}

// Play button drawn over every walkthrough thumbnail: a white circle with a blue triangle and a
// faster DOUBLE flash ring (white, then an offset blue ring — Charles 2026-12-15) so it reads as a
// video and pulls taps. The flash is hidden for reduced-motion visitors; the static button stays.
// `className` positions and sizes it; `icon` is the triangle size.
export function VideoPlayBadge({ className, icon }: { className: string; icon: number }) {
  return (
    <span aria-hidden="true" className={className}>
      <span className="absolute inset-0 rounded-full bg-white animate-ping [animation-duration:1.1s] motion-reduce:hidden" />
      <span className="absolute inset-0 rounded-full bg-blue-500/60 animate-ping [animation-duration:1.1s] [animation-delay:0.55s] motion-reduce:hidden" />
      <span className="relative w-full h-full rounded-full bg-white shadow-lg ring-2 ring-blue-500/40 flex items-center justify-center">
        <svg width={icon} height={icon} viewBox="0 0 24 24" fill="#2563EB"><path d="M8 5v14l11-7z" /></svg>
      </span>
    </span>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
};

export default function AppVideoOverlay({ open, onClose }: Props) {
  const [desktop, setDesktop] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const pushedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // ✕ and Esc: step back over the entry this overlay pushed; popstate then closes it.
  const requestClose = () => {
    if (pushedRef.current) {
      window.history.back();
    } else {
      onCloseRef.current();
    }
  };

  useEffect(() => {
    if (!open) return;
    setDesktop(isDesktopLayout());
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (!pushedRef.current) {
      try {
        window.history.pushState({ fcsVideo: 1 }, "");
        pushedRef.current = true;
      } catch {
        pushedRef.current = false;
      }
    }

    const onPopState = () => {
      pushedRef.current = false;
      onCloseRef.current();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("popstate", onPopState);
    document.addEventListener("keydown", onKeyDown);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    return () => {
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      // Return focus to the thumbnail / link that opened it, without scrolling the page.
      try {
        openerRef.current?.focus({ preventScroll: true });
      } catch {
        // Non-fatal
      }
    };
  }, [open]);

  if (!open) return null;

  const streamId = desktop ? VIDEO_DESKTOP_ID : VIDEO_MOBILE_ID;
  const boxStyle: React.CSSProperties = desktop
    ? { width: "min(92vw, 960px, calc((100dvh - 120px) * 16 / 9))", aspectRatio: "16 / 9" }
    : { width: "min(calc(100vw - 24px), calc((100dvh - 88px) * 9 / 16))", aspectRatio: "9 / 16" };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App walkthrough video"
      className="fixed inset-0 z-[60] bg-slate-950/95 flex items-center justify-center"
    >
      <button
        ref={closeRef}
        type="button"
        onClick={requestClose}
        aria-label="Close video"
        className="absolute top-2 right-2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      <div className="relative rounded-xl overflow-hidden bg-black shadow-2xl" style={boxStyle}>
        <iframe
          src={`${STREAM}/${streamId}/iframe?autoplay=true`}
          title="See the Foot Capacity System app in 75 seconds"
          className="absolute inset-0 w-full h-full border-0"
          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
    </div>
  );
}
