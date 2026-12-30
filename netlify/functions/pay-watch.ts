import type { Config } from "@netlify/functions";
import { payPushNow } from "../lib/paypush";

// Backup for payment notifications (21 Dec 2026): every 5 minutes, in case the instant call from the
// billing script (/api/pay-now) did not arrive. A scheduled function has no public address.
export default async () => { await payPushNow(); };

export const config: Config = { schedule: "*/5 * * * *" };
