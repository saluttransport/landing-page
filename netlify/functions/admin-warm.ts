import type { Config } from "@netlify/functions";

// Fast opening of Salut Transport (owner 26 Dec 2026, "masuk-masuk dah updated"): every 5 minutes the Staff API rebuilds
// the owner's Utama (bills, Status Salut, messages, pupils) and keeps it ready, so opening the app takes a second or two
// instead of 13-16. Runs only on Netlify's own schedule (a scheduled function has no public address).
export default async () => {
  const url = Netlify.env.get("SALUT_STAFF_APPS_SCRIPT_URL"), sharedSecret = Netlify.env.get("SALUT_STAFF_SHARED_SECRET");
  if (!url || !sharedSecret) return;
  try {
    await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ type: "staff_api", sharedSecret, action: "admwarm", data: {}, token: "" }), redirect: "follow", signal: AbortSignal.timeout(25_000) });
  } catch {
    console.log("admin-warm: rebuild failed");
  }
};

export const config: Config = { schedule: "*/5 * * * *" };
