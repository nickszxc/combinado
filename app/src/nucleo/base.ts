import Constants from "expo-constants";
import { Platform } from "react-native";
/** Endereço do servidor. No site é o próprio endereço da página; no APK vem de app.json > extra.servidor. */
export const SERVIDOR: string = Platform.OS === "web"
  ? (typeof window === "undefined" ? "" : window.location.origin)
  : String(Constants.expoConfig?.extra?.servidor ?? "").replace(/\/$/, "");
export class ErroApi extends Error { constructor(public status: number, m: string) { super(m); } }
let token: string | null = null;
export const usarToken = (t: string | null) => { token = t; };
export const lerToken = () => token;
const aparelho = Platform.OS === "web" ? undefined : `Combinado no ${Constants.deviceName ?? "Android"}`;
export const cabecalhos = (): Record<string, string> => ({ ...(token ? { Authorization: "Bearer " + token } : {}), ...(aparelho ? { "x-aparelho": aparelho.normalize("NFD").replace(/[^\x20-\x7e]/g, "") } : {}) });

export async function api<T = any>(metodo: string, rota: string, corpo?: unknown, bruto?: { tipo: string; dados: any }): Promise<T> {
  let r: Response;
  const c = new AbortController(), t = setTimeout(() => c.abort(), bruto ? 120000 : 20000);
  try {
    r = await fetch(SERVIDOR + rota, {
      method: metodo, signal: c.signal,
      headers: { ...cabecalhos(), ...(bruto ? { "Content-Type": bruto.tipo } : corpo !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: bruto ? bruto.dados : corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch { throw new ErroApi(0, "Sem conexão com a internet."); } finally { clearTimeout(t); }
  let d: any = null;
  try { d = await r.json(); } catch {}
  if (!r.ok) throw new ErroApi(r.status, d?.erro ?? "O servidor não respondeu direito. Tente de novo.");
  return d as T;
}
