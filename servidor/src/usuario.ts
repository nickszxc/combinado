import { DurableObject } from "cloudflare:workers";
import type { Env, Notif, NotifTipo } from "./tipos";
import { endpointValido, enviarFcm, enviarWeb } from "./push";

export const PREFS_PADRAO = {
  tema: "escuro", cor: "mata", escala: 1, tato: true, animacoes: true,
  home: ["resumo", "atrasadas", "hoje", "livres", "proximas", "grupos", "pastas", "progresso", "atividade", "busca"],
  homeOculto: ["progresso", "atividade", "busca"] as string[],
  favoritos: [] as string[], // "espaco/pasta"
  silenciados: {} as Record<string, number>, // espaco -> até quando (ms)
  grupos: {} as Record<string, "tudo" | "mencoes" | "nada">,
  notif: { atribuida: true, prazo: true, atrasada: true, concluida: true, mensagem: true, mencao: true, comentario: true, convite: true, alteracao: true, aprovacao: true } as Record<NotifTipo, boolean>,
  push: true, som: true, vibrar: true,
  silencioso: { ligado: false, de: 22 * 60, ate: 7 * 60 }, tzo: 180,
  lembrete: [60] as number[],
  jogo: true, metaDia: 3, metaSemana: 15,
  mostrarOnline: true, confirmarLeitura: true,
};
export type Prefs = typeof PREFS_PADRAO;

interface Anexo { sid: string; vis: boolean }

