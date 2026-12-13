// supabase/functions/save-foot-check/index.ts
// ============================================================
// Save Foot Check — Edge Function (blog foot check, /lp/foot-check)
// Spec: Matt, SPEC-blog-foot-check.md (2026-12-12). JWT: OFF (visitors are pre-auth).
// Deployed by dashboard paste — a git push does NOT deploy it.
//
// Two actions, both keyed by the client-minted result_id + the fcs_anon cookie value:
//
//   { action: "result", result_id, anon_id, topic, source, answers }
//     Fired once when the score is shown, with or without an email. The score and band
//     are RECOMPUTED here from the answers; nothing client-computed is trusted.
//     Writes one row to foot_check_results (migration 104).
//
//   { action: "email", result_id, anon_id, email }
//     Fired when the visitor submits the email box. Attaches the email to the SAME row,
//     then (a) copies the result into assessment_responses for the app's Onboarding
//     prefill ONLY when there are no N/A answers, (b) adds the subscriber to the
//     foot-check AWeber list with topic + band tags, (c) sends the breakdown email
//     through Resend. Returns { ok, carry_over }.
//
// WHY the N/A rule: the app's prefill scores faam_responses as sum / 84 and treats a
// missing answer as 0 ("Unable to do"), so a partial answer set would give the patient a
// falsely low baseline. A result with any N/A never reaches assessment_responses.
// WHY one row per email there: the prefill reads with .maybeSingle(); two rows for one
// email make it fail silently.
//
// Secrets: RESEND_API_KEY and FCS_WORKER_KEY (both already set for the project).
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const ALLOWED_ORIGINS = [
  "https://fixyourmovement.com",
  "https://preview.fixyourmovement.com",
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("Origin") ?? "";
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

// The app's exact wording and order (Onboarding.tsx FAAM_QUESTIONS, q1..q21).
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
// Stored value (app scale) -> label shown on the page.
const STORED_LABEL: Record<number, string> = { 4: "None", 3: "Slight", 2: "Moderate", 1: "Extreme", 0: "Can't do" };
const KNOWN_TOPICS = new Set(["redflags", "swelling"]);
// Marks assessment_responses rows written by this function (dashboard statsPipeline excludes it).
const BLOG_ARCHETYPE = "blog_foot_check";
// The email action only works on a recent result, and only once per result.
const EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;

type StoredAnswers = Record<string, number | "na">;
type Band = { key: "mild" | "moderate" | "significant"; name: string; faamTag: string; text: string };

function bandOf(score: number): Band {
  if (score >= 80) return { key: "mild", name: "Mild limitation", faamTag: "faam_high", text: "Most daily activities are fine, but your foot is telling you something. This is the best time to build capacity so it doesn't come back worse." };
  if (score >= 50) return { key: "moderate", name: "Moderate limitation", faamTag: "faam_moderate", text: "Your foot is limiting real parts of your day. This is the most common range for people with active plantar fasciitis, and it's exactly the stage the Foot Capacity System was built for." };
  return { key: "significant", name: "Significant limitation", faamTag: "faam_low", text: "Your foot is getting in the way of daily life. Many long-running cases land here. At this level, a slow plan that follows your symptoms matters most." };
}

// Validates the 21 answers. N/A is accepted only on q15..q21 (page 3), as on the page.
function parseAnswers(raw: unknown): StoredAnswers | null {
  if (!raw || typeof raw !== "object") return null;
  const src = raw as Record<string, unknown>;
  const out: StoredAnswers = {};
  for (let i = 1; i <= 21; i++) {
    const v = src[`q${i}`];
    if (v === "na" && i >= 15) out[`q${i}`] = "na";
    else if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 4) out[`q${i}`] = v;
    else return null;
  }
  return out;
}

// FAAM ADL: N/A items leave both the sum and the maximum. Same arithmetic, in the same
// order, as the page (FootCheck.tsx scoreAnswers) so the two can never disagree.
function scoreOf(answers: StoredAnswers): { score: number; naCount: number } {
  let sum = 0, cnt = 0, naCount = 0;
  for (let i = 1; i <= 21; i++) {
    const v = answers[`q${i}`];
    if (v === "na") naCount++;
    else { sum += v; cnt++; }
  }
  return { score: cnt ? Math.round((sum / (cnt * 4)) * 100) : 0, naCount };
}

