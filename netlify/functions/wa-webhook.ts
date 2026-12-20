import type { Config, Context } from "@netlify/functions";
import { sendPush, type PushSub } from "../lib/webpush";

// WhatsApp Cloud API webhook (Meta app → Webhooks → WhatsApp Business Account, field "messages").
// GET: Meta's one-time check of the callback URL (hub.verify_token must equal WA_VERIFY_TOKEN).
// POST: only bodies signed with the Meta app secret (X-Hub-Signature-256, env META_APP_SECRET) are accepted. Parent
// messages are passed on to the registration Apps Script ({type: "whatsapp_inbound"}, same URL and shared secret as
// /api/registration), which sends a new number the "Semak slot" Flow once and answers a filled-in Flow with a summary.
// Only filled-in forms carry their content (the Flow answers, or the salut.my form message); other text stays here.
// Meta wants a quick 200, so the hand-over runs after the reply. Message text is never logged.
// Env: WA_VERIFY_TOKEN, META_APP_SECRET, SALUT_REGISTRATION_APPS_SCRIPT_URL, SALUT_REGISTRATION_SHARED_SECRET.

// "from" is the phone number. A sender with a WhatsApp username may come without one: then "user" carries the
// business-scoped user id (BSUID, e.g. "MY.1234…") and "username" the public username, if any (owner, 2026-11-07).
export type InboundMessage = { from: string; id: string; kind: "message" | "flow_reply" | "website_form" | "absence" | "button"; response?: string;
  user?: string; username?: string };

const PHONE = /^\d{8,15}$/;
const BSUID = /^[A-Z]{2}\.[A-Za-z0-9]{1,128}$/;
type Contact = { wa_id?: string; user_id?: string; username?: string };

// "Tak naik van" keywords (owner, 2026-11-03). A Salut family that writes one gets the "Tak naik van" Flow; the
// Apps Script treats anyone else's as an ordinary message. Only the kind is passed on, never the text.
export function isAbsenceKeyword(text: string): boolean {
  return /(^|[^a-z])(tak|x|tidak)\s*(naik|datang|dtg|hadir)([^a-z]|$)|(^|[^a-z])(cuti|absent)([^a-z]|$)/i.test(text);
}

// The message the salut.my "Semak slot" form prepares (site.js): the parent has already given the details, so the
// Apps Script records them and does not send the Flow on top.
export function isWebsiteSlotForm(text: string): boolean {
  return text.includes("*Maklumat anak*") && /\nSekolah: /.test(text) && /\nKawasan rumah: /.test(text);
}

const encoder = new TextEncoder();

export async function validSignature(rawBody: string, header: string | null, appSecret: string): Promise<boolean> {
  if (!header || !header.startsWith("sha256=") || !appSecret) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody)));
  const expected = Array.from(signature, (b) => b.toString(16).padStart(2, "0")).join("");
  const given = header.slice(7).toLowerCase();
  let diff = expected.length ^ given.length;
  for (let i = 0; i < Math.max(expected.length, given.length); i++) diff |= (expected.charCodeAt(i) || 0) ^ (given.charCodeAt(i) || 0);
  return diff === 0;
}

// Parent messages only: delivery statuses, the owner's own replies from the WhatsApp Business app (other fields)
// and anything with neither a phone number nor a BSUID are left out.
export function inboundMessages(body: unknown): InboundMessage[] {
  const out: InboundMessage[] = [];
  const entries = (body as { object?: string; entry?: unknown[] })?.object === "whatsapp_business_account" ? (body as { entry: unknown[] }).entry : [];
  for (const entry of entries || []) {
    for (const change of ((entry as { changes?: unknown[] })?.changes || [])) {
      const c = change as { field?: string; value?: { messages?: unknown[]; contacts?: Contact[] } };
      if (c.field !== "messages") continue;
      const contacts: Contact[] = Array.isArray(c.value?.contacts) ? (c.value?.contacts as Contact[]) : [];
      for (const raw of c.value?.messages || []) {
        const m = raw as { from?: string; from_user_id?: string; user_id?: string; id?: string; type?: string; text?: { body?: string };
          interactive?: { type?: string; nfm_reply?: { response_json?: string }; button_reply?: { id?: string } } };
        const phone = typeof m.from === "string" && PHONE.test(m.from) ? m.from : "";
        // The BSUID may sit on the message (from_user_id / user_id, or in "from" itself) or on its contact entry.
        let user = [m.from_user_id, m.user_id, m.from].find((v) => typeof v === "string" && BSUID.test(v)) || "";
        const contact = contacts.find((k) => (phone && k?.wa_id === phone) || (user && k?.user_id === user)) ||
          (contacts.length === 1 ? contacts[0] : undefined);
        if (!user && typeof contact?.user_id === "string" && BSUID.test(contact.user_id)) user = contact.user_id;
        if (!phone) {
          // Field names only, never content: shows what Meta sends for a sender without a phone number.
          console.log("wa-webhook: sender without phone; BSUID " + (user ? "found" : "missing") + "; message keys: " +
            Object.keys(m).join(",") + "; contact keys: " + (contact ? Object.keys(contact).join(",") : "-"));
          if (!user) continue;
        }
        const who: Pick<InboundMessage, "from" | "user" | "username"> = { from: phone };
        if (user) who.user = user;
        if (!phone && typeof contact?.username === "string") who.username = contact.username.slice(0, 60);
        const id = String(m.id || "");
        const reply = m.type === "interactive" && m.interactive?.type === "nfm_reply" ? m.interactive.nfm_reply?.response_json : undefined;
        // "Batalkan notis" under a "Tak naik van" summary (owner, 2026-12-20): only the button id is passed on.
        const button = m.type === "interactive" && m.interactive?.type === "button_reply" ? String(m.interactive.button_reply?.id || "") : "";
        const text = m.type === "text" ? String(m.text?.body || "") : "";
        if (reply !== undefined) out.push({ ...who, id, kind: "flow_reply", response: String(reply).slice(0, 4000) });
        else if (/^taknaik_batal\|/.test(button)) out.push({ ...who, id, kind: "button", response: button.slice(0, 100) });
        else if (isWebsiteSlotForm(text)) out.push({ ...who, id, kind: "website_form", response: text.slice(0, 4000) });
        else if (isAbsenceKeyword(text)) out.push({ ...who, id, kind: "absence" });
        else out.push({ ...who, id, kind: "message" });
      }
    }
  }
  return out.slice(0, 20);
}

