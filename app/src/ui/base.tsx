import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from "react-native";
import MCI from "@expo/vector-icons/MaterialCommunityIcons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { loja, useLoja } from "../nucleo/loja";
import { alfa, CORES, F, useTema } from "./tema";
import type { Membro } from "../nucleo/tipos";

export function tatil(t: "leve" | "ok" | "erro" = "leve") {
  if (!loja.prefs.tato) return;
  if (Platform.OS === "web") { try { if ((navigator as any).userActivation?.hasBeenActive) (navigator as any).vibrate?.(t === "leve" ? 8 : t === "ok" ? [12, 40, 18] : [30, 40, 30]); } catch {} return; }
  void (t === "leve" ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light) : Haptics.notificationAsync(t === "ok" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error)).catch(() => {});
}

/* ---------- texto e ícone ---------- */
const V = { titulo: [27, 32, F.tit], h2: [19, 24, F.tit], h3: [16, 21, F.b], corpo: [15.5, 22, F.n], medio: [15.5, 21, F.m], menor: [13.5, 18, F.n], menorM: [13.5, 18, F.m], mini: [12, 15, F.m] } as const;
export function T({ v = "corpo", cor, centro, style, ...p }: TextProps & { v?: keyof typeof V; cor?: string; centro?: boolean }) {
  const t = useTema(), [s, h, f] = V[v];
  return <Text {...p} style={[{ fontSize: s * t.esc, lineHeight: h * t.esc, fontFamily: f, color: cor ?? t.c.tinta, textAlign: centro ? "center" : undefined }, v === "titulo" && { letterSpacing: -0.5 }, style]} />;
}
export const Icone = ({ n, s = 22, cor }: { n: string; s?: number; cor?: string }) => { const t = useTema(); return <MCI name={n as any} size={s} color={cor ?? t.c.tinta} aria-hidden importantForAccessibility="no" />; };

