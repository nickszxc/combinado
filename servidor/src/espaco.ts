import { DurableObject } from "cloudflare:workers";
import { Erro, NIVEL, type Ent, type EntFio, type Env, type Notif, type NotifTipo, type Op, type OpRes, type Papel, type Tipo } from "./tipos";
import { limpar, PADRAO, PAPEL_NOME, PONTOS } from "./regras";
import { proximoDaVez, proximoPrazo } from "./recorrencia";
import { aleatorio, novoId } from "./util";

export interface Pessoa { uid: string; nome: string; usuario: string; foto: string | null }
interface Linha { [k: string]: SqlStorageValue; id: string; type: string; seq: number; upd: number; del: number; d: string; fv: string }

const DIA = 86400e3;
const MAX_ESPACO = 300 * 1024 * 1024;
const MAX_MEMBROS = 60;

/**
 * Um objeto por grupo (ou espaço pessoal, ou conversa privada).
 * É a única porta para os dados: toda leitura e escrita passa pelas checagens daqui.
 */
export class Espaco extends DurableObject<Env> {
  sql: SqlStorage;
  private membros = new Map<string, any>();
  private pastas = new Map<string, any>();
  private meta: any = null;
  private seq = 0;
  // Acumulados durante um lote de operações:
  private mudou = new Map<string, Ent | { id: string; type: Tipo; seq: number; del: true; visto: Set<string> }>();
  private avisos: { para: string[]; n: Omit<Notif, "id" | "at" | "space"> }[] = [];
  private depois: (() => Promise<unknown>)[] = [];

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS ent (
        id TEXT PRIMARY KEY, type TEXT NOT NULL, seq INTEGER NOT NULL, upd INTEGER NOT NULL, del INTEGER NOT NULL DEFAULT 0,
        ref TEXT, at INTEGER, d TEXT NOT NULL, fv TEXT NOT NULL DEFAULT '{}');
      CREATE INDEX IF NOT EXISTS ent_seq ON ent(seq);
      CREATE INDEX IF NOT EXISTS ent_tipo ON ent(type, ref, at);
      CREATE TABLE IF NOT EXISTS timer (ent TEXT NOT NULL, at INTEGER NOT NULL, tipo TEXT NOT NULL, x INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS timer_at ON timer(at);
      CREATE INDEX IF NOT EXISTS timer_ent ON timer(ent);
    `);
    this.recarregar();
  }

  /* ================= armazenamento ================= */
  private recarregar() {
    this.membros.clear(); this.pastas.clear(); this.meta = null;
    for (const r of this.sql.exec<Linha>("SELECT * FROM ent WHERE type IN ('membro','pasta','espaco') AND del=0")) {
      const d = JSON.parse(r.d);
      if (r.type === "membro") this.membros.set(r.id, d);
      else if (r.type === "pasta") this.pastas.set(r.id, d);
      else this.meta = d;
    }
    this.seq = this.sql.exec<{ m: number }>("SELECT COALESCE(MAX(seq),0) AS m FROM ent").one().m;
  }
  private linha(id: string) { return this.sql.exec<Linha>("SELECT * FROM ent WHERE id=?", id).toArray()[0]; }
  private pega(id: string, tipo?: Tipo): (Ent & { fv: any }) | null {
    const r = this.linha(id);
    if (!r || r.del || (tipo && r.type !== tipo)) return null;
    return { id: r.id, type: r.type as Tipo, seq: r.seq, upd: r.upd, d: JSON.parse(r.d), fv: JSON.parse(r.fv) };
  }
  private grava(id: string, type: Tipo, d: any, campos: string[] = [], fv: any = {}) {
    const seq = ++this.seq, upd = Date.now();
    for (const c of campos) fv[c] = [seq, this.autor];
    const ref = d.tarefa && type !== "mensagem" ? d.tarefa : d.canal ?? null;
    this.sql.exec(
      `INSERT INTO ent (id,type,seq,upd,del,ref,at,d,fv) VALUES (?,?,?,?,0,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET seq=excluded.seq, upd=excluded.upd, del=0, ref=excluded.ref, at=excluded.at, d=excluded.d, fv=excluded.fv`,
      id, type, seq, upd, ref, d.em ?? upd, JSON.stringify(d), JSON.stringify(fv));
    if (type === "membro") this.membros.set(id, d);
    if (type === "pasta") this.pastas.set(id, d);
    if (type === "espaco") this.meta = d;
    if (type === "tarefa") this.cronometrar(id, d);
    const e: Ent = { id, type, seq, upd, d };
    this.mudou.set(id, e);
    return e;
  }
  private apaga(e: Ent) {
    const visto = new Set([...this.membros.keys()].filter((u) => this.ve(u, e)));
    const seq = ++this.seq;
    this.sql.exec("UPDATE ent SET del=1, seq=?, upd=?, d='{}', fv='{}' WHERE id=?", seq, Date.now(), e.id);
    this.sql.exec("DELETE FROM timer WHERE ent=?", e.id);
    if (e.type === "pasta") this.pastas.delete(e.id);
    if (e.type === "arquivo") this.depois.push(() => this.env.ARQUIVO.getByName(e.id).apagar());
    this.mudou.set(e.id, { id: e.id, type: e.type, seq, del: true, visto });
  }
  private filhos(type: Tipo, ref: string) {
    return this.sql.exec<Linha>("SELECT * FROM ent WHERE type=? AND ref=? AND del=0", type, ref).toArray()
      .map((r) => ({ id: r.id, type: r.type as Tipo, seq: r.seq, upd: r.upd, d: JSON.parse(r.d), fv: JSON.parse(r.fv) }));
  }
  private tarefas() {
    return this.sql.exec<Linha>("SELECT * FROM ent WHERE type='tarefa' AND del=0").toArray()
      .map((r) => ({ id: r.id, type: "tarefa" as Tipo, seq: r.seq, upd: r.upd, d: JSON.parse(r.d), fv: JSON.parse(r.fv) }));
  }

  /* ================= permissões ================= */
  private ativo(uid: string) { const m = this.membros.get(uid); return m && !m.saiu ? m : null; }
  private nivel(uid: string) { const m = this.ativo(uid); return m ? NIVEL[m.papel as Papel] : 0; }
  private exige(uid: string, n: number, oque: string) {
    if (this.nivel(uid) < n) throw new Erro(403, `Só ${n === 4 ? "o dono" : n === 3 ? "administradores" : "moderadores e administradores"} podem ${oque}.`);
  }
  private vePasta(uid: string, pid: string | null): boolean {
    const n = this.nivel(uid);
    for (let i = 0; pid && i < 40; i++) {
      const p = this.pastas.get(pid);
      if (!p) return true;
      if (n < NIVEL.admin && p.por !== uid) {
        if (p.ver === "mods" && n < NIVEL.moderador) return false;
        if (p.ver === "lista" && !p.lista.includes(uid)) return false;
      }
      pid = p.pai;
    }
    return true;
  }
  private veTarefa(uid: string, d: any) { return this.vePasta(uid, d.pasta) || d.resp.includes(uid) || d.por === uid; }
  private ve(uid: string, e: Ent): boolean {
    if (!this.ativo(uid)) return false;
    const d = e.d;
    if (e.type === "pasta") return this.vePasta(uid, e.id);
    if (e.type === "tarefa") return this.veTarefa(uid, d);
    if (e.type === "leitura") return !d.priv || d.uid === uid;
    const tid = d.tarefa;
    if (tid && ["comentario", "atividade", "arquivo", "feito"].includes(e.type)) {
      const t = this.pega(tid, "tarefa");
      if (t) { if (!this.veTarefa(uid, t.d)) return false; }
      else if (e.type === "atividade" && this.nivel(uid) < NIVEL.moderador && d.por !== uid) return false;
    }
    if (d.pasta && (e.type === "arquivo" || e.type === "atividade")) return this.vePasta(uid, d.pasta);
    return true;
  }
  /** Por padrão só a moderação dá valor às tarefas, para ninguém criar uma de 500 pontos para si. */
  private podePontuar(uid: string) { return this.meta.tipo !== "grupo" || this.meta.pontosLivres || this.nivel(uid) >= NIVEL.moderador; }
  private podeEditarTarefa(uid: string, d: any) {
    return this.meta.edicaoLivre || this.nivel(uid) >= NIVEL.moderador || d.por === uid || d.resp.includes(uid);
  }

  /* ================= leitura ================= */
  private exigeMembro(uid: string) { if (!this.meta || !this.ativo(uid)) throw new Erro(403, "Você não participa deste espaço."); }

  sincronizar(uid: string, desde: number): { fora: true } | { seq: number; cheio: boolean; e: EntFio[] } {
    if (!this.meta || !this.ativo(uid)) return { fora: true };
    const cheio = !desde || desde > this.seq;
    let linhas: Linha[];
    if (cheio) {
      linhas = this.sql.exec<Linha>("SELECT * FROM ent WHERE del=0 AND type NOT IN ('mensagem','atividade','feito')").toArray();
      for (const c of linhas.filter((l) => l.type === "canal"))
        linhas.push(...this.sql.exec<Linha>("SELECT * FROM ent WHERE type='mensagem' AND ref=? AND del=0 ORDER BY at DESC LIMIT 120", c.id).toArray());
      linhas.push(...this.sql.exec<Linha>("SELECT * FROM ent WHERE type='atividade' AND del=0 ORDER BY seq DESC LIMIT 300").toArray());
      linhas.push(...this.sql.exec<Linha>("SELECT * FROM ent WHERE type='feito' AND del=0 AND upd>? ", Date.now() - 400 * DIA).toArray());
    } else linhas = this.sql.exec<Linha>("SELECT * FROM ent WHERE seq>? ORDER BY seq", desde).toArray();
    const e: EntFio[] = [];
    for (const l of linhas) {
      const ent: Ent = { id: l.id, type: l.type as Tipo, seq: l.seq, upd: l.upd, d: JSON.parse(l.d) };
      if (!l.del && this.ve(uid, ent)) e.push(ent);
      else if (!cheio) e.push({ id: l.id, type: ent.type, seq: l.seq, x: 1 });
    }
    return { seq: this.seq, cheio, e };
  }
  historico(uid: string, canal: string, antes: number): EntFio[] {
    this.exigeMembro(uid);
    return this.sql.exec<Linha>("SELECT * FROM ent WHERE type='mensagem' AND ref=? AND del=0 AND at<? ORDER BY at DESC LIMIT 60", canal, antes)
      .toArray().map((l) => ({ id: l.id, type: "mensagem", seq: l.seq, upd: l.upd, d: JSON.parse(l.d) }));
  }
  buscar(uid: string, q: string): EntFio[] {
    this.exigeMembro(uid);
    const termo = semAcento(q);
    const out: EntFio[] = [];
    for (const l of this.sql.exec<Linha>("SELECT * FROM ent WHERE type IN ('mensagem','comentario') AND del=0 ORDER BY at DESC LIMIT 8000")) {
      const e: Ent = { id: l.id, type: l.type as Tipo, seq: l.seq, upd: l.upd, d: JSON.parse(l.d) };
      if (!e.d.apagada && semAcento(e.d.texto).includes(termo) && this.ve(uid, e)) out.push(e);
      if (out.length >= 50) break;
    }
    return out;
  }
  veArquivo(uid: string, fid: string) {
    if (!this.meta || !this.ativo(uid)) return null;
    const f = this.pega(fid, "arquivo");
    return f && this.ve(uid, f) ? (f.d as { nome: string; mime: string }) : null;
  }
  resumo() {
    return this.meta && { nome: this.meta.nome as string, desc: this.meta.desc as string, icone: this.meta.icone as string, cor: this.meta.cor as string, tipo: this.meta.tipo as string,
      membros: [...this.membros.values()].filter((m) => !m.saiu).length };
  }
  papel(uid: string): Papel | null { return this.ativo(uid)?.papel ?? null; }

  /* ================= ciclo de vida ================= */
  async criar(sid: string, tipo: "pessoal" | "grupo" | "privada", info: any, pessoas: Pessoa[]) {
    if (this.meta) return;
    await this.ctx.storage.put("sid", sid);
    const agora = Date.now(), dono = pessoas[0];
    this.grava("espaco", "espaco", {
      tipo, nome: "", desc: "", icone: "account-group-outline", cor: "mata", jogo: true, edicaoLivre: true, pontosLivres: false,
      ...(tipo === "grupo" ? limpar("espaco", info, true) : info), dono: dono.uid, criado: agora,
    });
    pessoas.forEach((p, i) => this.grava(p.uid, "membro", { ...p, papel: tipo === "privada" || i === 0 ? "dono" : "membro", entrou: agora }));
    if (tipo !== "pessoal") this.grava("geral", "canal", { ...PADRAO.canal, nome: "Geral", por: dono.uid, em: agora });
    if (tipo === "grupo") this.atividade(dono.uid, "criou o grupo", {});
    await this.env.DB.batch(pessoas.map((p, i) => this.env.DB.prepare("INSERT OR REPLACE INTO participacoes VALUES (?,?,?,?,?)")
      .bind(p.uid, sid, tipo, tipo === "privada" || i === 0 ? "dono" : "membro", agora)));
    this.sid = sid;
    this.mudou.clear();
    for (const p of pessoas) this.ctx.waitUntil(this.env.USUARIO.getByName(p.uid).mandar({ t: "entrou", s: sid }));
  }
  private sid = "";
  private async meuId() { return (this.sid ||= (await this.ctx.storage.get<string>("sid"))!); }

  async entrar(p: Pessoa) {
    if (!this.meta || this.meta.tipo !== "grupo") throw new Erro(404, "Esse grupo não existe mais.");
    if (this.ativo(p.uid)) return;
    if ([...this.membros.values()].filter((m) => !m.saiu).length >= MAX_MEMBROS) throw new Erro(409, `O grupo já está cheio (${MAX_MEMBROS} pessoas).`);
    const sid = await this.meuId();
    const antes = this.seq;
    this.grava(p.uid, "membro", { ...p, papel: "membro", entrou: Date.now() });
    this.atividade(p.uid, "entrou no grupo", {});
    this.avisa(this.gestores(NIVEL.admin, p.uid), "alteracao", `${p.nome} entrou no grupo`, this.meta.nome, `/e/${sid}`);
    await this.env.DB.prepare("INSERT OR REPLACE INTO participacoes VALUES (?,?,'grupo','membro',?)").bind(p.uid, sid, Date.now()).run();
    await this.entregar(antes);
    await this.env.USUARIO.getByName(p.uid).mandar({ t: "entrou", s: sid });
  }
  async atualizarPerfil(p: Pessoa) {
    const m = this.membros.get(p.uid);
    if (!m) return;
    const antes = this.seq;
    this.grava(p.uid, "membro", { ...m, ...p });
    await this.entregar(antes);
  }
  /** Conta excluída: sai do espaço, passa a posse adiante e vira "Conta excluída" no histórico. */
  async esquecer(uid: string) {
    const m = this.membros.get(uid);
    if (!m || !this.meta) return;
    const outros = [...this.membros.entries()].filter(([u, x]) => u !== uid && !x.saiu);
    if (this.meta.tipo === "pessoal" || !outros.length) return this.destruir();
    const antes = this.seq;
    if (this.meta.tipo === "grupo" && m.papel === "dono" && !m.saiu) {
      const [novo] = outros.sort((a, b) => NIVEL[b[1].papel as Papel] - NIVEL[a[1].papel as Papel] || a[1].entrou - b[1].entrou);
      await this.passarPosse(novo[0]);
    }
    if (!m.saiu) this.desligar(uid);
    this.grava(uid, "membro", { uid, nome: "Conta excluída", usuario: "", foto: null, papel: "membro", entrou: m.entrou, saiu: Date.now() });
    await this.entregar(antes);
  }
  async destruir() {
    const sid = await this.meuId();
    const pessoas = [...this.membros.keys()];
    const arqs = this.sql.exec<{ id: string }>("SELECT id FROM ent WHERE type='arquivo' AND del=0").toArray();
    await this.env.DB.batch([
      this.env.DB.prepare("DELETE FROM participacoes WHERE space_id=?").bind(sid),
      this.env.DB.prepare("DELETE FROM convites WHERE space_id=?").bind(sid),
    ]);
    await Promise.allSettled(arqs.map((a) => this.env.ARQUIVO.getByName(a.id).apagar()));
    await Promise.allSettled(pessoas.map((u) => this.env.USUARIO.getByName(u).mandar({ t: "saiu", s: sid })));
    await this.ctx.storage.deleteAlarm();
    this.sql.exec("DELETE FROM ent; DELETE FROM timer;");
    await this.ctx.storage.delete("sid");
    this.recarregar();
  }
  async excluirGrupo(uid: string) {
    this.exigeMembro(uid);
    if (this.meta.tipo !== "grupo") throw new Erro(400, "Este espaço não pode ser excluído.");
    this.exige(uid, NIVEL.dono, "excluir o grupo");
    await this.destruir();
  }
  async transferir(uid: string, para: string) {
    this.exigeMembro(uid);
    if (this.meta.tipo !== "grupo") throw new Erro(400, "Este espaço não tem dono para transferir.");
    this.exige(uid, NIVEL.dono, "transferir o grupo");
    if (!this.ativo(para) || para === uid) throw new Erro(400, "Escolha outro participante do grupo.");
    const antes = this.seq;
    this.grava(uid, "membro", { ...this.membros.get(uid), papel: "admin" });
    await this.env.DB.prepare("UPDATE participacoes SET papel='admin' WHERE user_id=? AND space_id=?").bind(uid, await this.meuId()).run();
    await this.passarPosse(para);
    this.atividade(uid, "passou o grupo para " + this.membros.get(para).nome, {});
    this.avisa([para], "alteracao", `Agora o grupo é seu`, `${this.membros.get(uid).nome} passou “${this.meta.nome}” para você.`, `/e/${await this.meuId()}`);
    await this.entregar(antes);
  }
  private async passarPosse(para: string) {
    this.grava(para, "membro", { ...this.membros.get(para), papel: "dono" });
    this.grava("espaco", "espaco", { ...this.meta, dono: para });
    await this.env.DB.prepare("UPDATE participacoes SET papel='dono' WHERE user_id=? AND space_id=?").bind(para, await this.meuId()).run();
  }
  async sair(uid: string) {
    this.exigeMembro(uid);
    if (this.meta.tipo !== "grupo") throw new Erro(400, "Não dá para sair deste espaço.");
    if (this.ativo(uid).papel === "dono") throw new Erro(409, "Você é o dono. Passe o grupo para outra pessoa antes de sair, ou exclua o grupo.");
    const antes = this.seq;
    this.atividade(uid, "saiu do grupo", {});
    this.desligar(uid);
    await this.entregar(antes);
  }
  private desligar(uid: string) {
    const m = this.membros.get(uid);
    this.grava(uid, "membro", { ...m, papel: "membro", saiu: Date.now() });
    for (const t of this.tarefas()) {
      if (!t.d.resp.includes(uid) && !t.d.roda.includes(uid)) continue;
      if (t.d.status === "concluida" || t.d.status === "cancelada") continue;
      const roda = t.d.roda.filter((u: string) => u !== uid);
      let resp = t.d.resp.filter((u: string) => u !== uid);
      if (!resp.length && roda.length) {
        const px = proximoDaVez(t.d.roda, uid, new Set(roda));
        if (px) resp = [px];
      }
      this.grava(t.id, "tarefa", { ...t.d, resp, roda }, ["resp", "roda"], t.fv);
    }
    this.depois.push(async () => {
      const sid = await this.meuId();
      await this.env.DB.prepare("DELETE FROM participacoes WHERE user_id=? AND space_id=?").bind(uid, sid).run();
      await this.env.USUARIO.getByName(uid).mandar({ t: "saiu", s: sid });
    });
  }

  /* ================= escrita ================= */
  async operar(uid: string, ops: Op[]): Promise<{ res: OpRes[]; seq: number; antes: number; e: EntFio[] } | { fora: true }> {
    if (!this.meta || !this.ativo(uid)) return { fora: true };
    await this.meuId();
    this.autor = uid;
    const antes = this.seq;
    const res: OpRes[] = [];
    for (const o of ops) {
      const marca = { m: new Map(this.mudou), a: this.avisos.length, d: this.depois.length };
      try {
        const conf = this.ctx.storage.transactionSync(() => this.aplicar(uid, o));
        res.push({ op: o.op, ok: true, ...(conf?.length ? { conf } : {}) });
      } catch (err) {
        this.recarregar();
        this.mudou = marca.m; this.avisos.length = marca.a; this.depois.length = marca.d;
        if (!(err instanceof Erro)) console.error("op", err);
        res.push({ op: o.op, ok: false, perm: true, err: err instanceof Erro ? err.message : "Não deu para salvar essa alteração." });
      }
    }
    const e = [...this.mudou.values()].map((x) => this.fio(uid, x));
    await this.entregar(antes, uid);
    return { res, seq: this.seq, antes, e };
  }

  private aplicar(uid: string, o: Op): string[] | void {
    if (!this.ativo(uid)) throw new Erro(403, "Você não participa deste espaço.");
    if (o.k === "new") return this.criarEnt(uid, o);
    if (o.k === "read") return this.lerCanal(uid, o as any);
    const e = this.pega((o as any).id);
    if (!e || !this.ve(uid, e)) {
      if (o.k === "del") return; // já tinha sumido: nada a fazer
      throw new Erro(404, "Esse item foi apagado por outra pessoa.");
    }
    if (o.k === "react") return this.reagir(uid, e, o);
    if (o.k === "pegar") return this.pegarTarefa(uid, e);
    if (o.k === "del") return this.excluirEnt(uid, e);
    if (o.k === "set") return this.editar(uid, e, limpar(e.type, o.d, false), Number(o.base) || 0);
    throw new Erro(400, "Operação desconhecida.");
  }

  private criarEnt(uid: string, o: Extract<Op, { k: "new" }>) {
    if (typeof o.id !== "string" || !/^[a-z]_[\w-]{8,40}$/.test(o.id)) throw new Erro(400, "Identificador inválido.");
    if (!PADRAO[o.type]) throw new Erro(400, "Tipo inválido.");
    if (this.linha(o.id)) return; // reenvio da mesma operação depois de queda de internet
    const agora = Date.now();
    const d = { ...structuredClone(PADRAO[o.type]), ...limpar(o.type, o.d, true), por: uid, em: agora } as any;
    const eu = this.membros.get(uid), sid = this.sid;
    const grupo = this.meta.tipo === "grupo";
    switch (o.type) {
      case "pasta":
        if (!this.meta.edicaoLivre) this.exige(uid, NIVEL.moderador, "criar pastas");
        this.validaPai(uid, o.id, d.pai);
        d.lista = this.soMembros(d.lista);
        this.grava(o.id, "pasta", d);
        this.atividade(uid, `criou a pasta “${d.nome}”`, { pasta: o.id });
        return;
      case "etiqueta":
        if (!this.meta.edicaoLivre) this.exige(uid, NIVEL.moderador, "criar etiquetas");
        this.grava(o.id, "etiqueta", d);
        return;
      case "canal":
        if (!grupo) throw new Erro(400, "Canais só existem em grupos.");
        this.exige(uid, NIVEL.moderador, "criar canais");
        this.grava(o.id, "canal", d);
        this.atividade(uid, `criou o canal “${d.nome}”`, {});
        return;
      case "tarefa": {
        if (d.pasta && (!this.pastas.has(d.pasta) || !this.vePasta(uid, d.pasta))) d.pasta = null;
        d.resp = this.soMembros(d.resp); d.roda = this.soMembros(d.roda);
        if (d.roda.length && !d.resp.length) d.resp = [d.roda[0]];
        const querFeita = d.status === "concluida";
        if (querFeita || d.status === "aguardando") d.status = "pendente";
        d.lixo = null; d.foto = null;
        if (d.pts && !this.podePontuar(uid)) d.pts = null;
        const e = this.grava(o.id, "tarefa", d);
        this.atividade(uid, "criou a tarefa", { tarefa: o.id, alvo: d.titulo, pasta: d.pasta });
        this.avisa(d.resp.filter((u: string) => u !== uid), "atribuida", `${eu.nome} passou uma tarefa para você`, d.titulo + quando(d), `/e/${sid}/t/${o.id}`);
        if (querFeita && !d.exigeFoto) this.editar(uid, { ...e, fv: {} }, { status: "concluida" }, this.seq);
        return;
      }
      case "comentario": {
        const t = this.pega(d.tarefa, "tarefa");
        if (!t || !this.veTarefa(uid, t.d)) throw new Erro(404, "A tarefa deste comentário não existe mais.");
        if (!d.texto.trim() && !d.arquivos.length) throw new Erro(400, "Escreva um comentário.");
        d.men = this.soMembros(d.men);
        d.arquivos = d.arquivos.filter((f: string) => this.pega(f, "arquivo"));
        this.grava(o.id, "comentario", d);
        const url = `/e/${sid}/t/${t.id}`, corpo = d.texto.slice(0, 160) || "Enviou um anexo";
        this.avisa(d.men.filter((u: string) => u !== uid && this.veTarefa(u, t.d)), "mencao", `${eu.nome} citou você em “${t.d.titulo}”`, corpo, url);
        const interessados = new Set<string>([t.d.por, ...t.d.resp, ...this.filhos("comentario", t.id).map((c) => c.d.por)]);
        this.avisa([...interessados].filter((u) => u !== uid && !d.men.includes(u) && this.ativo(u)), "comentario", `${eu.nome} comentou em “${t.d.titulo}”`, corpo, url);
        return;
      }
      case "mensagem": {
        const c = this.pega(d.canal, "canal");
        if (!c) throw new Erro(404, "Esse canal foi apagado.");
        if (!d.texto.trim() && !d.arquivos.length && !d.tarefa) throw new Erro(400, "Mensagem vazia.");
        if (d.resp && !this.pega(d.resp, "mensagem")) d.resp = null;
        d.men = this.soMembros(d.men); d.fixada = false; d.rx = {};
        d.arquivos = d.arquivos.filter((f: string) => this.pega(f, "arquivo"));
        // Mensagens escritas sem internet entram na ordem de chegada ao servidor.
        d.em = Math.max(agora, this.ultima + 1); this.ultima = d.em;
        this.grava(o.id, "mensagem", d);
        const url = `/e/${sid}/c/${d.canal}`;
        const corpo = d.texto.slice(0, 200) || (d.tarefa ? `📋 ${d.tarefaTit ?? "Tarefa"}` : this.rotuloArquivo(d.arquivos[0]));
        const onde = grupo ? `${this.meta.nome}${c.id === "geral" ? "" : ` (${c.d.nome})`}` : "";
        const tag = `c:${sid}:${d.canal}`;
        this.avisa(d.men.filter((u: string) => u !== uid), "mencao", grupo ? `${eu.nome} citou você em ${onde}` : `${eu.nome} citou você`, corpo, url, tag);
        this.avisa(this.todos(uid).filter((u) => !d.men.includes(u)), "mensagem", grupo ? onde : eu.nome, grupo ? `${eu.nome}: ${corpo}` : corpo, url, tag);
        return;
      }
    }
    throw new Erro(400, "Tipo inválido.");
  }
  private ultima = 0;
  private autor = ""; // quem está mexendo agora, para saber de quem foi a última versão de cada campo
  private rotuloArquivo(fid?: string) {
    const f = fid && this.pega(fid, "arquivo");
    if (!f) return "Enviou um arquivo";
    return f.d.mime.startsWith("image/") ? "📷 Foto" : f.d.mime.startsWith("audio/") ? "🎤 Áudio" : f.d.mime.startsWith("video/") ? "🎬 Vídeo" : `📎 ${f.d.nome}`;
  }

  private editar(uid: string, e: Ent & { fv: any }, p: Record<string, any>, base: number): string[] {
    const antes = e.d, d = structuredClone(e.d), eu = this.membros.get(uid), sid = this.sid;
    const nivel = this.nivel(uid);
    const conf: string[] = [];
    const mudados: string[] = [];
    // Mescla campo a campo: só é conflito quando OUTRA pessoa mexeu no MESMO campo depois da versão que você viu.
    for (const [k, v] of Object.entries(p)) {
      const [a, b] = k.split(".");
      const atual = b ? d[a]?.[b] ?? null : d[a];
      if (JSON.stringify(atual) === JSON.stringify(v)) continue;
      const [v0, quem] = e.fv[k] ?? [0, ""];
      if (base && v0 > base && quem !== uid) conf.push(k);
      if (b) { d[a] = { ...d[a] }; if (v === null) delete d[a][b]; else d[a][b] = v; }
      else d[a] = v;
      mudados.push(k);
    }
    if (!mudados.length) return conf;
    const mexeu = (...c: string[]) => c.some((x) => mudados.includes(x));

    switch (e.type) {
      case "espaco": {
        if (d.tipo !== "grupo") { if (mexeu("nome", "desc", "edicaoLivre", "pontosLivres")) throw new Erro(400, "Isso só existe em grupos."); }
        else this.exige(uid, NIVEL.admin, "mudar o grupo");
        this.grava(e.id, "espaco", d, mudados, e.fv);
        if (d.tipo === "grupo") {
          this.atividade(uid, mexeu("nome") ? `mudou o nome do grupo para “${d.nome}”` : "mudou as configurações do grupo", {});
          if (mexeu("nome", "edicaoLivre")) this.avisa(this.todos(uid), "alteracao", d.nome, mexeu("nome") ? `${eu.nome} renomeou “${antes.nome}”` : `${eu.nome} mudou quem pode editar tarefas`, `/e/${sid}`);
        }
        return conf;
      }
      case "membro": {
        if (this.meta.tipo !== "grupo") throw new Erro(400, "Este espaço não tem cargos.");
        this.exige(uid, NIVEL.admin, "mudar cargos");
        if (antes.saiu) throw new Erro(404, "Essa pessoa já saiu do grupo.");
        if (NIVEL[antes.papel as Papel] >= nivel || NIVEL[d.papel as Papel] >= nivel) throw new Erro(403, "Você só pode mexer em cargos abaixo do seu.");
        this.grava(e.id, "membro", d, mudados, e.fv);
        this.atividade(uid, `definiu ${d.nome} como ${PAPEL_NOME[d.papel as Papel]}`, {});
        this.avisa([e.id], "alteracao", this.meta.nome, `Agora você é ${PAPEL_NOME[d.papel as Papel]} do grupo.`, `/e/${sid}`);
        this.depois.push(() => this.env.DB.prepare("UPDATE participacoes SET papel=? WHERE user_id=? AND space_id=?").bind(d.papel, e.id, sid).run());
        return conf;
      }
      case "pasta": {
        const acesso = mexeu("ver", "lista");
        if (acesso && antes.por !== uid) this.exige(uid, NIVEL.admin, "mudar o acesso da pasta");
        if (!this.meta.edicaoLivre && antes.por !== uid) this.exige(uid, NIVEL.moderador, "editar pastas");
        if (mexeu("pai")) this.validaPai(uid, e.id, d.pai);
        d.lista = this.soMembros(d.lista);
        const viam = acesso || mexeu("pai");
        this.grava(e.id, "pasta", d, mudados, e.fv);
        if (viam) this.tocarRamo(e.id);
        if (mexeu("nome", "pai", "ver", "lista"))
          this.atividade(uid, mexeu("nome") ? `renomeou a pasta “${antes.nome}” para “${d.nome}”` : mexeu("pai") ? `moveu a pasta “${d.nome}”` : `mudou o acesso da pasta “${d.nome}”`, { pasta: e.id });
        return conf;
      }
      case "etiqueta":
        if (!this.meta.edicaoLivre) this.exige(uid, NIVEL.moderador, "editar etiquetas");
        this.grava(e.id, "etiqueta", d, mudados, e.fv);
        return conf;
      case "canal":
        this.exige(uid, NIVEL.moderador, "editar canais");
        this.grava(e.id, "canal", d, mudados, e.fv);
        return conf;
      case "arquivo":
        if (antes.por !== uid) this.exige(uid, NIVEL.moderador, "editar arquivos de outras pessoas");
        if (d.pasta && !this.pastas.has(d.pasta)) throw new Erro(404, "Essa pasta não existe mais.");
        this.grava(e.id, "arquivo", d, mudados, e.fv);
        return conf;
      case "comentario":
        if (antes.por !== uid) throw new Erro(403, "Só quem escreveu pode editar.");
        this.grava(e.id, "comentario", { ...d, editado: Date.now() }, mudados, e.fv);
        return conf;
      case "mensagem": {
        if (antes.apagada) throw new Erro(404, "Essa mensagem foi apagada.");
        const soFixar = mudados.every((m) => m === "fixada");
        if (soFixar) { if (this.meta.tipo === "grupo") this.exige(uid, NIVEL.moderador, "fixar mensagens"); }
        else {
          if (antes.por !== uid) throw new Erro(403, "Só quem escreveu pode editar.");
          if (!d.texto.trim() && !d.arquivos.length) throw new Erro(400, "Mensagem vazia.");
          d.editado = Date.now();
        }
        this.grava(e.id, "mensagem", d, mudados, e.fv);
        return conf;
      }
      case "tarefa": return this.editarTarefa(uid, e, d, mudados, conf);
    }
    throw new Erro(400, "Esse item não pode ser editado.");
  }

  private editarTarefa(uid: string, e: Ent & { fv: any }, d: any, mudados: string[], conf: string[]): string[] {
    const a = e.d, eu = this.membros.get(uid), sid = this.sid, url = `/e/${sid}/t/${e.id}`;
    const mexeu = (...c: string[]) => c.some((x) => mudados.includes(x));
    if (!this.podeEditarTarefa(uid, a)) throw new Erro(403, "Neste grupo, só responsáveis, criador e moderadores editam a tarefa.");
    if (mexeu("exigeAprov") && a.exigeAprov && !d.exigeAprov && this.meta.tipo === "grupo" && a.por !== uid) this.exige(uid, NIVEL.admin, "tirar a aprovação da tarefa");
    if (mexeu("pts") && !this.podePontuar(uid)) this.exige(uid, NIVEL.moderador, "definir os pontos");
    if (mexeu("resp")) d.livre = false;
    if (mexeu("pasta") && d.pasta && (!this.pastas.has(d.pasta) || !this.vePasta(uid, d.pasta))) throw new Erro(404, "Essa pasta não existe mais.");
    if (mexeu("resp")) d.resp = this.soMembros(d.resp);
    if (mexeu("roda")) { d.roda = this.soMembros(d.roda); if (d.roda.length && !d.roda.includes(d.resp[0])) { d.resp = [d.roda[0]]; mudados.push("resp"); } }
    if (mexeu("foto") && d.foto && !this.pega(d.foto, "arquivo")) throw new Erro(404, "Envie a foto de novo.");
    if (mexeu("lixo")) {
      if (a.por !== uid && d.lixo) this.exige(uid, NIVEL.moderador, "excluir tarefas de outras pessoas");
      d.lixo = d.lixo ? Date.now() : null;
      if (d.pasta && !this.pastas.has(d.pasta)) d.pasta = null;
    }
    const det = mudados.filter((c) => ["titulo", "desc", "prazo", "prio", "resp", "pasta", "status", "prog", "recur", "roda", "exigeFoto", "exigeAprov", "pts"].includes(c))
      .map((c) => ({ c, de: c === "desc" ? String(a[c]).slice(0, 500) : a[c], para: c === "desc" ? undefined : d[c] }));

    if (mexeu("status")) {
      const aprovador = this.meta.tipo !== "grupo" || this.nivel(uid) >= NIVEL.admin;
      if (d.status === "aguardando" && !d.exigeAprov) d.status = "andamento";
      if (d.status === "concluida" || d.status === "aguardando") {
        if (d.exigeFoto && !d.foto) throw new Erro(422, "Essa tarefa pede uma foto de comprovação antes de concluir.");
        if (d.exigeAprov && !aprovador) d.status = "aguardando";
      }
      if (d.status === a.status) { const i = mudados.indexOf("status"); mudados.splice(i, 1); }
      const x = det.find((y) => y.c === "status"); if (x) x.para = d.status;
      if (d.status === "aguardando" && a.status !== "aguardando") {
        d.enviadoPor = uid;
        this.avisa(this.gestores(NIVEL.admin, uid), "aprovacao", `${eu.nome} terminou e espera aprovação`, d.titulo, url);
      }
      if (d.status === "concluida" && a.status !== "concluida") {
        const quem = a.status === "aguardando" && a.enviadoPor ? a.enviadoPor : uid;
        d.feitoEm = Date.now(); d.feitoPor = quem;
        const noPrazo = !d.prazo || d.feitoEm <= d.prazo;
        this.grava("f_" + e.id, "feito", { tarefa: e.id, titulo: d.titulo, uid: quem, em: d.feitoEm, pts: d.pts ?? PONTOS[d.prio] + (noPrazo && d.prazo ? 5 : 0), noPrazo });
        if (quem !== uid) this.avisa([quem], "aprovacao", `${eu.nome} aprovou sua tarefa`, d.titulo, url);
        this.avisa([...new Set([d.por, ...d.resp])].filter((u) => u !== uid && u !== quem && this.ativo(u)), "concluida", `${this.membros.get(quem)?.nome ?? eu.nome} concluiu uma tarefa`, d.titulo, url);
        if (d.recur && !d.prox) d.prox = this.proximaOcorrencia(e.id, d);
      }
      if (a.status === "concluida" && d.status !== "concluida") {
        const f = this.pega("f_" + e.id);
        if (f) this.apaga(f);
        d.feitoEm = null; d.feitoPor = null;
      }
      if (a.status === "aguardando" && ["pendente", "andamento"].includes(d.status) && a.enviadoPor && a.enviadoPor !== uid)
        this.avisa([a.enviadoPor], "aprovacao", `${eu.nome} pediu ajustes`, d.titulo, url);
    }
    if (!mudados.length) return conf;
    this.grava(e.id, "tarefa", d, mudados, e.fv);
    if (mexeu("pasta", "resp")) this.tocarTarefa(e.id);
    if (mexeu("resp")) {
      const novos = d.resp.filter((u: string) => !a.resp.includes(u) && u !== uid);
      this.avisa(novos, "atribuida", `${eu.nome} passou uma tarefa para você`, d.titulo + quando(d), url);
    }
    if (mexeu("prazo") && d.prazo !== a.prazo && d.status !== "concluida")
      this.avisa(d.resp.filter((u: string) => u !== uid && a.resp.includes(u)), "alteracao", `${eu.nome} mudou o prazo`, d.titulo + quando(d), url);

    const itens = mudados.filter((m) => m.startsWith("check."));
    const acao = mexeu("lixo") ? (d.lixo ? "mandou para a lixeira" : "restaurou") : mexeu("arquivada") ? (d.arquivada ? "arquivou" : "desarquivou")
      : mexeu("status") ? { concluida: "concluiu", aguardando: "enviou para aprovação", andamento: a.status === "aguardando" ? "pediu ajustes em" : "começou", pendente: "reabriu", cancelada: "cancelou" }[d.status as string]!
      : det.length ? "editou" : itens.length ? "mexeu no checklist de" : mexeu("foto") ? "enviou o comprovante de" : "";
    if (acao) this.atividade(uid, acao, { tarefa: e.id, alvo: d.titulo, pasta: d.pasta, det: det.length ? det : undefined, conf: conf.length ? conf : undefined });
    return conf;
  }

  /** Pegar uma tarefa livre. O servidor atende um pedido de cada vez, então só a primeira pessoa consegue. */
  private pegarTarefa(uid: string, e: Ent & { fv: any }) {
    const d = e.d;
    if (e.type !== "tarefa" || d.lixo || !["pendente", "andamento"].includes(d.status)) throw new Erro(409, "Essa tarefa já foi encerrada.");
    if (d.resp.includes(uid)) return;
    if (d.resp.length) throw new Erro(409, `${this.membros.get(d.resp[0])?.nome ?? "Outra pessoa"} pegou essa primeiro.`);
    this.grava(e.id, "tarefa", { ...d, resp: [uid], livre: true }, ["resp"], e.fv);
    this.tocarTarefa(e.id);
    this.atividade(uid, "pegou", { tarefa: e.id, alvo: d.titulo, pasta: d.pasta });
    if (d.por !== uid && this.ativo(d.por)) this.avisa([d.por], "alteracao", `${this.membros.get(uid).nome} pegou uma tarefa`, d.titulo, `/e/${this.sid}/t/${e.id}`);
  }

  private excluirEnt(uid: string, e: Ent) {
    const d = e.d;
    const meu = d.por === uid;
    switch (e.type) {
      case "tarefa":
        if (!meu) this.exige(uid, NIVEL.moderador, "excluir tarefas de outras pessoas");
        this.apagarTarefa(e);
        this.atividade(uid, "excluiu de vez", { alvo: d.titulo, pasta: d.pasta });
        return;
      case "pasta": {
        if (!meu) this.exige(uid, NIVEL.moderador, "excluir pastas");
        const ramo = this.ramo(e.id);
        for (const t of this.tarefas()) if (ramo.has(t.d.pasta)) {
          if (!t.d.lixo) this.grava(t.id, "tarefa", { ...t.d, lixo: Date.now() }, ["lixo"], t.fv);
        }
        for (const f of this.sql.exec<Linha>("SELECT * FROM ent WHERE type='arquivo' AND del=0").toArray()) {
          const fd = JSON.parse(f.d);
          if (fd.pasta && ramo.has(fd.pasta)) this.grava(f.id, "arquivo", { ...fd, pasta: null });
        }
        this.atividade(uid, `excluiu a pasta “${d.nome}”`, {});
        for (const pid of [...ramo].reverse()) { const p = this.pega(pid, "pasta"); if (p) this.apaga(p); }
        return;
      }
      case "etiqueta":
        if (!meu) this.exige(uid, NIVEL.moderador, "excluir etiquetas");
        for (const t of this.tarefas()) if (t.d.etiquetas.includes(e.id))
          this.grava(t.id, "tarefa", { ...t.d, etiquetas: t.d.etiquetas.filter((x: string) => x !== e.id) }, ["etiquetas"], t.fv);
        return this.apaga(e);
      case "canal":
        if (e.id === "geral") throw new Erro(400, "O canal Geral não pode ser excluído.");
        this.exige(uid, NIVEL.moderador, "excluir canais");
        for (const t of ["mensagem", "leitura"] as Tipo[]) for (const m of this.filhos(t, e.id)) {
          for (const f of m.d.arquivos ?? []) { const a = this.pega(f, "arquivo"); if (a) this.apaga(a); }
          this.apaga(m);
        }
        this.atividade(uid, `excluiu o canal “${d.nome}”`, {});
        return this.apaga(e);
      case "comentario":
        if (!meu) this.exige(uid, NIVEL.moderador, "apagar comentários de outras pessoas");
        for (const f of d.arquivos) { const a = this.pega(f, "arquivo"); if (a) this.apaga(a); }
        return this.apaga(e);
      case "mensagem":
        if (!meu) this.exige(uid, this.meta.tipo === "grupo" ? NIVEL.moderador : 99, "apagar mensagens de outras pessoas");
        for (const f of d.arquivos) { const a = this.pega(f, "arquivo"); if (a) this.apaga(a); }
        this.grava(e.id, "mensagem", { ...PADRAO.mensagem, canal: d.canal, por: d.por, em: d.em, rx: {}, apagada: true });
        return;
      case "arquivo":
        if (!meu) this.exige(uid, NIVEL.moderador, "apagar arquivos de outras pessoas");
        return this.apaga(e);
      case "membro": {
        if (this.meta.tipo !== "grupo") throw new Erro(400, "Não dá para remover pessoas daqui.");
        this.exige(uid, NIVEL.moderador, "remover participantes");
        if (d.saiu) return;
        if (NIVEL[d.papel as Papel] >= this.nivel(uid)) throw new Erro(403, "Você só pode remover quem tem cargo abaixo do seu.");
        this.atividade(uid, `removeu ${d.nome}`, {});
        this.desligar(e.id);
        this.depois.push(() => this.env.USUARIO.getByName(e.id).avisar({ id: novoId("n_"), at: Date.now(), kind: "alteracao", title: this.meta.nome, body: "Você foi removido do grupo.", url: "/" }));
        return;
      }
    }
    throw new Erro(400, "Esse item não pode ser excluído.");
  }
  private apagarTarefa(e: Ent) {
    for (const c of this.filhos("comentario", e.id)) this.apaga(c);
    for (const f of this.filhos("arquivo", e.id)) this.apaga(f);
    this.apaga(e);
  }
  private reagir(uid: string, e: Ent, o: any) {
    if (e.type !== "mensagem" || e.d.apagada) throw new Erro(400, "Não dá para reagir a isso.");
    const em = String(o.emoji).slice(0, 16);
    if (!/\p{Extended_Pictographic}/u.test(em)) throw new Erro(400, "Emoji inválido.");
    const rx = { ...e.d.rx }, atual: string[] = rx[em] ?? [];
    if (atual.includes(uid) === !!o.on) return;
    if (o.on && !rx[em] && Object.keys(rx).length >= 20) throw new Erro(409, "Já tem reação demais nessa mensagem.");
    const lista = o.on ? [...atual, uid] : atual.filter((u) => u !== uid);
    if (lista.length) rx[em] = lista; else delete rx[em];
    this.grava(e.id, "mensagem", { ...e.d, rx });
  }
  private lerCanal(uid: string, o: { ch: string; at: number; priv?: boolean }) {
    if (!this.pega(o.ch, "canal")) return;
    const id = `l_${o.ch}_${uid}`, a = this.pega(id);
    const at = Math.min(Number(o.at) || 0, Date.now() + 1000);
    if (a && a.d.at >= at) return;
    this.grava(id, "leitura", { canal: o.ch, uid, at, priv: !!o.priv });
  }

  async anexar(uid: string, f: { id: string; nome: string; mime: string; tam: number; tarefa?: string; canal?: string; pasta?: string }) {
    this.exigeMembro(uid);
    await this.meuId();
    const uso = this.sql.exec<{ d: string }>("SELECT d FROM ent WHERE type='arquivo' AND del=0").toArray().reduce((s, r) => s + JSON.parse(r.d).tam, 0);
    if (uso + f.tam > MAX_ESPACO) throw new Erro(413, "O espaço de arquivos deste grupo acabou. Apague arquivos antigos para liberar.");
    if (f.tarefa) {
      const t = this.pega(f.tarefa, "tarefa");
      if (!t || !this.veTarefa(uid, t.d)) throw new Erro(404, "Essa tarefa não existe mais.");
    }
    if (f.pasta && (!this.pastas.has(f.pasta) || !this.vePasta(uid, f.pasta))) throw new Erro(404, "Essa pasta não existe mais.");
    const antes = this.seq;
    const { id, ...d } = f;
    const e = this.grava(id, "arquivo", { ...d, por: uid, em: Date.now() });
    await this.entregar(antes);
    return e;
  }

  /* ================= apoio ================= */
  private soMembros(l: string[]) { return l.filter((u) => this.ativo(u)); }
  private todos(menos?: string) { return [...this.membros.entries()].filter(([u, m]) => !m.saiu && u !== menos).map(([u]) => u); }
  private gestores(n: number, menos?: string) { return this.todos(menos).filter((u) => this.nivel(u) >= n); }
  private ramo(pid: string) {
    const s = new Set([pid]);
    for (let mudou = true; mudou; ) {
      mudou = false;
      for (const [id, p] of this.pastas) if (p.pai && s.has(p.pai) && !s.has(id)) { s.add(id); mudou = true; }
    }
    return s;
  }
  private validaPai(uid: string, id: string, pai: string | null) {
    if (!pai) return;
    if (!this.pastas.has(pai) || !this.vePasta(uid, pai)) throw new Erro(404, "A pasta de destino não existe mais.");
    let n = 0;
    for (let p: string | null = pai; p; p = this.pastas.get(p)?.pai ?? null) {
      if (p === id) throw new Erro(409, "Uma pasta não pode ficar dentro dela mesma.");
      if (++n > 9) throw new Erro(409, "Dá para ter até 10 níveis de pastas.");
    }
  }
  /** Reenvia tudo de um ramo quando muda quem pode vê-lo: quem perdeu acesso recebe a remoção, quem ganhou recebe o conteúdo. */
  private tocarRamo(pid: string) {
    const r = this.ramo(pid);
    for (const id of r) if (id !== pid) { const p = this.pega(id, "pasta"); if (p) this.grava(id, "pasta", p.d, [], p.fv); }
    for (const t of this.tarefas()) if (r.has(t.d.pasta)) { this.grava(t.id, "tarefa", t.d, [], t.fv); this.tocarTarefa(t.id); }
    for (const l of this.sql.exec<Linha>("SELECT * FROM ent WHERE type='arquivo' AND del=0").toArray()) {
      const d = JSON.parse(l.d);
      if (d.pasta && r.has(d.pasta)) this.grava(l.id, "arquivo", d);
    }
  }
  private tocarTarefa(id: string) {
    const restrito = [...this.pastas.values()].some((p) => p.ver !== "todos");
    if (!restrito) return;
    for (const t of ["comentario", "arquivo", "atividade", "feito"] as Tipo[]) for (const c of this.filhos(t, id)) this.grava(c.id, t, c.d, [], c.fv);
  }
  private atividade(por: string, acao: string, x: any) {
    this.grava(novoId("a_"), "atividade", { por, acao, em: Date.now(), ...x });
  }
  private avisa(para: string[], kind: NotifTipo, title: string, body: string, url: string, tag?: string) {
    if (para.length && this.meta.tipo !== "pessoal" || kind === "prazo" || kind === "atrasada")
      this.avisos.push({ para: [...new Set(para)], n: { kind, title, body, url, tag } });
  }
  private fio(uid: string, x: Ent | { id: string; type: Tipo; seq: number; del: true }): EntFio {
    if ("del" in x || !this.ve(uid, x)) return { id: x.id, type: x.type, seq: x.seq, x: 1 };
    return { id: x.id, type: x.type, seq: x.seq, upd: x.upd, d: x.d };
  }
  private async entregar(antes: number, _autor?: string) {
    const mud = [...this.mudou.values()], avisos = this.avisos, depois = this.depois;
    this.mudou = new Map(); this.avisos = []; this.depois = [];
    const s = await this.meuId();
    if (mud.length) {
      const seq = this.seq;
      const pacotes = this.todos().map((u) => [u, { t: "mud", s, antes, seq, e: mud.map((m) => this.fio(u, m)) }] as const);
      this.ctx.waitUntil(Promise.allSettled(pacotes.map(([u, p]) => this.env.USUARIO.getByName(u).mandar(p))));
    }
    const at = Date.now();
    this.ctx.waitUntil(Promise.allSettled(avisos.flatMap((a) => a.para.map((u) => this.env.USUARIO.getByName(u).avisar({ ...a.n, id: novoId("n_"), at, space: s })))));
    await this.ajustarAlarme();
    for (const f of depois) try { await f(); } catch (e) { console.error("depois", e); }
  }
  async digitando(uid: string, canal: string) {
    if (!this.ativo(uid)) return;
    const s = await this.meuId();
    await Promise.allSettled(this.todos(uid).map((u) => this.env.USUARIO.getByName(u).mandar({ t: "dig", s, c: canal, u: uid })));
  }

  /* ================= prazos, lembretes e rodízio ================= */
  private cronometrar(id: string, d: any) {
    this.sql.exec("DELETE FROM timer WHERE ent=?", id);
    const p = (at: number, tipo: string, x = 0) => this.sql.exec("INSERT INTO timer VALUES (?,?,?,?)", id, at, tipo, x);
    if (d.lixo) return void p(d.lixo + 30 * DIA, "lixo");
    if (d.arquivada || !d.prazo || !["pendente", "andamento"].includes(d.status)) return;
    const agora = Date.now();
    for (const m of d.lembretes) if (d.prazo - m * 60e3 > agora) p(d.prazo - m * 60e3, "prazo", m);
    if (d.prazo > agora) p(d.prazo, "atrasada");
    if (d.recur && !d.prox) {
      // Se ninguém concluir, a próxima vez do rodízio nasce mesmo assim, no meio do caminho (no máximo 1 dia depois).
      const px = proximoPrazo(d.prazo, d.recur);
      if (px) p(d.prazo + Math.min(DIA, (px - d.prazo) / 2), "proxima");
    }
  }
  private async ajustarAlarme() {
    const at = this.sql.exec<{ m: number | null }>("SELECT MIN(at) AS m FROM timer").one().m;
    const atual = await this.ctx.storage.getAlarm();
    if (at === null) { if (atual) await this.ctx.storage.deleteAlarm(); return; }
    if (atual !== at) await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 50));
  }
  async alarm() {
    if (!this.meta) return;
    this.autor = "";
    const sid = await this.meuId(), antes = this.seq, agora = Date.now();
    const vencidos = this.sql.exec<{ ent: string; at: number; tipo: string; x: number }>("SELECT * FROM timer WHERE at<=? ORDER BY at LIMIT 200", agora).toArray();
    for (const t of vencidos) {
      this.sql.exec("DELETE FROM timer WHERE ent=? AND at=? AND tipo=?", t.ent, t.at, t.tipo);
      const e = this.pega(t.ent, "tarefa");
      if (!e) continue;
      const alvo = (e.d.resp.length ? e.d.resp : [e.d.por]).filter((u: string) => this.ativo(u));
      const url = `/e/${sid}/t/${e.id}`;
      if (t.tipo === "prazo") this.avisa(alvo, "prazo", t.x ? `Vence ${falta(t.x)}` : "Vence agora", e.d.titulo, url, "p:" + e.id);
      else if (t.tipo === "atrasada") this.avisa(alvo, "atrasada", "Passou do prazo", e.d.titulo, url, "p:" + e.id);
      else if (t.tipo === "lixo") this.apagarTarefa(e);
      else if (t.tipo === "proxima" && !e.d.prox) {
        const prox = this.proximaOcorrencia(e.id, e.d);
        this.grava(e.id, "tarefa", { ...e.d, prox: prox ?? "fim" }, [], e.fv);
      }
    }
    await this.entregar(antes);
  }
  private proximaOcorrencia(id: string, d: any): string | null {
    const prazo = d.prazo ? proximoPrazo(d.prazo, d.recur, Date.now()) : null;
    if (!prazo) return null;
    let resp = d.livre ? [] : this.soMembros(d.resp); // tarefa que alguém pegou volta a ficar livre na próxima vez
    if (d.roda.length) { const u = proximoDaVez(d.roda, d.resp[0], new Set(this.todos())); resp = u ? [u] : []; }
    const novo = "t_" + aleatorio(12);
    const check = Object.fromEntries(Object.entries<any>(d.check).map(([k, v]) => [k, { ...v, f: false }]));
    const { feitoEm: _a, feitoPor: _b, enviadoPor: _c, prox: _d, ...resto } = d;
    this.grava(novo, "tarefa", { ...resto, status: "pendente", prog: 0, foto: null, check, prazo, resp, ant: id, em: Date.now(), arquivada: false, lixo: null });
    this.avisa(resp, "atribuida", d.roda.length ? "Agora é a sua vez" : "Tarefa de novo na lista", d.titulo + quando({ ...d, prazo }), `/e/${this.sid}/t/${novo}`);
    return novo;
  }
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function falta(m: number) {
  if (m >= 1440 && m % 1440 === 0) return m === 1440 ? "amanhã" : `em ${m / 1440} dias`;
  if (m >= 60 && m % 60 === 0) return m === 60 ? "em 1 hora" : `em ${m / 60} horas`;
  return `em ${m} minutos`;
}
function quando(d: any) {
  if (!d.prazo) return "";
  const l = new Date(d.prazo - (d.recur?.tzo ?? 180) * 60000);
  const p = (n: number) => String(n).padStart(2, "0");
  const dia = `${p(l.getUTCDate())}/${p(l.getUTCMonth() + 1)}`;
  return ` (até ${dia}${d.diaTodo ? "" : ` às ${p(l.getUTCHours())}:${p(l.getUTCMinutes())}`})`;
}
