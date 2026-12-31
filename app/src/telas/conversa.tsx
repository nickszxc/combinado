import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Image, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { AudioModule, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder } from "expo-audio";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { abrirMenu, Avatar, avisar, BotaoIcone, confirmar, erro, Folha, Icone, IconeCor, pedirTexto, T, tatil, Tela, Toque, Vazio, Bloco, Linha, Campo, Barra } from "../ui/base";
import { alfa, F, useTema } from "../ui/tema";
import { loja, novoId, useLoja } from "../nucleo/loja";
import { diaRelativo, haQuanto, hora, mesmoDia, tamanho } from "../nucleo/datas";
import { documento, enviarArquivo, foto, type Local } from "../nucleo/midia";
import { novaTarefa } from "../ui/tarefa";
import { api } from "../nucleo/base";
import { ir, voltar } from "../nav";
import type { Arq, Ent, Membro, Mensagem } from "../nucleo/tipos";

const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "🎉", "✅", "👀", "💪", "🧹"];
/** Descobre quem foi citado com @identificador. */
export const citados = (x: string, ms: Membro[]) => { const s = new Set((x.match(/@[\w.]+/g) ?? []).map((m) => m.slice(1).toLowerCase().replace(/\.$/, ""))); return s.has("todos") ? ms.map((m) => m.uid) : ms.filter((m) => s.has(m.usuario)).map((m) => m.uid); };
export function TextoRico({ x, cor, ms }: { x: string; cor?: string; ms: Membro[] }) {
  const t = useTema(), nomes = new Set(ms.map((m) => m.usuario));
  return <T cor={cor}>{x.split(/(https?:\/\/[^\s]+|@[\w.]+)/g).map((p, i) => /^https?:/.test(p) ? <T key={i} cor={cor ?? t.c.cor} style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(p)}>{p}</T> : p[0] === "@" && (nomes.has(p.slice(1).toLowerCase()) || p === "@todos") ? <T key={i} cor={cor ?? t.c.cor} style={{ fontFamily: F.b }}>{p}</T> : p)}</T>;
}
export function Anexo({ s, id, larg = 240, cor }: { s: string; id: string; larg?: number; cor?: string }) {
  const t = useTema(), a = useLoja((l) => l.pega<Arq>(s, id)?.d, [s, id]), [ver, setVer] = useState(false), tela = useWindowDimensions(), ins = useSafeAreaInsets();
  if (!a) return <T v="menor" cor={cor ?? t.c.suave}>Arquivo apagado</T>;
  const u = loja.urlArquivo(s, id);
  if (/^image\/(png|jpe?g|webp|gif)$/.test(a.mime)) { const r = a.larg && a.alt ? a.alt / a.larg : 0.75; return <><Pressable accessibilityLabel={`Ver ${a.nome}`} onPress={() => setVer(true)}><Image source={{ uri: u }} style={{ width: larg, height: Math.min(larg * r, 320), borderRadius: 14, backgroundColor: t.c.sup2 }} resizeMode="cover" /></Pressable>
    {ver && <Folha aberta fechar={() => setVer(false)} titulo={a.nome} cheia><Image source={{ uri: u }} style={{ width: "100%", height: tela.height * 0.66 - ins.bottom, borderRadius: 14 }} resizeMode="contain" /><Bloco><Linha ultimo icone="download-outline" titulo="Baixar" onPress={() => void Linking.openURL(loja.urlArquivo(s, id, true))} /></Bloco></Folha>}</>; }
  if (a.mime.startsWith("audio/")) return <Audio u={u} dur={a.dur} larg={larg} cor={cor} />;
  const v = a.mime.startsWith("video/");
  return <Toque accessibilityLabel={`Abrir ${a.nome}`} onPress={() => void Linking.openURL(v ? u : loja.urlArquivo(s, id, true))} style={{ flexDirection: "row", gap: 10, alignItems: "center", width: larg, padding: 10, borderRadius: 14, backgroundColor: cor ? alfa("#808080", 0.18) : t.c.sup2 }}><Icone n={v ? "play-circle-outline" : "file-document-outline"} s={28} cor={cor ?? t.c.cor} /><View style={{ flex: 1, minWidth: 0 }}><T v="menorM" cor={cor} numberOfLines={1}>{a.nome}</T><T v="mini" cor={cor ?? t.c.suave}>{tamanho(a.tam)}</T></View></Toque>;
}
function Audio({ u, dur, larg, cor }: { u: string; dur?: number; larg: number; cor?: string }) {
  const t = useTema(), p = useAudioPlayer(u), st = useAudioPlayerStatus(p), d = dur || (isFinite(st.duration) ? st.duration : 0), s = st.playing || st.currentTime ? st.currentTime : d;
  return <View style={{ flexDirection: "row", gap: 10, alignItems: "center", width: larg }}><BotaoIcone n={st.playing ? "pause" : "play"} nome={st.playing ? "Pausar áudio" : "Tocar áudio"} cor={cor ? t.c.cor : t.c.naCor} fundo={cor ?? t.c.cor} onPress={() => { if (st.playing) p.pause(); else { if (d && st.currentTime >= d - 0.1) void p.seekTo(0); p.play(); } }} /><View style={{ flex: 1 }}><Barra v={d ? Math.min(100, (st.currentTime / d) * 100) : 0} cor={cor} h={5} /></View><T v="mini" cor={cor ?? t.c.suave}>{Math.floor(s / 60)}:{String(Math.floor(s % 60)).padStart(2, "0")}</T></View>;
}
function CartaoTarefaMsg({ x, tit, cor }: { x: string; tit: string | null; cor?: string }) {
  const t = useTema(), [s, id] = x.split("/"), e = useLoja((l) => l.pega(s, id), [x]);
  return <Toque accessibilityLabel={`Abrir tarefa ${tit}`} onPress={() => (e ? ir("Tarefa", { s, id }) : avisar("Você não participa do grupo desta tarefa, ou ela foi apagada.", "info"))} style={{ flexDirection: "row", gap: 10, alignItems: "center", padding: 10, borderRadius: 14, width: 236, backgroundColor: cor ? alfa("#808080", 0.2) : t.c.sup2 }}><Icone n={e?.d.status === "concluida" ? "check-circle" : "clipboard-check-outline"} s={26} cor={cor ?? t.c.cor} /><View style={{ flex: 1, minWidth: 0 }}><T v="menorM" cor={cor} numberOfLines={2}>{e?.d.titulo ?? tit}</T><T v="mini" cor={cor ?? t.c.suave}>{e ? "Toque para abrir" : "Tarefa de outro lugar"}</T></View></Toque>;
}

