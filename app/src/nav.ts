import { createNavigationContainerRef, StackActions } from "@react-navigation/native";
export type Rotas = {
  Entrar: undefined; Abas: { screen?: string } | undefined; Grupo: { s: string; screen?: string }; Tarefa: { s: string; id: string }; Conversa: { s: string; c: string; msg?: string };
  Pasta: { s: string; id: string }; Busca: { q?: string } | undefined; Avisos: undefined; Config: undefined; Conta: undefined; Aparencia: undefined; ConfigAvisos: undefined; Privacidade: undefined;
  Armazenamento: undefined; Dados: undefined; Ajuda: undefined; Sobre: undefined; NovoGrupo: undefined; AjustesGrupo: { s: string }; Convite: { codigo: string }; Personalizar: undefined; Lixeira: undefined; Etiquetas: { s: string }; NovaSenha: { token: string }; EntrarGoogle: { codigo?: string; erro?: string } | undefined;
};
export const nav = createNavigationContainerRef<Rotas>();
export function ir<K extends keyof Rotas>(tela: K, p?: Rotas[K]) { if (nav.isReady()) (nav as any).navigate(tela, p); }
export function abrir<K extends keyof Rotas>(tela: K, p?: Rotas[K]) { if (nav.isReady()) nav.dispatch(StackActions.push(tela as string, p as any)); }
export function voltar() { if (nav.canGoBack()) nav.goBack(); else ir("Abas"); }
/** Abre o conteúdo de um aviso: /e/ESPACO/t/TAREFA, /e/ESPACO/c/CANAL, /convite/CODIGO... */
export function abrirUrl(u: string) {
  const p = u.replace(/^\w+:\/\/[^/]*/, "").split("?")[0].split("/").filter(Boolean);
  if (p[0] === "convite" && p[1]) return ir("Convite", { codigo: p[1] });
  if (p[0] === "e" && p[1]) return p[2] === "t" ? ir("Tarefa", { s: p[1], id: p[3] }) : p[2] === "c" ? ir("Conversa", { s: p[1], c: p[3] ?? "geral" }) : ir("Grupo", { s: p[1] });
  ir("Abas");
}
