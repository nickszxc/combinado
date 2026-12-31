import * as N from "expo-notifications";
import * as Device from "expo-device";
import { api } from "./base";
import { loja } from "./loja";
import { aberta } from "./tarefas";
import { prazoTexto } from "./datas";

/** Avisos no Android. Com Firebase configurado, tudo chega por push; sem ele, os lembretes de prazo ficam agendados no próprio celular. */
let comPush = false;
export type EstadoAvisos = "ativo" | "local" | "negado" | "pedir" | "indisponivel";
export async function prepararCanais() {
  for (const s of [0, 1]) for (const v of [0, 1]) await N.setNotificationChannelAsync(`c_${s}${v}`, { name: s ? (v ? "Com som e vibração" : "Só som") : v ? "Só vibração" : "Silenciosos", importance: s || v ? N.AndroidImportance.HIGH : N.AndroidImportance.LOW, sound: s ? "default" : null, enableVibrate: !!v, vibrationPattern: v ? [0, 180, 90, 180] : undefined });
}
N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }) });
export async function estadoAvisos(): Promise<EstadoAvisos> { const p = await N.getPermissionsAsync(); return p.granted ? (comPush ? "ativo" : "local") : p.canAskAgain ? "pedir" : "negado"; }
export async function ligarAvisos(pedir: boolean): Promise<EstadoAvisos> {
  await prepararCanais();
  let p = await N.getPermissionsAsync();
  if (!p.granted && pedir) p = await N.requestPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? "pedir" : "negado";
  if (Device.isDevice) try { const t = await N.getDevicePushTokenAsync(); await api("POST", "/api/push", { tipo: "fcm", d: { token: String(t.data) } }); comPush = true; } catch { comPush = false; }
  void agendarLocais();
  return comPush ? "ativo" : "local";
}
let ultimo = "", espera: any;
export function agendarLocais() { clearTimeout(espera); espera = setTimeout(() => void agendar().catch(() => {}), 1500); }
async function agendar() {
  const eu = loja.eu?.id, p = loja.prefs;
  const l = !eu || comPush || !p.push || !p.notif.prazo ? [] : loja.tarefas().filter(({ e }) => aberta(e.d) && e.d.prazo && (e.d.resp.includes(eu) || (!e.d.resp.length && e.d.por === eu)))
    .flatMap(({ s, e }) => [...e.d.lembretes, 0].map((m) => ({ at: e.d.prazo! - m * 60e3, titulo: m ? `Vence ${prazoTexto(e.d.prazo!, e.d.diaTodo).toLowerCase()}` : "Chegou o prazo", corpo: e.d.titulo, url: `/e/${s}/t/${e.id}` })))
    .filter((x) => x.at > Date.now() + 5000).sort((a, b) => a.at - b.at).slice(0, 60);
  const k = JSON.stringify(l); if (k === ultimo) return; ultimo = k;
  await N.cancelAllScheduledNotificationsAsync();
  for (const x of l) await N.scheduleNotificationAsync({ content: { title: x.titulo, body: x.corpo, data: { url: x.url } }, trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: x.at, channelId: `c_${p.som ? 1 : 0}${p.vibrar ? 1 : 0}` } });
}
export function aoTocarAviso(f: (url: string) => void) {
  const u = (r: N.NotificationResponse | null) => { const x = r?.notification.request.content.data?.url; if (typeof x === "string") f(x); };
  u(N.getLastNotificationResponse()); const s = N.addNotificationResponseReceivedListener(u); return () => s.remove();
}
