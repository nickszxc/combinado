import React, { useState } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { createMaterialTopTabNavigator } from "@react-navigation/material-top-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { abrirMenu, BotaoIcone, Conta, Icone, T, tatil, Toque, type ItemMenu } from "../ui/base";
import { useTema } from "../ui/tema";
import { novaTarefa } from "../ui/tarefa";
import { Marca } from "../ui/marca";
import { useLoja } from "../nucleo/loja";
import { ir } from "../nav";
import { Inicio } from "./inicio";
import { Tarefas } from "./tarefas";
import { Conversas } from "./conversas";
import { Calendario } from "./calendario";
import { Perfil } from "./perfil";

const Tab = createMaterialTopTabNavigator();
const IC: Record<string, [string, string, string]> = { Inicio: ["home-variant-outline", "home-variant", "Início"], Tarefas: ["clipboard-check-outline", "clipboard-check", "Tarefas"], Conversas: ["message-outline", "message", "Conversas"], Calendario: ["calendar-blank-outline", "calendar-blank", "Calendário"], Perfil: ["account-circle-outline", "account-circle", "Perfil"] };

export function CabecalhoAba({ titulo, menu, direita }: { titulo: string; menu?: ItemMenu[]; direita?: React.ReactNode }) {
  const t = useTema(), ins = useSafeAreaInsets(), n = useLoja((l) => l.avisos.filter((a) => !a.lido).length), lig = useLoja((l) => l.ligado), fila = useLoja((l) => l.fila.length);
  return <View style={{ paddingTop: ins.top + 6, backgroundColor: t.c.fundo }}>
    <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 18, paddingRight: 8, minHeight: 54 }}><T v="titulo" style={{ flex: 1 }} accessibilityRole="header">{titulo}</T>{direita}
      <BotaoIcone n="magnify" nome="Pesquisar" onPress={() => ir("Busca")} /><BotaoIcone n="bell-outline" nome="Avisos" ponto={n} onPress={() => ir("Avisos")} />{!!menu && <BotaoIcone n="dots-vertical" nome="Mais opções" onPress={() => abrirMenu(titulo, menu)} />}</View>
    {!lig && <View style={{ flexDirection: "row", gap: 7, alignItems: "center", paddingHorizontal: 18, paddingBottom: 5 }}><Icone n="cloud-off-outline" s={16} cor={t.c.alerta} /><T v="menor" cor={t.c.alerta} style={{ flex: 1 }}>{fila ? `Sem conexão. ${fila} ${fila === 1 ? "mudança será enviada" : "mudanças serão enviadas"} quando voltar.` : "Sem conexão. Dá para continuar usando."}</T></View>}
  </View>;
}
function BarraAbas({ aba, trocar, largo }: { aba: string; trocar: (n: string) => void; largo?: boolean }) {
  const t = useTema(), ins = useSafeAreaInsets(), nl = useLoja((l) => l.totalNaoLidas());
  const b = Object.entries(IC).map(([n, [a, c, nome]]) => { const on = aba === n; return <Toque key={n} escala={0.92} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={nome} onPress={() => { tatil(); trocar(n); }} style={{ alignItems: "center", justifyContent: "center", gap: 2, width: largo ? 84 : undefined, paddingVertical: 7 }}>
    <View style={{ width: 58, height: 31, borderRadius: 16, backgroundColor: on ? t.c.corFraca : "transparent", alignItems: "center", justifyContent: "center" }}><Icone n={on ? c : a} s={23} cor={on ? t.c.cor : t.c.suave} />{n === "Conversas" && nl > 0 && <View style={{ position: "absolute", top: -3, right: 5 }}><Conta n={nl} /></View>}</View>
    <T v="mini" cor={on ? t.c.cor : t.c.suave} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 11.5 }}>{nome}</T></Toque>; });
  const mais = aba !== "Perfil" && aba !== "Conversas" && <Toque accessibilityLabel="Nova tarefa" escala={0.9} onPress={() => novaTarefa()} onLongPress={() => abrirMenu("Criar", [{ icone: "clipboard-plus-outline", nome: "Nova tarefa", acao: () => novaTarefa() }, { icone: "account-multiple-plus-outline", nome: "Novo grupo", acao: () => ir("NovoGrupo") }])} style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: t.c.cor, alignItems: "center", justifyContent: "center", boxShadow: `0 6px 16px ${t.c.sombra}` }}><Icone n="plus" s={30} cor={t.c.naCor} /></Toque>;
  if (largo) return <View accessibilityRole="tablist" style={{ width: 92, backgroundColor: t.c.sup, alignItems: "center", paddingTop: ins.top + 16, gap: 8, borderRightWidth: 1, borderColor: t.c.linha }}><Marca s={44} a={t.c.cor} visto={t.c.naCor} /><View style={{ height: 6 }} />{b}<View style={{ flex: 1 }} /><View style={{ marginBottom: 20 + ins.bottom }}>{mais}</View></View>;
  return <View><View pointerEvents="box-none" style={{ position: "absolute", right: 16, top: -74 }}>{mais}</View><View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: t.c.sup, paddingBottom: ins.bottom, borderTopWidth: 1, borderColor: t.c.linha }}>{b.map((x) => <View key={x.key} style={{ flex: 1 }}>{x}</View>)}</View></View>;
}
export function Abas() {
  const t = useTema(), { width } = useWindowDimensions(), largo = width >= 840, [aba, setAba] = useState("Inicio");
  return <View style={{ flex: 1, flexDirection: "row" }}>{largo && <BarraAbas largo aba={aba} trocar={(n) => ir("Abas", { screen: n })} />}<View style={{ flex: 1, minWidth: 0 }}>
    <Tab.Navigator tabBarPosition="bottom" screenListeners={({ route }) => ({ focus: () => setAba(route.name) })} tabBar={(p) => (largo ? null : <BarraAbas aba={p.state.routes[p.state.index].name} trocar={(n) => p.navigation.navigate(n)} />)} style={{ backgroundColor: t.c.fundo }} screenOptions={{ lazy: true, swipeEnabled: Platform.OS !== "web", animationEnabled: t.anima && !largo, sceneStyle: { backgroundColor: t.c.fundo } }}>
      <Tab.Screen name="Inicio" component={Inicio} options={{ title: "Início" }} /><Tab.Screen name="Tarefas" component={Tarefas} options={{ swipeEnabled: false }} /><Tab.Screen name="Conversas" component={Conversas} /><Tab.Screen name="Calendario" component={Calendario} options={{ title: "Calendário", swipeEnabled: false }} /><Tab.Screen name="Perfil" component={Perfil} />
    </Tab.Navigator></View></View>;
}
