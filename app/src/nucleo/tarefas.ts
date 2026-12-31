import { loja, novoId } from "./loja";
import { DIA, difDias, inicioDia, inicioSemana, somaDias } from "./datas";
import type { Ent, Status, Tarefa } from "./tipos";
import type { Recorrencia } from "./recorrencia";

export const aberta = (t: Tarefa) => t.status !== "concluida" && t.status !== "cancelada";
export const atrasada = (t: Tarefa) => aberta(t) && t.status !== "aguardando" && !!t.prazo && t.prazo < Date.now();
export const minha = (t: Tarefa, s: string) => { const eu = loja.eu?.id ?? ""; return t.resp.includes(eu) || (!t.resp.length && loja.espaco(s)?.meta.tipo === "pessoal"); };
/** Tarefa de grupo sem dono: fica disponível para quem quiser pegar. */
export const livre = (t: Tarefa, s: string) => !t.resp.length && !t.lixo && (t.status === "pendente" || t.status === "andamento") && loja.espaco(s)?.meta.tipo === "grupo";
export const pegar = (s: string, id: string) => loja.op(s, { k: "pegar", id });
const PONTOS = [5, 10, 15, 25];
/** Quanto a tarefa vale: o valor definido ou, no automático, o da prioridade. */
export const valor = (t: Pick<Tarefa, "prio" | "pts">) => t.pts ?? PONTOS[t.prio];
export const valePontos = (s: string) => { const m = loja.espaco(s)?.meta; return !!m && m.tipo === "grupo" && m.jogo && loja.prefs.jogo; };
export const podePontuar = (s: string) => { const m = loja.espaco(s)?.meta; return !!m && (m.tipo !== "grupo" || !!m.pontosLivres || loja.nivel(s) >= 2); };
export function progresso(t: Tarefa) {
  if (t.status === "concluida") return 100;
  const c = Object.values(t.check); return c.length ? Math.round((c.filter((x) => x.f).length / c.length) * 100) : t.prog;
}
export const ordenar = (a: Ent<Tarefa>, b: Ent<Tarefa>) => (a.d.prazo ?? 9e15) - (b.d.prazo ?? 9e15) || b.d.prio - a.d.prio || a.d.ordem - b.d.ordem || a.d.em - b.d.em;
export const itens = (t: Tarefa) => Object.entries(t.check).sort((a, b) => a[1].o - b[1].o);
export function criarTarefa(s: string, d: Partial<Tarefa>) { const id = novoId("t"); loja.op(s, { k: "new", type: "tarefa", id, d: { ordem: Date.now(), ...d } }); return id; }
export const mudar = (s: string, id: string, d: Record<string, any>) => loja.op(s, { k: "set", id, d });
export function mudarStatus(s: string, e: Ent<Tarefa>, st: Status) {
  if ((st === "concluida" || st === "aguardando") && e.d.exigeFoto && !e.d.foto) return "foto" as const;
  mudar(s, e.id, { status: st }); return "ok" as const;
}
export function copiarDados(t: Tarefa, mesmo: boolean): Partial<Tarefa> {
  const { titulo, desc, prio, prazo, diaTodo, cor, lembretes, exigeFoto, exigeAprov, pts } = t;
  return { titulo, desc, prio, prazo, diaTodo, cor, lembretes, exigeFoto, exigeAprov, pts: pts ?? null, check: Object.fromEntries(Object.entries(t.check).map(([k, v]) => [k, { ...v, f: false }])), ...(mesmo ? { pasta: t.pasta, resp: t.resp, etiquetas: t.etiquetas, recur: t.recur, roda: t.roda } : {}) };
}
export function duplicar(s: string, e: Ent<Tarefa>) { return criarTarefa(s, { ...copiarDados(e.d, true), titulo: `${e.d.titulo} (cópia)`.slice(0, 200) }); }
/** Copia uma pasta inteira (subpastas e tarefas) para outro lugar, até em outro grupo. */
export function copiarPasta(s: string, pid: string, dest: string, pai: string | null) {
  const p = loja.pega(s, pid); if (!p) return;
  const fazer = (de: string, para: string | null, nivel: number) => {
    const x = loja.pega(s, de); if (!x || nivel > 9) return;
    const id = novoId("g"), { nome, icone, cor, ordem } = x.d;
    const filhos = loja.lista(s, "pasta").filter((y) => y.d.pai === de).map((y) => y.id), ts = loja.lista<Tarefa>(s, "tarefa").filter((t) => t.d.pasta === de && !t.d.lixo);
    loja.op(dest, { k: "new", type: "pasta", id, d: { nome: nivel ? nome : s === dest ? `${nome} (cópia)`.slice(0, 60) : nome, icone, cor, ordem, pai: para } });
    for (const t of ts) criarTarefa(dest, { ...copiarDados(t.d, s === dest), pasta: id });
    for (const f of filhos) fazer(f, id, nivel + 1);
  };
  fazer(pid, pai, 0);
}
export function ramo(s: string, pid: string) {
  const r = new Set([pid]), ps = loja.lista(s, "pasta");
  for (let m = true; m; ) { m = false; for (const p of ps) if (p.d.pai && r.has(p.d.pai) && !r.has(p.id)) { r.add(p.id); m = true; } }
  return r;
}
export function progressoPasta(s: string, pid: string) {
  const r = ramo(s, pid), ts = loja.lista<Tarefa>(s, "tarefa").filter((t) => t.d.pasta && r.has(t.d.pasta) && !t.d.lixo && !t.d.arquivada && t.d.status !== "cancelada");
  return { total: ts.length, feitas: ts.filter((t) => t.d.status === "concluida").length };
}
export function recorrenciaTexto(r: Recorrencia) {
  const D = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  if (r.u === "dia") return r.n === 1 ? "Todo dia" : `A cada ${r.n} dias`;
  if (r.u === "mes") return r.n === 1 ? "Todo mês" : `A cada ${r.n} meses`;
  const wd = r.wd ?? []; const q = wd.length === 5 && !wd.includes(0) && !wd.includes(6) ? "dias úteis" : [...wd].sort().map((d) => D[d]).join(", ");
  return (r.n === 1 ? "Toda semana" : `A cada ${r.n} semanas`) + (q ? `: ${q}` : "");
}