function sanitizeToken(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, max);
  return /^[A-Za-z0-9/_-]+$/.test(s) ? s : null;
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
  });
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ─── Breakdown email ────────────────────────────────────────────────────────────
// PLACEHOLDER COPY (2026-12-13): the structure is final (score, band, all 21 answers,
// hardest three, where to start); the wording is a stand-in until Matt's approved copy
// arrives. Replace the text in this function only; do not launch on the placeholder.
function buildBreakdownEmailHtml(answers: StoredAnswers, score: number, band: Band): string {
  const rows = QUESTIONS.map((q, i) => {
    const v = answers[`q${i + 1}`];
    const label = v === "na" ? "Doesn't apply" : STORED_LABEL[v];
    return `<tr><td style="padding:8px 0;border-bottom:1px solid #E5E7EB;font-size:14px;color:#0F172A;">${i + 1}. ${esc(q)}</td><td style="padding:8px 0;border-bottom:1px solid #E5E7EB;font-size:14px;color:#334155;text-align:right;white-space:nowrap;">${esc(label)}</td></tr>`;
  }).join("");
  const hardest = [...Array(21).keys()]
    .filter((j) => answers[`q${j + 1}`] !== "na")
    .sort((a, c) => (answers[`q${a + 1}`] as number) - (answers[`q${c + 1}`] as number) || a - c)
    .slice(0, 3)
    .map((j) => `<li style="margin:0 0 6px;">${esc(QUESTIONS[j])} (${esc(STORED_LABEL[answers[`q${j + 1}`] as number])})</li>`)
    .join("");
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:#FAFAF7;">
  <div style="background-color:#2563EB;padding:24px 20px;text-align:center;">
    <p style="margin:0;color:#FFFFFF;font-size:18px;font-weight:700;">Your foot check breakdown</p>
  </div>
  <div style="max-width:520px;margin:0 auto;padding:24px 20px;background:#FFFFFF;">
    <p style="margin:0 0 4px;font-size:14px;color:#64748B;">Your score</p>
    <p style="margin:0;font-size:40px;font-weight:800;color:#0F172A;line-height:1;">${score} <span style="font-size:14px;font-weight:400;color:#64748B;">out of 100</span></p>
    <p style="margin:8px 0 0;font-size:15px;font-weight:700;color:#0F172A;">${esc(band.name)}</p>
    <p style="margin:8px 0 0;font-size:14px;color:#334155;line-height:1.5;">${esc(band.text)}</p>
    <p style="margin:8px 0 0;font-size:12px;color:#64748B;">Foot &amp; Ankle Ability Measure (FAAM), daily activities.</p>

    <p style="margin:24px 0 8px;font-size:16px;font-weight:700;color:#0F172A;">The activities you rated hardest</p>
    <ol style="margin:0;padding-left:20px;font-size:14px;color:#334155;line-height:1.5;">${hardest}</ol>

    <p style="margin:24px 0 8px;font-size:16px;font-weight:700;color:#0F172A;">All 21 answers</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows}</table>

    <p style="margin:24px 0 8px;font-size:16px;font-weight:700;color:#0F172A;">Where to start</p>
    <p style="margin:0;font-size:14px;color:#334155;line-height:1.5;">The Foot Capacity System starts everyone at Phase 1 (Reset) with short daily sessions, and re-checks this same score so you can watch it move.</p>
    <p style="margin:20px 0 0;text-align:center;"><a href="https://fixyourmovement.com/lp/cold-start" style="display:inline-block;background:#2563EB;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:15px;padding:14px 22px;border-radius:12px;">Start My Free Recovery Plan</a></p>

    <p style="margin:24px 0 0;font-size:12px;color:#64748B;line-height:1.5;">Sudden injury, numbness, or pain that wakes you at night? <a href="https://fixyourmovement.com/blog/red-flags-in-plantar-fasciitis-when-to-seek-immediate-professional-care/" style="color:#2563EB;">Get seen in person first</a>. This breakdown is general information, not a diagnosis.</p>
    <p style="margin:16px 0 0;font-size:11px;color:#94A3B8;">You asked for this at fixyourmovement.com. Dr. Jonathan Schutza, PT, DPT &middot; The Foot Capacity System.</p>
  </div>
