import type { Espaco } from "./espaco";
import type { Usuario } from "./usuario";
import type { Cofre } from "./cofre";
import type { Arquivo } from "./arquivo";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ESPACO: DurableObjectNamespace<Espaco>;
  USUARIO: DurableObjectNamespace<Usuario>;
  COFRE: DurableObjectNamespace<Cofre>;
  ARQUIVO: DurableObjectNamespace<Arquivo>;
  APP_SCHEME: string;
  // Segredos opcionais. Sem eles o recurso correspondente fica escondido no app.
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_TOKEN_URL?: string; // só para testes
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_URL?: string; // só para testes
  FCM_SERVICE_ACCOUNT?: string;
  ANDROID_SHA256?: string; // impressão digital da chave que assina o APK
}

export type Papel = "dono" | "admin" | "moderador" | "membro";
export const NIVEL: Record<Papel, number> = { membro: 1, moderador: 2, admin: 3, dono: 4 };

export type Tipo =
  | "espaco" | "membro" | "pasta" | "etiqueta" | "tarefa" | "comentario"
  | "canal" | "mensagem" | "leitura" | "arquivo" | "atividade" | "feito";

export interface Ent { id: string; type: Tipo; seq: number; upd: number; d: any }
export interface EntFio { id: string; type: Tipo; seq: number; upd?: number; d?: any; x?: 1 }

export type Op =
  | { op: string; k: "new"; type: Tipo; id: string; d: any }
  | { op: string; k: "set"; id: string; d: any; base?: number }
  | { op: string; k: "del"; id: string }
  | { op: string; k: "react"; id: string; emoji: string; on: boolean }
  | { op: string; k: "pegar"; id: string }
  | { op: string; k: "read"; ch: string; at: number };

export interface OpRes { op: string; ok: boolean; err?: string; conf?: string[]; perm?: boolean }

export type NotifTipo =
  | "atribuida" | "prazo" | "atrasada" | "concluida" | "mensagem"
  | "mencao" | "comentario" | "convite" | "alteracao" | "aprovacao";

export interface Notif {
  id: string; kind: NotifTipo; title: string; body: string;
  url: string; space?: string; at: number; tag?: string; code?: string;
}

export class Erro extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
