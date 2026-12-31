import type { Env } from "./tipos";
import { b64u, config, deB64u } from "./util";

const enc = new TextEncoder();
const junta = (...p: Uint8Array[]) => {
  const out = new Uint8Array(p.reduce((s, x) => s + x.length, 0));
  let o = 0;
  for (const x of p) { out.set(x, o); o += x.length; }
  return out;
};

/* ---------- Web Push (RFC 8291 + VAPID) ---------- */
interface ParVapid { pub: string; jwk: JsonWebKey }
export async function vapid(env: Env): Promise<ParVapid> {
  return JSON.parse(await config(env, "vapid", async () => {
    const k = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = b64u((await crypto.subtle.exportKey("raw", k.publicKey)) as ArrayBuffer);
    return JSON.stringify({ pub, jwk: await crypto.subtle.exportKey("jwk", k.privateKey) });
  }));
}

async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, n: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}

export async function cifrarWebPush(texto: string, p256dh: string, auth: string) {
  const eph = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const pubEph = new Uint8Array((await crypto.subtle.exportKey("raw", eph.publicKey)) as ArrayBuffer);
  const pubUa = deB64u(p256dh);
  const ua = await crypto.subtle.importKey("raw", pubUa, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: ua } as any, eph.privateKey, 256));
  const ikm = await hkdf(ecdh, deB64u(auth), junta(enc.encode("WebPush: info\0"), pubUa, pubEph), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, sal, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, sal, enc.encode("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, junta(enc.encode(texto), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, 65]), pubEph, ct);
}

/** Só aceitamos endereços de push dos navegadores conhecidos, para o servidor não virar um "disparador" de URLs. */
export function endpointValido(u: string, env: Env) {
  try {
    const { protocol, hostname } = new URL(u);
    if ((env as any).TESTE_PUSH && hostname === "127.0.0.1") return true;
    return protocol === "https:" && /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(hostname);
  } catch { return false; }
}

/** Devolve false quando a inscrição não existe mais e deve ser apagada. */
export async function enviarWeb(env: Env, s: { endpoint: string; p256dh: string; auth: string }, dados: object): Promise<boolean> {
  const { pub, jwk } = await vapid(env);
  const cab = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corpo = b64u(enc.encode(JSON.stringify({
    aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:push@combinado.app",
  })));
  const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(`${cab}.${corpo}`)));
  const r = await fetch(s.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${cab}.${corpo}.${sig}, k=${pub}`,
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: "86400", Urgency: "high",
    },
    body: await cifrarWebPush(JSON.stringify(dados), s.p256dh, s.auth),
  });
  if (!r.ok) console.warn("webpush", r.status);
  return r.status !== 404 && r.status !== 410;
}

/* ---------- Firebase Cloud Messaging (app Android nativo) ---------- */
let tokenFcm: { t: string; exp: number } | null = null;
async function acessoFcm(sa: any) {
  if (tokenFcm && tokenFcm.exp > Date.now() + 60e3) return tokenFcm.t;
  const agora = Math.floor(Date.now() / 1000);
  const uri = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const corpo = `${b64u(enc.encode('{"alg":"RS256","typ":"JWT"}'))}.${b64u(enc.encode(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: uri, iat: agora, exp: agora + 3600,
  })))}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const jwt = `${corpo}.${b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", k, enc.encode(corpo)))}`;
  const r = await fetch(uri, { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
  if (!r.ok) throw new Error("FCM recusou a conta de serviço: " + r.status);
  const j: any = await r.json();
  tokenFcm = { t: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return tokenFcm.t;
}

export async function enviarFcm(env: Env, token: string, d: { title: string; body: string; url: string; tag?: string; canal: string }): Promise<boolean> {
  if (!env.FCM_SERVICE_ACCOUNT) return true;
  const sa = JSON.parse(env.FCM_SERVICE_ACCOUNT);
  const base = sa.fcm_url ?? "https://fcm.googleapis.com";
  const r = await fetch(`${base}/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await acessoFcm(sa)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: {
      token, notification: { title: d.title, body: d.body }, data: { url: d.url },
      android: { priority: "HIGH", notification: { channel_id: d.canal, tag: d.tag } },
    } }),
  });
  if (!r.ok) console.warn("fcm", r.status);
  return r.status !== 404 && r.status !== 410;
}
