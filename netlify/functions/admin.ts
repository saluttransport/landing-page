import type { Config, Context } from "@netlify/functions";

// Salut Admin (/admin/, the owner's billing app, 21 Dec 2026) uses the same Apps Script project as Salut Driver, through
// this function, so the URL and the shared secret never reach the phone. Only log-in, the PIN change and the adm_ actions pass; the Apps
// Script lets them in only for the phones in BILL_ADMIN_PHONES. No caching anywhere: billing data stays off the CDN.
const ACTIONS = new Set(["login", "pin", "adm_summary", "adm_family", "adm_feed", "adm_messages", "adm_note", "adm_seen", "adm_students", "adm_edit", "adm_push", "adm_status", "adm_boot", "adm_bill_start", "adm_bill_status", "adm_bill_run", "adm_pelarasan", "adm_link_reset", "adm_photos", "adm_photo_review", "adm_photo", "adm_photo_del"]);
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
  // A bill rebuild (Billplz + WhatsApp) can take longer; the app asks adm_bill_status if this still runs out.
  const timeout = setTimeout(() => controller.abort(), action === "adm_bill_run" ? 25_000 : 15_000);
  try {
    const upstream = await fetch(appsScriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ type: "staff_api", sharedSecret, action, data, token }),
      redirect: "follow",
      signal: controller.signal,
    });
    const result = await upstream.json().catch(() => null) as { ok?: unknown; error?: string; push?: unknown } | null;
    if (!result || typeof result.ok !== "boolean") return json({ ok: false, error: "UPSTREAM" }, 502);
    delete result.push;
    return json(result, result.ok ? 200 : result.error === "AUTH" ? 401 : 400);
  } catch {
    return json({ ok: false, error: "UPSTREAM" }, 502);
  } finally {
    clearTimeout(timeout);
  }
};

export const config: Config = {
  path: "/api/admin",
  method: ["POST"],
  // One person; the app refreshes once a minute. Wrong PINs are also locked per phone in Apps Script.
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
