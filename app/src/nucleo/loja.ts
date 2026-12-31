import { useMemo, useSyncExternalStore } from "react";
import * as Crypto from "expo-crypto";
import { api, ErroApi, lerToken, SERVIDOR, usarToken } from "./base";
import { cofre, kv } from "./kv";
import { NIVEL, PADRAO, PREFS, type Arq, type Aviso, type Ent, type Eu, type Membro, type MetaEspaco, type Pasta, type Prefs, type Tarefa, type Tipo } from "./tipos";

export type Op =
  | { k: "new"; type: Tipo; id: string; d: any } | { k: "set"; id: string; d: any; base?: number } | { k: "del"; id: string } | { k: "pegar"; id: string }
  | { k: "react"; id: string; emoji: string; on: boolean } | { k: "read"; ch: string; at: number; priv?: boolean };
type OpFila = Op & { op: string; s: string; t: number };
interface Espaco { seq: number; srv: Map<string, Ent>; v: Map<string, Ent>; tipos: Map<Tipo, Ent[]> | null; sujo: boolean; antigas: Map<string, Ent> }
export interface EspacoRef { id: string; meta: MetaEspaco; eu: Membro; nome: string; outro?: Membro }

const LETRAS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
export const novoId = (p: "t" | "g" | "q" | "c" | "n" | "m" | "k") => p + "_" + [...Crypto.getRandomBytes(16)].map((b) => LETRAS[b & 63]).join("");

/**
 * Guarda tudo o que o app mostra. Cada mudança aparece na hora, entra numa fila salva no aparelho
 * e vai para o servidor quando houver internet. A verdade final é sempre a do servidor.
 */
class Loja {
  pronto = false; eu: Eu | null = null; prefs: Prefs = PREFS; avisos: Aviso[] = []; passe = "";
  conf: { google: boolean; email: boolean; vapid: string; maxArquivo: number } | null = null;
  ligado = false; // conexão em tempo real
  carregado = false; // já recebeu a primeira carga do servidor (ou do cache)
  presenca = new Map<string, { on: boolean; visto: number } | null>();
  digitando = new Map<string, Map<string, number>>();
  fila: OpFila[] = [];
  versao = 0;
  avisar: (m: string, tipo?: "erro" | "ok" | "info") => void = () => {};
  aoAviso: (a: Aviso, quieto: boolean) => void = () => {};
  private esp = new Map<string, Espaco>();
  private ouvintes = new Set<() => void>();
  private ws: WebSocket | null = null;
  private tentativa = 0; private religar: any; private batida: any; private pendente = false; private salvarT: any;
  private falhas = 0; private reenvio: any;
  private enviando = false; private sincronizando: Promise<void> | null = null; private visivel = true;

  assinar = (f: () => void) => { this.ouvintes.add(f); return () => { this.ouvintes.delete(f); }; };
  ler = () => this.versao;
  private mudou() {
    if (this.pendente) return;
    this.pendente = true;
    queueMicrotask(() => { this.pendente = false; this.versao++; this.ouvintes.forEach((f) => f()); });
  }

  /* ---------- início e sessão ---------- */
  async iniciar() {
    const t = await cofre.ler().catch(() => null);
    api("GET", "/api/config").then((c) => { this.conf = c; this.mudou(); }).catch(() => {});
    if (t) {
      usarToken(t);
      try {
        const m = JSON.parse((await kv.ler("meta")) ?? "null");
        if (m?.eu) {
          Object.assign(this, { eu: m.eu, prefs: { ...PREFS, ...m.prefs }, avisos: m.avisos ?? [], passe: m.passe ?? "" });
          this.fila = JSON.parse((await kv.ler("fila")) ?? "[]");
          for (const s of m.espacos as string[]) {
            const e = JSON.parse((await kv.ler("esp:" + s)) ?? "null");
            if (e) this.esp.set(s, this.novoEsp(e.seq, e.e));
          }
          this.carregado = this.esp.size > 0;
        }
      } catch (e) { console.warn("cache ilegível", e); }
      this.conectar();
      const carga = this.atualizar();
      // Sem cópia local (primeira vez neste aparelho), espera o servidor para abrir direto na tela do link.
      if (!this.eu) await Promise.race([carga, new Promise((r) => setTimeout(r, 8000))]);
    }
    this.pronto = true;
    this.mudou();
  }
  private novoEsp(seq = 0, e: Ent[] = []): Espaco { return { seq, srv: new Map(e.map((x) => [x.id, x])), v: new Map(), tipos: null, sujo: true, antigas: new Map() }; }
  async entrar(r: { token: string; eu: Eu }) {
    await kv.limpar(); this.zerar();
    await cofre.gravar(r.token); usarToken(r.token); this.eu = r.eu;
    this.mudou(); this.conectar(); await this.atualizar();
    void this.definirPrefs({ tzo: new Date().getTimezoneOffset() });
  }
  async sair(motivo?: string) {
    if (!motivo) await api("POST", "/api/sessoes/encerrar", {}).catch(() => {});
    this.desligar(); usarToken(null); this.zerar();
    await cofre.apagar(); await kv.limpar();
    this.mudou(); if (motivo) this.avisar(motivo, "erro");
  }
  private zerar() { this.esp.clear(); this.fila = []; this.eu = null; this.avisos = []; this.prefs = PREFS; this.passe = ""; this.carregado = false; this.presenca.clear(); }

