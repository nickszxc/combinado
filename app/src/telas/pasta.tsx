import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { abrirMenu, avisar, Barra, Bloco, Botao, BotaoIcone, confirmar, Folha, Icone, IconeCor, Linha, pedirTexto, T, Tela, Toque, Vazio } from "../ui/base";
import { useTema } from "../ui/tema";
import { AreaArrasto, Arrastavel, Soltavel } from "../ui/arrastar";
import { arvore, EscolhePessoas } from "../ui/seletores";
import { escolherLugar, menuTarefa, novaTarefa, ConteudoLinha } from "../ui/tarefa";
import { loja, novoId, useLoja } from "../nucleo/loja";
import { copiarPasta, criarTarefa, copiarDados, mudar, progressoPasta, ramo, aberta, ordenar } from "../nucleo/tarefas";
import type { Ent, Pasta as P, Tarefa } from "../nucleo/tipos";
import { ir, voltar } from "../nav";
import { EditaVisual, LinhaArquivo } from "./grupo";
import { Painel } from "./tarefas";

const chave = (s: string, id: string) => `${s}/${id}`;
let abreEdicao: (x: { s: string; id: string; q: "visual" | "acesso" }) => void = () => {};
export async function novaPasta(s: string, pai: string | null) { const n = await pedirTexto(pai ? "Nova subpasta" : "Nova pasta", { dica: "Ex.: Cozinha", botao: "Criar pasta" }); if (n) loja.op(s, { k: "new", type: "pasta", id: novoId("g"), d: { nome: n, pai, cor: pai ? loja.pega(s, pai)?.d.cor : "mata", ordem: Date.now() } }); }
export function menuPasta(s: string, id: string, naTela?: () => void) {
  const p = loja.pega<P>(s, id); if (!p) return;
  const fav = loja.prefs.favoritos.includes(chave(s, id)), grupo = loja.espaco(s)?.meta.tipo === "grupo", meu = p.d.por === loja.eu?.id;
  abrirMenu(p.d.nome, [
    { icone: "clipboard-plus-outline", nome: "Nova tarefa aqui", acao: () => novaTarefa({ s, pasta: id }) }, { icone: "folder-plus-outline", nome: "Nova subpasta", acao: () => void novaPasta(s, id) },
    { icone: fav ? "star-off-outline" : "star-outline", nome: fav ? "Tirar dos favoritos" : "Favoritar", acao: () => void loja.definirPrefs({ favoritos: fav ? loja.prefs.favoritos.filter((x) => x !== chave(s, id)) : [...loja.prefs.favoritos, chave(s, id)] }) },
    { icone: "palette-outline", nome: "Nome, ícone e cor", acao: () => abreEdicao({ s, id, q: "visual" }) }, grupo && (meu || loja.nivel(s) >= 3) && { icone: "lock-outline", nome: "Quem pode ver", acao: () => abreEdicao({ s, id, q: "acesso" }) },
    { icone: "folder-move-outline", nome: "Mover para…", acao: () => escolherLugar("Mover para", (x, d) => { if (x !== s) return avisar("Para outro grupo, use “Copiar para”.", "info"); if (d && ramo(s, id).has(d)) return avisar("Uma pasta não pode ficar dentro dela mesma.", "erro"); mudar(s, id, { pai: d }); }) },
    { icone: "folder-multiple-outline", nome: "Copiar para…", acao: () => escolherLugar("Copiar para", (x, d) => { copiarPasta(s, id, x, d); avisar("Pasta copiada com subpastas e tarefas."); }) },
    (meu || loja.nivel(s) >= 2) && { icone: "trash-can-outline", nome: "Excluir pasta", perigo: true, acao: async () => { if (await confirmar(`Excluir “${p.d.nome}”?`, "As subpastas são excluídas e as tarefas vão para a lixeira, onde ficam por 30 dias.", "Excluir pasta")) { loja.op(s, { k: "del", id }); naTela?.(); } } },
  ]);
}
export function AnfitriaoPasta() {
  const t = useTema(), [x, setX] = useState<{ s: string; id: string; q: "visual" | "acesso" } | null>(null), [l, setL] = useState(false), p = useLoja((y) => (x ? y.pega<P>(x.s, x.id)?.d : null), [x]);
  abreEdicao = setX; if (!x || !p) return null;
  if (x.q === "visual") return <EditaVisual titulo="Editar pasta" d={{ nome: p.nome, icone: p.icone, cor: p.cor }} fechar={() => setX(null)} salvar={(d) => mudar(x.s, x.id, { nome: d.nome.trim(), icone: d.icone, cor: d.cor })} />;
  const op = [["todos", "earth", "Todo o grupo", "Qualquer participante vê"], ["mods", "shield-outline", "Moderadores e administradores", "Membros comuns não veem"], ["lista", "account-lock-outline", "Pessoas escolhidas", p.lista.length ? p.lista.map((u) => loja.membro(x.s, u).nome.split(" ")[0]).join(", ") : "Escolha quem vê"]] as const;
  return <><Folha aberta fechar={() => setX(null)} titulo="Quem pode ver"><Bloco>{op.map(([k, i, n, d], j) => <Linha key={k} icone={i} titulo={n} sub={d} ultimo={j === 2} onPress={() => { if (k === "lista") setL(true); else mudar(x.s, x.id, { ver: k }); }} direita={<Icone n={p.ver === k ? "radiobox-marked" : "radiobox-blank"} cor={p.ver === k ? t.c.cor : t.c.suave} />} />)}</Bloco><T v="menor" cor={t.c.suave}>Vale para tudo dentro da pasta. Administradores e quem criou sempre veem, e quem é responsável por uma tarefa vê essa tarefa.</T></Folha>
    <EscolhePessoas aberta={l} fechar={() => setL(false)} s={x.s} v={p.lista} titulo="Quem vê esta pasta?" aplicar={(u) => mudar(x.s, x.id, { ver: "lista", lista: u })} /></>;
}
type D = { t: "p"; id: string } | { t: "t"; id: string };
/** Árvore de pastas com arrastar e soltar: solte sobre uma pasta para guardar dentro, ou na linha entre elas para reordenar. */
export function Arvore({ s }: { s: string }) {
  const t = useTema(), ins = useSafeAreaInsets(), l = useLoja(() => arvore(s), [s]), ts = useLoja((x) => x.lista<Tarefa>(s, "tarefa").filter((e) => !e.d.lixo && !e.d.arquivada && aberta(e.d)).sort(ordenar), [s]), fav = useLoja((x) => x.prefs.favoritos), [fechadas, setF] = useState<Set<string>>(new Set());
  const pais = new Map(l.map((x) => [x.id, x.p.pai])), some = (id: string) => { for (let p = pais.get(id); p; p = pais.get(p)) if (fechadas.has(p)) return true; return false; };
  const pode = (alvo: string | null) => (d: D) => d.t === "t" || !alvo || !ramo(s, d.id).has(alvo);
  const dentro = (alvo: string | null) => (d: D) => { if (d.t === "t") { mudar(s, d.id, { pasta: alvo }); avisar(alvo ? `Guardada em ${loja.pega(s, alvo)?.d.nome}.` : "Tarefa fora de pastas."); } else mudar(s, d.id, { pai: alvo, ordem: Date.now() }); };
  const antes = (x: { id: string; p: P }) => (d: D) => { const irm = l.filter((y) => y.p.pai === x.p.pai && y.id !== d.id), i = irm.findIndex((y) => y.id === x.id), a = irm[i - 1]?.p.ordem ?? x.p.ordem - 2000; mudar(s, d.id, { pai: x.p.pai, ordem: (a + x.p.ordem) / 2 }); };
  const linhas = (pid: string | null, n: number) => ts.filter((e) => (e.d.pasta && pais.has(e.d.pasta) ? e.d.pasta : null) === pid).map((e) => <Arrastavel key={e.id} dados={{ t: "t", id: e.id } satisfies D} nome={e.d.titulo} fantasma={<T v="medio" numberOfLines={1} style={{ padding: 12 }}>{e.d.titulo}</T>} aoTocar={() => ir("Tarefa", { s, id: e.id })} aoMenu={() => menuTarefa(s, e)} style={{ paddingLeft: n * 20 }}><ConteudoLinha s={s} e={e} /></Arrastavel>);
  return <AreaArrasto><ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 110 + ins.bottom, width: "100%", maxWidth: 760, alignSelf: "center" }}>
    {l.length > 0 && <Bloco>{l.filter((x) => !some(x.id)).map((x) => { const pr = progressoPasta(s, x.id), f = fechadas.has(x.id); return <View key={x.id}>
      <Soltavel id={"a:" + x.id} solta={antes(x)} aceita={(d: D) => d.t === "p" && d.id !== x.id && pode(x.p.pai)(d)} style={(q) => ({ height: 8, marginBottom: -4, marginTop: -4, zIndex: 3, justifyContent: "center", paddingLeft: 12 + x.nivel * 20 })}>{(q) => <View style={{ height: 3, borderRadius: 3, backgroundColor: q ? t.c.cor : "transparent" }} />}</Soltavel>
      <Soltavel id={"p:" + x.id} solta={dentro(x.id)} aceita={(d: D) => d.id !== x.id && pode(x.id)(d)} style={(q) => ({ backgroundColor: q ? t.c.corFraca : "transparent" })}><Arrastavel dados={{ t: "p", id: x.id } satisfies D} nome={`Pasta ${x.p.nome}`} fantasma={<View style={{ flexDirection: "row", gap: 10, padding: 12, alignItems: "center" }}><Icone n={x.p.icone} cor={t.de(x.p.cor)} /><T v="medio">{x.p.nome}</T></View>} aoTocar={() => ir("Pasta", { s, id: x.id })} aoMenu={() => menuPasta(s, x.id)}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 6 + x.nivel * 20, paddingRight: 4, minHeight: 58 }}><BotaoIcone n={f ? "chevron-right" : "chevron-down"} s={20} nome={f ? `Abrir ${x.p.nome}` : `Fechar ${x.p.nome}`} cor={t.c.suave} onPress={() => setF((y) => { const z = new Set(y); if (f) z.delete(x.id); else z.add(x.id); return z; })} /><Icone n={x.p.icone} s={25} cor={t.de(x.p.cor)} /><View style={{ flex: 1, minWidth: 0, gap: 5 }}><View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><T v="medio" numberOfLines={1} style={{ flexShrink: 1 }}>{x.p.nome}</T>{x.p.ver !== "todos" && <Icone n="lock-outline" s={14} cor={t.c.suave} />}{fav.includes(chave(s, x.id)) && <Icone n="star" s={14} cor={t.de("manga")} />}</View>{pr.total > 0 && <Barra h={4} v={(pr.feitas / pr.total) * 100} cor={t.de(x.p.cor)} />}</View><T v="menor" cor={t.c.suave}>{pr.total ? `${pr.feitas}/${pr.total}` : ""}</T><BotaoIcone n="dots-vertical" s={20} nome={`Opções de ${x.p.nome}`} cor={t.c.suave} onPress={() => menuPasta(s, x.id)} /></View></Arrastavel></Soltavel>
      {!f && linhas(x.id, x.nivel + 1)}</View>; })}</Bloco>}
    {l.length > 0 && <Soltavel id="raiz" solta={dentro(null)} style={(q) => ({ borderRadius: 20, borderWidth: 2, borderStyle: "dashed", borderColor: q ? t.c.cor : t.c.linha, overflow: "hidden", backgroundColor: q ? t.c.corFraca : "transparent" })}><T v="menorM" cor={t.c.suave} style={{ padding: 12 }}>Fora de pastas</T>{linhas(null, 0)}</Soltavel>}
    {!l.length && <Vazio icone="folder-outline" titulo="Organize por lugar ou assunto" texto="Crie pastas como Cozinha, Banheiro ou Escola, e subpastas dentro delas." />}
    <Botao tipo="fraco" icone="folder-plus-outline" texto="Nova pasta" onPress={() => void novaPasta(s, null)} />{l.length > 0 && <T v="menor" centro cor={t.c.suave}>Segure e arraste para guardar tarefas ou mudar pastas de lugar.</T>}
  </ScrollView></AreaArrasto>;
}
export function Pasta({ route }: any) {
  const { s, id } = route.params as { s: string; id: string }, t = useTema(), p = useLoja((l) => l.pega<P>(s, id)?.d, [s, id]), cam = useLoja((l) => l.caminho(s, id), [s, id]), subs = useLoja(() => arvore(s).filter((x) => x.p.pai === id), [s, id]), l = useLoja((x) => x.lista<Tarefa>(s, "tarefa").filter((e) => e.d.pasta === id && !e.d.lixo && !e.d.arquivada).map((e) => ({ s, e })), [s, id]), pr = useLoja(() => progressoPasta(s, id), [s, id]), arq = useLoja((x) => x.lista(s, "arquivo").filter((a) => a.d.pasta === id), [s, id]);
  if (!p) return <Tela titulo="Pasta" voltar={voltar}><Vazio icone="folder-off-outline" titulo="Esta pasta não existe mais" /></Tela>;
  return <View style={{ flex: 1 }}><Tela semRolar titulo={p.nome} sub={[loja.espaco(s)?.nome, ...cam.slice(0, -1).map((c) => c.d.nome)].join(" / ")} voltar={voltar} esquerda={<IconeCor n={p.icone} cor={p.cor} s={38} />} direita={<BotaoIcone n="dots-vertical" nome="Opções da pasta" onPress={() => menuPasta(s, id, voltar)} />}>
    <Painel itens={l} s={s} semMinhas novo={{ s, pasta: id }} topo={<View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 12, width: "100%", maxWidth: 900, alignSelf: "center" }}>{pr.total > 0 && <View style={{ gap: 6 }}><Barra v={(pr.feitas / pr.total) * 100} cor={t.de(p.cor)} /><T v="menor" cor={t.c.suave}>{pr.feitas} de {pr.total} concluídas, contando subpastas</T></View>}
      {subs.length > 0 && <Bloco>{subs.map((x, i) => { const q = progressoPasta(s, x.id); return <Linha key={x.id} ultimo={i === subs.length - 1} icone={x.p.icone} iconeCor={t.de(x.p.cor)} titulo={x.p.nome} direita={<T v="menor" cor={t.c.suave}>{q.total ? `${q.feitas}/${q.total}` : ""}</T>} onPress={() => ir("Pasta", { s, id: x.id })} onLongPress={() => menuPasta(s, x.id)} />; })}</Bloco>}{arq.length > 0 && <Bloco>{arq.map((a: Ent, i: number) => <LinhaArquivo key={a.id} s={s} a={a} ultimo={i === arq.length - 1} />)}</Bloco>}</View>} /></Tela>
    <View pointerEvents="box-none" style={{ position: "absolute", right: 16, bottom: 20 }}><Toque accessibilityLabel="Nova tarefa nesta pasta" escala={0.9} onPress={() => novaTarefa({ s, pasta: id })} style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: t.c.cor, alignItems: "center", justifyContent: "center", boxShadow: `0 6px 16px ${t.c.sombra}` }}><Icone n="plus" s={30} cor={t.c.naCor} /></Toque></View></View>;
}
export { criarTarefa, copiarDados };
