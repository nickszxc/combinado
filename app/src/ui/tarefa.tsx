import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, ScrollView, StyleSheet, View } from "react-native";
import { abrirMenu, Avatar, Avatares, avisar, Bloco, Botao, Campo, confirmar, erro, Folha, Icone, Linha, pedirTexto, Pilula, T, tatil, Toque, Barra } from "./base";
import { alfa, corPrio, F, useTema } from "./tema";
import { EscolheData, EscolheLugar, EscolhePessoas, EscolheRepeticao } from "./seletores";
import { loja, novoId, useLoja } from "../nucleo/loja";
import { atrasada, criarTarefa, duplicar, copiarDados, itens, livre, mudar, mudarStatus, pegar, podePontuar, progresso, recorrenciaTexto, valePontos, valor } from "../nucleo/tarefas";
import { difDias, prazoTexto } from "../nucleo/datas";
import { enviarArquivo, foto } from "../nucleo/midia";
import { PRIOS, STATUS, type Ent, type Status, type Tarefa } from "../nucleo/tipos";
import type { Recorrencia } from "../nucleo/recorrencia";
import { ir } from "../nav";

/** Escolhe de onde vem a foto. No navegador, a galeria já oferece a câmera. */
export function pedirFoto(titulo: string, f: (o: "camera" | "galeria") => void) {
  if (Platform.OS === "web") return f("galeria");
  abrirMenu(titulo, [{ icone: "camera-outline", nome: "Tirar foto", acao: () => f("camera") }, { icone: "image-outline", nome: "Escolher da galeria", acao: () => f("galeria") }]);
}
export function comprovar(s: string, e: Ent<Tarefa>, depois = true) {
  pedirFoto("Foto de comprovação", async (o) => {
    try { const f = await foto(o); if (!f) return; avisar("Enviando a foto…", "info"); const a = await enviarArquivo(s, f, { tarefa: e.id }); mudar(s, e.id, { foto: a.id, ...(depois ? { status: "concluida" } : {}) }); tatil("ok"); avisar(depois ? "Foto enviada e tarefa concluída." : "Foto enviada."); } catch (x) { erro(x); }
  });
}
export async function alternar(s: string, e: Ent<Tarefa>) {
  if (e.d.status === "concluida") { tatil(); return mudar(s, e.id, { status: "pendente" }); }
  if (e.d.status === "aguardando" && loja.nivel(s) < 3) return avisar("Essa tarefa está esperando um administrador aprovar.", "info");
  if (mudarStatus(s, e, "concluida") === "foto") { if (await confirmar("Essa tarefa pede uma foto", "Mostre que ficou pronto: envie uma foto para concluir.", "Enviar foto", false)) comprovar(s, e); return; }
  tatil("ok");
}
export async function trocarStatus(s: string, e: Ent<Tarefa>, st: Status) { if (e.d.status === st) return; if (mudarStatus(s, e, st) === "foto") { if (await confirmar("Essa tarefa pede uma foto", "Envie a foto para concluir.", "Enviar foto", false)) comprovar(s, e); } }