/** Central de cada pessoa: conexões em tempo real, presença, caixa de avisos, preferências e push. */
export class Usuario extends DurableObject<Env> {
  sql: SqlStorage;
  digitou = new Map<string, number>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS notif (id TEXT PRIMARY KEY, at INTEGER NOT NULL, lido INTEGER NOT NULL DEFAULT 0, d TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS notif_at ON notif(at);
      CREATE TABLE IF NOT EXISTS push (alvo TEXT PRIMARY KEY, tipo TEXT NOT NULL, d TEXT NOT NULL, sid TEXT NOT NULL);
    `);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  private get(k: string) { return this.sql.exec<{ v: string }>("SELECT v FROM kv WHERE k=?", k).toArray()[0]?.v; }
  private set(k: string, v: string) { this.sql.exec("INSERT INTO kv VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", k, v); }

  /* ---- preferências ---- */
  prefs(): Prefs {
    const p = JSON.parse(this.get("prefs") ?? "{}");
    return { ...PREFS_PADRAO, ...p, notif: { ...PREFS_PADRAO.notif, ...p.notif } };
  }
  setPrefs(patch: Record<string, unknown>): Prefs {
    const p: any = JSON.parse(this.get("prefs") ?? "{}");
    for (const [k, v] of Object.entries(patch)) {
      const padrao = (PREFS_PADRAO as any)[k];
      if (padrao === undefined || typeof v !== typeof padrao || Array.isArray(v) !== Array.isArray(padrao)) continue;
      p[k] = v;
    }
    const s = JSON.stringify(p);
    if (s.length > 40000) return this.prefs();
    this.set("prefs", s);
    const novo = this.prefs();
    this.mandar({ t: "prefs", p: novo });
    if ("mostrarOnline" in patch) this.ctx.waitUntil(this.avisarPresenca());
    return novo;
  }

  /* ---- conexão em tempo real ---- */
  async fetch(req: Request): Promise<Response> {
    const uid = req.headers.get("x-uid")!, sid = req.headers.get("x-sid")!;
    this.set("uid", uid);
    const antes = this.ctx.getWebSockets().length;
    const par = new WebSocketPair();
    this.ctx.acceptWebSocket(par[1]);
    par[1].serializeAttachment({ sid, vis: true } satisfies Anexo);
    if (!antes) this.ctx.waitUntil(this.avisarPresenca());
    return new Response(null, { status: 101, webSocket: par[0], headers: { "Sec-WebSocket-Protocol": "combinado" } });
  }
  async webSocketMessage(ws: WebSocket, m: string | ArrayBuffer) {
    if (typeof m !== "string" || m.length > 500) return;
    let d: any;
    try { d = JSON.parse(m); } catch { return; }
    if (d.t === "vis") ws.serializeAttachment({ ...(ws.deserializeAttachment() as Anexo), vis: !!d.v });
    if (d.t === "dig" && typeof d.s === "string" && typeof d.c === "string") {
      const k = d.s + d.c, ult = this.digitou.get(k) ?? 0;
      if (Date.now() - ult < 2000) return;
      this.digitou.set(k, Date.now());
      await this.env.ESPACO.getByName(d.s).digitando(this.get("uid")!, d.c);
    }
  }
  async webSocketClose(ws: WebSocket, code: number) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch {}
    await this.saiu(ws);
  }
  async webSocketError(ws: WebSocket) { await this.saiu(ws); }
  private async saiu(ws: WebSocket) {
    if (this.ctx.getWebSockets().some((w) => w !== ws && w.readyState === 1)) return;
    this.set("visto", String(Date.now()));
    await this.avisarPresenca(false);
  }
  private abertos() { return this.ctx.getWebSockets().filter((w) => w.readyState === 1); }

  presenca(): { on: boolean; visto: number } | null {
    if (!this.prefs().mostrarOnline) return null;
    return { on: this.abertos().length > 0, visto: Number(this.get("visto") ?? 0) };
  }
  private async avisarPresenca(on?: boolean) {
    const uid = this.get("uid");
    if (!uid) return;
    const p = this.presenca();
    const { results } = await this.env.DB.prepare(
      `SELECT DISTINCT b.user_id AS u FROM participacoes a JOIN participacoes b ON a.space_id=b.space_id
       WHERE a.user_id=? AND a.tipo!='pessoal' AND b.user_id!=? LIMIT 60`).bind(uid, uid).all<{ u: string }>();
    const ev = { t: "pres", u: uid, p: p && { ...p, on: on ?? p.on } };
    await Promise.allSettled(results.map((r) => this.env.USUARIO.getByName(r.u).mandar(ev)));
  }
  mandar(ev: object) {
    const s = JSON.stringify(ev);
    for (const w of this.abertos()) try { w.send(s); } catch {}
  }
  /** Fecha as conexões e remove o push de uma sessão encerrada (ou de todas, se sid for nulo). */
  derrubar(sid: string | null, menos?: string) {
    for (const w of this.ctx.getWebSockets()) {
      const a = w.deserializeAttachment() as Anexo;
      if ((!sid || a.sid === sid) && a.sid !== menos) try { w.close(4001, "Sessão encerrada"); } catch {}
    }
    if (sid) this.sql.exec("DELETE FROM push WHERE sid=?", sid);
    else this.sql.exec("DELETE FROM push WHERE sid!=?", menos ?? "");
  }

  /* ---- avisos ---- */
  notificacoes() {
    return this.sql.exec<{ d: string; lido: number }>("SELECT d,lido FROM notif ORDER BY at DESC LIMIT 80").toArray()
      .map((r) => ({ ...(JSON.parse(r.d) as Notif), lido: !!r.lido }));
  }
  marcarLidas(ids: string[] | null) {
    if (ids) for (const id of ids.slice(0, 100)) this.sql.exec("UPDATE notif SET lido=1 WHERE id=?", id);
    else this.sql.exec("UPDATE notif SET lido=1");
    this.mandar({ t: "lidas", ids });
  }
  inscrever(tipo: "web" | "fcm", d: any, sid: string) {
    if (tipo === "web") {
      if (!endpointValido(d?.endpoint, this.env) || typeof d.p256dh !== "string" || typeof d.auth !== "string") return false;
      this.sql.exec("INSERT OR REPLACE INTO push VALUES (?,?,?,?)", d.endpoint, "web", JSON.stringify(d), sid);
    } else {
      if (typeof d?.token !== "string" || d.token.length > 500) return false;
      this.sql.exec("INSERT OR REPLACE INTO push VALUES (?,?,?,?)", d.token, "fcm", JSON.stringify(d), sid);
    }
    return true;
  }
  desinscrever(sid: string) { this.sql.exec("DELETE FROM push WHERE sid=?", sid); }

  async avisar(n: Notif) {
    const p = this.prefs();
    if (!p.notif[n.kind]) return;
    if (n.space) {
      const modo = p.grupos[n.space] ?? "tudo";
      const direto = n.kind === "mencao" || n.kind === "atribuida";
      if (modo === "nada" || (modo === "mencoes" && !direto)) return;
    }
    const mudo = !!n.space && (p.silenciados[n.space] ?? 0) > Date.now();
    // Mensagens têm contador próprio nas conversas; não lotam a caixa de avisos.
    if (n.kind !== "mensagem") {
      this.sql.exec("INSERT OR REPLACE INTO notif (id,at,lido,d) VALUES (?,?,0,?)", n.id, n.at, JSON.stringify(n));
      this.sql.exec("DELETE FROM notif WHERE id NOT IN (SELECT id FROM notif ORDER BY at DESC LIMIT 200)");
    }
    const visivel = this.abertos().some((w) => (w.deserializeAttachment() as Anexo).vis);
    const quieto = mudo || emSilencio(p);
    this.mandar({ t: "aviso", n: { ...n, lido: false }, quieto });
    if (!p.push || quieto || visivel) return;
    const alvos = this.sql.exec<{ alvo: string; tipo: string; d: string }>("SELECT alvo,tipo,d FROM push").toArray();
    await Promise.allSettled(alvos.map(async (a) => {
      const d = JSON.parse(a.d);
      const ok = a.tipo === "web"
        ? await enviarWeb(this.env, d, { title: n.title, body: n.body, url: n.url, tag: n.tag ?? n.id, som: p.som, vibrar: p.vibrar })
        : await enviarFcm(this.env, d.token, { title: n.title, body: n.body, url: n.url, tag: n.tag ?? n.id, canal: `c_${p.som ? 1 : 0}${p.vibrar ? 1 : 0}` });
      if (!ok) this.sql.exec("DELETE FROM push WHERE alvo=?", a.alvo);
    }));
  }
  async apagar() {
    this.derrubar(null);
    await this.ctx.storage.deleteAll();
  }
}

export function emSilencio(p: Pick<Prefs, "silencioso" | "tzo">, agora = Date.now()) {
  if (!p.silencioso.ligado) return false;
  const m = (((Math.floor(agora / 60000) - p.tzo) % 1440) + 1440) % 1440;
  const { de, ate } = p.silencioso;
  return de <= ate ? m >= de && m < ate : m >= de || m < ate;
}
