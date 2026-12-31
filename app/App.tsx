import React, { useEffect, useState } from "react";
import { AppState, Platform, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Linking from "expo-linking";
import { useFonts } from "expo-font";
import NetInfo from "@react-native-community/netinfo";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer, type LinkingOptions } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque/700Bold";
import { Figtree_400Regular } from "@expo-google-fonts/figtree/400Regular";
import { Figtree_500Medium } from "@expo-google-fonts/figtree/500Medium";
import { Figtree_700Bold } from "@expo-google-fonts/figtree/700Bold";
import MCI from "@expo/vector-icons/MaterialCommunityIcons";
import { SERVIDOR } from "./src/nucleo/base";
import { loja, useLoja } from "./src/nucleo/loja";
import { agendarLocais, aoTocarAviso, ligarAvisos } from "./src/nucleo/avisos";
import { abrirUrl, nav, type Rotas } from "./src/nav";
import { ProvedorTema, useTema } from "./src/ui/tema";
import { Anfitriao, avisar, tatil } from "./src/ui/base";
import { AnfitriaoTarefa } from "./src/ui/tarefa";
import { Abas } from "./src/telas/abas";
import { CodigoRecuperacao, Entrar, NovaSenha, recem, VoltaGoogle } from "./src/telas/entrar";
import { AjustesGrupo, AnfitriaoConvite, Convite, convitePendente, Grupo, NovoGrupo } from "./src/telas/grupo";
import { Tarefa } from "./src/telas/tarefa";
import { Conversa } from "./src/telas/conversa";
import { AnfitriaoPasta, Pasta } from "./src/telas/pasta";
import { Avisos, Busca, EtiquetasTela, Lixeira } from "./src/telas/diversos";
import { Ajuda, Aparencia, Armazenamento, Config, ConfigAvisos, Conta, Dados, Personalizar, Privacidade, Sobre } from "./src/telas/config";

