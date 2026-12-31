import { Erro, type Papel, type Tipo } from "./tipos";

/* Lista branca de campos: o que não está aqui é ignorado, e o que chega torto é recusado. */
type V = (x: any) => any;
const txt = (max: number, min = 0): V => (x) => {
  if (typeof x !== "string") throw new Erro(400, "Texto inválido.");
  const s = x.replace(/\u0000/g, "").slice(0, max);
  if (s.trim().length < min) throw new Erro(400, "Preencha o campo de texto.");
  return min ? s.trim() : s;
};
const num = (a: number, b: number): V => (x) => {
  if (typeof x !== "number" || !isFinite(x)) throw new Erro(400, "Número inválido.");
  return Math.min(b, Math.max(a, x));
};
const nulo = (v: V): V => (x) => (x === null || x === undefined ? null : v(x));
const bool: V = (x) => !!x;
const id: V = (x) => {
  if (typeof x !== "string" || !/^[\w-]{1,64}$/.test(x)) throw new Erro(400, "Identificador inválido.");
  return x;
};
const ids = (max: number): V => (x) => {
  if (!Array.isArray(x)) throw new Erro(400, "Lista inválida.");
  return [...new Set(x.slice(0, max).map(id))];
};
const um = (...op: any[]): V => (x) => {
  if (!op.includes(x)) throw new Erro(400, "Opção inválida.");
  return x;
};
const cor: V = (x) => {
  if (typeof x !== "string" || !/^[a-z]{2,16}$/.test(x)) throw new Erro(400, "Cor inválida.");
  return x;
};
const DATA = num(0, 4102444800000);
export const itemCheck: V = (x) => (x === null ? null : { t: txt(300, 1)(x?.t), f: !!x.f, o: num(-1e12, 1e12)(x.o ?? 0) });
const mapaCheck: V = (x) => Object.fromEntries(Object.entries(x ?? {}).slice(0, 100).map(([k, v]) => [id(k), itemCheck(v)]).filter(([, v]) => v));
const recur: V = (x) => ({
  u: um("dia", "semana", "mes")(x.u), n: Math.round(num(1, 365)(x.n)),
  wd: x.wd ? [...new Set((x.wd as any[]).slice(0, 7).map((d) => Math.round(num(0, 6)(d))))] : undefined,
  dia: x.dia ? Math.round(num(1, 31)(x.dia)) : undefined,
  ate: nulo(DATA)(x.ate), tzo: num(-900, 900)(x.tzo),
});

export const STATUS = ["pendente", "andamento", "aguardando", "concluida", "cancelada"] as const;

export const CAMPOS: Partial<Record<Tipo, Record<string, V>>> = {
  espaco: { nome: txt(60, 1), desc: txt(400), icone: txt(40), cor, jogo: bool, edicaoLivre: bool, pontosLivres: bool },
  membro: { papel: um("admin", "moderador", "membro") },
  pasta: { nome: txt(60, 1), icone: txt(40), cor, pai: nulo(id), ordem: num(-1e13, 1e13), ver: um("todos", "mods", "lista"), lista: ids(100) },
  etiqueta: { nome: txt(30, 1), cor },
  tarefa: {
    titulo: txt(200, 1), desc: txt(10000), pasta: nulo(id), status: um(...STATUS), prio: um(0, 1, 2, 3),
    prazo: nulo(DATA), diaTodo: bool, resp: ids(50), cor: nulo(cor), etiquetas: ids(20), check: mapaCheck,
    prog: num(0, 100), lembretes: (x) => (x as any[]).slice(0, 6).map(num(0, 60 * 24 * 60)), foto: nulo(id),
    exigeFoto: bool, exigeAprov: bool, pts: nulo((x) => Math.round(num(1, 500)(x))), recur: nulo(recur), roda: ids(50), ordem: num(-1e13, 1e13), arquivada: bool, lixo: bool,
  },
  comentario: { tarefa: id, texto: txt(4000), arquivos: ids(10), men: ids(50) },
  canal: { nome: txt(40, 1), desc: txt(200), ordem: num(-1e13, 1e13) },
  mensagem: { canal: id, texto: txt(4000), resp: nulo(id), arquivos: ids(10), men: ids(50), fixada: bool, tarefa: nulo(txt(130)), tarefaTit: nulo(txt(200)) },
  arquivo: { nome: txt(120, 1), pasta: nulo(id) },
};
/** Campos que só valem na criação. */
export const FIXOS: Partial<Record<Tipo, string[]>> = { comentario: ["tarefa"], mensagem: ["canal", "resp", "tarefa", "tarefaTit"] };

export const PADRAO: Partial<Record<Tipo, any>> = {
  pasta: { nome: "", icone: "folder-outline", cor: "mata", pai: null, ordem: 0, ver: "todos", lista: [] },
  etiqueta: { nome: "", cor: "mata" },
  tarefa: {
    titulo: "", desc: "", pasta: null, status: "pendente", prio: 1, prazo: null, diaTodo: false, resp: [], cor: null, etiquetas: [],
    check: {}, prog: 0, lembretes: [], foto: null, exigeFoto: false, exigeAprov: false, pts: null, recur: null, roda: [], ordem: 0, arquivada: false, lixo: null,
  },
  comentario: { texto: "", arquivos: [], men: [] },
  canal: { nome: "", desc: "", ordem: 0 },
  mensagem: { texto: "", resp: null, arquivos: [], men: [], fixada: false, tarefa: null, tarefaTit: null },
};

export function limpar(tipo: Tipo, d: any, criando: boolean): Record<string, any> {
  const regra = CAMPOS[tipo];
  if (!regra || !d || typeof d !== "object") throw new Erro(400, "Operação inválida.");
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(d)) {
    if (tipo === "tarefa" && k.startsWith("check.")) { out["check." + id(k.slice(6))] = itemCheck(v); continue; }
    if (!Object.hasOwn(regra, k)) continue;
    if (!criando && FIXOS[tipo]?.includes(k)) continue;
    out[k] = regra[k](v);
  }
  return out;
}

export const PONTOS = [5, 10, 15, 25];
export const PAPEL_NOME: Record<Papel, string> = { dono: "dono", admin: "administrador", moderador: "moderador", membro: "membro" };
