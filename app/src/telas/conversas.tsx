import React from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { abrirMenu, Avatar, avisar, Bloco, Conta, confirmar, erro, Icone, IconeCor, Linha, pedirTexto, Secao, T, Vazio, Botao } from "../ui/base";
import { useTema } from "../ui/tema";
import { api } from "../nucleo/base";
import { loja, novoId, useLoja, type EspacoRef } from "../nucleo/loja";
import { haQuanto } from "../nucleo/datas";
import { ir } from "../nav";
import { CabecalhoAba } from "./abas";
import type { Ent, Mensagem } from "../nucleo/tipos";

export async function novaConversa() {
  const u = await pedirTexto("Conversar com quem?", { dica: "Identificador, ex.: @maria", botao: "Abrir conversa" }); if (!u) return;
  try { const r = await api("POST", "/api/conversas", { usuario: u.trim().replace(/^@/, "").toLowerCase() }); await loja.sincronizar(); ir("Conversa", { s: r.id, c: "geral" }); } catch (e) { erro(e); }
}
export function resumoMsg(s: string, m?: Ent<Mensagem>) {
  if (!m) return "Nenhuma mensagem ainda"; if (m.d.apagada) return "Mensagem apagada";
  const a = m.d.arquivos[0] && loja.pega(s, m.d.arquivos[0])?.d, q = m.d.por === loja.eu?.id ? "Você: " : loja.espaco(s)?.meta.tipo === "grupo" ? loja.membro(s, m.d.por).nome.split(" ")[0] + ": " : "";
  return q + (m.d.texto || (m.d.tarefa ? `Tarefa: ${m.d.tarefaTit}` : a?.mime.startsWith("image/") ? "Foto" : a?.mime.startsWith("audio/") ? "Áudio" : a?.mime.startsWith("video/") ? "Vídeo" : a?.nome ?? "Arquivo"));
}
export function useCanais(s?: string) {
  return useLoja((l) => l.espacos().filter((e) => e.meta.tipo !== "pessoal" && (!s || e.id === s)).flatMap((e) => {
    const ms = l.lista<Mensagem>(e.id, "mensagem");
    return l.lista(e.id, "canal").map((c) => { let u: Ent<Mensagem> | undefined; for (const m of ms) if (m.d.canal === c.id && (!u || m.d.em > u.d.em)) u = m; return { e, c, u, n: l.naoLidas(e.id, c.id), dig: [...(l.digitando.get(e.id + c.id)?.keys() ?? [])] }; });
  }).sort((a, b) => (b.u?.d.em ?? b.e.meta.criado) - (a.u?.d.em ?? a.e.meta.criado)), [s]);
}
export function menuCanal(e: EspacoRef, c: Ent) {
  const mudo = (loja.prefs.silenciados[e.id] ?? 0) > Date.now(), mod = e.meta.tipo === "grupo" && loja.nivel(e.id) >= 2;
  abrirMenu(e.meta.tipo === "privada" ? e.nome : c.d.nome, [
    { icone: "check-all", nome: "Marcar como lida", acao: () => loja.op(e.id, { k: "read", ch: c.id, at: Date.now(), priv: !loja.prefs.confirmarLeitura }) },
    { icone: mudo ? "bell-ring-outline" : "bell-off-outline", nome: mudo ? "Voltar a avisar" : "Silenciar", acao: () => (mudo ? void loja.definirPrefs({ silenciados: Object.fromEntries(Object.entries(loja.prefs.silenciados).filter(([k]) => k !== e.id)) }) : silenciar(e.id)) },
    mod && { icone: "pencil-outline", nome: "Renomear canal", acao: async () => { const n = await pedirTexto("Nome do canal", { valor: c.d.nome, max: 40 }); if (n) loja.op(e.id, { k: "set", id: c.id, d: { nome: n } }); } },
    mod && c.id !== "geral" && { icone: "trash-can-outline", nome: "Excluir canal", perigo: true, acao: async () => { if (await confirmar(`Excluir “${c.d.nome}”?`, "Todas as mensagens do canal somem para todo mundo.", "Excluir canal")) { loja.op(e.id, { k: "del", id: c.id }); } } },
  ]);
}
export function silenciar(s: string) {
  const f = (h: number) => () => { void loja.definirPrefs({ silenciados: { ...loja.prefs.silenciados, [s]: Date.now() + h * 3600e3 } }); avisar("Silenciado."); };
  abrirMenu("Silenciar por quanto tempo?", [{ icone: "clock-outline", nome: "8 horas", acao: f(8) }, { icone: "calendar-week", nome: "1 semana", acao: f(168) }, { icone: "bell-off-outline", nome: "Até eu voltar a ligar", acao: f(24 * 3650) }]);
}
export async function novoCanal(s: string) { const n = await pedirTexto("Novo canal", { dica: "Ex.: Compras", botao: "Criar canal", max: 40 }); if (n) { const id = novoId("n"); loja.op(s, { k: "new", type: "canal", id, d: { nome: n, ordem: Date.now() } }); ir("Conversa", { s, c: id }); } }
export function ListaCanais({ l, noGrupo }: { l: ReturnType<typeof useCanais>; noGrupo?: boolean }) {
  const t = useTema(), sil = useLoja((x) => x.prefs.silenciados);
  return <Bloco>{l.map(({ e, c, u, n, dig }, i) => { const pv = e.meta.tipo === "privada", q = dig.length ? `${pv ? "" : loja.membro(e.id, dig[0]).nome.split(" ")[0] + " está "}digitando…` : "";
    return <Linha key={e.id + c.id} ultimo={i === l.length - 1} esquerda={pv && e.outro ? <Avatar p={e.outro} s={46} ponto /> : noGrupo ? <Icone n="pound" cor={t.de(e.meta.cor)} s={26} /> : <IconeCor n={e.meta.icone} cor={e.meta.cor} s={46} />} titulo={pv ? e.nome : noGrupo ? c.d.nome : c.id === "geral" ? e.nome : `${e.nome}, ${c.d.nome}`} onPress={() => ir("Conversa", { s: e.id, c: c.id })} onLongPress={() => menuCanal(e, c)}
      direita={<View style={{ alignItems: "flex-end", gap: 4 }}><T v="mini" cor={n ? t.c.cor : t.c.suave}>{u ? haQuanto(u.d.em) : ""}</T><View style={{ flexDirection: "row", gap: 5, minHeight: 19 }}>{(sil[e.id] ?? 0) > Date.now() && <Icone n="bell-off-outline" s={16} cor={t.c.suave} />}<Conta n={n} /></View></View>} previa={<T v="menor" numberOfLines={1} cor={q ? t.c.cor : n ? t.c.tinta : t.c.suave}>{q || resumoMsg(e.id, u)}</T>} />; })}</Bloco>;
}
export function Conversas() {
  const ins = useSafeAreaInsets(), l = useCanais();
  return <View style={{ flex: 1 }}><CabecalhoAba titulo="Conversas" menu={[{ icone: "account-plus-outline", nome: "Nova conversa", acao: novaConversa }, { icone: "account-multiple-plus-outline", nome: "Novo grupo", acao: () => ir("NovoGrupo") }]} />
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 14, paddingBottom: 40 + ins.bottom, width: "100%", maxWidth: 760, alignSelf: "center" }}>
      {l.length ? <ListaCanais l={l} /> : <Bloco><Vazio icone="message-outline" titulo="Nenhuma conversa ainda" texto="Chame alguém pelo identificador ou crie um grupo." botao="Nova conversa" onPress={novaConversa} /></Bloco>}
      {l.length > 0 && <Botao tipo="fraco" icone="account-plus-outline" texto="Nova conversa" onPress={novaConversa} />}
    </ScrollView></View>;
}
export { Secao };