  async atualizar() {
    try {
      const r = await api("GET", "/api/inicio");
      this.eu = r.eu; this.prefs = { ...PREFS, ...r.prefs }; this.avisos = r.avisos; this.passe = r.passe;
      const vivos = new Set(r.espacos.map((e: any) => e.id));
      for (const s of [...this.esp.keys()]) if (!vivos.has(s)) this.esqueceEspaco(s);
      this.mudou();
      await this.sincronizar();
      void this.enviar();
      const pessoas = new Set<string>();
      for (const e of this.espacos()) if (e.meta.tipo !== "pessoal") for (const m of this.membros(e.id)) if (m.uid !== this.eu?.id) pessoas.add(m.uid);
      if (pessoas.size) { const p = await api("POST", "/api/presenca", { ids: [...pessoas] }); for (const [u, v] of Object.entries(p)) this.presenca.set(u, v as any); this.mudou(); }
    } catch (e) { this.trata(e); }
  }
  private trata(e: unknown) { if (e instanceof ErroApi && e.status === 401 && lerToken()) void this.sair("Sua sessão terminou. Entre de novo."); }
  private esqueceEspaco(s: string) { this.esp.delete(s); this.fila = this.fila.filter((o) => o.s !== s); void kv.apagar("esp:" + s); this.salvar(); }

  sincronizar(): Promise<void> {
    return (this.sincronizando ??= (async () => {
      try {
        const desde = Object.fromEntries([...this.esp].map(([s, e]) => [s, e.seq]));
        const r = await api("POST", "/api/sincronizar", { desde });
        for (const [s, x] of Object.entries<any>(r.espacos)) {
          let e = this.esp.get(s);
          if (!e || x.cheio) { const antigas = e?.antigas; e = this.novoEsp(); if (antigas) e.antigas = antigas; this.esp.set(s, e); }
          this.aplica(e, x.e); e.seq = Math.max(e.seq, x.seq);
          this.marca(s);
        }
        this.carregado = true; this.mudou();
      } finally { this.sincronizando = null; }
    })());
  }
  private aplica(e: Espaco, l: any[]) {
    for (const x of l) {
      const a = e.srv.get(x.id);
      if (a && a.seq > x.seq) continue;
      if (x.x) { e.srv.delete(x.id); e.antigas.delete(x.id); } else { e.srv.set(x.id, x); if (e.antigas.has(x.id)) e.antigas.set(x.id, x); }
    }
    e.sujo = true;
  }