/* ---------- toque ---------- */
export function Toque({ style, children, escala = 0.97, ...p }: Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode; escala?: number }) {
  const t = useTema(), a = useRef(new Animated.Value(1)).current;
  // Quem ocupa espaço na linha é o toque; o resto do estilo fica na parte que anima.
  const { flex, flexGrow, flexShrink, alignSelf, minWidth, ...dentro } = (StyleSheet.flatten(style) ?? {}) as any;
  const vai = (v: number) => t.anima && Animated.spring(a, { toValue: v, useNativeDriver: Platform.OS !== "web", speed: 40, bounciness: 4 }).start();
  return (
    <Pressable accessibilityRole="button" {...p} style={{ flex, flexGrow, flexShrink, alignSelf, minWidth }} onPressIn={(e) => { vai(escala); p.onPressIn?.(e); }} onPressOut={(e) => { vai(1); p.onPressOut?.(e); }}
      {...(Platform.OS === "web" && p.onLongPress ? { onContextMenu: (e: any) => { e.preventDefault(); p.onLongPress!(e); } } : {} as any)}>
      <Animated.View style={[dentro, { transform: [{ scale: a }] }, p.disabled && { opacity: 0.45 }]}>{children}</Animated.View>
    </Pressable>
  );
}
export function Botao({ texto, icone, onPress, tipo = "cheio", cor, carregando, disabled, style }: { texto: string; icone?: string; onPress: () => void; tipo?: "cheio" | "fraco" | "texto"; cor?: string; carregando?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTema(), c = cor ?? t.c.cor, tinta = tipo === "cheio" ? t.c.naCor : c;
  return (
    <Toque onPress={onPress} disabled={disabled || carregando} accessibilityLabel={texto}
      style={[e.botao, { backgroundColor: tipo === "cheio" ? c : tipo === "fraco" ? alfa(c, 0.13) : "transparent", minHeight: tipo === "texto" ? 42 : 50 }, style]}>
      {carregando ? <ActivityIndicator color={tinta} /> : <>{!!icone && <Icone n={icone} s={20} cor={tinta} />}<T v="medio" cor={tinta} style={{ fontFamily: F.b }} numberOfLines={1}>{texto}</T></>}
    </Toque>
  );
}
export function BotaoIcone({ n, onPress, nome, cor, fundo, s = 23, ponto }: { n: string; onPress: () => void; nome: string; cor?: string; fundo?: string; s?: number; ponto?: number }) {
  const t = useTema();
  return <Toque onPress={onPress} accessibilityLabel={nome} hitSlop={4} escala={0.88} style={[e.bi, !!fundo && { backgroundColor: fundo }]}><Icone n={n} s={s} cor={cor} />{!!ponto && <View style={{ position: "absolute", top: 2, right: 0 }}><Conta n={ponto} /></View>}</Toque>;
}
export function Conta({ n, fraco }: { n: number; fraco?: boolean }) {
  const t = useTema(); if (!n) return null;
  return <View style={{ minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, backgroundColor: fraco ? t.c.sup2 : t.c.cor, alignItems: "center", justifyContent: "center" }}><T v="mini" cor={fraco ? t.c.suave : t.c.naCor} style={{ fontFamily: F.b, fontSize: 11 }}>{n > 99 ? "99+" : n}</T></View>;
}
export function Pilula({ nome, texto, icone, ativo, onPress, cor, onLongPress }: { nome?: string; texto: string; icone?: string; ativo?: boolean; onPress?: () => void; onLongPress?: () => void; cor?: string }) {
  const t = useTema(), c = cor ?? t.c.cor;
  const m = <>{!!icone && <Icone n={icone} s={16} cor={ativo ? t.c.naCor : cor ?? t.c.suave} />}<T v="menorM" cor={ativo ? t.c.naCor : cor ?? t.c.tinta} numberOfLines={1}>{texto}</T></>;
  const st = [e.pilula, { backgroundColor: ativo ? c : cor ? alfa(c, 0.12) : t.c.sup2 }];
  return onPress ? <Toque onPress={onPress} onLongPress={onLongPress} style={st} accessibilityLabel={nome ?? texto} accessibilityState={{ selected: !!ativo }}>{m}</Toque> : <View style={st}>{m}</View>;
}

/* ---------- pessoas ---------- */
const CHAVES = Object.keys(CORES);
export function Avatar({ p, s = 40, ponto }: { p: Pick<Membro, "uid" | "nome" | "foto">; s?: number; ponto?: boolean }) {
  const t = useTema();
  const cor = CHAVES[[...p.uid].reduce((a, c) => a + c.charCodeAt(0), 0) % CHAVES.length];
  const pr = useLoja((l) => (ponto ? l.presenca.get(p.uid) : null), [p.uid, ponto]);
  const ini = p.nome.split(" ").filter(Boolean).slice(0, 2).map((x) => [...x][0]).join("").toUpperCase();
  return (
    <View style={{ width: s, height: s }}>
      {p.foto ? <Image source={{ uri: loja.urlFoto(p.foto) }} style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: t.c.sup2 }} accessibilityLabel={p.nome} />
        : <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: t.fraca(cor), alignItems: "center", justifyContent: "center" }}><Text allowFontScaling={false} style={{ fontFamily: F.tit, fontSize: s * (ini.length > 1 ? 0.38 : 0.46), color: t.de(cor) }}>{ini}</Text></View>}
      {!!pr?.on && <View style={{ position: "absolute", right: -1, bottom: -1, width: Math.max(10, s * 0.28), height: Math.max(10, s * 0.28), borderRadius: 20, backgroundColor: t.de("mata"), borderWidth: 2, borderColor: t.c.sup }} />}
    </View>
  );
}
export function Avatares({ l, s = 24, max = 3 }: { l: Membro[]; s?: number; max?: number }) {
  const t = useTema();
  return <View style={{ flexDirection: "row" }}>{l.slice(0, max).map((m, i) => <View key={m.uid} style={{ marginLeft: i ? -s * 0.3 : 0, borderWidth: 2, borderColor: t.c.sup, borderRadius: s }}><Avatar p={m} s={s} /></View>)}{l.length > max && <T v="mini" cor={t.c.suave} style={{ alignSelf: "center", marginLeft: 4 }}>+{l.length - max}</T>}</View>;
}
export function IconeCor({ n, cor, s = 42 }: { n: string; cor: string; s?: number }) { const t = useTema(); return <View style={{ width: s, height: s, borderRadius: s * 0.32, backgroundColor: t.fraca(cor), alignItems: "center", justifyContent: "center" }}><Icone n={n || "folder-outline"} s={s * 0.54} cor={t.de(cor)} /></View>; }

