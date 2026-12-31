import type { Config } from "@netlify/functions";
import { payPushNow } from "../lib/paypush";

// Instant payment notification (owner 31 Dec 2026: "feel like a real app"). The billing script calls this right after
// Billplz reports a payment. It takes no input and returns nothing: it only makes the Staff API look for new payments
// and push them to the owner's phones, so calling it has no effect beyond an earlier notification. Rate limited.
export default async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  await payPushNow();
  return new Response(null, { status: 204 });
};

export const config: Config = {
  path: "/api/pay-now",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["domain"] },
};