  /* ---------- tempo real ---------- */
  private conectar() {
    this.desligar();
    const t = lerToken(); if (!t) return;
    const ws = new WebSocket(SERVIDOR.replace(/^http/, "ws") + "/ws", ["combinado", t]);
    this.ws = ws;
    ws.onopen = () => {
      this.ligado = true; this.mudou();
      if (!this.visivel) ws.send('{"t":"vis","v":false}');
      if (this.tentativa) void this.atualizar(); // voltou de uma queda: busca o que perdeu
      this.tentativa = 0; void this.enviar();
      this.batida = setInterval(() => { try { ws.send("ping"); } catch {} }, 40000);
    };
    ws.onmessage = (m) => { if (m.data !== "pong") try { this.evento(JSON.parse(String(m.data))); } catch (e) { console.warn(e); } };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.batida); this.ws = null; if (this.ligado) { this.ligado = false; this.mudou(); }
      this.tentativa++;
      if (lerToken()) this.religar = setTimeout(() => this.conectar(), Math.min(30000, 800 * 2 ** Math.min(6, this.tentativa)) * (0.7 + Math.random() * 0.6));
    };
  }
  private desligar() { clearTimeout(this.religar); clearInterval(this.batida); const w = this.ws; this.ws = null; this.ligado = false; try { w?.close(); } catch {} }
  /** Voltou a internet ou o app veio para a frente. */
  acordar() { if (!lerToken()) return; if (!this.ws || this.ws.readyState > 1) { this.tentativa = 1; this.conectar(); } else { this.falhas = 0; void this.enviar(); } }
  visibilidade(v: boolean) { this.visivel = v; if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: "vis", v })); if (v) this.acordar(); }
  digitei(s: string, c: string) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: "dig", s, c })); }

  private evento(ev: any) {
    switch (ev.t) {
      case "mud": {
        const e = this.esp.get(ev.s);
        if (!e || ev.antes > e.seq) { void this.sincronizar().catch(() => {}); return; }
        this.aplica(e, ev.e); e.seq = Math.max(e.seq, ev.seq); this.marca(ev.s);
        for (const x of ev.e) if (x.type === "mensagem" && x.d) this.digitando.get(ev.s + x.d.canal)?.delete(x.d.por);
        break;
      }
      case "entrou": void this.sincronizar().catch(() => {}); return;
      case "saiu": this.esqueceEspaco(ev.s); break;
      case "prefs": this.prefs = { ...PREFS, ...ev.p }; this.salvar(); break;
      case "pres": this.presenca.set(ev.u, ev.p); break;
      case "dig": {
        const k = ev.s + ev.c, m = this.digitando.get(k) ?? new Map(); m.set(ev.u, Date.now()); this.digitando.set(k, m);
        setTimeout(() => { if (Date.now() - (m.get(ev.u) ?? 0) > 3900) { m.delete(ev.u); this.mudou(); } }, 4000);
        break;
      }
      case "aviso":
        if (ev.n.kind !== "mensagem") this.avisos = [ev.n, ...this.avisos.filter((a) => a.id !== ev.n.id)].slice(0, 80);
        this.aoAviso(ev.n, ev.quieto); this.salvar(); break;
      case "lidas": this.avisos = this.avisos.map((a) => (!ev.ids || ev.ids.includes(a.id) ? { ...a, lido: true } : a)); this.salvar(); break;
    }
    this.mudou();
  }

  /* ---------- escrita com fila ---------- */
  op(s: string, ...ops: Op[]) {
    const e = this.esp.get(s); if (!e) return;
    for (const o of ops) {
      if (o.k === "set" && o.base === undefined) o.base = e.srv.get(o.id)?.seq ? e.seq : undefined;
      const ult = this.fila[this.fila.length - 1];
      // Junta edições seguidas do mesmo item ainda não enviadas (economiza rede ao arrastar, digitar, etc.)
      if (o.k === "set" && ult?.k === "set" && ult.s === s && ult.id === o.id && !this.enviando && !("status" in ult.d) && !("status" in o.d)) { ult.d = { ...ult.d, ...o.d }; continue; }
      this.fila.push({ ...o, op: Crypto.randomUUID(), s, t: Date.now() });
    }
    e.sujo = true; void kv.gravar("fila", JSON.stringify(this.fila)); this.mudou();
    void this.enviar();
  }
  async enviar() {
    if (this.enviando || !this.fila.length || !lerToken()) return;
    this.enviando = true;
    try {
      while (this.fila.length) {
        const s = this.fila[0].s, lote: OpFila[] = [];
        for (const o of this.fila) { if (o.s !== s || lote.length >= 40) break; lote.push(o); }
        const e = this.esp.get(s);
        try {
          const r = await api("POST", `/api/e/${s}/ops`, { ops: lote.map(({ s: _s, t: _t, ...o }) => o) });
          this.falhas = 0; this.fila = this.fila.slice(lote.length);
          if (e) { this.aplica(e, r.e); if (r.antes <= e.seq) e.seq = Math.max(e.seq, r.seq); e.sujo = true; }
          for (const x of r.res) {
            if (!x.ok) this.avisar(x.err, "erro");
            else if (x.conf?.length) this.avisar("Outra pessoa mudou a mesma informação enquanto você editava. Ficou a sua versão; a anterior está no histórico da tarefa.", "info");
          }
        } catch (er) {
          if (er instanceof ErroApi && er.status && er.status !== 429 && er.status < 500 && er.status !== 401) { this.fila = this.fila.slice(lote.length); this.avisar(er.message, "erro"); if (er.status === 403) void this.atualizar(); }
          else { this.trata(er); clearTimeout(this.reenvio); this.reenvio = setTimeout(() => void this.enviar(), Math.min(30000, 2500 * 2 ** this.falhas++)); break; }
          if (e) e.sujo = true;
        }
        await kv.gravar("fila", JSON.stringify(this.fila)); this.marca(s); this.mudou();
      }
    } finally { this.enviando = false; }
  }
  async definirPrefs(p: Partial<Prefs>) {
    this.prefs = { ...this.prefs, ...p }; this.mudou(); this.salvar();
    try { await api("PATCH", "/api/prefs", p); } catch (e) { if (e instanceof ErroApi && e.status) this.trata(e); }
  }
  async lerAvisos(ids: string[] | null) {
    this.avisos = this.avisos.map((a) => (!ids || ids.includes(a.id) ? { ...a, lido: true } : a)); this.mudou();
    await api("POST", "/api/avisos/lidos", { ids }).catch(() => {});
  }
  async maisMensagens(s: string, canal: string, antes: number) {
    const r: Ent[] = await api("GET", `/api/e/${s}/historico?canal=${canal}&antes=${antes}`);
    const e = this.esp.get(s); if (e) { for (const m of r) if (!e.srv.has(m.id)) e.antigas.set(m.id, m); e.sujo = true; this.mudou(); }
    return r.length;
  }
  guardaArquivo(s: string, a: Ent) { const e = this.esp.get(s); if (e) { this.aplica(e, [a]); this.mudou(); } }
  trocaEu(eu: Eu) { this.eu = eu; this.salvar(); this.mudou(); }

  /* ---------- salvar no aparelho ---------- */
  private aSalvar = new Set<string>();
  private marca(s: string) { this.aSalvar.add(s); this.salvar(); }
  private salvar() {
    clearTimeout(this.salvarT);
    this.salvarT = setTimeout(async () => {
      if (!this.eu) return;
      const l = [...this.aSalvar]; this.aSalvar.clear();
      try {
        for (const s of l) { const e = this.esp.get(s); if (e) await kv.gravar("esp:" + s, JSON.stringify({ seq: e.seq, e: [...e.srv.values()] })); }
        await kv.gravar("meta", JSON.stringify({ eu: this.eu, prefs: this.prefs, avisos: this.avisos, passe: this.passe, espacos: [...this.esp.keys()] }));
      } catch (e) { console.warn("não deu para salvar o cache", e); }
    }, 500);
  }
  tamanhoCache() { let n = 0; for (const e of this.esp.values()) n += JSON.stringify([...e.srv.values()]).length; return n; }
  async limparCache() { if (this.fila.length) throw new Error("Há mudanças esperando internet. Conecte-se antes de limpar."); for (const s of this.esp.keys()) await kv.apagar("esp:" + s); this.esp.clear(); await this.atualizar(); }

  /* ---------- leitura ---------- */
  private vista(s: string): Espaco | undefined {
    const e = this.esp.get(s); if (!e) return;
    if (e.sujo) {
      e.v = new Map([...e.antigas, ...e.srv]);
      for (const o of this.fila) if (o.s === s) this.local(e.v, o);
      e.tipos = null; e.sujo = false;
    }
    return e;
  }
  /** Aplica uma operação da fila por cima do que o servidor já confirmou. */
  private local(v: Map<string, Ent>, o: OpFila) {
    const eu = this.eu!.id;
    if (o.k === "new") { if (!v.has(o.id)) v.set(o.id, { id: o.id, type: o.type, seq: 0, upd: o.t, pend: true, d: { ...structuredCloneSeguro(PADRAO[o.type]), ...o.d, por: eu, em: o.t } }); return; }
    if (o.k === "read") { v.set(`l_${o.ch}_${eu}`, { id: `l_${o.ch}_${eu}`, type: "leitura", seq: 0, upd: o.t, d: { canal: o.ch, uid: eu, at: o.at } }); return; }
    const a = v.get(o.id); if (!a) return;
    if (o.k === "del") { if (a.type === "mensagem") v.set(o.id, { ...a, d: { ...a.d, texto: "", arquivos: [], apagada: true } }); else v.delete(o.id); return; }
    const d = { ...a.d };
    if (o.k === "pegar") { if (d.resp.length) return; d.resp = [eu]; d.livre = true; }
    else     if (o.k === "react") { const l: string[] = (d.rx?.[o.emoji] ?? []).filter((u: string) => u !== eu); if (o.on) l.push(eu); d.rx = { ...d.rx, [o.emoji]: l }; if (!l.length) delete d.rx[o.emoji]; }
    else {
      for (const [k, x] of Object.entries<any>(o.d)) {
        const [p, q] = k.split(".");
        if (q) { d[p] = { ...d[p] }; if (x === null) delete d[p][q]; else d[p][q] = x; } else d[p] = x;
      }
      if (a.type === "tarefa") {
        if ("lixo" in o.d) d.lixo = o.d.lixo ? o.t : null;
        if (o.d.status === "concluida") {
          const meta = v.get("espaco")?.d, m = v.get(eu)?.d;
          if (d.exigeAprov && meta?.tipo === "grupo" && NIVEL[(m?.papel ?? "membro") as "membro"] < 3) d.status = "aguardando";
          else { d.feitoEm = o.t; d.feitoPor = a.d.enviadoPor ?? eu; }
        }
      }
    }
    v.set(o.id, { ...a, d, pend: true });
  }
  lista<D = any>(s: string, tipo: Tipo): Ent<D>[] {
    const e = this.vista(s); if (!e) return [];
    if (!e.tipos) { e.tipos = new Map(); for (const x of e.v.values()) { const l = e.tipos.get(x.type); if (l) l.push(x); else e.tipos.set(x.type, [x]); } }
    return (e.tipos.get(tipo) ?? VAZIO) as Ent<D>[];
  }
  pega<D = any>(s: string, id: string): Ent<D> | undefined { return this.vista(s)?.v.get(id); }
  espacos(): EspacoRef[] {
    const out: EspacoRef[] = [];
    for (const id of this.esp.keys()) {
      const meta = this.pega<MetaEspaco>(id, "espaco")?.d, eu = this.eu && this.pega<Membro>(id, this.eu.id)?.d;
      if (!meta || !eu) continue;
      const outro = meta.tipo === "privada" ? this.lista<Membro>(id, "membro").find((m) => m.id !== eu.uid)?.d : undefined;
      out.push({ id, meta, eu, outro, nome: outro?.nome ?? meta.nome });
    }
    return out;
  }
  espaco(id: string) { return this.espacos().find((e) => e.id === id); }
  pessoal() { return this.espacos().find((e) => e.meta.tipo === "pessoal")?.id; }
  membros(s: string) { return this.lista<Membro>(s, "membro").map((m) => m.d).filter((m) => !m.saiu); }
  membro(s: string, u: string | null | undefined): Membro { return (u && this.pega<Membro>(s, u)?.d) || { uid: u ?? "", nome: "Alguém", usuario: "", foto: null, papel: "membro", entrou: 0 }; }
  nivel(s: string) { const e = this.eu && this.pega<Membro>(s, this.eu.id)?.d; return e ? NIVEL[e.papel] : 0; }
  /** Todas as tarefas vivas de todos os espaços. */
  tarefas(): { s: string; e: Ent<Tarefa> }[] {
    const out: { s: string; e: Ent<Tarefa> }[] = [];
    for (const s of this.esp.keys()) for (const e of this.lista<Tarefa>(s, "tarefa")) if (!e.d.lixo && !e.d.arquivada) out.push({ s, e });
    return out;
  }
  caminho(s: string, p: string | null): Ent<Pasta>[] { const out: Ent<Pasta>[] = []; for (let i = 0; p && i < 12; i++) { const x = this.pega<Pasta>(s, p); if (!x) break; out.unshift(x); p = x.d.pai; } return out; }
  naoLidas(s: string, canal: string) {
    const eu = this.eu?.id, l = this.pega(s, `l_${canal}_${eu}`)?.d.at ?? this.pega<Membro>(s, eu ?? "")?.d.entrou ?? 0;
    let n = 0; for (const m of this.lista(s, "mensagem")) if (m.d.canal === canal && m.d.por !== eu && m.d.em > l && !m.d.apagada) n++;
    return n;
  }
  totalNaoLidas() { let n = 0; for (const s of this.esp.keys()) for (const c of this.lista(s, "canal")) n += this.naoLidas(s, c.id); return n; }
  urlArquivo(s: string, id: string, baixar?: boolean) { return `${SERVIDOR}/api/arquivos/${s}/${id}?p=${encodeURIComponent(this.passe)}${baixar ? "&baixar=1" : ""}`; }
  urlFoto(id: string) { return `${SERVIDOR}/api/fotos/${id}`; }
  usoArquivos(s: string) { return this.lista<Arq>(s, "arquivo").reduce((n, a) => n + a.d.tam, 0); }
}
const VAZIO: Ent[] = [];
const structuredCloneSeguro = (x: any) => JSON.parse(JSON.stringify(x ?? {}));

export const loja = new Loja();
/** Lê algo da loja e redesenha quando ela muda. */
export function useLoja<T>(f: (l: Loja) => T, deps: any[] = []): T {
  const v = useSyncExternalStore(loja.assinar, loja.ler, loja.ler);
  return useMemo(() => f(loja), [v, ...deps]);
}