/** Bolinha de concluir. O anel leva a cor da prioridade e o visto já aparece de leve, para ficar claro que é de tocar. */
export function BotaoFeito({ s, e, tam = 30 }: { s: string; e: Ent<Tarefa>; tam?: number }) {
  const t = useTema(), d = e.d, feita = d.status === "concluida", espera = d.status === "aguardando", a = useRef(new Animated.Value(feita ? 1 : 0)).current, cor = d.prio >= 2 ? corPrio(t, d.prio) : t.c.suave;
  useEffect(() => { if (t.anima) Animated.spring(a, { toValue: feita ? 1 : 0, useNativeDriver: Platform.OS !== "web", speed: 18, bounciness: 12 }).start(); else a.setValue(feita ? 1 : 0); }, [feita]);
  return <Toque escala={0.85} hitSlop={10} onPress={() => void alternar(s, e)} accessibilityRole="checkbox" accessibilityState={{ checked: feita }} accessibilityLabel={feita ? `Reabrir ${d.titulo}` : `Concluir ${d.titulo}`} style={{ width: tam, height: tam }}>
    <View style={{ position: "absolute", inset: 0, borderRadius: tam, borderWidth: 2.2, borderColor: feita ? "transparent" : cor, borderStyle: espera ? "dashed" : "solid", alignItems: "center", justifyContent: "center" }}><View style={{ opacity: 0.35 }}><Icone n={espera ? "timer-sand" : "check"} s={tam * 0.55} cor={cor} /></View></View>
    <Animated.View style={{ position: "absolute", inset: 0, borderRadius: tam, backgroundColor: t.c.cor, alignItems: "center", justifyContent: "center", opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}><Icone n="check-bold" s={tam * 0.6} cor={t.c.naCor} /></Animated.View>
  </Toque>;
}
export function pegarJa(s: string, e: Ent<Tarefa>) { tatil("ok"); pegar(s, e.id); avisar("Combinado, essa é sua."); }
function BotaoPegar({ s, e }: { s: string; e: Ent<Tarefa> }) { return <Pilula icone="hand-back-right-outline" texto="Pegar" nome={`Pegar ${e.d.titulo}`} ativo onPress={() => pegarJa(s, e)} />; }
/** Escolhe o valor da tarefa. `null` volta para o automático, pela prioridade. */
export function menuPontos(d: Pick<Tarefa, "prio" | "pts">, f: (n: number | null) => void) {
  abrirMenu("Quanto vale?", [{ icone: "auto-fix", nome: `Automático: ${valor({ prio: d.prio, pts: null })} pontos`, marcado: !d.pts, acao: () => f(null) }, ...[5, 10, 20, 30, 50, 100].map((n) => ({ icone: "star-four-points-outline", nome: `${n} pontos`, marcado: d.pts === n, acao: () => f(n) })),
    { icone: "pencil-outline", nome: "Outro valor", acao: async () => { const x = await pedirTexto("Quantos pontos?", { valor: d.pts ? String(d.pts) : "", dica: "De 1 a 500", max: 3 }); if (x === null) return; const n = Number(x); if (!Number.isInteger(n) || n < 1 || n > 500) return avisar("Use um número de 1 a 500.", "erro"); f(n); } }]);
}
function Detalhes({ s, d, lugar }: { s: string; d: Tarefa; lugar?: boolean }) {
  const t = useTema(), at = atrasada(d), c = Object.values(d.check), esp = lugar ? loja.espaco(s) : null;
  const p = (n: string, x: string, cor = t.c.suave) => <View key={n + x} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icone n={n} s={14} cor={cor} /><T v="menor" cor={cor} numberOfLines={1}>{x}</T></View>;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 11, rowGap: 2 }}>
    {!!d.prazo && p(at ? "alert-circle" : "calendar-blank-outline", (at ? "Atrasada: " : "") + (at ? prazoTexto(d.prazo, d.diaTodo).toLowerCase() : prazoTexto(d.prazo, d.diaTodo)), at ? t.c.perigo : undefined)}
    {d.status === "andamento" && p("progress-clock", "Em andamento", t.de("anil"))}{d.status === "aguardando" && p("account-clock-outline", "Esperando aprovação", t.c.alerta)}{d.status === "cancelada" && p("cancel", "Cancelada")}
    {c.length > 0 && p("format-list-checks", `${c.filter((x) => x.f).length}/${c.length}`)}{!!d.recur && p(d.roda.length > 1 ? "account-convert-outline" : "repeat", d.roda.length > 1 ? "Rodízio" : "Repete")}{valePontos(s) && (!!d.pts || livre(d, s)) && d.status !== "cancelada" && p("star-four-points-outline", `${valor(d)} pts`)}
    {esp && esp.meta.tipo !== "pessoal" && p(esp.meta.icone, esp.nome, t.de(esp.meta.cor))}
  </View>;
}
export function Etiquetas({ s, ids }: { s: string; ids: string[] }) { const t = useTema(); const l = ids.map((i) => loja.pega(s, i)).filter(Boolean); if (!l.length) return null; return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>{l.map((x) => <View key={x!.id} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7, backgroundColor: t.fraca(x!.d.cor) }}><T v="mini" cor={t.de(x!.d.cor)}>{x!.d.nome}</T></View>)}</View>; }
export function ConteudoLinha({ s, e, lugar, ultimo }: { s: string; e: Ent<Tarefa>; lugar?: boolean; ultimo?: boolean }) {
  const t = useTema(), d = e.d, fim = d.status === "concluida" || d.status === "cancelada";
  return <View style={{ flexDirection: "row", gap: 13, paddingLeft: 14, paddingRight: 14, paddingVertical: 11, alignItems: "center", borderBottomWidth: ultimo ? 0 : StyleSheet.hairlineWidth, borderColor: t.c.linha }}>
    {!!d.cor && <View style={{ position: "absolute", left: 0, top: 9, bottom: 9, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: t.de(d.cor) }} />}
    <BotaoFeito s={s} e={e} />
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}><T v="medio" numberOfLines={2} cor={fim ? t.c.suave : undefined} style={fim ? { textDecorationLine: "line-through" } : undefined}>{d.titulo}</T><Detalhes s={s} d={d} lugar={lugar} /><Etiquetas s={s} ids={d.etiquetas} /></View>
    {livre(d, s) && <BotaoPegar s={s} e={e} />}
    {d.resp.length > 0 && loja.espaco(s)?.meta.tipo === "grupo" && <Avatares l={d.resp.map((u) => loja.membro(s, u))} s={30} max={2} />}
  </View>;
}
export function LinhaTarefa(p: { s: string; e: Ent<Tarefa>; lugar?: boolean; ultimo?: boolean }) { return <Toque escala={0.99} onPress={() => ir("Tarefa", { s: p.s, id: p.e.id })} onLongPress={() => menuTarefa(p.s, p.e)} accessibilityLabel={p.e.d.titulo}><ConteudoLinha {...p} /></Toque>; }
export function ListaTarefas({ l, lugar }: { l: { s: string; e: Ent<Tarefa> }[]; lugar?: boolean }) { return <Bloco>{l.map((x, i) => <LinhaTarefa key={x.e.id} {...x} lugar={lugar} ultimo={i === l.length - 1} />)}</Bloco>; }
export function Cartao({ s, e, lugar }: { s: string; e: Ent<Tarefa>; lugar?: boolean }) {
  const t = useTema(), d = e.d, c = itens(d), p = progresso(d);
  return <View style={{ backgroundColor: t.c.sup, borderRadius: 18, padding: 13, gap: 9, borderTopWidth: d.cor ? 4 : 0, borderColor: d.cor ? t.de(d.cor) : undefined }}>
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}><BotaoFeito s={s} e={e} tam={28} /><T v="medio" numberOfLines={3} style={{ flex: 1, minWidth: 0, paddingTop: 3, ...(d.status === "concluida" ? { textDecorationLine: "line-through", opacity: 0.6 } : {}) }}>{d.titulo}</T></View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><View style={{ flex: 1, minWidth: 0 }}><Detalhes s={s} d={d} lugar={lugar} /></View>{d.resp.length > 0 && loja.espaco(s)?.meta.tipo === "grupo" && <Avatares l={d.resp.map((u) => loja.membro(s, u))} s={24} max={2} />}</View><Etiquetas s={s} ids={d.etiquetas} />{(c.length > 0 || (p > 0 && p < 100)) && <Barra v={p} h={5} cor={d.cor ? t.de(d.cor) : undefined} />}
  </View>;
}

