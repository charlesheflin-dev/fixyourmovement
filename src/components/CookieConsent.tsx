import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";

// Cookie notice. Informational only — it gates nothing (cookies/Pixel/source cookies load
// regardless; see App.tsx SourceCapture "gates nothing"). SPEC-cookie-notice-and-messaging-faq
// (Matt, 2026-12-23): on phones it was sliding up 30s after load over the cold-start sign-up
// button. Phones (<768px) now get a SLIM one-row notice that appears only after 30s AND after
// the visitor has scrolled past the first screen, lifted 88px + safe-area so it clears the
// sticky sign-up buttons (cold-start z-40, homepage z-50) and the Ask-the-Coach bubble
// (z-50). Desktop (768px+) is unchanged: same text, timing and layout as before.
const CONSENT_KEY = "fixyourmovement_cookie_consent";

const CookieConsent = () => {
  const [accepted, setAccepted] = useState(false);
  const [timerDone, setTimerDone] = useState(false);
  const [isPhone, setIsPhone] = useState(false);
  const [pastFirstScreen, setPastFirstScreen] = useState(false);

  // Already consented? Never show again. Otherwise arm the 30s timer. Read storage only in an
  // effect — some routes are prerendered (no window/localStorage at build time).
  useEffect(() => {
    if (localStorage.getItem(CONSENT_KEY)) {
      setAccepted(true);
      return;
    }
    const timer = setTimeout(() => setTimerDone(true), 30000);
    return () => clearTimeout(timer);
  }, []);

  // Track phone vs desktop (listen for changes — a rotate/resize can cross the breakpoint).
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsPhone(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // Has the visitor scrolled past the first screen? Passive listener; live so scrolling back up
  // re-hides the phone notice until "Got it" is tapped.
  useEffect(() => {
    const onScroll = () => setPastFirstScreen(window.scrollY >= window.innerHeight);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Phone: 30s passed AND scrolled past the first screen. Desktop: 30s passed, as today.
  const show = !accepted && timerDone && (!isPhone || pastFirstScreen);

  const handleAccept = () => {
    localStorage.setItem(CONSENT_KEY, "true");
    setAccepted(true);
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: 150, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 150, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="fixed left-0 right-0 z-[100] flex justify-center pointer-events-none px-3 bottom-[calc(88px+env(safe-area-inset-bottom))] md:bottom-0 md:px-6 md:pt-6 md:pb-8"
        >
          {/* Phone (<768px): slim one-row notice, target height <= 64px, 44px+ tap target */}
          <div className="flex md:hidden items-center justify-between gap-3 w-full max-w-lg bg-background/95 backdrop-blur-md border border-border shadow-2xl rounded-xl px-4 py-1.5 pointer-events-auto">
            <p className="text-[13px] leading-snug text-muted-foreground font-body min-w-0">
              We use cookies to run and improve this site.{" "}
              <Link to="/privacy-policy" className="text-blue hover:text-blue-dark transition-colors whitespace-nowrap">
                Privacy Policy
              </Link>
            </p>
            <button
              type="button"
              onClick={handleAccept}
              className="shrink-0 min-h-[44px] px-4 rounded-lg bg-primary text-primary-foreground hover:bg-slate-800 font-display text-sm transition-colors"
            >
              Got it
            </button>
          </div>

          {/* Desktop (768px+): unchanged from the original notice */}
          <div className="hidden md:flex bg-background/95 backdrop-blur-md border border-border shadow-2xl rounded-2xl p-5 md:p-6 w-full max-w-4xl flex-col sm:flex-row items-center justify-between gap-4 pointer-events-auto">
            <div className="text-sm md:text-base text-muted-foreground font-body text-center sm:text-left flex-1">
              We use cookies to enhance your browsing experience, serve personalized content, and analyze our traffic. By clicking "Got it," you consent to our use of cookies. Read our{" "}
              <Link to="/privacy-policy" className="text-blue hover:text-blue-dark transition-colors">
                Privacy Policy
              </Link>{" "}
              to learn more.
            </div>
            <div className="flex-shrink-0 w-full sm:w-auto">
              <Button
                onClick={handleAccept}
                className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-slate-800 font-display rounded-xl py-6 px-10 text-lg transition-transform hover:scale-105 active:scale-95"
              >
                Got it
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CookieConsent;
