import type { Env } from "./tipos";

const enc = new TextEncoder();
export const b64u = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const deB64u = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const aleatorio = (bytes = 32) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));
export const novoId = (p: string) => p + aleatorio(12);
export const sha256 = async (s: string) => b64u(await crypto.subtle.digest("SHA-256", enc.encode(s)));

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0/O, 1/I/L
export function codigo(n: number) {
  let out = "";
  while (out.length < n) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < 248) out += ALFABETO[b % 31];
  }
  return out;
}

export function igual(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  if (x.length !== y.length) return false;
  let r = 0;
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i];
  return r === 0;
}

/** Lê um valor de configuração; se não existir, gera um e guarda. Seguro contra corrida. */
const memo = new Map<string, string>();
export async function config(env: Env, chave: string, gerar: () => Promise<string>) {
  const m = memo.get(chave);
  if (m) return m;
  const ler = () => env.DB.prepare("SELECT valor FROM config WHERE chave=?").bind(chave).first<string>("valor");
  let v = await ler();
  if (!v) {
    await env.DB.prepare("INSERT OR IGNORE INTO config VALUES (?,?)").bind(chave, await gerar()).run();
    v = (await ler())!;
  }
  memo.set(chave, v);
  return v;
}

async function chaveMidia(env: Env) {
  const raw = await config(env, "midia", async () => aleatorio(32));
  return crypto.subtle.importKey("raw", deB64u(raw), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
/** Passe temporário para <img>/<audio>, que não conseguem mandar cabeçalho de autorização. */
export async function passeMidia(env: Env, uid: string) {
  const corpo = `${uid}.${Date.now() + 36 * 3600e3}`;
  return `${corpo}.${b64u(await crypto.subtle.sign("HMAC", await chaveMidia(env), enc.encode(corpo)))}`;
}
export async function lerPasse(env: Env, p: string): Promise<string | null> {
  const [uid, exp, sig] = p.split(".");
  if (!uid || !exp || !sig || Number(exp) < Date.now()) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await chaveMidia(env), deB64u(sig), enc.encode(`${uid}.${exp}`));
    return ok ? uid : null;
  } catch { return null; }
}