/* ---------- menu de ações ---------- */
let pedirLugar: (x: { titulo: string; f: (s: string, p: string | null) => void }) => void = () => {};
export let novaTarefa: (d?: Partial<Tarefa> & { s?: string }) => void = () => {};
export const escolherLugar = (titulo: string, f: (s: string, p: string | null) => void) => pedirLugar({ titulo, f });
export function menuTarefa(s: string, e: Ent<Tarefa>, naTela?: () => void) {
  const d = e.d, pode = d.por === loja.eu?.id || loja.nivel(s) >= 2, aprova = d.status === "aguardando" && loja.nivel(s) >= 3;
  if (d.lixo) return abrirMenu(d.titulo, [{ icone: "restore", nome: "Restaurar", acao: () => { mudar(s, e.id, { lixo: false }); avisar("Tarefa restaurada."); } }, pode && { icone: "delete-forever-outline", nome: "Excluir de vez", perigo: true, acao: async () => { if (await confirmar("Excluir de vez?", "A tarefa, os comentários e os anexos somem para todo mundo. Não dá para desfazer.", "Excluir de vez")) { loja.op(s, { k: "del", id: e.id }); naTela?.(); } } }]);
  abrirMenu(d.titulo, [
    aprova ? { icone: "check-decagram-outline", nome: "Aprovar", acao: () => void alternar(s, e) } : { icone: d.status === "concluida" ? "undo" : "check", nome: d.status === "concluida" ? "Reabrir" : "Concluir", acao: () => void alternar(s, e) },
    aprova && { icone: "reply-outline", nome: "Pedir ajustes", acao: () => mudar(s, e.id, { status: "andamento" }) },
    { icone: "progress-clock", nome: "Mudar status", acao: () => abrirMenu("Status", STATUS.filter((x) => x.id !== "aguardando" || d.exigeAprov).map((x) => ({ icone: x.icone, nome: x.nome, marcado: d.status === x.id, acao: () => void trocarStatus(s, e, x.id) }))) },
    { icone: "content-copy", nome: "Duplicar", acao: () => { duplicar(s, e); avisar("Tarefa duplicada."); } },
    { icone: "folder-move-outline", nome: "Mover para…", acao: () => escolherLugar("Mover para", (x, p) => {
      if (x === s) mudar(s, e.id, { pasta: p }); else { criarTarefa(x, { ...copiarDados(d, false), pasta: p }); mudar(s, e.id, { lixo: true }); naTela?.(); } avisar(x === s ? "Tarefa movida." : "Movida para outro grupo. Comentários e anexos ficam na original, na lixeira."); }) },
    { icone: "folder-multiple-outline", nome: "Copiar para…", acao: () => escolherLugar("Copiar para", (x, p) => { criarTarefa(x, { ...copiarDados(d, x === s), pasta: p }); avisar("Cópia criada."); }) },
    { icone: "message-arrow-right-outline", nome: "Enviar numa conversa", acao: () => compartilhar(s, e) },
    { icone: d.arquivada ? "archive-arrow-up-outline" : "archive-outline", nome: d.arquivada ? "Desarquivar" : "Arquivar", acao: () => { mudar(s, e.id, { arquivada: !d.arquivada }); avisar(d.arquivada ? "Tarefa desarquivada." : "Tarefa arquivada."); if (!d.arquivada) naTela?.(); } },
    pode && { icone: "trash-can-outline", nome: "Mover para a lixeira", perigo: true, acao: () => { mudar(s, e.id, { lixo: true }); avisar("Foi para a lixeira. Fica lá por 30 dias."); naTela?.(); } },
  ]);
}
function compartilhar(s: string, e: Ent<Tarefa>) {
  const l = loja.espacos().filter((x) => x.meta.tipo !== "pessoal").flatMap((x) => loja.lista(x.id, "canal").map((c) => ({ x, c })));
  if (!l.length) return avisar("Você ainda não tem conversas.", "info");
  abrirMenu("Enviar em qual conversa?", l.map(({ x, c }) => ({ icone: x.meta.tipo === "privada" ? "account-outline" : "pound", nome: x.meta.tipo === "privada" ? x.nome : `${x.nome}: ${c.d.nome}`, acao: () => { loja.op(x.id, { k: "new", type: "mensagem", id: novoId("m"), d: { canal: c.id, texto: "", tarefa: `${s}/${e.id}`, tarefaTit: e.d.titulo } }); avisar("Tarefa enviada na conversa."); } })));
}

