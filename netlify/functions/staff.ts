import type { Config, Context } from "@netlify/functions";
import { sendPush, type PushSub } from "../lib/webpush";

// Salut Staff (app pemandu, /staff/) talks to its own Apps Script project through this function, so the Apps Script
// URL and the shared secret never reach the phone. The Apps Script side checks the driver's log-in token itself.
const ACTIONS = new Set(["login", "today", "mark", "order", "note", "finish", "overview", "students", "pin", "pushsub", "photos"]);
const MAX_BODY = 8_192;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export default async (req: Request, _context: Context) => {
  // Same-origin only: the app is served from the same site (salut.my, or a deploy preview while testing).
  const origin = req.headers.get("origin") || "";
  if (origin && origin !== new URL(req.url).origin) return json({ ok: false, error: "ORIGIN_REJECTED" }, 403);

  const appsScriptUrl = Netlify.env.get("SALUT_STAFF_APPS_SCRIPT_URL");
  const sharedSecret = Netlify.env.get("SALUT_STAFF_SHARED_SECRET");
  if (!appsScriptUrl || !sharedSecret || sharedSecret.length < 24) return json({ ok: false, error: "NOT_CONFIGURED" }, 503);

  let input: { action?: unknown; data?: unknown; token?: unknown };
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ ok: false, error: "TOO_LARGE" }, 413);
    input = JSON.parse(text);
  } catch {
    return json({ ok: false, error: "BAD_REQUEST" }, 400);
  }
  const action = typeof input.action === "string" ? input.action : "";
  const data = input.data && typeof input.data === "object" && !Array.isArray(input.data) ? input.data : {};
  const token = typeof input.token === "string" ? input.token.slice(0, 1000) : "";
  if (!ACTIONS.has(action)) return json({ ok: false, error: "BAD_REQUEST" }, 400);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const upstream = await fetch(appsScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ type: "staff_api", sharedSecret, action, data, token }),
      redirect: "follow",
      signal: controller.signal,
    });
    const result = await upstream.json().catch(() => null) as { ok?: unknown; push?: { title: string; body: string; tag: string; subs: PushSub[] } } | null;
    if (!result || typeof result.ok !== "boolean") return json({ ok: false, error: "UPSTREAM" }, 502);
    // Admin notifications (owner 13 Dec 2026): Apps Script says who to notify; the push is sent from here and the list
    // never reaches the phone. Dead subscriptions are reported back so they are removed.
    const push = result.push; delete result.push;
    const vapidKey = Netlify.env.get("SALUT_VAPID_PRIVATE_KEY");
    if (push && vapidKey && Array.isArray(push.subs) && push.subs.length) {
      try {
        const gone = await sendPush(push.subs, { title: push.title, body: push.body, tag: push.tag, url: "/driver/" }, vapidKey);
        if (gone.length) await fetch(appsScriptUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ type: "staff_api", sharedSecret, action: "pushgone", data: { endpoints: gone }, token: "" }), redirect: "follow",
          signal: AbortSignal.timeout(5000) }).catch(() => null);
      } catch { /* a failed notification never fails the driver's tap */ }
    }
    return json(result, result.ok ? 200 : (result as { error?: string }).error === "AUTH" ? 401 : 400);
  } catch {
    return json({ ok: false, error: "UPSTREAM" }, 502);
  } finally {
    clearTimeout(timeout);
  }
};

export const config: Config = {
  path: "/api/staff",
  method: ["POST"],
  // Four drivers tapping through a trip stay far below this. Wrong PINs are also locked per phone in Apps Script.
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