export function Conversa({ route }: any) {
  const { s, c, msg } = route.params as { s: string; c: string; msg?: string };
  const t = useTema(), ins = useSafeAreaInsets(), foco = useIsFocused(), { width } = useWindowDimensions();
  const esp = useLoja((l) => l.espaco(s), [s]), canal = useLoja((l) => l.pega(s, c), [s, c]), ms = useLoja((l) => l.membros(s), [s]), eu = loja.eu?.id ?? "";
  const l = useLoja((x) => x.lista<Mensagem>(s, "mensagem").filter((m) => m.d.canal === c).sort((a, b) => b.d.em - a.d.em), [s, c]);
  const dig = useLoja((x) => [...(x.digitando.get(s + c)?.keys() ?? [])], [s, c]), leituras = useLoja((x) => x.lista(s, "leitura").filter((r) => r.d.canal === c && r.d.uid !== eu && !r.d.priv), [s, c]);
  const pres = useLoja((x) => (esp?.outro ? x.presenca.get(esp.outro.uid) : null), [esp]);
  const [txt, setTxt] = useState(""), [resp, setResp] = useState<Ent<Mensagem> | null>(null), [ed, setEd] = useState<Ent<Mensagem> | null>(null), [sobe, setSobe] = useState(false), [acabou, setAcabou] = useState(false), [reag, setReag] = useState<Ent<Mensagem> | null>(null), [quem, setQuem] = useState<Ent<Mensagem> | null>(null), [fix, setFix] = useState(false), [real, setReal] = useState<string | undefined>(msg);
  const entrada = useRef<React.ComponentRef<typeof TextInput>>(null), ultDig = useRef(0), lista = useRef<any>(null);
  const novas = useRef(loja.naoLidas(s, c)).current;
  useEffect(() => { if (foco && l[0] && loja.naoLidas(s, c)) loja.op(s, { k: "read", ch: c, at: l[0].d.em, priv: !loja.prefs.confirmarLeitura }); }, [foco, l[0]?.id, l.length]);
  useEffect(() => { if (!real) return; const i = l.findIndex((m) => m.id === real); if (i >= 0) setTimeout(() => lista.current?.scrollToIndex({ index: i, viewPosition: 0.5, animated: false }), 250); const x = setTimeout(() => setReal(undefined), 2600); return () => clearTimeout(x); }, [real]);
  if (!esp || !canal) return <Tela titulo="Conversa" voltar={voltar}><Vazio icone="message-off-outline" titulo="Esta conversa não está disponível" texto="Ela pode ter sido excluída ou você saiu do grupo." /></Tela>;
  const pv = esp.meta.tipo === "privada", mod = pv || loja.nivel(s) >= 2, fixas = l.filter((m) => m.d.fixada && !m.d.apagada);
  const manda = (d: any) => loja.op(s, { k: "new", type: "mensagem", id: novoId("m"), d: { canal: c, texto: "", resp: resp?.id ?? null, ...d } });
  const enviar = () => { const x = txt.trim(); if (!x) return; if (ed) { loja.op(s, { k: "set", id: ed.id, d: { texto: x, men: citados(x, ms) } }); setEd(null); } else manda({ texto: x, men: citados(x, ms) }); setTxt(""); setResp(null); tatil(); lista.current?.scrollToOffset({ offset: 0, animated: true }); };
  const manda1 = async (f: () => Promise<Local | null>) => { try { const a = await f(); if (!a) return; setSobe(true); const e = await enviarArquivo(s, a, { canal: c }); manda({ arquivos: [e.id] }); setResp(null); } catch (e) { erro(e); } setSobe(false); };
  const anexar = () => abrirMenu("Enviar", [Platform.OS !== "web" && { icone: "camera-outline", nome: "Tirar foto", acao: () => void manda1(() => foto("camera")) }, { icone: "image-outline", nome: "Foto ou vídeo", acao: () => void manda1(() => foto("galeria", { video: true })) }, { icone: "paperclip", nome: "Arquivo", acao: () => void manda1(documento) }, { icone: "clipboard-plus-outline", nome: "Criar tarefa", acao: () => novaTarefa(pv ? {} : { s }) }]);
  const menu = (m: Ent<Mensagem>) => { if (m.d.apagada) return; const meu = m.d.por === eu; abrirMenu(undefined, [
    { icone: "emoticon-outline", nome: "Reagir", acao: () => setReag(m) }, { icone: "reply", nome: "Responder", acao: () => { setResp(m); setEd(null); entrada.current?.focus(); } },
    { icone: "clipboard-plus-outline", nome: "Transformar em tarefa", acao: () => { const x = m.d.texto.trim(); novaTarefa({ ...(pv ? {} : { s }), titulo: x.split("\n")[0].slice(0, 200), desc: x.length > 200 || x.includes("\n") ? x : "" }); } },
    !!m.d.texto && { icone: "content-copy", nome: "Copiar texto", acao: () => { void Clipboard.setStringAsync(m.d.texto); avisar("Texto copiado."); } },
    mod && { icone: m.d.fixada ? "pin-off-outline" : "pin-outline", nome: m.d.fixada ? "Desafixar" : "Fixar", acao: () => loja.op(s, { k: "set", id: m.id, d: { fixada: !m.d.fixada } }) },
    meu && { icone: "check-all", nome: "Quem leu", acao: () => setQuem(m) }, meu && !!m.d.texto && { icone: "pencil-outline", nome: "Editar", acao: () => { setEd(m); setResp(null); setTxt(m.d.texto); entrada.current?.focus(); } },
    (meu || (!pv && mod)) && { icone: "trash-can-outline", nome: "Apagar para todos", perigo: true, acao: async () => { if (await confirmar("Apagar a mensagem?", "Ela some para todo mundo da conversa.", "Apagar")) loja.op(s, { k: "del", id: m.id }); } },
  ]); };
  const reage = (m: Ent<Mensagem>, em: string) => { tatil(); loja.op(s, { k: "react", id: m.id, emoji: em, on: !m.d.rx[em]?.includes(eu) }); setReag(null); };
  const men = txt.match(/(?:^|\s)@([\w.]*)$/), sug = men && !pv ? ms.filter((m) => m.uid !== eu && (m.usuario.startsWith(men[1].toLowerCase()) || m.nome.toLowerCase().startsWith(men[1].toLowerCase()))).slice(0, 5) : [];
  const mais = async () => { if (acabou || l.length < 100) return; setAcabou(true); try { const n = await loja.maisMensagens(s, c, l[l.length - 1].d.em); if (n >= 60) setAcabou(false); } catch { setAcabou(false); } };
  const lidaPor = (m: Ent<Mensagem>) => leituras.filter((r) => r.d.at >= m.d.em).map((r) => r.d.uid);
  const maxL = Math.min(width * 0.78, 480), sub = dig.length ? `${pv ? "" : loja.membro(s, dig[0]).nome.split(" ")[0] + " está "}digitando…` : pv ? (pres?.on ? "Online" : pres?.visto ? `Visto ${haQuanto(pres.visto)}` : "@" + esp.outro?.usuario) : `${ms.length} ${ms.length === 1 ? "pessoa" : "pessoas"}`;
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "web" ? undefined : "padding"}><Tela semRolar titulo={pv ? esp.nome : c === "geral" ? esp.nome : canal.d.nome} sub={sub} voltar={voltar} aoTitulo={() => !pv && ir("Grupo", { s })} esquerda={<View style={{ marginRight: 4 }}>{pv && esp.outro ? <Avatar p={esp.outro} s={38} ponto /> : <IconeCor n={esp.meta.icone} cor={esp.meta.cor} s={38} />}</View>}
    direita={<><BotaoIcone n="magnify" nome="Pesquisar na conversa" onPress={async () => { const q = await pedirTexto("Pesquisar mensagens", { dica: "Palavra ou frase", botao: "Pesquisar" }); if (q) ir("Busca", { q }); }} /></>}>
    {fixas.length > 0 && <Toque onPress={() => setFix(true)} accessibilityLabel="Ver mensagens fixadas" style={{ flexDirection: "row", gap: 9, alignItems: "center", backgroundColor: t.c.sup, paddingHorizontal: 16, paddingVertical: 9 }}><Icone n="pin" s={17} cor={t.c.cor} /><T v="menor" numberOfLines={1} style={{ flex: 1 }}>{fixas[0].d.texto || "Mensagem fixada"}</T>{fixas.length > 1 && <T v="mini" cor={t.c.suave}>{fixas.length} fixadas</T>}</Toque>}
    <FlatList<Ent<Mensagem>> ref={lista} inverted data={l} keyExtractor={(m) => m.id} style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 12, paddingHorizontal: 10, width: "100%", maxWidth: 860, alignSelf: "center" }} keyboardShouldPersistTaps="handled" onEndReached={mais} onEndReachedThreshold={0.4} initialNumToRender={24} onScrollToIndexFailed={(i) => lista.current?.scrollToOffset({ offset: i.averageItemLength * i.index, animated: false })}
      ListEmptyComponent={<View style={Platform.OS === "web" ? { transform: [{ scaleY: -1 }] } : { transform: [{ scaleY: -1 }] }}><Vazio icone="hand-wave-outline" titulo="Diga oi" texto={pv ? "Só vocês dois veem esta conversa." : "Tudo daqui fica só para quem está no grupo."} /></View>}
      renderItem={({ item: m, index: i }) => {
        const ant = l[i + 1], prox = l[i - 1], meu = m.d.por === eu, novoDia = !ant || !mesmoDia(ant.d.em, m.d.em), junto = !novoDia && ant?.d.por === m.d.por && m.d.em - ant.d.em < 300e3, ultimo = !prox || prox.d.por !== m.d.por || prox.d.em - m.d.em > 300e3, p = loja.membro(s, m.d.por), cr = meu ? t.c.naCor : undefined, or = m.d.resp ? loja.pega<Mensagem>(s, m.d.resp) : null, rx = Object.entries(m.d.rx ?? {}).filter(([, u]) => u.length), li = meu ? lidaPor(m) : [];
        return <View>{novoDia && <T v="mini" centro cor={t.c.suave} style={{ marginVertical: 12 }}>{diaRelativo(m.d.em)}</T>}
          {novas > 0 && i === novas - 1 && <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 8 }}><View style={{ flex: 1, height: 1, backgroundColor: t.c.cor }} /><T v="mini" cor={t.c.cor}>Novas</T><View style={{ flex: 1, height: 1, backgroundColor: t.c.cor }} /></View>}
          <View style={{ flexDirection: "row", justifyContent: meu ? "flex-end" : "flex-start", gap: 8, marginTop: junto ? 2 : 9, backgroundColor: real === m.id ? t.c.corFraca : "transparent", borderRadius: 16 }}>
            {!meu && !pv && <View style={{ width: 32, justifyContent: "flex-end" }}>{ultimo && <Avatar p={p} s={32} />}</View>}
            <View style={{ maxWidth: maxL, alignItems: meu ? "flex-end" : "flex-start" }}>
              <Pressable onLongPress={() => menu(m)} delayLongPress={280} accessibilityLabel={`${p.nome}: ${m.d.texto}`} accessibilityHint="Segure para mais opções" {...(Platform.OS === "web" ? ({ onContextMenu: (x: any) => { x.preventDefault(); menu(m); } } as any) : {})} style={{ backgroundColor: meu ? t.c.cor : t.c.sup, borderRadius: 19, borderBottomRightRadius: meu && ultimo ? 6 : 19, borderBottomLeftRadius: !meu && ultimo ? 6 : 19, paddingHorizontal: 13, paddingVertical: 8, gap: 5 }}>
                {!meu && !pv && !junto && <T v="menorM" cor={t.c.cor}>{p.nome}</T>}
                {or && <Pressable onPress={() => setReal(or.id)} onLongPress={() => menu(m)} delayLongPress={280} style={{ borderLeftWidth: 3, borderColor: cr ?? t.c.cor, paddingLeft: 8, opacity: 0.88 }}><T v="mini" cor={cr ?? t.c.cor}>{or.d.por === eu ? "Você" : loja.membro(s, or.d.por).nome}</T><T v="menor" cor={cr ?? t.c.suave} numberOfLines={2}>{or.d.apagada ? "Mensagem apagada" : or.d.texto || or.d.tarefaTit || "Arquivo"}</T></Pressable>}
                {m.d.apagada ? <T v="menor" cor={cr ?? t.c.suave} style={{ fontStyle: "italic" }}>Mensagem apagada</T> : <>{m.d.arquivos.map((a) => <Anexo key={a} s={s} id={a} cor={cr} larg={Math.min(maxL - 30, 250)} />)}{!!m.d.tarefa && <CartaoTarefaMsg x={m.d.tarefa} tit={m.d.tarefaTit} cor={cr} />}{!!m.d.texto && <TextoRico x={m.d.texto} cor={cr} ms={ms} />}</>}
                <View style={{ flexDirection: "row", gap: 4, alignSelf: "flex-end", alignItems: "center", marginTop: -3 }}>{m.d.fixada && <Icone n="pin" s={12} cor={cr ?? t.c.suave} />}<T v="mini" cor={cr ?? t.c.suave} style={{ fontSize: 11, opacity: 0.85 }}>{m.d.editado ? "editada, " : ""}{hora(m.d.em)}</T>{meu && <Icone n={m.pend ? "clock-outline" : li.length ? "check-all" : "check"} s={14} cor={cr} />}</View>
              </Pressable>
              {rx.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: -5, marginHorizontal: 8, zIndex: 2 }}>{rx.map(([em, u]) => <Toque key={em} accessibilityLabel={`${em}, ${u.length}. ${u.map((x) => loja.membro(s, x).nome).join(", ")}`} onPress={() => reage(m, em)} style={{ flexDirection: "row", gap: 4, alignItems: "center", backgroundColor: u.includes(eu) ? t.c.corFraca : t.c.sup, borderWidth: 1.5, borderColor: u.includes(eu) ? t.c.cor : t.c.fundo, borderRadius: 13, paddingHorizontal: 8, paddingVertical: 2 }}><T v="menor">{em}</T>{u.length > 1 && <T v="mini">{u.length}</T>}</Toque>)}</View>}
            </View></View></View>;
      }} />
    {sug.length > 0 && <Bloco style={{ marginHorizontal: 10, marginBottom: 6 }}>{sug.map((m, i) => <Linha key={m.uid} ultimo={i === sug.length - 1} esquerda={<Avatar p={m} s={30} />} titulo={m.nome} direita={<T v="menor" cor={t.c.suave}>@{m.usuario}</T>} onPress={() => { setTxt(txt.replace(/@[\w.]*$/, `@${m.usuario} `)); entrada.current?.focus(); }} />)}</Bloco>}
    {(resp || ed) && <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, paddingRight: 6, backgroundColor: t.c.sup }}><Icone n={ed ? "pencil-outline" : "reply"} s={20} cor={t.c.cor} /><View style={{ flex: 1, minWidth: 0 }}><T v="mini" cor={t.c.cor}>{ed ? "Editando" : `Respondendo ${resp!.d.por === eu ? "você" : loja.membro(s, resp!.d.por).nome}`}</T><T v="menor" numberOfLines={1} cor={t.c.suave}>{(ed ?? resp)!.d.texto || "Arquivo"}</T></View><BotaoIcone n="close" nome="Cancelar" onPress={() => { setResp(null); if (ed) { setEd(null); setTxt(""); } }} cor={t.c.suave} /></View>}
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, paddingHorizontal: 8, paddingTop: 7, paddingBottom: 8 + ins.bottom, backgroundColor: t.c.sup, borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.c.linha }}>
      <BotaoIcone n={sobe ? "progress-upload" : "plus-circle-outline"} nome="Anexar" cor={t.c.suave} s={26} onPress={() => !sobe && anexar()} />
      <TextInput ref={entrada} accessibilityLabel="Mensagem" value={txt} onChangeText={(x) => { setTxt(x); if (x && Date.now() - ultDig.current > 2500) { ultDig.current = Date.now(); loja.digitei(s, c); } }} placeholder="Mensagem" placeholderTextColor={t.c.suave} multiline maxLength={4000}
        onKeyPress={(e: any) => { if (Platform.OS === "web" && width > 700 && e.nativeEvent.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }} {...(Platform.OS === "web" ? ({ rows: 1 } as any) : {})}
        style={[{ flex: 1, minWidth: 0, minHeight: 44, maxHeight: 130, borderRadius: 22, backgroundColor: t.c.fundo, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontFamily: F.n, fontSize: 16 * t.esc, color: t.c.tinta }, Platform.OS === "web" && ({ outlineStyle: "none" } as any)]} />
      {txt.trim() ? <BotaoIcone n={ed ? "check" : "send"} nome={ed ? "Salvar edição" : "Enviar"} cor={t.c.naCor} fundo={t.c.cor} onPress={enviar} /> : <Gravador ok={(a) => void manda1(async () => a)} />}
    </View>
    <Folha aberta={!!reag} fechar={() => setReag(null)} titulo="Reagir"><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>{EMOJIS.map((em) => <Toque key={em} accessibilityLabel={em} onPress={() => reag && reage(reag, em)} style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: reag?.d.rx[em]?.includes(eu) ? t.c.corFraca : t.c.sup, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 27, lineHeight: 34 }}>{em}</T></Toque>)}</View></Folha>
    <Folha aberta={!!quem} fechar={() => setQuem(null)} titulo="Quem leu">{quem && (() => { const x = lidaPor(quem); return x.length ? <Bloco>{x.map((u, i) => <Linha key={u} ultimo={i === x.length - 1} esquerda={<Avatar p={loja.membro(s, u)} s={34} />} titulo={loja.membro(s, u).nome} direita={<Icone n="check-all" s={18} cor={t.c.cor} />} />)}</Bloco> : <T cor={t.c.suave}>Ninguém leu ainda, ou preferiu não mostrar.</T>; })()}</Folha>
    <Folha aberta={fix} fechar={() => setFix(false)} titulo="Mensagens fixadas"><Bloco>{fixas.map((m, i) => <Linha key={m.id} ultimo={i === fixas.length - 1} esquerda={<Avatar p={loja.membro(s, m.d.por)} s={34} />} titulo={m.d.texto || "Arquivo"} sub={`${loja.membro(s, m.d.por).nome}, ${haQuanto(m.d.em)}`} onPress={() => { setFix(false); setReal(m.id); }} />)}</Bloco></Folha>
  </Tela></KeyboardAvoidingView>;
}
function Gravador({ ok }: { ok: (a: Local) => void }) {
  const t = useTema(), r = useAudioRecorder(RecordingPresets.HIGH_QUALITY), [ini, setIni] = useState(0), [, tic] = useState(0);
  useEffect(() => { if (!ini) return; const x = setInterval(() => tic((n) => n + 1), 500); return () => clearInterval(x); }, [ini]);
  const comeca = async () => { try { const p = await requestRecordingPermissionsAsync(); if (!p.granted) throw new Error("Libere o microfone para gravar áudio."); await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }); await r.prepareToRecordAsync(); r.record(); setIni(Date.now()); tatil(); } catch (e) { erro(e); } };
  const para = async (manda: boolean) => { const dur = (Date.now() - ini) / 1000; setIni(0); await r.stop(); await setAudioModeAsync({ allowsRecording: false }).catch(() => {}); if (manda && r.uri) { if (dur < 0.8) return avisar("Áudio curto demais.", "info"); ok({ uri: r.uri, nome: Platform.OS === "web" ? "audio.webm" : "audio.m4a", mime: Platform.OS === "web" ? "audio/webm" : "audio/mp4", dur: Math.round(dur) }); } };
  if (!ini) return <BotaoIcone n="microphone-outline" nome="Gravar áudio" s={25} cor={t.c.suave} onPress={() => void comeca()} />;
  const seg = Math.floor((Date.now() - ini) / 1000);
  return <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, paddingTop: 7, paddingHorizontal: 8, flexDirection: "row", alignItems: "flex-start", backgroundColor: t.c.sup }}><BotaoIcone n="trash-can-outline" nome="Descartar áudio" cor={t.c.perigo} onPress={() => void para(false)} /><View style={{ flex: 1, height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.c.perigo, opacity: seg % 2 ? 0.3 : 1 }} /><T v="medio">Gravando {Math.floor(seg / 60)}:{String(seg % 60).padStart(2, "0")}</T></View><BotaoIcone n="send" nome="Enviar áudio" cor={t.c.naCor} fundo={t.c.cor} onPress={() => void para(true)} /></View>;
}
export { api, AudioModule, useMemo, Campo };