/* ---------- blocos ---------- */
export function Bloco({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) { const t = useTema(); return <View style={[{ backgroundColor: t.c.sup, borderRadius: 20, overflow: "hidden" }, style]}>{children}</View>; }
export function Linha({ icone, iconeCor, titulo, sub, direita, onPress, onLongPress, perigo, esquerda, ultimo, previa }: { previa?: React.ReactNode; icone?: string; iconeCor?: string; titulo: string; sub?: string; direita?: React.ReactNode; onPress?: () => void; onLongPress?: () => void; perigo?: boolean; esquerda?: React.ReactNode; ultimo?: boolean }) {
  const t = useTema();
  const m = <>{!!(esquerda || icone) && <View>{esquerda ?? <Icone n={icone!} s={23} cor={perigo ? t.c.perigo : iconeCor ?? t.c.suave} />}</View>}
    <View style={{ flex: 1, minWidth: 0 }}><T v="medio" cor={perigo ? t.c.perigo : undefined} numberOfLines={2}>{titulo}</T>{!!sub && <T v="menor" cor={t.c.suave}>{sub}</T>}{previa}</View>
    {direita ?? (onPress && !perigo ? <Icone n="chevron-right" s={20} cor={t.c.suave} /> : null)}</>;
  const st = [e.linha, !ultimo && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.c.linha }];
  return onPress ? <Toque escala={0.99} onPress={onPress} onLongPress={onLongPress} style={st} accessibilityLabel={titulo}>{m}</Toque> : <View style={st}>{m}</View>;
}
export function Chave({ titulo, sub, v, muda, icone, ultimo, disabled }: { titulo: string; sub?: string; v: boolean; muda: (v: boolean) => void; icone?: string; ultimo?: boolean; disabled?: boolean }) {
  const t = useTema();
  return <Linha titulo={titulo} sub={sub} icone={icone} ultimo={ultimo} direita={<Switch accessibilityLabel={titulo} disabled={disabled} value={v} onValueChange={(x) => { tatil(); muda(x); }} trackColor={{ true: t.c.cor, false: t.c.linha }} thumbColor="#fff" {...({ activeThumbColor: "#fff" } as any)} />} />;
}
export function Secao({ titulo, acao, aoAgir, children }: { titulo: string; acao?: string; aoAgir?: () => void; children: React.ReactNode }) {
  const t = useTema();
  return <View style={{ gap: 9 }}><View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 4 }}><T v="h2" accessibilityRole="header">{titulo}</T>{!!acao && <Pressable onPress={aoAgir} hitSlop={12} accessibilityRole="button"><T v="menorM" cor={t.c.cor}>{acao}</T></Pressable>}</View>{children}</View>;
}
export function Vazio({ icone, titulo, texto, botao, onPress }: { icone: string; titulo: string; texto?: string; botao?: string; onPress?: () => void }) {
  const t = useTema();
  return <View style={{ alignItems: "center", paddingVertical: 34, paddingHorizontal: 26, gap: 7 }}><Icone n={icone} s={40} cor={t.c.cor} /><T v="h3" centro style={{ marginTop: 4 }}>{titulo}</T>{!!texto && <T v="menor" centro cor={t.c.suave} style={{ maxWidth: 320 }}>{texto}</T>}{!!botao && <Botao texto={botao} onPress={onPress!} tipo="fraco" style={{ marginTop: 10 }} />}</View>;
}
export function Barra({ v, cor, h = 7 }: { v: number; cor?: string; h?: number }) {
  const t = useTema(), a = useRef(new Animated.Value(v)).current;
  useEffect(() => { Animated.timing(a, { toValue: v, duration: t.anima ? 420 : 0, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [v]);
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }} style={{ height: h, borderRadius: h, backgroundColor: t.c.sup2, overflow: "hidden" }}><Animated.View style={{ height: h, borderRadius: h, backgroundColor: cor ?? t.c.cor, width: a.interpolate({ inputRange: [0, 100], outputRange: ["0%", "100%"], extrapolate: "clamp" }) }} /></View>;
}
export const Campo = React.forwardRef<React.ComponentRef<typeof TextInput>, TextInputProps & { rotulo?: string; erro?: string; dica?: string; direita?: React.ReactNode; icone?: string }>(({ rotulo, erro, dica, direita, icone, style, ...p }, ref) => {
  const t = useTema(), [foco, setFoco] = useState(false);
  return (
    <View style={{ gap: 5 }}>
      {!!rotulo && <T v="menorM" cor={t.c.suave} style={{ marginLeft: 3 }}>{rotulo}</T>}
      <View style={[e.campo, { backgroundColor: t.c.sup, borderColor: erro ? t.c.perigo : foco ? t.c.cor : t.c.linha }]}>
        {!!icone && <Icone n={icone} s={20} cor={t.c.suave} />}
        <TextInput ref={ref} accessibilityLabel={rotulo ?? p.placeholder} placeholderTextColor={alfa(t.c.suave, 0.85)} {...p} onFocus={(x) => { setFoco(true); p.onFocus?.(x); }} onBlur={(x) => { setFoco(false); p.onBlur?.(x); }}
          style={[{ flex: 1, minWidth: 0, color: t.c.tinta, fontFamily: F.n, fontSize: 16 * t.esc, paddingVertical: 13, ...(p.multiline ? { minHeight: 92, textAlignVertical: "top" as const } : {}) }, Platform.OS === "web" && ({ outlineStyle: "none" } as any), style]} />
        {direita}
      </View>
      {!!(erro || dica) && <T v="menor" cor={erro ? t.c.perigo : t.c.suave} style={{ marginLeft: 3 }} accessibilityLiveRegion={erro ? "polite" : "none"}>{erro || dica}</T>}
    </View>
  );
});

/* ---------- folha que sobe de baixo ---------- */
export function Folha({ aberta, fechar, titulo, children, cheia, rodape }: { aberta: boolean; fechar: () => void; titulo?: string; children: React.ReactNode; cheia?: boolean; rodape?: React.ReactNode }) {
  const t = useTema(), { height, width } = useWindowDimensions(), ins = useSafeAreaInsets(), a = useRef(new Animated.Value(0)).current, [viva, setViva] = useState(aberta);
  const largo = width > 640;
  useEffect(() => {
    if (aberta) { setViva(true); Animated.timing(a, { toValue: 1, duration: t.anima ? 240 : 0, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start(); }
    else if (viva) Animated.timing(a, { toValue: 0, duration: t.anima ? 170 : 0, useNativeDriver: Platform.OS !== "web" }).start(() => setViva(false));
  }, [aberta]);
  if (!viva && !aberta) return null;
  return (
    <Modal transparent visible onRequestClose={fechar} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: t.c.veu, opacity: a }]}><Pressable style={{ flex: 1 }} onPress={fechar} accessibilityLabel="Fechar" /></Animated.View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: largo ? "center" : "flex-end", alignItems: "center" }} pointerEvents="box-none">
        <Animated.View style={{ width: "100%", maxWidth: 560, maxHeight: height * 0.92 - ins.top, ...(cheia ? { height: height * 0.92 - ins.top } : {}), backgroundColor: t.c.fundo, borderTopLeftRadius: 26, borderTopRightRadius: 26, ...(largo ? { borderRadius: 26 } : {}), opacity: largo ? a : 1, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [largo ? 30 : height * 0.7, 0] }) }] }}>
          <View style={{ alignItems: "center", paddingTop: 9 }}>{!largo && <View style={{ width: 38, height: 4, borderRadius: 4, backgroundColor: t.c.linha }} />}</View>
          {!!titulo && <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 10, paddingTop: 6 }}><T v="h2" style={{ flex: 1 }} accessibilityRole="header">{titulo}</T><BotaoIcone n="close" nome="Fechar" onPress={fechar} cor={t.c.suave} /></View>}
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: cheia ? 1 : 0, flexShrink: 1 }} contentContainerStyle={{ padding: 18, paddingTop: 10, gap: 14, paddingBottom: rodape ? 14 : 20 + ins.bottom }}>{children}</ScrollView>
          {!!rodape && <View style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14 + ins.bottom, borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.c.linha }}>{rodape}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ---------- menu, confirmação e avisos rápidos, chamáveis de qualquer lugar ---------- */