// Chat record (owner, 2026-11-21): every parent message ("in") and every reply the owner types in the WhatsApp
// Business app ("out", Meta field "smb_message_echoes") goes to the private CHAT_LOG sheet so chats can be studied
// without exporting them one by one. The text goes only to the Apps Script, never to the Netlify log.
export type ChatEntry = { dir: "in" | "out"; phone: string; user?: string; name?: string; id: string; ts: string; type: string;
  text: string; ad?: string };

function chatText(m: Record<string, any>): string {
  const t = String(m.type || "");
  if (t === "text") return String(m.text?.body || "");
  if (t === "button") return String(m.button?.text || "");
  if (t === "interactive") {
    const i = m.interactive || {};
    if (i.type === "nfm_reply") return "[Borang Flow dihantar]";
    return String(i.button_reply?.title || i.list_reply?.title || "[interactive]");
  }
  if (t === "reaction") return "[reaksi " + String(m.reaction?.emoji || "") + "]";
  // An edited message (owner, 2026-11-21): keep the new text. The new message may sit in edit.message (or a
  // similar field); when no text is found, only the field names are logged so the shape can be checked.
  if (t === "edit") {
    const e = (m.edit || {}) as Record<string, any>;
    const inner = [e.message, e.new_message, e.edited_message, e].find((x) => x && typeof x === "object" && (x.type || x.text));
    const body = inner ? (inner.type && inner.type !== "edit" ? chatText(inner) : String(inner.text?.body || inner.text || "")) : "";
    if (!body || body === "[edit]") console.log("wa-webhook: edit without text; edit keys: " + Object.keys(e).join(","));
    return "[diedit] " + (body && body !== "[edit]" ? body : "");
  }
  if (t === "revoke") return "[mesej dipadam]";
  const media = m[t] || {};
  const caption = typeof media.caption === "string" ? " " + media.caption : "";
  return "[" + (t || "mesej") + "]" + caption;
}

export function chatEntries(body: unknown): ChatEntry[] {
  const out: ChatEntry[] = [];
  const entries = (body as { object?: string; entry?: unknown[] })?.object === "whatsapp_business_account" ? (body as { entry: unknown[] }).entry : [];
  for (const entry of entries || []) {
    for (const change of ((entry as { changes?: unknown[] })?.changes || [])) {
      const c = change as { field?: string; value?: Record<string, any> };
      const v = c.value || {};
      const contacts: Record<string, any>[] = Array.isArray(v.contacts) ? v.contacts : [];
      if (c.field === "messages") {
        for (const m of (Array.isArray(v.messages) ? v.messages : []) as Record<string, any>[]) {
          const phone = typeof m.from === "string" && PHONE.test(m.from) ? m.from : "";
          const user = [m.from_user_id, m.user_id, m.from].find((x) => typeof x === "string" && BSUID.test(x)) || "";
          if (!phone && !user) continue;
          const k = contacts.find((x) => (phone && x?.wa_id === phone) || (user && x?.user_id === user)) || (contacts.length === 1 ? contacts[0] : undefined);
          const ad = m.referral ? [m.referral.source_type, m.referral.source_id, m.referral.headline].filter(Boolean).join(" | ") : "";
          out.push({ dir: "in", phone, user: user || undefined, name: String(k?.profile?.name || k?.username || "").slice(0, 80) || undefined,
            id: String(m.id || ""), ts: String(m.timestamp || ""), type: String(m.type || ""), text: chatText(m).slice(0, 4000), ad: ad.slice(0, 300) || undefined });
        }
      } else if (c.field === "smb_message_echoes") {
        for (const m of (Array.isArray(v.message_echoes) ? v.message_echoes : []) as Record<string, any>[]) {
          const phone = typeof m.to === "string" && PHONE.test(m.to) ? m.to : "";
          const user = [m.to_user_id, m.to].find((x) => typeof x === "string" && BSUID.test(x)) || "";
          if (!phone && !user) continue;
          out.push({ dir: "out", phone, user: user || undefined, id: String(m.id || ""), ts: String(m.timestamp || ""), type: String(m.type || ""),
            text: chatText(m).slice(0, 4000) });
        }
      }
    }
  }
  return out.slice(0, 50);
}

