import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ExternalLink, CheckCircle } from "lucide-react";
import { installUrlWithTracking } from "@/lib/installTracking";

const APP_URL = "https://app.fixyourmovement.com/";
const INSTALL_URL = "https://app.fixyourmovement.com/install";

// Direct-buy (SPEC-pay-upfront-direct-buy.md): /get-started stashes a one-time auto-login token
// (fcs_otl) before the Whop round-trip. If it is present and fresh when the buyer lands here,
// carry it onto the app button so they land already signed in (consumed at /install by the app's
// Landing.tsx). Absent -> the page is unchanged (bare app URL, for the logged-in trial-finisher
// who already has a session). Single-use: cleared on read; ~1h TTL.
const PENDING_OTL_KEY = "fcs_pending_otl";
const OTL_MAX_AGE_MS = 60 * 60 * 1000;

function getCookie(name: string): string | null {
    const match = document.cookie.split("; ").find((row) => row.startsWith(name + "="));
    return match ? decodeURIComponent(match.split("=")[1]) : null;
}

function readFreshOtl(): string | null {
    try {
        const raw = localStorage.getItem(PENDING_OTL_KEY);
        if (!raw) return null;
        localStorage.removeItem(PENDING_OTL_KEY); // single-use: clear on read
        const parsed = JSON.parse(raw) as { token?: unknown; ts?: unknown };
        if (typeof parsed?.token !== "string" || !parsed.token || typeof parsed.ts !== "number") return null;
        const age = Date.now() - parsed.ts;
        if (age < 0 || age >= OTL_MAX_AGE_MS) return null;
        return parsed.token;
    } catch {
        return null;
    }
}

const ThankYou = () => {
    // Default = the bare app URL (unchanged behavior). A fresh stashed otl upgrades it to the
    // /install auto-login handoff for a direct-buyer, after mount only.
    const [appHref, setAppHref] = useState<string>(APP_URL);

    useEffect(() => {
        const token = readFreshOtl();
        if (!token) return;
        setAppHref(installUrlWithTracking(INSTALL_URL, { anon: getCookie("fcs_anon"), src: "session", otl: token }));
    }, []);

    return (
        <div className="min-h-screen bg-background">
            <header className="fixed top-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-md border-b border-border">
                <div className="container mx-auto px-6 py-4 flex items-center justify-center max-w-6xl">
                    <span className="font-display font-semibold text-lg text-primary">
                        The Foot Capacity System
                    </span>
                </div>
            </header>

            <main className="pt-28 pb-12 md:pt-36 md:pb-16">
                <div className="container mx-auto px-6 max-w-4xl">
                    <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                        className="text-center mb-10"
                    >
                        <h1 className="font-display text-3xl md:text-5xl font-bold text-primary mb-4">
                            Thank You
                        </h1>
                        <p className="text-xl md:text-2xl text-muted-foreground font-body">
                            Please watch your welcome message from Dr. Jonathan
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.6, delay: 0.2 }}
                        className="video-container aspect-video max-w-3xl mx-auto mb-10"
                    >
                        <iframe
                            src="https://customer-hene8ngxxo3eajlj.cloudflarestream.com/fc14393e8758f53eb9a7bb92fd21f071/iframe?poster=https%3A%2F%2Fimagedelivery.net%2FZUbdF1A6bMNaR2l0OC84jw%2F0a87b6a7-6fb2-48dc-9e26-aa5c134c0200%2Fpublic"
                            className="w-full h-full rounded-xl"
                            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
                            allowFullScreen
                        ></iframe>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.4 }}
                        className="text-center px-4"
                    >
                        <p className="text-muted-foreground text-lg mb-4 font-body">
                            Ready to access your app and get started?
                        </p>
                        <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-xl px-4 py-4 mb-6 text-left">
                            <CheckCircle size={20} className="text-green-500 shrink-0 mt-0.5" />
                            <p className="text-green-800 text-base font-body leading-relaxed">
                            You're all set — just open the app and pick up right where you left off.
                            </p>
                        </div>
                        <a
                            href={appHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block"
                        >
                            <Button size="lg" className="cta-button text-base w-full box-border">
                                Get Started in the App
                                <ExternalLink className="ml-2 w-4 h-4 flex-shrink-0" />
                            </Button>
                        </a>
                    </motion.div>
                </div>
            </main>
        </div>
    );
};

export default ThankYou;
