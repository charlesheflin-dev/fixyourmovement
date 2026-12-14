import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import "./foot-check.css";

// /lp/foot-check — blog readers take the 21 FAAM daily-activity items first, see their score
// with no email gate, are offered an optional emailed breakdown, then the trial.
// Spec: Matt, SPEC-blog-foot-check.md (2026-12-12). The look is locked to his mockup; all
// styling lives in foot-check.css with values copied from it. Do not restyle here.

const SAVE_FOOT_CHECK_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/save-foot-check";
const LOG_FUNNEL_EVENT_URL = "https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/log-funnel-event";
const RED_FLAGS_ARTICLE_URL =
  "https://fixyourmovement.com/blog/red-flags-in-plantar-fasciitis-when-to-seek-immediate-professional-care/";
const HEADSHOT = "/images/foot-check/dr-jonathan-schutza.jpg";
const FCS_LOGO = "/images/foot-check/fcs-logo.png";

// ─── Topic table (spec 2.2). Adding a topic = adding a row here. ──────────────────
type Topic = { line: string; echo: string; red?: boolean };
const FALLBACK_TOPIC: Topic = {
  line: "Heel or foot pain slowing you down? Start here.",
  echo: "Here’s where your foot stands right now.",
};
const TOPICS: Record<string, Topic> = {
  redflags: {
    line: "Worried your heel pain might be serious? Start here.",
    echo: "You came here worried your heel pain might be serious. Here’s what your answers show.",
    red: true,
  },
  swelling: {
    line: "Wondering if that swelling is part of plantar fasciitis?",
    echo: "You came here wondering about swelling. Here’s what your foot told us.",
  },
  // Topics 3-6: Matt's SPEC-blog-foot-check-promos 2026-12-13, section 6. All blue.
  walking: {
    line: "Not sure whether to keep walking? Start here.",
    echo: "You came here unsure whether to keep walking. Here’s where your foot stands.",
  },
  basics: {
    line: "Trying to make sense of your heel pain? Start here.",
    echo: "You came here figuring out your heel. Here’s where your foot stands.",
  },
  fixes: {
    line: "Before you try another fix, check your foot.",
    echo: "You came here looking at fixes. Here’s where your foot actually stands.",
  },
  heelpain: {
    line: "Whatever’s behind your heel pain, start here.",
    echo: "Whatever it turns out to be, here’s how your foot is working right now.",
  },
};

// ─── The 21 FAAM ADL items: the app's exact wording and order (Onboarding.tsx FAAM_QUESTIONS). ──
const QUESTIONS = [
  "Standing for more than 2 minutes",
  "Standing on hard surfaces",
  "Walking on uneven ground",
  "Walking down stairs",
  "Going up stairs",
  "Walking on level ground",
  "Stepping up and down curbs",
  "Squatting",
  "Coming up on your toes",
  "Walking initially (first few steps)",
  "Walking 5 or less minutes",
  "Walking approximately 10 minutes",
  "Walking 15 minutes or greater",
  "Home responsibilities",
  "Activities of daily living",
  "Personal care",
  "Light to moderate work (standing, walking)",
  "Heavy work (pushing, pulling, climbing, carrying)",
  "Recreational activities",
  "Rolling over in bed",
  "Performing usual leisure or recreational activities",
];
// Difficulty index 0..4 as shown (None..Can't do). The app stores 4 - index (None = 4, Can't do = 0).
const LABELS = ["None", "Slight", "Moderate", "Extreme", "Can’t do"];
const COLORS = ["#15803d", "#65a30d", "#d97706", "#ea580c", "#dc2626"];
type Answer = 0 | 1 | 2 | 3 | 4 | "na";
type Answers = Record<number, Answer>;