async function postChatLog(url: string, sharedSecret: string, entries: ChatEntry[]) {
  try {
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "whatsapp_chatlog", sharedSecret, entries }),
      redirect: "follow",
    });
  } catch {
    // Apps Script unreachable: this chat line is not recorded; the conversation itself is unaffected.
  }
}

// A "Tak naik van" notice was recorded or cancelled (owner, 2026-12-20): the Staff API says which phones with Salut Driver
// to tell (the driver of that van and the admins), the push goes out from here. If anything fails the label is still in
// the app the next time it loads its list. Env: SALUT_STAFF_APPS_SCRIPT_URL, SALUT_STAFF_SHARED_SECRET, SALUT_VAPID_PRIVATE_KEY.
type NoticePush = { title: string; body: string; tag: string; subs: PushSub[] };
export async function notifyDrivers(ids: string[]) {
  const url = Netlify.env.get("SALUT_STAFF_APPS_SCRIPT_URL"), sharedSecret = Netlify.env.get("SALUT_STAFF_SHARED_SECRET");
  const vapidKey = Netlify.env.get("SALUT_VAPID_PRIVATE_KEY");
  if (!url || !sharedSecret || !vapidKey) return;
  const call = (action: string, data: unknown) => fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ type: "staff_api", sharedSecret, action, data, token: "" }), redirect: "follow", signal: AbortSignal.timeout(15_000) });
  try {
    const out = await (await call("noticepush", { ids })).json() as { ok?: boolean; pushes?: NoticePush[] };
    const pushes = out?.ok && Array.isArray(out.pushes) ? out.pushes : [];
    const gone = (await Promise.all(pushes.map((p) => sendPush(p.subs, { title: p.title, body: p.body, tag: p.tag, url: "/driver/" }, vapidKey).catch(() => [])))).flat();
    if (gone.length) await call("pushgone", { endpoints: gone });
  } catch {
    console.log("wa-webhook: driver notice push failed");
  }
}

async function handOver(url: string, sharedSecret: string, messages: InboundMessage[]) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "whatsapp_inbound", sharedSecret, messages }),
      redirect: "follow",
    });
    const out = await res.json().catch(() => null) as { notices?: unknown } | null;
    const ids = Array.isArray(out?.notices) ? out.notices.map(String).slice(0, 10) : [];
    if (ids.length) await notifyDrivers(ids);
  } catch {
    // Apps Script unreachable: the parent can still write again; nothing is retried here.
  }
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const token = Netlify.env.get("WA_VERIFY_TOKEN") || "";
    const ok = url.searchParams.get("hub.mode") === "subscribe" && token.length >= 16 && url.searchParams.get("hub.verify_token") === token;
    return ok ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200 }) : new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const rawBody = await req.text();
  if (rawBody.length > 262_144) return new Response("Too large", { status: 413 });
  if (!(await validSignature(rawBody, req.headers.get("x-hub-signature-256"), Netlify.env.get("META_APP_SECRET") || ""))) {
    return new Response("Bad signature", { status: 401 });
  }

  let body: unknown = null;
  try { body = JSON.parse(rawBody); } catch { return new Response("ok"); }
  const messages = inboundMessages(body);
  const appsScriptUrl = Netlify.env.get("SALUT_REGISTRATION_APPS_SCRIPT_URL");
  const sharedSecret = Netlify.env.get("SALUT_REGISTRATION_SHARED_SECRET");
  if (messages.length && appsScriptUrl && sharedSecret) {
    const work = handOver(appsScriptUrl, sharedSecret, messages);
    if (typeof context.waitUntil === "function") context.waitUntil(work);
    else await work;
  }
  const chat = chatEntries(body);
  if (chat.length && appsScriptUrl && sharedSecret) {
    const work = postChatLog(appsScriptUrl, sharedSecret, chat);
    if (typeof context.waitUntil === "function") context.waitUntil(work);
    else await work;
  }
  return new Response("ok");
};

export const config: Config = {
  path: "/api/wa-webhook",
  method: ["GET", "POST"],
};