export interface ItemMenu { icone: string; nome: string; acao: () => void; perigo?: boolean; marcado?: boolean; cor?: string }
type Pedido = { t: "menu"; titulo?: string; itens: ItemMenu[] } | { t: "conf"; titulo: string; texto?: string; botao: string; perigo?: boolean; ok: (v: boolean) => void } | { t: "texto"; titulo: string; valor: string; dica?: string; botao: string; max: number; ok: (v: string | null) => void; senha?: boolean };
let mostrar: (p: Pedido | null) => void = () => {};
let dizer: (m: string, tipo?: "erro" | "ok" | "info") => void = () => {};
export const abrirMenu = (titulo: string | undefined, itens: (ItemMenu | false | null | undefined | "")[]) => { tatil(); mostrar({ t: "menu", titulo, itens: itens.filter(Boolean) as ItemMenu[] }); };
export const confirmar = (titulo: string, texto: string, botao: string, perigo = true) => new Promise<boolean>((ok) => mostrar({ t: "conf", titulo, texto, botao, perigo, ok }));
export const pedirTexto = (titulo: string, o: { valor?: string; dica?: string; botao?: string; max?: number; senha?: boolean } = {}) => new Promise<string | null>((ok) => mostrar({ t: "texto", titulo, valor: o.valor ?? "", dica: o.dica, botao: o.botao ?? "Salvar", max: o.max ?? 60, senha: o.senha, ok }));
export const avisar = (m: string, tipo: "erro" | "ok" | "info" = "ok") => dizer(m, tipo);
export const erro = (e: unknown) => { tatil("erro"); dizer(e instanceof Error ? e.message : String(e), "erro"); };