/* ---------- criação rápida ---------- */
const Faixa = ({ children, vao = 8 }: { children: React.ReactNode; vao?: number }) => <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: vao, paddingHorizontal: 18 }}>{children}</ScrollView>;
function Rosto({ nome, rotulo, on, onPress, children }: { nome: string; rotulo: string; on: boolean; onPress: () => void; children: React.ReactNode }) {
  const t = useTema();
  return <Toque onPress={onPress} accessibilityLabel={rotulo} accessibilityState={{ selected: on }} style={{ alignItems: "center", gap: 5, width: 72 }}><View style={{ borderWidth: 3, borderColor: on ? t.c.cor : "transparent", borderRadius: 40, padding: 2 }}>{children}{on && <View style={{ position: "absolute", right: -3, bottom: -3, width: 23, height: 23, borderRadius: 12, backgroundColor: t.c.cor, borderWidth: 2, borderColor: t.c.fundo, alignItems: "center", justifyContent: "center" }}><Icone n="check-bold" s={12} cor={t.c.naCor} /></View>}</View><T v="mini" cor={on ? t.c.cor : t.c.suave} numberOfLines={1}>{nome}</T></Toque>;
}
export function AnfitriaoTarefa() {
  const t = useTema(), [ab, setAb] = useState(false), [lug, setLug] = useState<{ titulo: string; f: (s: string, p: string | null) => void } | null>(null), [lugAb, setLugAb] = useState(false);
  const [s, setS] = useState(""), [d, setD] = useState<Partial<Tarefa>>({}), [mais, setMais] = useState(false), [q, setQ] = useState<"" | "data" | "gente" | "lugar" | "rep" | "roda">("");
  const es = useLoja((l) => l.espaco(s), [s]), todos = useLoja((l) => l.espacos().filter((x) => x.meta.tipo !== "privada")), ms = useLoja((l) => l.membros(s), [s]);
  pedirLugar = (x) => { setLug(x); setLugAb(true); };
  novaTarefa = (x = {}) => { const { s: e, ...r } = x; tatil(); setS(e ?? loja.pessoal() ?? loja.espacos()[0]?.id ?? ""); setD({ titulo: "", desc: "", prio: 1, resp: [], roda: [], ...r }); setMais(false); setAb(true); };
  const m = (x: Partial<Tarefa>) => setD((y) => ({ ...y, ...x }));
  const criar = (mais: boolean) => {
    const tit = d.titulo?.trim(); if (!tit) return;
    const id = criarTarefa(s, { ...d, titulo: tit, lembretes: d.prazo ? loja.prefs.lembrete : [] }); tatil("ok");
    if (mais) return m({ titulo: "", desc: "" });
    setAb(false); avisar("Tarefa criada."); return id;
  };
  const grupo = es?.meta.tipo === "grupo", outro = !!d.prazo && !(d.diaTodo && [0, 1].includes(difDias(d.prazo)));
  const prazo = (n: number | null) => { if (n === null) return m({ prazo: null, recur: null, roda: [] }); const x = new Date(); x.setDate(x.getDate() + n); x.setHours(23, 59, 0, 0); m({ prazo: x.getTime(), diaTodo: true }); };
  const nomes = (d.resp ?? []).map((u) => loja.membro(s, u).nome.split(" ")[0]).join(", "), pasta = d.pasta ? loja.pega(s, d.pasta)?.d.nome : null;
  return <>
    <Folha aberta={ab} fechar={() => setAb(false)} titulo="Nova tarefa" rodape={<Botao texto="Criar tarefa" disabled={!d.titulo?.trim()} onPress={() => criar(false)} />}>
      <Campo placeholder="O que precisa ser feito?" value={d.titulo} onChangeText={(x) => m({ titulo: x })} autoFocus maxLength={200} style={{ fontFamily: F.m, fontSize: 18 * t.esc }} onSubmitEditing={() => criar(false)} returnKeyType="done" />
      {todos.length > 1 && <Faixa>{todos.map((x) => <Pilula key={x.id} icone={x.meta.tipo === "pessoal" ? "lock-outline" : x.meta.icone} texto={x.meta.tipo === "pessoal" ? "Só para mim" : x.nome} ativo={x.id === s} onPress={() => { if (x.id !== s) { setS(x.id); m({ resp: [], roda: [], etiquetas: [], pts: null, pasta: null }); } }} />)}</Faixa>}
      {grupo && <View style={{ gap: 8 }}><T v="h3">Quem faz?</T>{(d.roda?.length ?? 0) > 1 ? <Pilula icone="account-convert-outline" texto={`Rodízio de ${d.roda!.length}, começa com ${nomes}`} cor={t.c.cor} onPress={() => setQ("roda")} /> : <Faixa vao={14}>
        <Rosto nome="Quem quiser" rotulo="Quem quiser" on={!d.resp?.length} onPress={() => m({ resp: [] })}><View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: t.c.sup2, alignItems: "center", justifyContent: "center" }}><Icone n="hand-back-right-outline" s={25} cor={t.c.suave} /></View></Rosto>
        {ms.map((x) => { const on = !!d.resp?.includes(x.uid), eu = x.uid === loja.eu?.id; return <Rosto key={x.uid} nome={eu ? "Eu" : x.nome.split(" ")[0]} rotulo={eu ? `${x.nome} (você)` : x.nome} on={on} onPress={() => m({ resp: on ? d.resp!.filter((u) => u !== x.uid) : [...(d.resp ?? []), x.uid] })}><Avatar p={x} s={52} /></Rosto>; })}</Faixa>}</View>}
      <View style={{ gap: 8 }}><T v="h3">Para quando?</T><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Pilula texto="Sem prazo" ativo={!d.prazo} onPress={() => prazo(null)} /><Pilula texto="Hoje" ativo={!!d.prazo && !!d.diaTodo && difDias(d.prazo) === 0} onPress={() => prazo(0)} /><Pilula texto="Amanhã" ativo={!!d.prazo && !!d.diaTodo && difDias(d.prazo) === 1} onPress={() => prazo(1)} />
        <Pilula icone="calendar-blank-outline" nome="Outro dia" texto={outro ? prazoTexto(d.prazo!, d.diaTodo) : "Outro dia"} ativo={outro} onPress={() => setQ("data")} /></View></View>
      <Toque escala={0.98} onPress={() => setMais(!mais)} accessibilityLabel={mais ? "Menos opções" : "Mais opções"} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 }}><T v="menorM" cor={t.c.cor}>{mais ? "Menos opções" : "Mais opções"}</T><Icone n={mais ? "chevron-up" : "chevron-down"} s={19} cor={t.c.cor} />{!mais && <T v="menor" cor={t.c.suave}>repetir, prioridade, pasta</T>}</Toque>
      {mais && <><Bloco>
        <Linha icone="repeat" titulo={d.recur ? recorrenciaTexto(d.recur) : "Repetir"} onPress={() => { if (!d.prazo) return avisar("Escolha para quando primeiro: a repetição conta a partir desse dia.", "info"); setQ("rep"); }} />
        {!!d.recur && grupo && <Linha icone="account-convert-outline" titulo={(d.roda?.length ?? 0) > 1 ? `Rodízio de ${d.roda!.length} pessoas` : "Revezar entre pessoas"} sub="A vez passa sozinha para a próxima" onPress={() => setQ("roda")} />}
        <Linha icone="folder-outline" titulo={pasta ?? "Guardar numa pasta"} onPress={() => setQ("lugar")} ultimo={!(valePontos(s) && podePontuar(s))} />
        {valePontos(s) && podePontuar(s) && <Linha ultimo icone="star-four-points-outline" titulo="Pontos da tarefa" direita={<T v="medio" cor={d.pts ? t.de("manga") : t.c.suave}>{valor({ prio: d.prio ?? 1, pts: d.pts })}</T>} onPress={() => menuPontos({ prio: d.prio ?? 1, pts: d.pts }, (n) => m({ pts: n }))} />}</Bloco>
      <View style={{ gap: 7 }}><T v="menorM" cor={t.c.suave}>Prioridade</T><View style={{ flexDirection: "row", gap: 7, flexWrap: "wrap" }}>{PRIOS.map((p) => <Pilula key={p.id} texto={p.nome} icone="flag-outline" ativo={d.prio === p.id} cor={corPrio(t, p.id)} onPress={() => m({ prio: p.id })} />)}</View></View>
      <Campo placeholder="Detalhes" value={d.desc} onChangeText={(x) => m({ desc: x })} multiline style={{ minHeight: 60 }} /><Botao tipo="texto" texto="Criar e fazer outra" disabled={!d.titulo?.trim()} onPress={() => criar(true)} /></>}
    </Folha>
    <EscolheData aberta={q === "data"} fechar={() => setQ("")} valor={d.prazo ?? null} diaTodo={!!d.diaTodo} aplicar={(v, dt) => m({ prazo: v, diaTodo: dt, ...(v ? {} : { recur: null, roda: [] }) })} />
    <EscolhePessoas aberta={q === "gente"} fechar={() => setQ("")} s={s} v={d.resp ?? []} aplicar={(u) => m({ resp: u, roda: [] })} />
    <EscolhePessoas aberta={q === "roda"} fechar={() => setQ("")} s={s} ordem titulo="Rodízio" v={d.roda ?? []} aplicar={(u) => m(u.length > 1 ? { roda: u, resp: [u[0]] } : { roda: [] })} />
    <EscolheLugar aberta={q === "lugar"} fechar={() => setQ("")} aplicar={(x, p) => { setS(x); m({ pasta: p, ...(x !== s ? { resp: [], roda: [], etiquetas: [], pts: null } : {}) }); }} />
    <EscolheRepeticao aberta={q === "rep"} fechar={() => setQ("")} v={(d.recur as Recorrencia) ?? null} prazo={d.prazo ?? null} aplicar={(r) => m({ recur: r, ...(r ? {} : { roda: [] }) })} />
    <EscolheLugar aberta={lugAb} fechar={() => setLugAb(false)} titulo={lug?.titulo} aplicar={(x, p) => lug?.f(x, p)} />
  </>;
}
export { pedirTexto, alfa };
