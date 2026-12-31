import type { Recorrencia } from "./recorrencia";
export type Papel = "dono" | "admin" | "moderador" | "membro";
export const NIVEL: Record<Papel, number> = { membro: 1, moderador: 2, admin: 3, dono: 4 };
export const PAPEL_NOME: Record<Papel, string> = { dono: "Dono", admin: "Administrador", moderador: "Moderador", membro: "Membro" };
export type Tipo = "espaco" | "membro" | "pasta" | "etiqueta" | "tarefa" | "comentario" | "canal" | "mensagem" | "leitura" | "arquivo" | "atividade" | "feito";
export interface Ent<D = any> { id: string; type: Tipo; seq: number; upd: number; d: D; pend?: boolean }
export type Status = "pendente" | "andamento" | "aguardando" | "concluida" | "cancelada";
export interface ItemCheck { t: string; f: boolean; o: number }
export interface Tarefa {
  titulo: string; desc: string; pasta: string | null; status: Status; prio: 0 | 1 | 2 | 3; prazo: number | null; diaTodo: boolean;
  resp: string[]; cor: string | null; etiquetas: string[]; check: Record<string, ItemCheck>; prog: number; lembretes: number[];
  foto: string | null; exigeFoto: boolean; exigeAprov: boolean; pts?: number | null; livre?: boolean; recur: Recorrencia | null; roda: string[]; ordem: number;
  arquivada: boolean; lixo: number | null; por: string; em: number; feitoEm?: number | null; feitoPor?: string | null; enviadoPor?: string; prox?: string;
}
export interface Pasta { nome: string; icone: string; cor: string; pai: string | null; ordem: number; ver: "todos" | "mods" | "lista"; lista: string[]; por: string }
export interface Membro { uid: string; nome: string; usuario: string; foto: string | null; papel: Papel; entrou: number; saiu?: number }
export interface Mensagem { canal: string; texto: string; resp: string | null; arquivos: string[]; men: string[]; fixada: boolean; tarefa: string | null; tarefaTit: string | null; por: string; em: number; editado?: number; apagada?: boolean; rx: Record<string, string[]> }
export interface Arq { nome: string; mime: string; tam: number; por: string; em: number; tarefa?: string; canal?: string; pasta?: string | null; dur?: number; larg?: number; alt?: number }
export interface MetaEspaco { tipo: "pessoal" | "grupo" | "privada"; nome: string; desc: string; icone: string; cor: string; jogo: boolean; edicaoLivre: boolean; pontosLivres?: boolean; dono: string; criado: number }
export interface Aviso { id: string; kind: string; title: string; body: string; url: string; space?: string; at: number; code?: string; lido: boolean }
export interface Eu { id: string; email: string; nome: string; usuario: string; foto: string | null; bio: string; senha: boolean; google: boolean }
export interface Prefs {
  tema: "sistema" | "claro" | "escuro"; cor: string; escala: number; tato: boolean; animacoes: boolean;
  home: string[]; homeOculto: string[]; favoritos: string[]; silenciados: Record<string, number>; grupos: Record<string, "tudo" | "mencoes" | "nada">;
  notif: Record<string, boolean>; push: boolean; som: boolean; vibrar: boolean; silencioso: { ligado: boolean; de: number; ate: number }; tzo: number;
  lembrete: number[]; jogo: boolean; metaDia: number; metaSemana: number; mostrarOnline: boolean; confirmarLeitura: boolean;
}
export const PREFS: Prefs = {
  tema: "escuro", cor: "mata", escala: 1, tato: true, animacoes: true,
  home: ["resumo", "atrasadas", "hoje", "livres", "proximas", "grupos", "pastas", "progresso", "atividade", "busca"], homeOculto: ["progresso", "atividade", "busca"], favoritos: [], silenciados: {}, grupos: {},
  notif: { atribuida: true, prazo: true, atrasada: true, concluida: true, mensagem: true, mencao: true, comentario: true, convite: true, alteracao: true, aprovacao: true },
  push: true, som: true, vibrar: true, silencioso: { ligado: false, de: 1320, ate: 420 }, tzo: 180, lembrete: [60], jogo: true, metaDia: 3, metaSemana: 15, mostrarOnline: true, confirmarLeitura: true,
};
export const STATUS: { id: Status; nome: string; icone: string }[] = [
  { id: "pendente", nome: "Pendente", icone: "circle-outline" }, { id: "andamento", nome: "Em andamento", icone: "progress-clock" },
  { id: "aguardando", nome: "Aguardando aprovação", icone: "account-clock-outline" }, { id: "concluida", nome: "Concluída", icone: "check-circle" },
  { id: "cancelada", nome: "Cancelada", icone: "cancel" },
];
export const PRIOS = [{ id: 0, nome: "Baixa" }, { id: 1, nome: "Média" }, { id: 2, nome: "Alta" }, { id: 3, nome: "Urgente" }] as const;
export const PADRAO: Partial<Record<Tipo, any>> = {
  pasta: { nome: "", icone: "folder-outline", cor: "mata", pai: null, ordem: 0, ver: "todos", lista: [] }, etiqueta: { nome: "", cor: "mata" },
  tarefa: { titulo: "", desc: "", pasta: null, status: "pendente", prio: 1, prazo: null, diaTodo: false, resp: [], cor: null, etiquetas: [], check: {}, prog: 0, lembretes: [], foto: null, exigeFoto: false, exigeAprov: false, pts: null, recur: null, roda: [], ordem: 0, arquivada: false, lixo: null },
  comentario: { texto: "", arquivos: [], men: [] }, canal: { nome: "", desc: "", ordem: 0 },
  mensagem: { texto: "", resp: null, arquivos: [], men: [], fixada: false, tarefa: null, tarefaTit: null, rx: {} },
};