export function Anfitriao() {
  const t = useTema(), ins = useSafeAreaInsets();
  const [p, setP] = useState<Pedido | null>(null), [ab, setAb] = useState(false), [txt, setTxt] = useState("");
  const [msg, setMsg] = useState<{ m: string; tipo: string; k: number } | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  mostrar = (x) => { setP(x); if (x?.t === "texto") setTxt(x.valor); setAb(!!x); };
  dizer = (m, tipo = "ok") => setMsg({ m, tipo, k: Date.now() });
  loja.avisar = dizer;
  useEffect(() => {
    if (!msg) return;
    Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== "web" }).start();
    const x = setTimeout(() => Animated.timing(a, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== "web" }).start(() => setMsg((y) => (y?.k === msg.k ? null : y))), 2200 + msg.m.length * 45);
    return () => clearTimeout(x);
  }, [msg?.k]);
  const fim = (v: any) => { setAb(false); if (p && p.t !== "menu") (p.ok as (x: any) => void)(v); };
  const nada = () => fim(p?.t === "conf" ? false : null);
  return (
    <>
      <Folha aberta={ab} fechar={nada} titulo={p?.titulo}>
        {p?.t === "menu" && <Bloco>{p.itens.map((i, n) => <Linha key={i.nome} icone={i.icone} iconeCor={i.cor} titulo={i.nome} perigo={i.perigo} ultimo={n === p.itens.length - 1} onPress={() => { setAb(false); setTimeout(i.acao, Platform.OS === "web" ? 0 : 220); }} direita={i.marcado ? <Icone n="check" cor={t.c.cor} /> : <View />} />)}</Bloco>}
        {p?.t === "conf" && <><T cor={t.c.suave}>{p.texto}</T><Botao texto={p.botao} cor={p.perigo ? t.c.perigo : undefined} onPress={() => fim(true)} /><Botao texto="Cancelar" tipo="texto" onPress={nada} /></>}
        {p?.t === "texto" && <><Campo value={txt} onChangeText={setTxt} placeholder={p.dica} maxLength={p.max} autoFocus secureTextEntry={p.senha} autoCapitalize={p.senha ? "none" : "sentences"} onSubmitEditing={() => txt.trim() && fim(txt)} /><Botao texto={p.botao} disabled={!txt.trim()} onPress={() => fim(p.senha ? txt : txt.trim())} /></>}
      </Folha>
      {!!msg && <Animated.View accessibilityLiveRegion="polite" pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, top: ins.top + 10, zIndex: 99, alignItems: "center", opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }] }}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: msg.tipo === "erro" ? (t.escuro ? "#5C1E1A" : "#8C1D18") : t.escuro ? "#EAF3EE" : "#12241B", borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, maxWidth: 520 }}>
          <Icone n={msg.tipo === "erro" ? "alert-circle-outline" : msg.tipo === "info" ? "information-outline" : "check-circle-outline"} s={20} cor={msg.tipo === "erro" || !t.escuro ? "#fff" : "#12241B"} /><T v="menorM" style={{ flexShrink: 1 }} cor={msg.tipo === "erro" || !t.escuro ? "#fff" : "#12241B"}>{msg.m}</T>
        </View></Animated.View>}
    </>
  );
}

