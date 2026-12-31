import type { Config } from "@netlify/functions";

// Parent page salut.my/anak (owner 31 Dec 2026): a family opens its own private link and sees only its own children,
// their vans, the driver and the admin. This function passes the link code to the Staff API, which checks its signature;
// the Apps Script URL and shared secret never reach the phone. Read-only. Nothing is logged.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
});

export default async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (origin && origin !== new URL(req.url).origin) return json({ ok: false, error: "ORIGIN_REJECTED" }, 403);
  const appsScriptUrl = Netlify.env.get("SALUT_STAFF_APPS_SCRIPT_URL"), sharedSecret = Netlify.env.get("SALUT_STAFF_SHARED_SECRET");
  if (!appsScriptUrl || !sharedSecret) return json({ ok: false, error: "NOT_CONFIGURED" }, 503);
  let k = "", extra: Record<string, unknown> = {};
  try {
    const text = await req.text();
    // A child photo (owner 31 Dec 2026) is a small JPEG of at most 45,000 characters; anything bigger is refused here.
    if (text.length > 48_000) return json({ ok: false, error: "TOO_LARGE" }, 413);
    const body = JSON.parse(text) as { k?: unknown; op?: unknown; id?: unknown; img?: unknown; consent?: unknown };
    k = typeof body.k === "string" ? body.k.trim() : "";
    if (body.op === "photo_up" || body.op === "photo_del") {
      extra = { op: body.op, id: typeof body.id === "string" ? body.id.slice(0, 40) : "", img: typeof body.img === "string" ? body.img : "", consent: body.consent === true };
    }
  } catch {
    return json({ ok: false, error: "BAD_LINK" }, 400);
  }
  if (!/^CUS-[\w-]{1,20}\.\d{1,4}\.[\w-]{22}$/.test(k)) return json({ ok: false, error: "BAD_LINK" }, 400);
  try {
    const upstream = await fetch(appsScriptUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ type: "staff_api", sharedSecret, action: "anak", data: { k, ...extra }, token: "" }),
      redirect: "follow", signal: AbortSignal.timeout(15_000),
    });
    const result = await upstream.json().catch(() => null) as { ok?: unknown } | null;
    if (!result || typeof result.ok !== "boolean") return json({ ok: false, error: "UPSTREAM" }, 502);
    return json(result, result.ok ? 200 : 400);
  } catch {
    return json({ ok: false, error: "UPSTREAM" }, 502);
  }
};

export const config: Config = {
  path: "/api/anak",
  method: ["POST"],
  // A family opens its page a few times a day; guessing links is slowed down hard.
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