</body>
</html>`;
}

async function sendBreakdownEmail(toEmail: string, html: string): Promise<boolean> {
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  if (!resendApiKey) {
    console.error("[save-foot-check] RESEND_API_KEY not set; breakdown email not sent");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${resendApiKey}` },
    body: JSON.stringify({
      from: "Dr. Schutza <noreply@fixyourmovement.com>",
      to: toEmail,
      subject: "Your foot check breakdown",
      html,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[save-foot-check] Resend rejected breakdown email:", res.status, body);
    return false;
  }
  return true;
}

// Adds the subscriber to the "Foot Check" AWeber list (awlist6990537, created 2026-12-13,
// confirmed opt-in OFF) with tags + custom fields so the follow-up sequence can print the
// visitor's real numbers. Goes through the Cloudflare Worker's server-only foot_check_add
// branch (AWeber's official API): AWeber answers a server-side post to its public form
// endpoint with a CAPTCHA, so that route is not used. The six custom fields must exist on
// the list under exactly these names. Non-fatal by design: a failure here must not stop
// the breakdown email.
const WORKER_URL = "https://fcs-archetype-worker.charles-heflin.workers.dev";

async function addToAweber(email: string, topic: string | null, score: number, band: Band, answers: StoredAnswers): Promise<void> {
  const workerKey = Deno.env.get("FCS_WORKER_KEY");
  if (!workerKey) {
    console.error("[save-foot-check] FCS_WORKER_KEY not set; AWeber add skipped");
    return;
  }
  const hardest = [...Array(21).keys()]
    .filter((j) => answers[`q${j + 1}`] !== "na")
    .sort((a, c) => (answers[`q${a + 1}`] as number) - (answers[`q${c + 1}`] as number) || a - c)
    .slice(0, 3)
    .map((j) => QUESTIONS[j]);
  try {
    const res = await fetch(WORKER_URL, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "X-FCS-Worker-Key": workerKey },
      body: JSON.stringify({
        foot_check_add: true,
        email,
        tags: ["foot_check", `fc_topic_${topic ?? "none"}`, `fc_band_${band.key}`],
        custom_fields: {
          fc_score: String(score),
          fc_band: band.name,
          fc_topic: topic ?? "none",
          fc_hardest_1: hardest[0] ?? "",
          fc_hardest_2: hardest[1] ?? "",
          fc_hardest_3: hardest[2] ?? "",
        },
      }),
    });
    if (!res.ok) console.error("[save-foot-check] AWeber add rejected (non-fatal):", res.status);
  } catch (err) {
    console.error("[save-foot-check] AWeber add failed (non-fatal):", err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: getCorsHeaders(req) });
  if (req.method !== "POST") return json(req, 405, { error: "Method not allowed" });

  try {
    const body = await req.json();
    const action = body?.action;
    const resultId = typeof body?.result_id === "string" && UUID_RE.test(body.result_id) ? body.result_id.toLowerCase() : null;
    const anonId = sanitizeToken(body?.anon_id, 64);
    if (!resultId || !anonId) return json(req, 400, { error: "Invalid result_id or anon_id" });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // ── action: result ──────────────────────────────────────────────────────────
    if (action === "result") {
      const answers = parseAnswers(body?.answers);
      if (!answers) return json(req, 400, { error: "Invalid answers" });
      const { score, naCount } = scoreOf(answers);
      const band = bandOf(score);
      const rawTopic = sanitizeToken(body?.topic, 40);
      const topic = rawTopic && KNOWN_TOPICS.has(rawTopic) ? rawTopic : null;

      // ignoreDuplicates: a repeat of the same result_id never overwrites the first save.
      const { error } = await supabase.from("foot_check_results").upsert({
        id: resultId,
        anon_id: anonId,
        topic,
        source: sanitizeToken(body?.source, 200),
        score,
        band: band.key,
        answers,
        na_count: naCount,
      }, { onConflict: "id", ignoreDuplicates: true });
      if (error) {
        console.error("[save-foot-check] result insert failed:", error);
        return json(req, 500, { error: "Failed to save" });
      }
      return json(req, 200, { ok: true });
    }

    // ── action: email ───────────────────────────────────────────────────────────
    if (action === "email") {
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!EMAIL_RE.test(email) || email.length > 254) return json(req, 400, { error: "Invalid email" });

      const { data: row, error: readError } = await supabase
        .from("foot_check_results")
        .select("id, topic, score, band, answers, na_count, email, email_sent_at, created_at")
        .eq("id", resultId)
        .eq("anon_id", anonId)
        .maybeSingle();
      if (readError) {
        console.error("[save-foot-check] result read failed:", readError);
        return json(req, 500, { error: "Failed to save" });
      }
      if (!row) return json(req, 404, { error: "Result not found" });
      if (Date.now() - new Date(row.created_at).getTime() > EMAIL_WINDOW_MS) return json(req, 410, { error: "Result expired" });

      const answers = row.answers as StoredAnswers;
      const band = bandOf(row.score);
      const noNa = row.na_count === 0;

      // One breakdown email per result: a second submit is acknowledged, not re-sent.
      if (row.email_sent_at) return json(req, 200, { ok: true, carry_over: noNa && row.email === email });

      const { error: updateError } = await supabase
        .from("foot_check_results")
        .update({ email, email_submitted_at: new Date().toISOString() })
        .eq("id", resultId);
      if (updateError) {
        console.error("[save-foot-check] email attach failed:", updateError);
        return json(req, 500, { error: "Failed to save" });
      }

      // App prefill copy: only a complete answer set, and never a second row per email.
      let carryOver = false;
      if (noNa) {
        const { data: existing, error: existingError } = await supabase
          .from("assessment_responses")
          .select("id, archetype")
          .eq("email", email);
        if (existingError) {
          console.error("[save-foot-check] assessment_responses read failed (non-fatal):", existingError);
        } else {
          const payload = {
            faam_score: row.score,
            faam_band: band.faamTag,
            faam_responses: answers,
            hook_answers: { source: BLOG_ARCHETYPE, topic: row.topic, foot_check_result_id: resultId },
          };
          if (existing.length === 0) {
            const { error } = await supabase.from("assessment_responses").insert({ email, archetype: BLOG_ARCHETYPE, ...payload });
            if (error) console.error("[save-foot-check] assessment_responses insert failed (non-fatal):", error);
            else carryOver = true;
          } else if (existing.length === 1 && existing[0].archetype === BLOG_ARCHETYPE) {
            const { error } = await supabase.from("assessment_responses").update(payload).eq("id", existing[0].id);
            if (error) console.error("[save-foot-check] assessment_responses update failed (non-fatal):", error);
            else carryOver = true;
          }
          // Otherwise an old-assessment row already owns this email: leave it untouched.
        }
      }

      // The follow-up sequence asks people to start their plan, so someone who already has
      // an account is not added to it. (A read failure falls through to the add.)
      const { data: existingProfile } = await supabase.from("profiles").select("id").eq("email", email).limit(1);
      if (existingProfile && existingProfile.length > 0) {
        console.log("[save-foot-check] already a member; AWeber sequence add skipped");
      } else {
        await addToAweber(email, row.topic, row.score, band, answers);
      }

      const sent = await sendBreakdownEmail(email, buildBreakdownEmailHtml(answers, row.score, band));
      if (!sent) return json(req, 502, { error: "Email not sent" });
      await supabase.from("foot_check_results").update({ email_sent_at: new Date().toISOString() }).eq("id", resultId);

      return json(req, 200, { ok: true, carry_over: carryOver });
    }

    return json(req, 400, { error: "Invalid action" });
  } catch (err) {
    console.error("[save-foot-check] Unexpected error:", err);
    return json(req, 500, { error: "Unexpected error" });
  }
});
