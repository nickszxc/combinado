import { api } from "./base";
import { loja } from "./loja";
export type EstadoAvisos = "ativo" | "local" | "negado" | "pedir" | "indisponivel";
const tem = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const b64 = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b!))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function prepararCanais() {}
export async function estadoAvisos(): Promise<EstadoAvisos> {
  if (!tem()) return "indisponivel"; if (Notification.permission === "denied") return "negado";
  const r = await navigator.serviceWorker.getRegistration(); return Notification.permission === "granted" && (await r?.pushManager.getSubscription()) ? "ativo" : "pedir";
}
export async function ligarAvisos(pedir: boolean): Promise<EstadoAvisos> {
  if (!tem()) return "indisponivel";
  if (Notification.permission === "default" && pedir) await Notification.requestPermission();
  if (Notification.permission !== "granted") return Notification.permission === "denied" ? "negado" : "pedir";
  const r = await navigator.serviceWorker.ready, chave = loja.conf?.vapid ?? (await api("GET", "/api/config")).vapid;
  const s = (await r.pushManager.getSubscription()) ?? (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave }));
  await api("POST", "/api/push", { tipo: "web", d: { endpoint: s.endpoint, p256dh: b64(s.getKey("p256dh")), auth: b64(s.getKey("auth")) } });
  return "ativo";
}
export function agendarLocais() {}
export function aoTocarAviso(f: (url: string) => void) {
  const h = (m: MessageEvent) => { if (m.data?.abrir) f(m.data.abrir); };
  navigator.serviceWorker?.addEventListener("message", h); return () => navigator.serviceWorker?.removeEventListener("message", h);
}
