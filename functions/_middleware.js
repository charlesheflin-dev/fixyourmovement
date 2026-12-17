import { EXPERIMENTS_BY_PATH, EXPERIMENT_PREFIXES } from "./_data/experiments.js"
import { findRunningExperiment } from "./_lib/expCore.js"
import { handleExperiment } from "./_lib/experiments.js"
import { hardNotFound } from "./_lib/notFound.js"

export async function onRequest(context) {

const request = context.request
const url = new URL(request.url)
const ua = request.headers.get("user-agent") || ""

/*
REMOVE TRAILING SLASH

*/

// Skip trailing slash removal for bonus subdirectory pages
// (Cloudflare Pages requires trailing slash to serve directory index.html)
const isSubdirPage = url.pathname.startsWith("/bonuses/")

if (!isSubdirPage && url.pathname.length > 1 && url.pathname.endsWith("/")) {
  url.pathname = url.pathname.slice(0, -1)
  return Response.redirect(url.toString(), 301)
}

/*
SHORT-LINK RESOLVER  (/r/<code>  ->  302 to the stored target URL)

Codes are minted by the app (short_links table, migration 105) so a Day-8 DM can carry
fixyourmovement.com/r/<code> instead of a raw /results/<uuid> URL. Strictly /r/<code>, so it can
never shadow a real route; an unknown code falls through to the normal flow (404). The lookup goes
through the PUBLIC resolve-link edge function, so no Supabase key lives on the website.
*/

const shortMatch = url.pathname.match(/^\/r\/([0-9a-z]{3,16})$/i)
if (shortMatch) {
  try {
    const resp = await fetch(
      `https://zsdmnapwxlimktqrnmii.supabase.co/functions/v1/resolve-link?code=${encodeURIComponent(shortMatch[1].toLowerCase())}`
    )
    if (resp.ok) {
      const data = await resp.json()
      if (data && typeof data.url === "string" && data.url) {
        return Response.redirect(data.url, 302)
      }
    }
  } catch (_) {
    // Any lookup failure -> fall through to the normal flow (which will 404 an unknown /r/ path).
  }
}

/*
LOG AI CRAWLERS

*/

const aiBots = [
"GPTBot",
"ChatGPT-User",
"ClaudeBot",
"anthropic-ai",
"PerplexityBot",
"Google-Extended"
]

for (const bot of aiBots) {
if (ua.includes(bot)) {
console.log("AI crawler detected:", bot, url.hostname, url.pathname)
}
}

/*
LANDING-PAGE A/B EXPERIMENTS (spec SPEC-lp-ab-testing.md §3 B2 W3)
Only an exact registry path (or /start/* prefix) whose entry is status "running" is
handed to the assignment helper; everything else falls through exactly as before.
*/

const experiment = findRunningExperiment(url.pathname, EXPERIMENTS_BY_PATH, EXPERIMENT_PREFIXES)
if (experiment) {
return handleExperiment(context, experiment)
}

/*
REAL 404 FOR UNKNOWN PATHS (SPEC-ai-discoverability-fixes item 8)
The SPA fallback answers every path with 200 + index.html. Paths the app does not serve now get
status 404 (same shell body; React renders NotFound). Known paths: functions/_data/spaRoutes.js.
*/

return hardNotFound(request, url, await context.next())

}
