import { useState, useEffect, useRef } from "react";
import logo from "@/assets/logo.png";
import MemberStories from "@/components/MemberStories";
import MemberStoriesPreview, { PREVIEW_TESTIMONIAL_IDS } from "@/components/MemberStoriesPreview";
import { installUrlWithTracking } from "@/lib/installTracking";
import { variantFor, withExperimentMeta } from "@/experiments/exp";
import { DL_HERO_EXPERIMENT, downloadHero } from "@/experiments/heroCopy";
import { videoThumb } from "@/experiments/videoThumb";
import AppVideoOverlay, { isDesktopLayout } from "@/components/AppVideoOverlay";
import { PRICING_FAQ_A, PRICING_FAQ_Q, PricingFaqLink, usePricingModal } from "@/components/pricing/PricingFaq";

// ─── Constants ──────────────────────────────────────────────────────────────────
const CREATE_TRIAL_PROFILE_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/create-trial-profile";
const LOG_FUNNEL_EVENT_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/log-funnel-event";
const INSTALL_URL = "https://app.fixyourmovement.com/install";
const VIDEO_ID = "b37100f8162e1ab91cf86c9e284447da";
const VIDEO_THUMBNAIL_ID = "0a87b6a7-6fb2-48dc-9e26-aa5c134c0200";
const VIDEO_POSTER_SRC = `https://imagedelivery.net/ZUbdF1A6bMNaR2l0OC84jw/${VIDEO_THUMBNAIL_ID}/public`;
// Anchor on the second opt-in form card; the Member Stories CTA scrolls here (2026-11-16).
const BOTTOM_FORM_ID = "free-recovery-plan-bottom";

// Same smooth-scroll mechanism as /lp/cold-start's anchor CTAs (instant when reduced motion is set).
function scrollToBottomForm() {
  const el = document.getElementById(BOTTOM_FORM_ID);
  if (!el) return;
  let reduce = false;
  try {
    reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    reduce = false;
  }
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

// Header "Free Recovery Plan" button → first opt-in form (2026-12-09).
const TOP_FORM_ID = "free-recovery-plan"; // same id cold-start uses for its top form

// Scroll only: never focus the email field from code, or its onFocus would log
// email_field_viewed for visitors who never touched it.
function scrollToTopForm() {
  const el = document.getElementById(TOP_FORM_ID);
  if (el) {
    let reduce = false;
    try {
      reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      reduce = false;
    }
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }
  // GA4 diagnostic only, the same event cold-start's header sends. Never blocks.
  try {
    const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
    if (typeof gtag === "function") {
      gtag("event", "lp_anchor_click", { event_category: "navigation", event_label: "header_free_plan" });
    }
  } catch {
    // Non-fatal
  }
}

// ─── Pill ───────────────────────────────────────────────────────────────────────
function Pill({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-center mb-4">
      <div className="inline-flex items-center gap-2 bg-blue-600 text-white text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full">
        {children}
      </div>
    </div>
  );
}

// ─── Info Card ──────────────────────────────────────────────────────────────────
function InfoCard({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="bg-blue-50 rounded-2xl border border-blue-100 px-5 py-5">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
          {icon}
        </div>
        <p className="text-blue-700 text-xs font-bold uppercase tracking-widest">{label}</p>
      </div>
      {children}
    </div>
  );
}

// ─── CheckCircle icon ────────────────────────────────────────────────────────────
function CheckCircle() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5">
      <circle cx="12" cy="12" r="10" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  );
}