type Band = { key: "mild" | "moderate" | "significant"; name: string; color: string; text: string };
function bandOf(score: number): Band {
  if (score >= 80)
    return {
      key: "mild",
      name: "Mild limitation",
      color: "#16a34a",
      text: "Most daily activities are fine, but your foot is telling you something. This is the best time to build capacity so it doesn’t come back worse.",
    };
  if (score >= 50)
    return {
      key: "moderate",
      name: "Moderate limitation",
      color: "#d97706",
      text: "Your foot is limiting real parts of your day. This is the most common range for people with active plantar fasciitis, and it’s exactly the stage the Foot Capacity System was built for.",
    };
  return {
    key: "significant",
    name: "Significant limitation",
    color: "#dc2626",
    text: "Your foot is getting in the way of daily life. Many long-running cases land here. At this level, a slow plan that follows your symptoms matters most.",
  };
}

// FAAM ADL score: N/A items leave both the sum and the maximum (official FAAM handling).
// Same arithmetic, in the same order, as the approved mockup and the save-foot-check function.
export function scoreAnswers(answers: Answers): { score: number; naCount: number } {
  let sum = 0;
  let cnt = 0;
  let naCount = 0;
  for (let j = 0; j < 21; j++) {
    const v = answers[j];
    if (v === "na") naCount++;
    else if (v !== undefined) {
      sum += 4 - v;
      cnt++;
    }
  }
  return { score: cnt ? Math.round((sum / (cnt * 4)) * 100) : 0, naCount };
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((row) => row.startsWith(name + "="));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}
function sanitizeSlug(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim().slice(0, 200);
  return /^[A-Za-z0-9/_-]+$/.test(s) ? s : null;
}

const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const ExternalIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

function Legend() {
  return (
    <div className="legend">
      <div className="k">Your difficulty level:</div>
      <div className="r">
        <div className="ends">
          <span>None</span>
          <span>Can’t do</span>
        </div>
        <div className="grad" />
      </div>
    </div>
  );
}

function InPersonNote({ style }: { style?: CSSProperties }) {
  return (
    <div className="inperson" style={style}>
      <span>
        Sudden injury, numbness, or pain that wakes you at night? <a href={RED_FLAGS_ARTICLE_URL}>Get seen in person first</a>.
      </span>
      <ExternalIcon />
    </div>
  );
}

const Footer = () => (
  <div className="foot">
    © Fix Your Movement · <a href="/privacy-policy">Privacy</a>
  </div>
);