/* ---------- pontos, metas e conquistas ---------- */
export interface Feito { s: string; tarefa: string; titulo: string; uid: string; em: number; pts: number; noPrazo: boolean }
export function feitos(uid: string, s?: string): Feito[] {
  const out: Feito[] = [];
  for (const e of loja.espacos()) if ((!s || e.id === s)) for (const f of loja.lista(e.id, "feito")) if (f.d.uid === uid) out.push({ s: e.id, ...f.d });
  return out.sort((a, b) => b.em - a.em);
}
export function sequencia(fs: Feito[]) {
  const dias = new Set(fs.map((f) => inicioDia(f.em))); let n = 0, d = inicioDia(Date.now());
  if (!dias.has(d)) d = inicioDia(somaDias(d, -1));
  while (dias.has(d)) { n++; d = inicioDia(somaDias(d, -1)); }
  const ord = [...dias].sort((a, b) => a - b); let melhor = 0, at = 0;
  ord.forEach((x, i) => { at = i && Math.round((x - ord[i - 1]) / DIA) === 1 ? at + 1 : 1; melhor = Math.max(melhor, at); });
  return { atual: n, melhor };
}
export const feitosHoje = (fs: Feito[]) => fs.filter((f) => difDias(f.em) === 0).length;
export const feitosSemana = (fs: Feito[]) => fs.filter((f) => f.em >= inicioSemana(Date.now())).length;
export function conquistas(fs: Feito[]) {
  const seq = sequencia(fs).melhor, n = fs.length, pts = fs.reduce((x, f) => x + f.pts, 0);
  const porDia = new Map<number, number>(); for (const f of fs) porDia.set(inicioDia(f.em), (porDia.get(inicioDia(f.em)) ?? 0) + 1);
  const max = Math.max(0, ...porDia.values()), prazo = fs.filter((f) => f.noPrazo).length, cedo = fs.filter((f) => { const h = new Date(f.em).getHours(); return h >= 5 && h < 9; }).length;
  const grupos = new Set(fs.map((f) => f.s)).size;
  const c = (icone: string, nome: string, desc: string, v: number, meta: number) => ({ icone, nome, desc, v: Math.min(v, meta), meta, ok: v >= meta });
  return [
    c("handshake-outline", "Tá combinado", "Conclua sua primeira tarefa", n, 1), c("numeric-10-circle-outline", "Pegou o ritmo", "Conclua 10 tarefas", n, 10),
    c("arm-flex-outline", "Braço direito", "Conclua 50 tarefas", n, 50), c("trophy-outline", "Lenda da casa", "Conclua 200 tarefas", n, 200),
    c("fire", "Três seguidos", "3 dias seguidos concluindo algo", seq, 3), c("calendar-star", "Semana cheia", "7 dias seguidos concluindo algo", seq, 7), c("calendar-heart", "Mês inteiro", "30 dias seguidos", seq, 30),
    c("lightning-bolt-outline", "Dia de faxina", "5 tarefas no mesmo dia", max, 5), c("clock-check-outline", "Pontual", "20 tarefas dentro do prazo", prazo, 20),
    c("weather-sunset-up", "Antes das nove", "5 tarefas entre 5h e 9h", cedo, 5), c("account-group-outline", "Em todas", "Conclua tarefas em 3 espaços", grupos, 3), c("star-four-points-outline", "Mil pontos", "Junte 1.000 pontos", pts, 1000),
  ];
}
