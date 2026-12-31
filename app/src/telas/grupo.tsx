import React, { useState } from "react";
import { Platform, ScrollView, Share, View } from "react-native";
import { createMaterialTopTabNavigator } from "@react-navigation/material-top-tabs";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { abrirMenu, Avatar, avisar, Barra, Bloco, Botao, BotaoIcone, Campo, Chave, confirmar, erro, Folha, Icone, IconeCor, Linha, pedirTexto, Pilula, Secao, T, Tela, Toque, Vazio } from "../ui/base";
import { F, useTema } from "../ui/tema";
import { EscolheCor, EscolheIcone, EscolhePessoas } from "../ui/seletores";
import { ListaTarefas, novaTarefa } from "../ui/tarefa";
import { api, SERVIDOR } from "../nucleo/base";
import { loja, novoId, useLoja } from "../nucleo/loja";
import { aberta, atrasada, feitos, livre, ordenar, progressoPasta } from "../nucleo/tarefas";
import { haQuanto, inicioSemana, somaDias, tamanho } from "../nucleo/datas";
import { documento, enviarArquivo, foto } from "../nucleo/midia";
import { NIVEL, PAPEL_NOME, type Arq, type Ent, type Membro, type Papel } from "../nucleo/tipos";
import { ir, voltar } from "../nav";
import { Painel } from "./tarefas";
import { ListaCanais, novoCanal, silenciar, useCanais } from "./conversas";
import { Atividade } from "./inicio";
import { Arvore } from "./pasta";
import { Anexo } from "./conversa";
import { useAbasLivres } from "../ui/arrastar";
import { Barras } from "../ui/graficos";

const Tab = createMaterialTopTabNavigator();
export function Grupo({ route }: any) {
  const s: string = route.params.s, t = useTema(), e = useLoja((l) => l.espaco(s), [s]), livres = useAbasLivres(), nl = useLoja((l) => l.lista(s, "canal").reduce((n, c) => n + l.naoLidas(s, c.id), 0), [s]);
  if (!e) return <Tela titulo="Grupo" voltar={voltar}><Vazio icone="account-group-outline" titulo="Este grupo não está disponível" texto="Ele pode ter sido excluído ou você saiu dele." botao="Ir para o início" onPress={() => ir("Abas", { screen: "Inicio" })} /></Tela>;
  const grupo = e.meta.tipo === "grupo", mudo = (loja.prefs.silenciados[s] ?? 0) > Date.now();
  const menu = () => abrirMenu(e.nome, [grupo && loja.nivel(s) >= 2 && { icone: "account-plus-outline", nome: "Convidar pessoas", acao: () => convidar(s) }, { icone: "label-outline", nome: "Etiquetas", acao: () => ir("Etiquetas", { s }) }, { icone: mudo ? "bell-ring-outline" : "bell-off-outline", nome: mudo ? "Voltar a avisar" : "Silenciar", acao: () => (mudo ? void loja.definirPrefs({ silenciados: Object.fromEntries(Object.entries(loja.prefs.silenciados).filter(([k]) => k !== s)) }) : silenciar(s)) },
    grupo && { icone: "cog-outline", nome: "Ajustes do grupo", acao: () => ir("AjustesGrupo", { s }) },
    grupo && e.eu.papel !== "dono" && { icone: "logout", nome: "Sair do grupo", perigo: true, acao: () => void sairGrupo(s, e.nome) }]);
  return <View style={{ flex: 1 }}><Tela semRolar titulo={e.nome} sub={e.meta.desc || undefined} voltar={voltar} esquerda={<View style={{ marginRight: 4 }}><IconeCor n={e.meta.icone} cor={e.meta.cor} s={38} /></View>} direita={<BotaoIcone n="dots-vertical" nome="Opções do grupo" onPress={menu} />}>
    <Tab.Navigator id={undefined} initialRouteName={route.params.screen} screenOptions={{ lazy: true, animationEnabled: t.anima, swipeEnabled: livres, tabBarScrollEnabled: true, tabBarStyle: { backgroundColor: t.c.fundo, elevation: 0, shadowOpacity: 0, borderBottomWidth: 1, borderColor: t.c.linha }, tabBarItemStyle: { width: "auto", paddingHorizontal: 14, minHeight: 44 }, tabBarIndicatorStyle: { backgroundColor: t.c.cor, height: 3, borderRadius: 3 }, tabBarActiveTintColor: t.c.cor, tabBarInactiveTintColor: t.c.suave, tabBarLabelStyle: { fontFamily: F.b, fontSize: 14.5 * t.esc, textTransform: "none", margin: 0 }, sceneStyle: { backgroundColor: t.c.fundo } }}>
      <Tab.Screen name="Visao" component={Visao} initialParams={{ s }} options={{ title: "Visão geral" }} /><Tab.Screen name="TarefasG" component={TarefasG} initialParams={{ s }} options={{ title: "Tarefas" }} />
      {grupo && <Tab.Screen name="ConversasG" component={ConversasG} initialParams={{ s }} options={{ title: nl ? `Conversas (${nl > 99 ? "99+" : nl})` : "Conversas" }} />}
      <Tab.Screen name="Pastas" component={Pastas} initialParams={{ s }} /><Tab.Screen name="Arquivos" component={Arquivos} initialParams={{ s }} />{grupo && <Tab.Screen name="Participantes" component={Participantes} initialParams={{ s }} />}
    </Tab.Navigator></Tela>
    <View pointerEvents="box-none" style={{ position: "absolute", right: 16, bottom: 20 }}><Toque accessibilityLabel={`Nova tarefa em ${e.nome}`} escala={0.9} onPress={() => novaTarefa({ s })} style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: t.c.cor, alignItems: "center", justifyContent: "center", boxShadow: `0 6px 16px ${t.c.sombra}` }}><Icone n="plus" s={30} cor={t.c.naCor} /></Toque></View>
  </View>;
}
const Rola = ({ children }: { children: React.ReactNode }) => { const ins = useSafeAreaInsets(); return <ScrollView contentContainerStyle={{ padding: 16, gap: 22, paddingBottom: 110 + ins.bottom, width: "100%", maxWidth: 760, alignSelf: "center" }}>{children}</ScrollView>; };
async function sairGrupo(s: string, nome: string) { if (await confirmar(`Sair de “${nome}”?`, "Você deixa de ver as tarefas e conversas. Suas tarefas no rodízio passam para a próxima pessoa.", "Sair do grupo")) try { await api("POST", `/api/e/${s}/sair`, {}); ir("Abas", { screen: "Inicio" }); avisar("Você saiu do grupo."); } catch (e) { erro(e); } }