export default function FootCheck() {
  // Topic + source are read once on load and held for the whole flow (spec 2.1).
  const [{ topicKey, source }] = useState(() => {
    if (typeof window === "undefined") return { topicKey: "", source: null as string | null };
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get("topic") ?? "").trim().toLowerCase();
    return {
      topicKey: Object.prototype.hasOwnProperty.call(TOPICS, raw) ? raw : "",
      source: sanitizeSlug(params.get("source")),
    };
  });
  const topic = TOPICS[topicKey] ?? FALLBACK_TOPIC;

  const [page, setPage] = useState<1 | 2 | 3 | 4>(1);
  const [answers, setAnswers] = useState<Answers>({});
  const [scoring, setScoring] = useState(false);
  const [shownScore, setShownScore] = useState(0);
  const [arcOffset, setArcOffset] = useState(314.16);
  const [email, setEmail] = useState("");
  const [emailState, setEmailState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [carryOver, setCarryOver] = useState(false);
  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const [resultId] = useState(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : ""
  );
  const savedRef = useRef(false);
  const landingLogged = useRef(false);

  const answeredCount = Object.keys(answers).length;
  const { score, naCount } = useMemo(() => scoreAnswers(answers), [answers]);
  const band = bandOf(score);

  function logEvent(event: string, extra?: Record<string, unknown>) {
    try {
      const anon_id = getCookie("fcs_anon");
      if (!anon_id) return;
      fetch(LOG_FUNNEL_EVENT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ anon_id, funnel: "foot_check", event, meta: { topic: topicKey || "none", ...extra } }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Non-fatal: tracking must never block the quiz.
    }
  }

  useEffect(() => {
    if (landingLogged.current) return;
    landingLogged.current = true;
    document.title = "Free Foot Check | The Foot Capacity System";
    logEvent("landing_reached", source ? { source } : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function goTo(p: 1 | 2 | 3 | 4) {
    setPage(p);
    window.scrollTo(0, 0);
    if (p === 2) logEvent("page2_reached");
    if (p === 3) logEvent("page3_reached");
  }

  function pick(n: number, v: Answer) {
    const next = { ...answers, [n]: v };
    setAnswers(next);
    const offset = Math.floor(n / 7) * 7;
    let nxt: number | undefined;
    for (let j = offset; j < offset + 7; j++) {
      if (next[j] === undefined) {
        nxt = j;
        break;
      }
    }
    if (nxt !== undefined) {
      const target = nxt;
      window.setTimeout(() => {
        const el = cardRefs.current[target];
        if (!el) return;
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 230, behavior: "smooth" });
      }, 180);
    }
  }

  function pageReady(p: number) {
    for (let j = (p - 1) * 7; j < p * 7; j++) if (answers[j] === undefined) return false;
    return true;
  }

  function seeScore() {
    if (!pageReady(3)) return;
    setScoring(true);
    window.setTimeout(() => {
      setScoring(false);
      goTo(4);
    }, 1100);
  }

  // Results: animate the dial + count-up, log, and save the result once (email or not).
  useEffect(() => {
    if (page !== 4) return;
    setArcOffset(314.16);
    setShownScore(0);
    const raf = requestAnimationFrame(() => setArcOffset(314.16 * (1 - score / 100)));
    let k = 0;
    const timer = window.setInterval(() => {
      k += Math.max(1, Math.ceil(score / 25));
      if (k >= score) {
        k = score;
        window.clearInterval(timer);
      }
      setShownScore(k);
    }, 30);

    if (!savedRef.current) {
      savedRef.current = true;
      logEvent("score_shown", { score, band: band.key, na_count: naCount });
      try {
        const stored: Record<string, number | "na"> = {};
        for (let j = 0; j < 21; j++) {
          const v = answers[j];
          stored[`q${j + 1}`] = v === "na" ? "na" : 4 - (v as number);
        }
        fetch(SAVE_FOOT_CHECK_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({
            action: "result",
            result_id: resultId,
            anon_id: getCookie("fcs_anon"),
            topic: topicKey || null,
            source: source ?? sanitizeSlug(getCookie("fcs_last_source")),
            answers: stored,
          }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Non-fatal: the score still shows.
      }
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  async function submitEmail(e: FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || emailState === "sending") return;
    setEmailState("sending");
    logEvent("email_submitted");
    try {
      const res = await fetch(SAVE_FOOT_CHECK_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "email", result_id: resultId, anon_id: getCookie("fcs_anon"), email: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) throw new Error("save failed");
      setCarryOver(data.carry_over === true);
      setEmailState("sent");
    } catch {
      setEmailState("error");
    }
  }

  // Top 3 hardest-rated items: N/A excluded; hardest first; ties go to the earlier question.
  const hardest = useMemo(
    () =>
      [...Array(21).keys()]
        .filter((j) => answers[j] !== "na" && answers[j] !== undefined)
        .sort((a, c) => (answers[c] as number) - (answers[a] as number) || a - c)
        .slice(0, 3),
    [answers]
  );

  function renderQuestions(pageNo: 1 | 2 | 3) {
    const offset = (pageNo - 1) * 7;
    let current: number | undefined;
    for (let j = offset; j < offset + 7; j++) {
      if (answers[j] === undefined) {
        current = j;
        break;
      }
    }
    return QUESTIONS.slice(offset, offset + 7).map((text, i) => {
      const n = offset + i;
      const v = answers[n];
      const cls = v !== undefined ? "q" : n === current ? "q cur" : "q dim";
      return (
        <div
          key={n}
          className={cls}
          ref={(el) => {
            cardRefs.current[n] = el;
          }}
        >
          <p>
            <small>Question {n + 1} of 21</small>
            {text}
          </p>
          <div className="ans">
            {LABELS.map((label, idx) => (
              <button
                key={label}
                type="button"
                style={{ "--c": COLORS[idx] } as CSSProperties}
                className={v === undefined ? undefined : v === idx ? "sel" : "off"}
                aria-pressed={v === idx}
                onClick={() => pick(n, idx as Answer)}
              >
                {label}
              </button>
            ))}
          </div>
          {pageNo === 3 && (
            <button
              type="button"
              className={v === undefined ? "na" : v === "na" ? "na sel" : "na off"}
              aria-pressed={v === "na"}
              onClick={() => pick(n, "na")}
            >
              Doesn’t apply to me
            </button>
          )}
        </div>
      );
    });
  }

  const progress = (pageNo: number) => (
    <div className="prog">
      <div className="bar">
        <i style={{ width: `${(answeredCount / 21) * 100}%` }} />
      </div>
      <span className="progTxt">
        Page {pageNo} of 3 · {answeredCount} of 21
      </span>
    </div>
  );

  return (
    <div className="fc">
      {scoring && (
        <div className="scoring" role="status">
          <div className="spin" />
          Scoring your answers…
        </div>
      )}
      <div className="col">
        <div className="hdr">
          Fix Your <i>&nbsp;Movement</i>
        </div>

        {page === 1 && (
          <div className="pad">
            <div className={topic.red ? "topic red" : "topic"}>{topic.line}</div>
            <h1 className="h2">See where your foot really stands.</h1>
            <p className="lede">
              21 quick taps. The same foot check physical therapists use. Your score shows instantly. No email needed.
            </p>
            {topic.red && (
              <div className="redflag">
                Sudden injury, a pop, numbness, or pain that wakes you at night?{" "}
                <a href={RED_FLAGS_ARTICLE_URL}>Get seen in person first →</a>
              </div>
            )}
            <div className="trust">
              <img className="hs" src={HEADSHOT} alt="Dr. Jonathan Schutza, PT, DPT" width={32} height={32} />
              <div className="div" />
              <div className="tx">
                <div className="n">Created by Dr. Jonathan Schutza, PT, DPT</div>
                <div className="s">Brought to you by the Foot Capacity System</div>
              </div>
              <div className="div" />
              <img className="fcs" src={FCS_LOGO} alt="Foot Capacity System" width={112} height={100} />
            </div>
            <Legend />
            {progress(1)}
            {renderQuestions(1)}
            <button type="button" className={pageReady(1) ? "next ready" : "next"} disabled={!pageReady(1)} onClick={() => goTo(2)}>
              Next: 7 more questions <Arrow />
            </button>
            <p className="small">Page 1 of 3 · Free · No card · Nothing to download</p>
            {!topic.red && <InPersonNote />}
            <div className="bio">
              <div className="top">
                <img src={HEADSHOT} alt="" width={62} height={62} loading="lazy" />
                <div className="vd" />
                <div>
                  <h4>Dr. Jonathan Schutza, PT, DPT</h4>
                  <p>
                    A licensed physical therapist specializing in biomechanics-driven rehabilitation for chronic foot pain. His
                    approach rebuilds what your foot can handle through structured movement and progressive loading.
                  </p>
                </div>
              </div>
              <div className="by">
                <img src={FCS_LOGO} alt="" width={112} height={100} loading="lazy" />
                <div className="vd" />
                <span>This check is brought to you by the Foot Capacity System, his at-home recovery program.</span>
              </div>
            </div>
            <Footer />
          </div>
        )}

        {page === 2 && (
          <div className="pad">
            <div className="p2head">
              <span className="k">Page 2 of 3</span>
              <button type="button" onClick={() => goTo(1)}>
                ← Back
              </button>
            </div>
            <div className="cheer">Nice. 7 down, 14 to go.</div>
            <Legend />
            {progress(2)}
            {renderQuestions(2)}
            <button type="button" className={pageReady(2) ? "next ready" : "next"} disabled={!pageReady(2)} onClick={() => goTo(3)}>
              Next: last 7 questions <Arrow />
            </button>
            <p className="small">Page 2 of 3 · Your score shows right after page 3</p>
            <Footer />
          </div>
        )}

        {page === 3 && (
          <div className="pad">
            <div className="p2head">
              <span className="k">Page 3 of 3</span>
              <button type="button" onClick={() => goTo(2)}>
                ← Back
              </button>
            </div>
            <div className="cheer">Last 7. Then your score.</div>
            <Legend />
            {progress(3)}
            {renderQuestions(3)}
            <button type="button" className={pageReady(3) ? "next ready" : "next"} disabled={!pageReady(3)} onClick={seeScore}>
              See my score <Arrow />
            </button>
            <p className="small">Free · No email needed to see your score</p>
            <Footer />
          </div>
        )}

        {page === 4 && (
          <div className="pad">
            <div className="rk">Your results</div>
            <div className={topic.red ? "echo red" : "echo"}>{topic.echo}</div>
            <div className="scorecard">
              <div className="dial">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r="50" fill="none" stroke="#eef2f7" strokeWidth="12" />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke={band.color}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray="314.16"
                    strokeDashoffset={arcOffset}
                    style={{ transition: "stroke-dashoffset 1s ease" }}
                  />
                </svg>
                <div className="num">
                  <b>{shownScore}</b>
                  <span>out of 100</span>
                </div>
              </div>
              <div className="bandpill" style={{ background: band.color }}>
                {band.name}
              </div>
              <div className="sclabel">Foot &amp; Ankle Ability Measure (FAAM) · daily activities</div>
              <p className="meaning">{band.text}</p>
            </div>

            <div className="sec">What’s holding your score down</div>
            <div className="hard">
              {hardest.map((j) => (
                <div key={j}>
                  {QUESTIONS[j]}
                  <span style={{ background: COLORS[answers[j] as number] }}>{LABELS[answers[j] as number]}</span>
                </div>
              ))}
            </div>
            <div className="hardnote">The activities you rated hardest.</div>

            <div className="emailbox">
              <h3>Want the deep intel?</h3>
              <p>Throw in your email and we’ll send your full breakdown. Free, and it’s yours to keep.</p>
              <ul>
                <li>All 21 answers and what each one says about your foot</li>
                <li>Where your score sits and what usually moves it</li>
                <li>Where to start, based on your hardest activities</li>
              </ul>
              {emailState === "sent" ? (
                <div className="done">Sent. Check your inbox in a minute.</div>
              ) : (
                <form onSubmit={submitEmail} noValidate>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="Your email"
                    aria-label="Your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <button type="submit" disabled={emailState === "sending"}>
                    Email my full breakdown
                  </button>
                  {emailState === "error" && <div className="err">That didn’t send. Please check the address and try again.</div>}
                  <div className="safe">We’re not going to spam you. Your email is safe. Unsubscribe anytime.</div>
                </form>
              )}
            </div>

            <div className="trial">
              <div className="k">Ready to move that number?</div>
              <h3>Your score is your starting line.</h3>
              <div className="who">
                <img className="hs" src={HEADSHOT} alt="" width={36} height={36} />
                <img className="l" src={FCS_LOGO} alt="" width={112} height={100} />
                <span>
                  The Foot Capacity System
                  <br />
                  by Dr. Jonathan Schutza, PT, DPT
                </span>
              </div>
              <ul>
                <li>
                  <i>1</i>
                  <span>Everyone starts at Phase 1 (Reset), whatever your score. Short daily sessions, no guesswork.</span>
                </li>
                <li>
                  <i>2</i>
                  <span>The app re-checks this same score, so you can watch it climb.</span>
                </li>
                {/* Spec 5.3: shown only when carry-over will really work (email given + no N/A answers). */}
                {carryOver && (
                  <li>
                    <i>3</i>
                    <span>Your answers carry over. No starting from scratch.</span>
                  </li>
                )}
              </ul>
              <a className="cta" href="/lp/cold-start" onClick={() => logEvent("trial_cta_clicked")}>
                Start My Free Recovery Plan <Arrow />
              </a>
              <div className="sm">At-home program on your phone</div>
            </div>

            <InPersonNote style={{ marginTop: 14 }} />
            <Footer />
          </div>
        )}
      </div>
    </div>
  );
}
