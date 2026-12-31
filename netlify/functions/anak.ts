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
  let k = "";
  try {
    const text = await req.text();
    if (text.length > 400) return json({ ok: false, error: "BAD_LINK" }, 400);
    const body = JSON.parse(text) as { k?: unknown };
    k = typeof body.k === "string" ? body.k.trim() : "";
  } catch {
    return json({ ok: false, error: "BAD_LINK" }, 400);
  }
  if (!/^CUS-[\w-]{1,20}\.\d{1,4}\.[\w-]{22}$/.test(k)) return json({ ok: false, error: "BAD_LINK" }, 400);
  try {
    const upstream = await fetch(appsScriptUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ type: "staff_api", sharedSecret, action: "anak", data: { k }, token: "" }),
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
