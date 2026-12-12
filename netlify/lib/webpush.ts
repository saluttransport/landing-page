// Web Push without a library (the site has no package.json): VAPID (RFC 8292) + aes128gcm payload encryption (RFC 8291).
// Used by the staff function to tell admins' phones when a pupil is Tak datang or a trip ends (owner 13 Dec 2026).
import { createECDH, createCipheriv, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

export const VAPID_PUBLIC_KEY = "BI7zwtaFTA1ZWUv5y2D7JQMbrj21uKDSNnj_qijaSKAdpkKMDvwPNr7t_-pxSjioRQEd9QKRCk63f9kaQUcYZ5Q";
const SUBJECT = "mailto:admin@salut.my";

export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };

const b64u = (b: Buffer) => b.toString("base64url");

function vapidJwt(endpoint: string, privateD: string): string {
  const pub = Buffer.from(VAPID_PUBLIC_KEY, "base64url");
  const key = createPrivateKey({
    key: { kty: "EC", crv: "P-256", d: privateD, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
    format: "jwk",
  });
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  const sig = sign("sha256", Buffer.from(head + "." + body), { key, dsaEncoding: "ieee-p1363" });
  return head + "." + body + "." + b64u(sig);
}

function encrypt(sub: PushSub, payload: string): Buffer {
  const uaPublic = Buffer.from(sub.keys.p256dh, "base64url");
  const authSecret = Buffer.from(sub.keys.auth, "base64url");
  const ecdh = createECDH("prime256v1");
  const asPublic = ecdh.generateKeys();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", shared, authSecret, keyInfo, 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

// Sends one message to every subscription. Returns the endpoints that no longer exist (404/410) so they can be removed.
export async function sendPush(subs: PushSub[], message: object, privateD: string): Promise<string[]> {
  const payload = JSON.stringify(message), gone: string[] = [];
  await Promise.allSettled(subs.slice(0, 50).map(async (sub) => {
    if (!/^https:\/\//.test(sub.endpoint)) return;
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "3600", Urgency: "high",
        Authorization: `vapid t=${vapidJwt(sub.endpoint, privateD)}, k=${VAPID_PUBLIC_KEY}`,
      },
      body: encrypt(sub, payload),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404 || res.status === 410) gone.push(sub.endpoint);
  }));
  return gone;
}