void SplashScreen.preventAutoHideAsync().catch(() => {});
const Pilha = createNativeStackNavigator<Rotas>();
const linking: LinkingOptions<Rotas> = {
  prefixes: ["combinado://", SERVIDOR || "https://combinado.invalid", Linking.createURL("/")],
  config: { initialRouteName: "Abas", screens: {
    Abas: { path: "", screens: { Inicio: "", Tarefas: "tarefas", Conversas: "conversas", Calendario: "calendario", Perfil: "perfil" } } as any,
    Entrar: "entrar", Grupo: "e/:s", Tarefa: "e/:s/t/:id", Conversa: "e/:s/c/:c", Pasta: "e/:s/p/:id", AjustesGrupo: "e/:s/ajustes", Etiquetas: "e/:s/etiquetas", Convite: "convite/:codigo", NovaSenha: "nova-senha/:token", EntrarGoogle: "entrar-google",
    Busca: "busca", Avisos: "avisos", Lixeira: "lixeira", NovoGrupo: "novo-grupo", Personalizar: "configuracoes/inicio", Config: "configuracoes", Conta: "configuracoes/conta", Aparencia: "configuracoes/aparencia", ConfigAvisos: "configuracoes/avisos", Privacidade: "configuracoes/privacidade", Armazenamento: "configuracoes/armazenamento", Dados: "configuracoes/dados", Ajuda: "ajuda", Sobre: "sobre",
  } },
};
function Raiz() {
  const t = useTema(), logado = useLoja((l) => !!l.eu), v = useLoja((l) => l.versao), [cod, setCod] = useState<string | null>(null);
  recem.ver = setCod;
  useEffect(() => {
    loja.aoAviso = (a, quieto) => { if (quieto) return; const r = nav.getCurrentRoute() as any; if (a.kind === "mensagem" && r?.name === "Conversa" && a.url === `/e/${r.params.s}/c/${r.params.c}`) return; if (AppState.currentState === "active") { tatil(); avisar(a.body && a.kind !== "convite" ? `${a.title}: ${a.body}` : a.title, "info"); } };
    const s = AppState.addEventListener("change", (x) => loja.visibilidade(x === "active"));
    const n = NetInfo.addEventListener((x) => { if (x.isConnected) loja.acordar(); });
    const volta = () => loja.acordar(); if (Platform.OS === "web") window.addEventListener("online", volta);
    const a = aoTocarAviso((u) => setTimeout(() => abrirUrl(u), 350));
    return () => { s.remove(); n(); a(); if (Platform.OS === "web") window.removeEventListener("online", volta); };
  }, []);
  useEffect(() => { if (logado) void ligarAvisos(false).catch(() => {}); }, [logado]);
  useEffect(() => { if (logado) agendarLocais(); }, [logado, v]);
  useEffect(() => { const c = convitePendente.codigo; if (!logado || cod || !c) return; convitePendente.codigo = null; const x = setTimeout(() => abrirUrl(`/convite/${c}`), 500); return () => clearTimeout(x); }, [logado, cod]);
  if (cod) return <CodigoRecuperacao codigo={cod} fechar={() => setCod(null)} />;
  const S = Pilha.Screen;
  return <NavigationContainer ref={nav} linking={linking} documentTitle={{ formatter: () => "Combinado" }} theme={{ dark: t.escuro, colors: { primary: t.c.cor, background: t.c.fundo, card: t.c.fundo, text: t.c.tinta, border: t.c.linha, notification: t.c.cor }, fonts: { regular: { fontFamily: "Figtree", fontWeight: "400" }, medium: { fontFamily: "FigtreeM", fontWeight: "500" }, bold: { fontFamily: "FigtreeB", fontWeight: "700" }, heavy: { fontFamily: "Bricolage", fontWeight: "700" } } }}>
    <Pilha.Navigator screenOptions={{ headerShown: false, animation: t.anima ? "slide_from_right" : "none", contentStyle: { backgroundColor: t.c.fundo } }}>
      {!logado ? <><S name="Entrar" component={Entrar} /><S name="Convite" component={Convite} /><S name="NovaSenha" component={NovaSenha} /><S name="EntrarGoogle" component={VoltaGoogle} /></> : <>
        <S name="Abas" component={Abas} /><S name="Grupo" component={Grupo} /><S name="Tarefa" component={Tarefa} /><S name="Conversa" component={Conversa} /><S name="Pasta" component={Pasta} /><S name="Busca" component={Busca} /><S name="Avisos" component={Avisos} /><S name="NovoGrupo" component={NovoGrupo} /><S name="AjustesGrupo" component={AjustesGrupo} /><S name="Convite" component={Convite} /><S name="Personalizar" component={Personalizar} /><S name="Lixeira" component={Lixeira} /><S name="Etiquetas" component={EtiquetasTela} />
        <S name="Config" component={Config} /><S name="Conta" component={Conta} /><S name="Aparencia" component={Aparencia} /><S name="ConfigAvisos" component={ConfigAvisos} /><S name="Privacidade" component={Privacidade} /><S name="Armazenamento" component={Armazenamento} /><S name="Dados" component={Dados} /><S name="Ajuda" component={Ajuda} /><S name="Sobre" component={Sobre} /></>}
    </Pilha.Navigator></NavigationContainer>;
}
function Moldura() {
  const t = useTema();
  useEffect(() => { if (Platform.OS === "web") { document.documentElement.style.backgroundColor = t.c.fundo; document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.c.fundo); } }, [t.c.fundo]);
  return <View style={{ flex: 1, backgroundColor: t.c.fundo }}><StatusBar style={t.escuro ? "light" : "dark"} /><Raiz /><AnfitriaoTarefa /><AnfitriaoPasta /><AnfitriaoConvite /><Anfitriao /></View>;
}
export default function App() {
  const [f, ef] = useFonts({ Bricolage: BricolageGrotesque_700Bold, Figtree: Figtree_400Regular, FigtreeM: Figtree_500Medium, FigtreeB: Figtree_700Bold, ...MCI.font }), pronto = useLoja((l) => l.pronto), ok = (f || !!ef) && pronto;
  useEffect(() => { void loja.iniciar(); }, []);
  useEffect(() => { if (ok) void SplashScreen.hideAsync().catch(() => {}); }, [ok]);
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><ProvedorTema>{ok ? <Moldura /> : <View />}</ProvedorTema></SafeAreaProvider></GestureHandlerRootView>;
}