// ─── Read cookie helper ──────────────────────────────────────────────────────────
function getCookie(name: string): string | null {
  const match = document.cookie.split("; ").find(row => row.startsWith(name + "="));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

// ─── Origin-article attribution (from blog cookies; edge re-validates) ───────────
function sanitizeArticleSlug(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim().slice(0, 200);
  return /^[A-Za-z0-9/_-]+$/.test(s) ? s : null;
}
function articleFields(): { first_article: string | null; last_article: string | null } {
  return {
    first_article: sanitizeArticleSlug(getCookie("fcs_first_article")),
    last_article:  sanitizeArticleSlug(getCookie("fcs_last_article")),
  };
}
function manychatFields(): { manychat_contact_id?: string } {
  const id = getCookie("fcs_mc_id");
  return id && /^\d{1,20}$/.test(id) ? { manychat_contact_id: id } : {};
}
function sourceFields(): { first_source: string | null; last_source: string | null } {
  return {
    first_source: sanitizeArticleSlug(getCookie("fcs_first_source")),
    last_source:  sanitizeArticleSlug(getCookie("fcs_last_source")),
  };
}
// Per-source visitor attribution (punch-list Part B): this landing's ?source= tag, stored
// as meta.source on landing_reached. Incoming URL tag wins (URLSearchParams.get = first
// occurrence, matching SourceCapture); fallback = the fcs_last_source cookie. Same slug gate
// (<=200, [A-Za-z0-9/_-]); "hsa" is an internal nav marker, never a source. Key is `source`,
// NOT `src` — `src` belongs to the A/B experiment meta (exp.ts / 078 RPC).
function landingSource(): string | null {
  let fromUrl: string | null = null;
  try { fromUrl = sanitizeArticleSlug(new URLSearchParams(window.location.search).get("source")); } catch { /* ignore */ }
  if (fromUrl && fromUrl !== "hsa") return fromUrl;
  const fromCookie = sanitizeArticleSlug(getCookie("fcs_last_source"));
  return fromCookie && fromCookie !== "hsa" ? fromCookie : null;
}
// GA4 client_id contains a dot, so the source/article gate rejects it — dot-tolerant variant.
function sanitizeClientId(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim();
  return /^[A-Za-z0-9._-]{1,64}$/.test(s) ? s : null;
}
// Ad click ids (gclid/fbclid via the source gate) + GA4 client_id, mirroring sourceFields().
function clickIdFields(): {
  gclid_first: string | null; gclid_last: string | null;
  fbclid_first: string | null; fbclid_last: string | null;
  ga_client_id: string | null;
} {
  return {
    gclid_first:  sanitizeArticleSlug(getCookie("fcs_first_gclid")),
    gclid_last:   sanitizeArticleSlug(getCookie("fcs_last_gclid")),
    fbclid_first: sanitizeArticleSlug(getCookie("fcs_first_fbclid")),
    fbclid_last:  sanitizeArticleSlug(getCookie("fcs_last_fbclid")),
    ga_client_id: sanitizeClientId(getCookie("fcs_ga_client_id")),
  };
}
// Meta Pixel cookies (_fbc/_fbp) for CAPI match quality — RAW values (they contain
// '.', so they must NOT pass through the slug sanitizer); keys omitted entirely when
// absent so we never send empty strings. Additive: no await, same POST, never blocks.
function metaMatchKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  const fbc = getCookie("_fbc");
  const fbp = getCookie("_fbp");
  if (fbc) out._fbc = fbc;
  if (fbp) out._fbp = fbp;
  return out;
}

// ─── Funnel-events (Change 3 Tier 1) ─────────────────────────────────────────────
// Fire-and-forget front-funnel event to log-funnel-event, keyed by the fcs_anon cookie
// minted app-wide in App.tsx. keepalive so it survives navigation; never blocks UX; a
// dead endpoint can't harm the funnel. account_created carries the raw email (server
// hashes it — never stored raw). A/B experiment meta (exp/v/src) merges into `meta`
// only while an experiment is running; otherwise the body is unchanged.
function logFunnelEvent(event: string, extra?: Record<string, unknown>) {
  try {
    const anon_id = getCookie("fcs_anon");
    if (!anon_id) return;
    fetch(LOG_FUNNEL_EVENT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(withExperimentMeta({ anon_id, funnel: "download", event }, extra)),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-fatal
  }
}

// ─── Main component ─────────────────────────────────────────────────────────────
// ─── Verified account provisioning (build-spec A1/A2) ────────────────────────────
// Calls create-trial-profile, retries transient failures, and reports whether a REAL
// account now exists. Success = HTTP ok AND action in {created, resent}. A browser fetch
// resolves even on HTTP 500, so res.ok must be checked explicitly — that unchecked case
// was the source of the silent misses. Idempotent server-side, so retrying is safe.
async function createTrialProfileVerified(value: string): Promise<{ ok: boolean; otlToken: string | null }> {
  const body = JSON.stringify({ email: value, anon_id: getCookie("fcs_anon"), ...articleFields(), ...sourceFields(), ...clickIdFields(), ...metaMatchKeys(), ...manychatFields() });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(CREATE_TRIAL_PROFILE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const action = data && typeof data.action === "string" ? data.action : null;
        if (action === "created" || action === "resent") {
          const otlToken = data && typeof data.otl_token === "string" && data.otl_token ? data.otl_token : null;
          return { ok: true, otlToken };
        }
      }
    } catch (err) {
      console.error("[DownloadApp] create-trial-profile attempt failed:", err);
    }
    if (attempt < 2) await new Promise(r => setTimeout(r, 600 * (attempt + 1)));
  }
  return { ok: false, otlToken: null };
}

