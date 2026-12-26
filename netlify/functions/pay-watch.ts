import type { Config } from "@netlify/functions";
import { sendPush, type PushSub } from "../lib/webpush";

// Payment notifications for the owner (21 Dec 2026): every 5 minutes, ask the Staff API which payments are new and send
// them to the phones that switched "Bayaran masuk" on in Salut Transport. Runs only on Netlify's own schedule (a scheduled
// function has no public address). Nobody switched on = the Staff API answers at once with nothing.
type PayPush = { title: string; body: string; tag: string; subs: PushSub[] };

export default async () => {
  const url = Netlify.env.get("SALUT_STAFF_APPS_SCRIPT_URL"), sharedSecret = Netlify.env.get("SALUT_STAFF_SHARED_SECRET");
  const vapidKey = Netlify.env.get("SALUT_VAPID_PRIVATE_KEY");
  if (!url || !sharedSecret || !vapidKey) return;
  const call = (action: string, data: unknown) => fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ type: "staff_api", sharedSecret, action, data, token: "" }), redirect: "follow", signal: AbortSignal.timeout(20_000) });
  try {
    const out = await (await call("paypush", {})).json() as { ok?: boolean; pushes?: PayPush[] };
    const pushes = out?.ok && Array.isArray(out.pushes) ? out.pushes : [];
    const gone = (await Promise.all(pushes.map((p) => sendPush(p.subs, { title: p.title, body: p.body, tag: p.tag, url: "/app/" }, vapidKey).catch(() => [])))).flat();
    if (gone.length) await call("pushgone", { endpoints: [...new Set(gone)] });
  } catch {
    console.log("pay-watch: payment push failed");   // no names or amounts in the log
  }
};

export const config: Config = { schedule: "*/5 * * * *" };