/** A roda: quem é o da vez aparece maior, os próximos vêm na ordem. */
export function Roda({ s, roda, vez }: { s: string; roda: string[]; vez?: string }) {
  const t = useTema(), i = Math.max(0, roda.indexOf(vez ?? "")), l = [...roda.slice(i), ...roda.slice(0, i)];
  return <View accessibilityLabel={`Vez de ${loja.membro(s, l[0]).nome}. Depois: ${l.slice(1).map((u) => loja.membro(s, u).nome).join(", ")}`} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>{l.slice(0, 6).map((u, n) => <React.Fragment key={u}>{n > 0 && <Icone n="chevron-right" s={15} cor={t.c.linha} />}<View style={n === 0 ? { borderWidth: 2.5, borderColor: t.c.cor, borderRadius: 30, padding: 2 } : { opacity: 0.75 }}><Avatar p={loja.membro(s, u)} s={n === 0 ? 40 : 28} /></View></React.Fragment>)}</View>;
}
function Visao({ route }: any) {
  const s: string = route.params.s, t = useTema(), e = useLoja((l) => l.espaco(s), [s]), ts = useLoja((l) => l.lista(s, "tarefa").filter((x) => !x.d.lixo && !x.d.arquivada).map((x) => ({ s, e: x })), [s]), at = useLoja((l) => l.lista(s, "atividade").sort((a, b) => b.d.em - a.d.em).slice(0, 12), [s]);
  const ms = useLoja((l) => l.membros(s), [s]), ab = ts.filter((x) => aberta(x.e.d)), atr = ab.filter((x) => atrasada(x.e.d)), liv = ab.filter((x) => livre(x.e.d, s)).sort((a, b) => ordenar(a.e, b.e)), rod = ab.filter((x) => x.e.d.roda.length > 1).sort((a, b) => ordenar(a.e, b.e)), apr = ts.filter((x) => x.e.d.status === "aguardando"), ini = inicioSemana(Date.now());
  const rank = useLoja(() => ms.map((m) => { const f = feitos(m.uid, s).filter((x) => x.em >= ini); return { m, pts: f.reduce((n, x) => n + x.pts, 0), n: f.length }; }).sort((a, b) => b.pts - a.pts), [ms, s]);
  const dias = Array.from({ length: 7 }, (_, i) => somaDias(ini, i)), porDia = useLoja((l) => dias.map((d) => l.lista(s, "feito").filter((f) => f.d.em >= d && f.d.em < somaDias(d, 1)).length), [s]), tot = porDia.reduce((a, b) => a + b, 0), jogo = e?.meta.jogo && loja.prefs.jogo;
  if (!e) return null;
  const grupo = e.meta.tipo === "grupo";
  return <Rola>
    <Bloco style={{ padding: 18, gap: 12 }}><T v="h2">{ab.length === 0 ? "Nada em aberto" : ab.length === 1 ? "1 tarefa em aberto" : `${ab.length} tarefas em aberto`}{atr.length ? `, ${atr.length} em atraso` : ""}</T><Barras v={porDia} r={["D", "S", "T", "Q", "Q", "S", "S"]} hoje={new Date().getDay()} /><T v="menor" cor={t.c.suave}>{tot === 1 ? "1 tarefa concluída nesta semana" : `${tot} tarefas concluídas nesta semana`}</T></Bloco>
    {grupo && ms.length === 1 && loja.nivel(s) >= 2 && <Bloco><Vazio icone="account-plus-outline" titulo="Só tem você aqui" texto="Mande o convite para dividir as tarefas." botao="Convidar pessoas" onPress={() => convidar(s)} /></Bloco>}
    {apr.length > 0 && <Secao titulo="Esperando aprovação"><ListaTarefas l={apr} /></Secao>}
    {liv.length > 0 && <Secao titulo="Livres para pegar"><ListaTarefas l={liv.slice(0, 8)} /></Secao>}
    {rod.length > 0 && <Secao titulo="De quem é a vez"><Bloco>{rod.slice(0, 6).map((x, i) => <Toque key={x.e.id} escala={0.99} onPress={() => ir("Tarefa", { s, id: x.e.id })} accessibilityLabel={x.e.d.titulo} style={{ padding: 14, gap: 9, borderTopWidth: i ? 1 : 0, borderColor: t.c.linha }}><T v="medio">{x.e.d.titulo}</T><Roda s={s} roda={x.e.d.roda} vez={x.e.d.resp[0]} /></Toque>)}</Bloco></Secao>}
    {atr.some((x) => !livre(x.e.d, s)) && <Secao titulo="Atrasadas"><ListaTarefas l={atr.filter((x) => !livre(x.e.d, s)).slice(0, 5)} /></Secao>}
    {grupo && jogo && ms.length > 1 && <Secao titulo="Placar da semana"><Bloco>{rank.map((r, i) => <Linha key={r.m.uid} ultimo={i === rank.length - 1} esquerda={<View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><T v="h3" cor={i === 0 && r.pts ? t.de("manga") : t.c.suave} style={{ width: 18 }}>{i + 1}</T><Avatar p={r.m} s={36} /></View>} titulo={r.m.nome} sub={r.n === 1 ? "1 tarefa" : `${r.n} tarefas`} direita={<T v="h3">{r.pts} pts</T>} />)}</Bloco></Secao>}
    {at.length > 0 && <Secao titulo="Histórico"><Bloco style={{ paddingVertical: 6 }}>{at.map((a) => <Atividade key={a.id} s={s} a={a} />)}</Bloco></Secao>}
  </Rola>;
}
function TarefasG({ route }: any) { const s: string = route.params.s, l = useLoja((x) => x.lista(s, "tarefa").filter((e) => !e.d.lixo && !e.d.arquivada).map((e) => ({ s, e })), [s]); return <Painel itens={l} s={s} semMinhas />; }
function ConversasG({ route }: any) { const s: string = route.params.s, l = useCanais(s); return <Rola><ListaCanais l={l} noGrupo />{loja.nivel(s) >= 2 && <Botao tipo="fraco" icone="pound" texto="Novo canal" onPress={() => void novoCanal(s)} />}</Rola>; }
function Pastas({ route }: any) { return <Arvore s={route.params.s} />; }
function Arquivos({ route }: any) {
  const s: string = route.params.s, t = useTema(), l = useLoja((x) => x.lista<Arq>(s, "arquivo").sort((a, b) => b.d.em - a.d.em), [s]), [f, setF] = useState<"" | "img" | "doc" | "aud">(""), [v, setV] = useState(false), uso = l.reduce((n, a) => n + a.d.tam, 0);
  const tipo = (m: string) => (/^(image|video)\//.test(m) ? "img" : m.startsWith("audio/") ? "aud" : "doc"), vis = l.filter((a) => !f || tipo(a.d.mime) === f);
  const envia = async (g: () => Promise<any>) => { try { const a = await g(); if (!a) return; setV(true); await enviarArquivo(s, a, {}); avisar("Arquivo enviado."); } catch (e) { erro(e); } setV(false); };
  return <Rola><Bloco style={{ padding: 16, gap: 9 }}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><T v="medio">Espaço usado</T><T v="menorM" cor={t.c.suave}>{tamanho(uso)} de 300 MB</T></View><Barra v={(uso / 314572800) * 100} /></Bloco>
    <Botao tipo="fraco" icone="upload" texto="Enviar arquivo" carregando={v} onPress={() => abrirMenu("Enviar", [{ icone: "image-outline", nome: "Foto ou vídeo", acao: () => void envia(() => foto("galeria", { video: true })) }, { icone: "paperclip", nome: "Arquivo", acao: () => void envia(documento) }])} />
    <View style={{ flexDirection: "row", gap: 7, flexWrap: "wrap" }}>{([["", "Tudo"], ["img", "Fotos e vídeos"], ["doc", "Documentos"], ["aud", "Áudios"]] as const).map(([k, n]) => <Pilula key={k} texto={n} ativo={f === k} onPress={() => setF(k)} />)}</View>
    {vis.length ? <Bloco>{vis.map((a, i) => <LinhaArquivo key={a.id} s={s} a={a} ultimo={i === vis.length - 1} />)}</Bloco> : <Vazio icone="file-outline" titulo="Nenhum arquivo aqui" texto="Fotos e documentos enviados nas tarefas e conversas também aparecem nesta lista." />}</Rola>;
}
export function LinhaArquivo({ s, a, ultimo }: { s: string; a: Ent<Arq>; ultimo?: boolean }) {
  const t = useTema(), d = a.d, [ver, setVer] = useState(false), img = d.mime.startsWith("image/");
  const menu = () => abrirMenu(d.nome, [{ icone: "pencil-outline", nome: "Renomear", acao: async () => { const n = await pedirTexto("Nome do arquivo", { valor: d.nome, max: 120 }); if (n) loja.op(s, { k: "set", id: a.id, d: { nome: n } }); } }, d.tarefa && loja.pega(s, d.tarefa) && { icone: "clipboard-check-outline", nome: "Ver a tarefa", acao: () => ir("Tarefa", { s, id: d.tarefa! }) }, (d.por === loja.eu?.id || loja.nivel(s) >= 2) && { icone: "trash-can-outline", nome: "Apagar arquivo", perigo: true, acao: async () => { if (await confirmar("Apagar o arquivo?", "Ele some das tarefas e conversas onde aparece.", "Apagar")) loja.op(s, { k: "del", id: a.id }); } }]);
  return <><Linha ultimo={ultimo} esquerda={<IconeCor n={img ? "image-outline" : d.mime.startsWith("audio/") ? "microphone-outline" : d.mime.startsWith("video/") ? "video-outline" : "file-document-outline"} cor={img ? "mar" : d.mime.startsWith("audio/") ? "caju" : "anil"} s={40} />} titulo={d.nome} sub={`${tamanho(d.tam)}, ${loja.membro(s, d.por).nome.split(" ")[0]}, ${haQuanto(d.em)}`} direita={<BotaoIcone n="dots-vertical" nome={`Opções de ${d.nome}`} cor={t.c.suave} onPress={menu} />} onPress={() => setVer(true)} onLongPress={menu} />
    <Folha aberta={ver} fechar={() => setVer(false)} titulo={d.nome}><View style={{ alignItems: "center" }}><Anexo s={s} id={a.id} larg={300} /></View></Folha></>;
}
function Participantes({ route }: any) {
  const s: string = route.params.s, ms = useLoja((l) => l.membros(s).sort((a, b) => NIVEL[b.papel] - NIVEL[a.papel] || a.nome.localeCompare(b.nome)), [s]), eu = loja.eu?.id, n = loja.nivel(s), pr = useLoja((l) => new Map(l.presenca));
  return <Rola>{n >= 2 && <Botao icone="account-plus-outline" texto="Convidar pessoas" onPress={() => convidar(s)} />}<Bloco>{ms.map((m, i) => { const p = pr.get(m.uid); return <Linha key={m.uid} ultimo={i === ms.length - 1} esquerda={<Avatar p={m} s={46} ponto />} titulo={m.uid === eu ? `${m.nome} (você)` : m.nome} sub={`@${m.usuario}${p?.on ? ", online" : p?.visto ? `, visto ${haQuanto(p.visto)}` : ""}`} direita={<Cargo p={m.papel} />} onPress={() => menuPessoa(s, m)} />; })}</Bloco></Rola>;
}
function Cargo({ p }: { p: Papel }) { const t = useTema(); return p === "membro" ? <View /> : <View style={{ backgroundColor: p === "dono" ? t.c.corFraca : t.c.sup2, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 9 }}><T v="mini" cor={p === "dono" ? t.c.cor : t.c.suave}>{PAPEL_NOME[p]}</T></View>; }
export function menuPessoa(s: string, m: Membro) {
  const eu = loja.eu!.id, n = loja.nivel(s), menor = NIVEL[m.papel] < n;
  if (m.uid === eu) return ir("Conta");
  abrirMenu(m.nome, [
    { icone: "message-outline", nome: "Conversar", acao: async () => { try { const r = await api("POST", "/api/conversas", { uid: m.uid }); await loja.sincronizar(); ir("Conversa", { s: r.id, c: "geral" }); } catch (e) { erro(e); } } },
    { icone: "clipboard-plus-outline", nome: "Passar uma tarefa", acao: () => novaTarefa({ s, resp: [m.uid] }) },
    n >= 3 && menor && { icone: "shield-account-outline", nome: "Mudar cargo", acao: () => abrirMenu(`Cargo de ${m.nome}`, (["admin", "moderador", "membro"] as Papel[]).filter((p) => NIVEL[p] < n).map((p) => ({ icone: { admin: "shield-crown-outline", moderador: "shield-outline", membro: "account-outline", dono: "" }[p], nome: PAPEL_NOME[p], marcado: m.papel === p, acao: () => loja.op(s, { k: "set", id: m.uid, d: { papel: p } }) }))) },
    n >= 2 && menor && { icone: "account-remove-outline", nome: "Remover do grupo", perigo: true, acao: async () => { if (await confirmar(`Remover ${m.nome}?`, "A pessoa deixa de ver o grupo. As tarefas dela no rodízio passam adiante.", "Remover")) loja.op(s, { k: "del", id: m.uid }); } },
  ]);
}

/* ---------- convite ---------- */
let abreConvite: (s: string) => void = () => {};
export const convidar = (s: string) => abreConvite(s);
export function AnfitriaoConvite() {
  const t = useTema(), [s, setS] = useState(""), [ab, setAb] = useState(false), [c, setC] = useState<{ codigo: string; expira: number } | null>(null), [u, setU] = useState(""), [v, setV] = useState(false);
  const pega = async (x: string, novo = false) => { try { setC(await api("POST", `/api/e/${x}/convite`, { novo })); if (novo) avisar("Código novo criado. O antigo parou de funcionar."); } catch (e) { erro(e); if (!novo) setAb(false); } };
  abreConvite = (x) => { setS(x); setC(null); setU(""); setAb(true); void pega(x); };
  const link = `${SERVIDOR}/convite/${c?.codigo}`, nome = loja.espaco(s)?.nome;
  return <Folha aberta={ab} fechar={() => setAb(false)} titulo="Convidar pessoas">
    <Bloco style={{ padding: 18, gap: 12, alignItems: "center" }}><T v="menor" cor={t.c.suave}>Código do grupo</T><T selectable style={{ fontFamily: F.tit, fontSize: 34, lineHeight: 42, letterSpacing: 3 }}>{c?.codigo ?? "········"}</T><T v="menor" centro cor={t.c.suave}>{c ? `Vale até ${new Date(c.expira).toLocaleDateString("pt-BR")}, para até 50 pessoas.` : "Criando o convite…"}</T>
      <View style={{ flexDirection: "row", gap: 10, alignSelf: "stretch" }}><Botao style={{ flex: 1 }} tipo="fraco" icone="content-copy" texto="Copiar link" disabled={!c} onPress={() => { void Clipboard.setStringAsync(link); avisar("Link copiado."); }} /><Botao style={{ flex: 1 }} icone="share-variant-outline" texto="Enviar" disabled={!c} onPress={() => { const message = `Entra no grupo “${nome}” no Combinado: ${link}`; if (Platform.OS === "web" && !(navigator as any).share) { void Clipboard.setStringAsync(message); avisar("Convite copiado."); } else void Share.share({ message }).catch(() => {}); }} /></View></Bloco>
    <Campo rotulo="Ou chame pelo identificador" placeholder="@maria" value={u} onChangeText={setU} autoCapitalize="none" direita={<Botao tipo="texto" texto="Chamar" carregando={v} disabled={u.length < 3} onPress={async () => { setV(true); try { const r = await api("POST", `/api/e/${s}/convite`, { usuario: u }); avisar(`Convite enviado para ${r.enviado}.`); setU(""); } catch (e) { erro(e); } setV(false); }} />} />
    {loja.nivel(s) >= 2 && <Botao tipo="texto" texto="Trocar o código" onPress={() => void pega(s, true)} />}
  </Folha>;
}
/** Convite aberto sem estar na conta: volta para ele depois de entrar. */
export const convitePendente = { codigo: null as string | null };
export function Convite({ route }: any) {
  const cod: string = route.params.codigo, t = useTema(), logado = useLoja((l) => !!l.eu), [g, setG] = useState<any>(null), [er, setEr] = useState(""), [v, setV] = useState(false);
  React.useEffect(() => { api("GET", `/api/convites/${cod}`).then((r) => setG(r.grupo)).catch((e) => setEr(e.message)); }, [cod]);
  return <Tela titulo="Convite" voltar={voltar}>{er ? <Vazio icone="ticket-outline" titulo="Convite indisponível" texto={er} /> : !g ? <T centro cor={t.c.suave}>Abrindo o convite…</T> : <View style={{ alignItems: "center", gap: 14, paddingTop: 30 }}><IconeCor n={g.icone} cor={g.cor} s={96} /><T v="titulo" centro>{g.nome}</T>{!!g.desc && <T centro cor={t.c.suave}>{g.desc}</T>}<T cor={t.c.suave}>{g.membros === 1 ? "1 pessoa no grupo" : `${g.membros} pessoas no grupo`}</T>
    <Botao style={{ alignSelf: "stretch", marginTop: 14 }} texto={logado ? "Entrar no grupo" : "Entrar na conta para aceitar"} carregando={v} onPress={async () => { if (!logado) { convitePendente.codigo = cod; return ir("Entrar"); } setV(true); try { const r = await api("POST", `/api/convites/${cod}/aceitar`, {}); await loja.atualizar(); ir("Abas"); ir("Grupo", { s: r.id }); avisar(r.ja ? "Você já estava neste grupo." : `Você entrou em ${g.nome}.`); } catch (e) { erro(e); } setV(false); }} /></View>}</Tela>;
}

/* ---------- criar e ajustar ---------- */
/** Cada modelo já chega com nome, ícone, cor e algumas pastas. Tudo dá para mudar depois. */
const MODELOS: { nome: string; icone: string; cor: string; pastas: [string, string, string][] }[] = [
  { nome: "Família", icone: "home-heart", cor: "mata", pastas: [["Cozinha", "silverware-fork-knife", "caju"], ["Banheiro", "shower", "mar"], ["Mercado", "cart-outline", "goiaba"]] },
  { nome: "Casal", icone: "heart-outline", cor: "goiaba", pastas: [["Casa", "home-outline", "mata"], ["Mercado", "cart-outline", "caju"], ["Planos", "airplane", "mar"]] },
  { nome: "República", icone: "sofa-outline", cor: "caju", pastas: [["Limpeza", "broom", "mar"], ["Contas", "cash", "manga"], ["Mercado", "cart-outline", "goiaba"]] },
  { nome: "Amigos", icone: "party-popper", cor: "jabuticaba", pastas: [["Rolês", "beach", "caju"], ["Festas", "cake-variant-outline", "goiaba"]] },
  { nome: "Trabalho", icone: "briefcase-outline", cor: "anil", pastas: [["Esta semana", "calendar-outline", "anil"], ["Ideias", "lightbulb-outline", "manga"]] },
  { nome: "Outro", icone: "account-group-outline", cor: "grafite", pastas: [] },
];
export function NovoGrupo() {
  const t = useTema();
  const [d, setD] = useState({ nome: "", desc: "", icone: "home-outline", cor: "mata" }), [v, setV] = useState(false), [cod, setCod] = useState(""), [vis, setVis] = useState(false), [mod, setMod] = useState(-1);
  const m = (x: Partial<typeof d>) => setD({ ...d, ...x });
  return <Tela titulo="Novo grupo" voltar={voltar}>
    <Secao titulo="Para quem é?"><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{MODELOS.map((x, i) => <Toque key={x.nome} onPress={() => { setMod(i); m({ nome: x.nome === "Outro" ? "" : x.nome, icone: x.icone, cor: x.cor }); }} accessibilityLabel={x.nome} accessibilityState={{ selected: mod === i }} style={{ width: 104, flexGrow: 1, alignItems: "center", gap: 8, paddingVertical: 14, borderRadius: 20, backgroundColor: t.c.sup, borderWidth: 2, borderColor: mod === i ? t.c.cor : "transparent" }}><IconeCor n={x.icone} cor={x.cor} s={48} /><T v="menorM">{x.nome}</T></Toque>)}</View></Secao>
    <Campo rotulo="Nome do grupo" placeholder="Ex.: Família" value={d.nome} onChangeText={(x) => m({ nome: x })} maxLength={60} autoFocus={Platform.OS !== "web"} />
    <Toque escala={0.98} onPress={() => setVis(!vis)} accessibilityLabel="Mudar cor e ícone" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><IconeCor n={d.icone} cor={d.cor} s={40} /><T v="medio" cor={t.c.cor}>Mudar cor e ícone</T><Icone n={vis ? "chevron-up" : "chevron-down"} s={20} cor={t.c.cor} /></Toque>
    {vis && <><Campo rotulo="Descrição (opcional)" value={d.desc} onChangeText={(x) => m({ desc: x })} maxLength={400} /><Secao titulo="Cor"><EscolheCor v={d.cor} muda={(c) => m({ cor: c! })} /></Secao><Secao titulo="Ícone"><EscolheIcone v={d.icone} cor={d.cor} muda={(n) => m({ icone: n })} /></Secao></>}
    <Botao texto="Criar grupo" disabled={!d.nome.trim()} carregando={v} onPress={async () => { setV(true); try { const r = await api("POST", "/api/grupos", d); await loja.sincronizar(); (MODELOS[mod]?.pastas ?? []).forEach(([nome, icone, cor], i) => loja.op(r.id, { k: "new", type: "pasta", id: novoId("g"), d: { nome, icone, cor, ordem: i } })); voltar(); ir("Grupo", { s: r.id }); setTimeout(() => convidar(r.id), 450); } catch (e) { erro(e); } setV(false); }} />
    <Secao titulo="Já tem um convite?"><Campo placeholder="Código do grupo" value={cod} onChangeText={(x) => setCod(x.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))} autoCapitalize="characters" direita={<Botao tipo="texto" texto="Abrir" disabled={cod.length < 8} onPress={() => ir("Convite", { codigo: cod })} />} /></Secao>
  </Tela>;
}
export function AjustesGrupo({ route }: any) {
  const s: string = route.params.s, t = useTema(), e = useLoja((l) => l.espaco(s), [s]), p = useLoja((l) => l.prefs), [q, setQ] = useState(false), [ed, setEd] = useState(false);
  if (!e) return <Tela titulo="Ajustes do grupo" voltar={voltar}><T>Este grupo não está mais disponível.</T></Tela>;
  const adm = loja.nivel(s) >= 3, dono = e.eu.papel === "dono", set = (d: any) => loja.op(s, { k: "set", id: "espaco", d }), modo = p.grupos[s] ?? "tudo";
  return <Tela titulo="Ajustes do grupo" voltar={voltar}>
    <Bloco><Linha esquerda={<IconeCor n={e.meta.icone} cor={e.meta.cor} s={48} />} titulo={e.nome} sub={e.meta.desc || "Sem descrição"} ultimo onPress={adm ? () => setEd(true) : undefined} direita={adm ? <Icone n="pencil-outline" cor={t.c.suave} /> : undefined} /></Bloco>
    <Secao titulo="Seus avisos deste grupo"><Bloco>{([["tudo", "Tudo", "Mensagens, tarefas e comentários"], ["mencoes", "Só o que é comigo", "Citações e tarefas para mim"], ["nada", "Nada", "Nenhum aviso deste grupo"]] as const).map(([k, n, d], i) => <Linha key={k} ultimo={i === 2} titulo={n} sub={d} onPress={() => void loja.definirPrefs({ grupos: { ...p.grupos, [s]: k } })} direita={<Icone n={modo === k ? "radiobox-marked" : "radiobox-blank"} cor={modo === k ? t.c.cor : t.c.suave} />} />)}</Bloco></Secao>
    <Secao titulo="Regras"><Bloco><Chave disabled={!adm} titulo="Todos editam tudo" sub="Desligado, só o responsável, quem criou e moderadores mexem na tarefa." v={e.meta.edicaoLivre} muda={(v) => set({ edicaoLivre: v })} /><Chave disabled={!adm} titulo="Pontos e placar" sub="Desligue se o grupo não curte competição." v={e.meta.jogo} muda={(v) => set({ jogo: v })} ultimo={!e.meta.jogo} />{e.meta.jogo && <Chave disabled={!adm} ultimo titulo="Todos definem pontos" sub="Desligado, só moderadores escolhem quanto vale cada tarefa. As outras usam o valor da prioridade." v={!!e.meta.pontosLivres} muda={(v) => set({ pontosLivres: v })} />}</Bloco>{!adm && <T v="menor" cor={t.c.suave}>Só administradores mudam as regras.</T>}</Secao>
    <Bloco>{dono && <Linha icone="account-switch-outline" titulo="Passar o grupo para outra pessoa" onPress={() => setQ(true)} />}{dono ? <Linha perigo ultimo icone="trash-can-outline" titulo="Excluir grupo" onPress={async () => { if (await confirmar(`Excluir “${e.nome}”?`, "Tarefas, conversas e arquivos do grupo somem para todos, para sempre.", "Excluir grupo")) try { await api("DELETE", `/api/e/${s}`); ir("Abas", { screen: "Inicio" }); avisar("Grupo excluído."); } catch (x) { erro(x); } }} /> : <Linha perigo ultimo icone="logout" titulo="Sair do grupo" onPress={() => void sairGrupo(s, e.nome)} />}</Bloco>
    <EscolhePessoas aberta={q} fechar={() => setQ(false)} s={s} v={[]} titulo="Quem será o dono?" aplicar={async (u) => { const x = u.find((y) => y !== loja.eu?.id); if (!x) return; if (await confirmar(`Passar para ${loja.membro(s, x).nome}?`, "Você vira administrador e só o novo dono pode desfazer.", "Passar o grupo")) try { await api("POST", `/api/e/${s}/transferir`, { para: x }); avisar("Grupo transferido."); } catch (y) { erro(y); } }} />
    {ed && <EditaVisual titulo="Editar grupo" d={{ nome: e.meta.nome, desc: e.meta.desc, icone: e.meta.icone, cor: e.meta.cor }} fechar={() => setEd(false)} salvar={set} />}
  </Tela>;
}
export function EditaVisual({ titulo, d, fechar, salvar, extra }: { titulo: string; d: { nome: string; desc?: string; icone: string; cor: string }; fechar: () => void; salvar: (d: any) => void; extra?: React.ReactNode }) {
  const [x, setX] = useState(d);
  return <Folha aberta fechar={fechar} titulo={titulo} rodape={<Botao texto="Salvar" disabled={!x.nome.trim()} onPress={() => { salvar(x); fechar(); }} />}><View style={{ flexDirection: "row", gap: 14, alignItems: "flex-end" }}><IconeCor n={x.icone} cor={x.cor} s={56} /><View style={{ flex: 1 }}><Campo rotulo="Nome" value={x.nome} onChangeText={(n) => setX({ ...x, nome: n })} maxLength={60} /></View></View>{d.desc !== undefined && <Campo rotulo="Descrição" value={x.desc} onChangeText={(n) => setX({ ...x, desc: n })} maxLength={400} />}{extra}<Secao titulo="Cor"><EscolheCor v={x.cor} muda={(c) => setX({ ...x, cor: c! })} /></Secao><Secao titulo="Ícone"><EscolheIcone v={x.icone} cor={x.cor} muda={(n) => setX({ ...x, icone: n })} /></Secao></Folha>;
}
export { novoId, progressoPasta };