export default function DownloadApp() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const [emailSent, setEmailSent] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState(false);

  // Provisioning UX (build-spec A1): submitting = the create call is in flight;
  // provisionError = the create did not confirm a real account, so stay on the form and
  // offer a retry instead of advancing to a false "You're In".
  const [submitting, setSubmitting] = useState(false);
  const [provisionError, setProvisionError] = useState(false);

  const [objectionOpen, setObjectionOpen] = useState<number | null>(null);
  const [posterVisible, setPosterVisible] = useState(true);
  // One-time auto-login token from create-trial-profile. Captured reactively from the
  // fire-and-forget mint below; when it lands, installHref restamps with ?fcs_otl= so a
  // just-registered user lands in-session. If the user taps before it arrives (or it
  // fails), the bare link -> normal OTP sign-in. Never blocks the instant screen swap.
  const [otlToken, setOtlToken] = useState<string | null>(null);


  // Tracked install URL: stamps fcs_anon + install_src=session so a wall event on
  // app.fixyourmovement.com joins back to this session's funnel_events row. No-op if
  // the anon cookie is absent.
  const installHref = installUrlWithTracking(INSTALL_URL, { anon: getCookie("fcs_anon"), src: "session", otl: otlToken });

  const landingLogged = useRef(false);
  const emailFocusLogged = useRef(false);

  // A/B hero (spec §3 B2 W6): control unless the edge assigned this page's experiment.
  // dl-hero-01 closed 2026-12-09 (tie, champion kept): variantFor() is null, so everyone gets control.
  const hero = downloadHero(variantFor(DL_HERO_EXPERIMENT));

  // App walkthrough video (Matt's spec 2026-12-08). No thumbnail test on this page: always
  // Thumbnail A (the `control` entry), which becomes cold-start's winner once cs-video-01 is decided.
  const thumb = videoThumb(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const videoPlayLogged = useRef(false);
  // Opens the overlay; logs video_play once per page view.
  const openVideo = (trigger: "thumbnail" | "link" | "poster") => {
    setVideoOpen(true);
    if (videoPlayLogged.current) return;
    videoPlayLogged.current = true;
    logFunnelEvent("video_play", {
      meta: { video: "app-walkthrough", layout: isDesktopLayout() ? "desktop" : "mobile", trigger },
    });
  };

  useEffect(() => {
    if (landingLogged.current) return;
    landingLogged.current = true;
    const source = landingSource();
    logFunnelEvent("landing_reached", source ? { meta: { source } } : undefined);
  }, []);

  // When the install screen replaces the opt-in page, reset scroll to top —
  // React preserves the window scroll offset across the state swap, so without
  // this the user lands mid-page and has to scroll up. (2026-08-25)
  useEffect(() => {
    if (!submitted) return;
    window.scrollTo(0, 0);
  }, [submitted]);

  const handleEmailFocus = () => {
    if (emailFocusLogged.current) return;
    emailFocusLogged.current = true;
    logFunnelEvent("email_field_viewed");
  };

  const handleDownloadSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    const form = e.currentTarget;
    const emailInput = form.querySelector('input[name="email"]') as HTMLInputElement | null;
    const value = emailInput?.value?.trim().toLowerCase();
    if (!value) {
      emailInput?.focus();
      return;
    }

    logFunnelEvent("email_submitted");
    setEmail(value);
    setProvisionError(false);
    setSubmitting(true);
    document.cookie = `fcs_email=${encodeURIComponent(value)}; expires=Fri, 31 Dec 2099 23:59:59 GMT; path=/; SameSite=Lax`;

    // Background add to AWeber (main list, per the form's listname) — full-fidelity
    // replay of the form's own fields; no-cors keepalive; the native redirect is bypassed.
    // Fired before the awaited create so a paid-intent lead is never lost, regardless of
    // provisioning outcome (build-spec A4).
    try {
      const params = new URLSearchParams();
      new FormData(form).forEach((v, k) => params.append(k, String(v)));
      fetch(form.action, {
        method: "POST",
        body: params,
        mode: "no-cors",
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Non-fatal
    }

    // Mint the account — AWAIT and VERIFY (build-spec A1/A2). Advance to the install
    // screen ONLY when the edge function confirms a real account exists; on failure, stay
    // on the form and show a retry instead of a false "You're In".
    const provisioned = await createTrialProfileVerified(value);

    if (provisioned.ok) {
      if (provisioned.otlToken) setOtlToken(provisioned.otlToken);
      logFunnelEvent("account_created", { email: value });
      setSubmitting(false);
      setSubmitted(true);
    } else {
      logFunnelEvent("provision_failed");
      setSubmitting(false);
      setProvisionError(true);
    }
  };

  const handleSendEmail = async () => {
    if (emailSent || emailLoading) return;
    setEmailLoading(true);
    setEmailError(false);
    const cleanEmail = email.trim().replace(/ /g, "+").toLowerCase();
    // Reuse the verified provisioning helper — by this point the account already exists
    // (the submit path only advances on a confirmed account), so this is a link RESEND.
    // Only show "sent" when the edge function actually confirms it (build-spec A3).
    const sent = await createTrialProfileVerified(cleanEmail);
    setEmailLoading(false);
    if (sent.ok) {
      setEmailSent(true);
    } else {
      setEmailError(true);
    }
  };

  const objections = [
    {
      q: "What if I've already tried everything?",
      a: "The system was built for exactly that. Most people who find it have already tried PT, orthotics, stretching, and injections. The difference isn't the exercises. It's having a structured process that builds capacity week over week instead of managing symptoms one at a time.",
    },
    {
      q: "What if I have a flare-up?",
      a: "Flare-ups are expected. The app doesn't punish them — it adjusts. There's a built-in Calm Mode that reduces load temporarily without losing your progress. You keep moving forward even on hard days.",
    },
    {
      q: "How is 15 minutes a day going to do anything?",
      a: "Consistency with the right protocol beats occasional long sessions every time. Your daily check-in tells the app where you are, which determines what you do next. That feedback loop is what makes the difference — not the length of the session.",
    },
    // 2026-11-19 (Charles): pricing FAQ; its link opens the lazy pricing modal (PricingFaq.tsx).
    { q: PRICING_FAQ_Q, a: PRICING_FAQ_A, pricing: true },
  ];
  const pricing = usePricingModal("lp_download");

  // ── STEP 1: OPT-IN PAGE ─────────────────────────────────────────────────────
  if (!submitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col" style={{ fontFamily: "Inter, sans-serif" }}>

        {/* Header — matches /lp/cold-start (2026-12-09) */}
        <header className="w-full bg-white border-b border-slate-200 py-2 md:py-3 px-4 md:px-5">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src={logo} alt="The Foot Capacity System" className="h-8 md:h-9 w-auto" />
              <p className="font-bold text-slate-900 text-sm sm:text-base leading-tight">Foot Capacity System</p>
            </div>
            <button
              type="button"
              onClick={scrollToTopForm}
              className="bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-bold px-3.5 py-2 min-h-[40px] rounded-full shrink-0 whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              Free Recovery Plan
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-3xl mx-auto px-6 py-10">

          {/* Headline — white card, with the app walkthrough video (2026-12-09) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-5 py-6 md:px-8 md:py-8 mb-4">
            <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 leading-tight mb-4 text-center md:text-left">
              {hero.headline}
            </h1>

            {/* Phone: thumbnail beside the copy. Desktop: the paragraph alone, as before. */}
            <div className="flex items-center gap-3.5 md:block">
              <button
                type="button"
                onClick={() => openVideo("thumbnail")}
                aria-label="Play the 75-second app walkthrough"
                className="md:hidden relative shrink-0 w-[110px] h-[196px] max-[360px]:w-[104px] max-[360px]:h-[185px] rounded-[14px] overflow-hidden bg-slate-900 shadow-[0_6px_16px_rgba(15,23,42,.25)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500"
              >
                <img src={thumb.mobile} alt="" width={110} height={196} className="absolute inset-0 w-full h-full object-cover" />
                <span aria-hidden="true" className="absolute left-1/2 top-[58%] -translate-x-1/2 -translate-y-1/2 w-[42px] h-[42px] rounded-full bg-white/95 shadow flex items-center justify-center">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#2563EB"><path d="M8 5v14l11-7z" /></svg>
                </span>
                <span aria-hidden="true" className="absolute right-1.5 bottom-1.5 bg-black/70 text-white text-[11px] font-semibold px-1.5 py-0.5 rounded">1:15</span>
              </button>

              <div className="min-w-0">
                <p className="text-slate-600 text-[16px] leading-[1.5] md:text-lg md:leading-relaxed">
                  {hero.subhead}
                </p>
                <button
                  type="button"
                  onClick={() => openVideo("link")}
                  className="md:hidden mt-2 text-[14px] font-bold text-blue-600 py-1 text-left"
                >
                  ▶ See the app in 75 sec
                </button>
              </div>
            </div>

            {/* Desktop: large thumbnail under the copy. It never plays in the card; a click opens the overlay. */}
            <button
              type="button"
              onClick={() => openVideo("poster")}
              aria-label="Play the 75-second app walkthrough"
              className="hidden md:block relative w-full mt-6 aspect-video rounded-2xl overflow-hidden shadow-lg bg-slate-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500"
            >
              <img src={thumb.desktop} alt="" width={1280} height={720} className="absolute inset-0 w-full h-full object-cover" />
              <span aria-hidden="true" className="absolute right-4 bottom-4 w-14 h-14 rounded-full bg-white/95 shadow-lg flex items-center justify-center">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#2563EB"><path d="M8 5v14l11-7z" /></svg>
              </span>
              <span aria-hidden="true" className="absolute left-4 bottom-4 bg-black/70 text-white text-xs font-semibold px-2 py-1 rounded">1:15</span>
            </button>
          </div>

          {/* App showcase card — phones + features + 3-step */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4">

            {/* From Guesswork → To Clarity */}
            <div className="flex items-center justify-center gap-3 mb-5">
              <span className="text-blue-600 text-sm font-semibold">From Guesswork</span>
              <svg width="80" height="12" viewBox="0 0 80 12" fill="none">
                <path d="M0 6 H72 M66 1 L78 6 L66 11" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="text-blue-600 text-sm font-semibold">To Clarity</span>
            </div>

            {/* Phone image + features side by side on desktop, stacked on mobile */}
            <div className="flex flex-col md:flex-row md:items-start gap-8 mb-8">
              {/* Phone image */}
              <div className="md:w-1/2">
                <img
                  src="/images/3-phones.png"
                  alt="The Foot Capacity System app"
                  className="w-full"
                />
              </div>

              {/* Features list */}
              <div className="md:w-1/2 flex flex-col justify-center">
                <div className="space-y-3">
                  {[
                    "No referrals",
                    "No specialists",
                    "No copays",
                    "No insurance approval",
                    "No waiting rooms",
                    "No travel or gas",
                    "No rearranging your life",
                    "No childcare logistics",
                  ].map((item, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <CheckCircle />
                      <span className="text-slate-700 text-sm font-medium">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 3-step process */}
            <div className="border-t border-slate-100 pt-6">
              <div className="grid grid-cols-3 gap-4 text-center">
                {[
                  { num: "1", label: "Assess", body: "Answer a few quick questions to build your recovery plan." },
                  { num: "2", label: "Follow Your Plan", body: "Get daily guidance based on how your foot feels." },
                  { num: "3", label: "Track Progress", body: "See what's working and keep moving forward." },
                ].map((step, i) => (
                  <div key={i}>
                    <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold text-lg flex items-center justify-center mx-auto mb-2">
                      {step.num}
                    </div>
                    <p className="text-blue-600 font-bold text-sm mb-1">{step.label}</p>
                    <p className="text-slate-500 text-xs leading-snug">{step.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Form card — the header "Free Recovery Plan" button scrolls here */}
          <div id={TOP_FORM_ID} className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4 scroll-mt-6">
            <h2 className="text-3xl font-extrabold text-slate-900 text-center mb-2">
              Get Your Free Recovery Plan
            </h2>
            <p className="text-blue-600 font-semibold text-base text-center mb-2">
              Your first step is simple.
            </p>
            <p className="text-slate-500 text-sm text-center mb-6 leading-relaxed">
              Enter your name and email, and you'll go straight into the app<br />
              — no download, nothing to install — to answer a few quick<br />
              questions and get your recovery plan from Dr. Jonathan.
            </p>

            <form
              method="post"
              acceptCharset="UTF-8"
              action="https://www.aweber.com/scripts/addlead.pl"
              onSubmit={handleDownloadSubmit}
              className="space-y-3 max-w-md mx-auto"
            >
              <input type="hidden" name="meta_web_form_id" value="356574860" />
              <input type="hidden" name="meta_split_id" value="" />
              <input type="hidden" name="listname" value="awlist6958674" />
              <input type="hidden" name="redirect" value="https://fixyourmovement.com/email-confirmation" />
              <input type="hidden" name="meta_redirect_onlist" value="https://www.aweber.com/thankyou-coi.htm?m=text" />
              <input type="hidden" name="meta_adtracking" value="FCS_Direct_App_Download_no_Assessment" />
              <input type="hidden" name="meta_message" value="1" />
              <input type="hidden" name="meta_required" value="name,email" />
              <input type="hidden" name="meta_tooltip" value="" />

              <div className="relative">
                <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
                </svg>
                <input
                  type="text"
                  name="name"
                  placeholder="First name"
                  className="w-full pl-10 pr-4 py-4 rounded-xl border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div className="relative">
                <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" />
                </svg>
                <input
                  type="email"
                  name="email"
                  placeholder="Email address"
                  onFocus={handleEmailFocus}
                  className="w-full pl-10 pr-4 py-4 rounded-xl border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {provisionError && (
                <p className="text-red-600 text-sm text-center font-medium">
                  Something went wrong creating your account. Please try again.
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-base py-4 rounded-xl transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? "Creating your account…" : "Get My Free Recovery Plan →"}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs mt-2">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                No credit card. No spam. Your email stays private.
              </div>
              <p className="text-slate-500 text-xs text-center mt-1">Free for your first 7 check-ins, then choose a plan.</p>
            </form>
          </div>

          {/* You're Not Doing This Alone card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4">
            <div className="flex items-start gap-5">
              <div className="shrink-0 mt-1">
                <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <div>
                <p className="text-blue-600 font-bold text-base mb-1">You're Not Doing This Alone</p>
                <p className="text-slate-900 font-bold text-base leading-snug mb-3">
                  Your daily plan lives inside the app,<br />but the support doesn't stop there.
                </p>
                <p className="text-slate-600 text-sm leading-relaxed mb-4">
                  Dr. Jonathan regularly reviews member progress, provides guidance through the in-app messaging system, and helps people navigate the setbacks, questions, and flare-ups that often derail recovery.
                </p>
                <div className="flex items-start gap-2 bg-blue-50 rounded-xl px-4 py-3 border border-blue-100">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  <div>
                    <p className="text-blue-600 text-sm font-bold">This is not just an app.</p>
                    <p className="text-slate-600 text-sm">It's a recovery system backed by a real physical therapist.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-step process card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4">
            <p className="text-slate-900 font-bold text-base text-center mb-6">
              Open the app, follow today's plan, and start moving forward.
            </p>
            <div className="grid grid-cols-4 gap-4 text-center">
              {[
                {
                  icon: (
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="5" y="2" width="14" height="20" rx="2" ry="2" /><line x1="12" y1="18" x2="12.01" y2="18" />
                    </svg>
                  ),
                  label: "Open the app",
                  body: "Your plan is ready when you are.",
                },
                {
                  icon: (
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                    </svg>
                  ),
                  label: "Check in daily",
                  body: "Track your foot's response at each check-in.",
                },
                {
                  icon: (
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" /><polygon points="10 8 16 12 10 16 10 8" />
                    </svg>
                  ),
                  label: "Follow today's plan",
                  body: "Watch short videos and do your session.",
                },
                {
                  icon: (
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
                    </svg>
                  ),
                  label: "Track your progress",
                  body: "See what's working and keep moving.",
                },
              ].map((step, i) => (
                <div key={i} className="flex flex-col items-center">
                  <div className="mb-2">{step.icon}</div>
                  <p className="text-slate-900 font-bold text-xs mb-1">{step.label}</p>
                  <p className="text-slate-500 text-xs leading-snug">{step.body}</p>
                </div>
              ))}
            </div>
          </div>

          {/* ── Relocated proof stack (moved up from the post-opt-in screen) ── */}

          {/* Testimonials */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4">
            <p className="text-blue-600 text-[13px] font-semibold uppercase tracking-widest mb-4 text-center">What Members Are Saying</p>
            <div className="space-y-3">
              {[
                "Walking no longer felt impossible.",
                "The structure finally made recovery make sense.",
                "I stopped panicking during flare-ups.",
              ].map((quote, i) => (
                <div key={i} className="border-l-4 border-blue-600 pl-4 py-1">
                  <p className="text-slate-700 text-base font-medium leading-snug">"{quote}"</p>
                </div>
              ))}
            </div>
          </div>

          {/* Dr. Jonathan video */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4">
            <Pill>
              <span className="w-4 h-4 rounded-full bg-white text-blue-600 text-[10px] font-black flex items-center justify-center">▶</span>
              A Message From Dr. Jonathan
            </Pill>

            <h2 className="text-2xl font-extrabold text-slate-900 text-center leading-tight mb-3">
              Why So Many People Stay Stuck
            </h2>
            <p className="text-slate-500 text-sm text-center leading-snug mb-5 max-w-xs mx-auto">
              Most people aren't missing effort. They're missing direction.
            </p>

            <div className="rounded-2xl overflow-hidden shadow-lg mb-5" style={{ position: "relative", paddingTop: "56.25%" }}>
              <iframe
                src={`https://customer-hene8ngxxo3eajlj.cloudflarestream.com/${VIDEO_ID}/iframe${!posterVisible ? "?autoplay=true" : ""}`}
                style={{ border: "none", position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
                allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
              {posterVisible && (
                <div
                  onClick={() => setPosterVisible(false)}
                  style={{
                    position: "absolute", top: 0, left: 0, width: "100%", height: "100%",
                    backgroundImage: `url(${VIDEO_POSTER_SRC})`,
                    backgroundSize: "cover", backgroundPosition: "center",
                    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                >
                  <div style={{
                    width: 64, height: 64, borderRadius: "50%",
                    backgroundColor: "rgba(255,255,255,0.9)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    boxShadow: "0 4px 24px rgba(0,0,0,0.3)",
                  }}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="#2563EB">
                      <polygon points="5,3 19,12 5,21" />
                    </svg>
                  </div>
                </div>
              )}
            </div>

            <InfoCard
              label="The Idea Behind The System"
              icon={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="2" x2="12" y2="6" /><line x1="12" y1="18" x2="12" y2="22" />
                  <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" /><line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
                  <line x1="2" y1="12" x2="6" y2="12" /><line x1="18" y1="12" x2="22" y2="12" />
                  <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" /><line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
                </svg>
              }
            >
              <p className="text-slate-700 text-sm leading-relaxed mb-2">Most people are given advice.</p>
              <p className="text-slate-700 text-sm leading-relaxed mb-2">Very few are given direction.</p>
              <p className="text-blue-600 text-sm font-semibold">That's what this system was built to provide.</p>
            </InfoCard>
          </div>

          {/* Member Stories preview (2026-11-16) — named stories; replaces the aliased carousel */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4">
            <p className="text-blue-600 text-[13px] font-semibold uppercase tracking-widest mb-2 text-center">Real Member Stories</p>
            <p className="text-slate-500 text-sm text-center mb-5">In their own words, shared with permission.</p>
            <MemberStoriesPreview moreTargetId="member-stories" />
          </div>

          {/* FAQ / objections */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4">
            <h2 className="text-xl font-extrabold text-slate-900 text-center leading-tight mb-5">
              Common Questions
            </h2>
            <div className="space-y-3">
              {objections.map((obj, i) => (
                <div key={i} className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setObjectionOpen(objectionOpen === i ? null : i)}
                    className="w-full text-left px-5 py-4 flex items-center justify-between gap-3"
                  >
                    <span className="text-slate-900 font-semibold text-sm leading-snug">{obj.q}</span>
                    <svg
                      width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94A3B8"
                      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                      style={{ transform: objectionOpen === i ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s", flexShrink: 0 }}
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  {objectionOpen === i && (
                    <div className="px-5 pb-4">
                      <p className="text-slate-600 text-sm leading-relaxed">
                        {obj.a}
                        {"pricing" in obj && obj.pricing && (
                          <>
                            {" "}
                            <PricingFaqLink onClick={pricing.show} />
                          </>
                        )}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Second opt-in form */}
          <div id={BOTTOM_FORM_ID} className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-8 mb-4 scroll-mt-6">
            <h2 className="text-3xl font-extrabold text-slate-900 text-center mb-2">
              Ready to Start? Get Your Free Recovery Plan
            </h2>
            <p className="text-slate-500 text-sm text-center mb-6 leading-relaxed">
              Enter your name and email — you'll go straight into the app,<br />
              no download required, to build your recovery plan.
            </p>

            <form
              method="post"
              acceptCharset="UTF-8"
              action="https://www.aweber.com/scripts/addlead.pl"
              onSubmit={handleDownloadSubmit}
              className="space-y-3 max-w-md mx-auto"
            >
              <input type="hidden" name="meta_web_form_id" value="356574860" />
              <input type="hidden" name="meta_split_id" value="" />
              <input type="hidden" name="listname" value="awlist6958674" />
              <input type="hidden" name="redirect" value="https://fixyourmovement.com/email-confirmation" />
              <input type="hidden" name="meta_redirect_onlist" value="https://www.aweber.com/thankyou-coi.htm?m=text" />
              <input type="hidden" name="meta_adtracking" value="FCS_Direct_App_Download_no_Assessment" />
              <input type="hidden" name="meta_message" value="1" />
              <input type="hidden" name="meta_required" value="name,email" />
              <input type="hidden" name="meta_tooltip" value="" />

              <div className="relative">
                <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
                </svg>
                <input
                  type="text"
                  name="name"
                  placeholder="First name"
                  className="w-full pl-10 pr-4 py-4 rounded-xl border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div className="relative">
                <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" />
                </svg>
                <input
                  type="email"
                  name="email"
                  placeholder="Email address"
                  onFocus={handleEmailFocus}
                  className="w-full pl-10 pr-4 py-4 rounded-xl border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {provisionError && (
                <p className="text-red-600 text-sm text-center font-medium">
                  Something went wrong creating your account. Please try again.
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-base py-4 rounded-xl transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? "Creating your account…" : "Get My Free Recovery Plan →"}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs mt-2">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                No credit card. No spam. Your email stays private.
              </div>
            </form>
          </div>

          {/* Trust badge */}
          <div className="flex items-center justify-center gap-2 py-4">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <p className="text-slate-400 text-xs">Trusted by thousands. Built by a physical therapist. Backed by science.</p>
          </div>

        </main>

        {/* Member Stories (2026-11-16) — pre-signup view only; CTA scrolls to the second opt-in form */}
        <MemberStories excludeIds={PREVIEW_TESTIMONIAL_IDS} cta={{ label: "Get My Free Recovery Plan →", onClick: scrollToBottomForm }} />

        {/* Footer */}
        <div className="border-t border-slate-200 bg-white py-6 px-6 text-center">
          <p className="text-slate-400 text-xs">
            &copy; {new Date().getFullYear()} The Foot Capacity System &middot;{" "}
            <a href="/privacy-policy" className="hover:underline">Privacy Policy</a>
            {" "}&middot;{" "}
            <a href="/terms-of-service" className="hover:underline">Terms</a>
          </p>
        </div>
        {pricing.modal}
        <AppVideoOverlay open={videoOpen} onClose={() => setVideoOpen(false)} thumb={thumb} />
      </div>
    );
  }

  // ── STEP 2: YOU'RE IN — GO STRAIGHT TO THE APP ───────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col" style={{ fontFamily: "Inter, sans-serif" }}>
      <main className="flex-1 w-full max-w-lg mx-auto px-6 py-12 flex flex-col justify-center">

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-8 py-10 text-center">

          {/* Confirmation pill */}
          <div className="flex justify-center mb-5">
            <div className="inline-flex items-center gap-2 bg-green-50 text-green-700 text-xs font-bold uppercase tracking-widest px-4 py-2 rounded-full border border-green-100">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              You're In — Account Created
            </div>
          </div>

          <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 leading-tight mb-4">
            You're in.<br />Now let's build your plan.
          </h1>

          <p className="text-slate-600 text-base leading-relaxed mb-5 max-w-md mx-auto">
            Next you'll open the app and answer a few quick questions — how your foot feels, what you've already tried, where the pain sits. That's how Dr. Jonathan's system maps a recovery plan around <span className="font-semibold text-slate-900">your</span> foot, instead of handing you another generic list of exercises.
          </p>

          <div className="bg-blue-50 rounded-xl border border-blue-100 px-5 py-4 mb-7 max-w-md mx-auto">
            <p className="text-slate-700 text-sm leading-relaxed">
              It runs right in your browser, on <span className="font-semibold text-slate-900">any phone or any computer</span>. Nothing to download. No app store. No setup.
            </p>
          </div>

          <a
            href={installHref}
            className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg text-center py-4 rounded-xl transition-colors mb-3"
          >
            Open the App &amp; Start &#8594;
          </a>
          <p className="text-slate-500 text-sm leading-relaxed mb-6 max-w-xs mx-auto">
            Takes about 3 minutes. No password to set up. No credit card.
          </p>

          <div className="flex items-center justify-center gap-2">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <p className="text-slate-400 text-xs">Free recovery plan · Built by Dr. Jonathan Schutza, PT, DPT</p>
          </div>
        </div>

        {/* Different-device fallback — demoted from a co-equal CTA to a quiet link */}
        <div className="text-center mt-6">
          {emailSent ? (
            <div className="flex items-center justify-center gap-2">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <p className="text-green-700 text-sm font-semibold">Sign-in link sent — check your inbox.</p>
            </div>
          ) : (
            <>
              {emailError && (
                <p className="text-red-600 text-sm mb-2">Couldn't send the link — please try again.</p>
              )}
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={emailLoading || !email}
                className="text-slate-500 text-sm underline hover:text-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline"
              >
                {emailLoading ? "Sending…" : "On a different device? Email my sign-in link instead."}
              </button>
            </>
          )}
        </div>

      </main>

      {/* Footer */}
      <div className="border-t border-slate-200 bg-white py-6 px-6 text-center">
        <p className="text-slate-400 text-xs">
          &copy; {new Date().getFullYear()} The Foot Capacity System &middot;{" "}
          <a href="/privacy-policy" className="hover:underline">Privacy Policy</a>
          {" "}&middot;{" "}
          <a href="/terms-of-service" className="hover:underline">Terms</a>
        </p>
      </div>
    </div>
  );
}