/* ---------- tela com cabeçalho ---------- */
export function Tela({ titulo, sub, direita, children, voltar, semRolar, esquerda, aoTitulo }: { titulo: string; sub?: string; direita?: React.ReactNode; children: React.ReactNode; voltar?: () => void; semRolar?: boolean; esquerda?: React.ReactNode; aoTitulo?: () => void }) {
  const t = useTema(), ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: t.c.fundo, paddingTop: ins.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 56, paddingHorizontal: 8, gap: 6 }}>
        {!!voltar && <BotaoIcone n="arrow-left" nome="Voltar" onPress={voltar} />}{esquerda}
        <Pressable disabled={!aoTitulo} onPress={aoTitulo} style={{ flex: 1, minWidth: 0, paddingLeft: voltar ? 0 : 12 }}><T v="h2" numberOfLines={1} accessibilityRole="header">{titulo}</T>{!!sub && <T v="menor" cor={t.c.suave} numberOfLines={1}>{sub}</T>}</Pressable>{direita}
      </View>
      {semRolar ? children : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 40 + ins.bottom, gap: 20, width: "100%", maxWidth: 720, alignSelf: "center" }}>{children}</ScrollView>}
    </View>
  );
}
export const e = StyleSheet.create({
  botao: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 20, borderRadius: 16 },
  bi: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  pilula: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 13, minHeight: 36, borderRadius: 18 },
  linha: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56 },
  campo: { flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1.5, borderRadius: 15, paddingHorizontal: 14 },
});
