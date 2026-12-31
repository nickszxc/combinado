import React, { useEffect, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Crypto from "expo-crypto";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avisar, Bloco, Botao, BotaoIcone, Campo, erro, Icone, T, Tela } from "../ui/base";
import { F, useTema } from "../ui/tema";
import { Marca } from "../ui/marca";
import { api, SERVIDOR } from "../nucleo/base";
import { kv } from "../nucleo/kv";
import { loja, useLoja } from "../nucleo/loja";
import { ir } from "../nav";

/** Código de recuperação recém-criado, mostrado uma única vez depois do cadastro. */
export const recem: { codigo: string | null; ver: (c: string | null) => void } = { codigo: null, ver: () => {} };
export function CodigoRecuperacao({ codigo, fechar }: { codigo: string; fechar: () => void }) {
  const t = useTema(), ins = useSafeAreaInsets(), [ok, setOk] = useState(false);
  return <ScrollView style={{ flex: 1, backgroundColor: t.c.fundo }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, paddingTop: 24 + ins.top, paddingBottom: 24 + ins.bottom, gap: 16, maxWidth: 460, width: "100%", alignSelf: "center" }}>
    <Icone n="key-variant" s={40} cor={t.c.cor} /><T v="titulo">Guarde este código</T>
    <T cor={t.c.suave}>Se você esquecer a senha, é ele que devolve sua conta. Ele aparece só esta vez: tire um print ou cole num lugar seguro.</T>
    <Bloco style={{ padding: 20, alignItems: "center", gap: 12 }}><T v="h2" selectable centro style={{ letterSpacing: 1.5, fontSize: 21 }}>{codigo}</T><Botao tipo="fraco" icone="content-copy" texto="Copiar código" onPress={() => { void Clipboard.setStringAsync(codigo); setOk(true); avisar("Código copiado."); }} /></Bloco>
    <Botao texto={ok ? "Continuar" : "Já guardei"} onPress={fechar} />
  </ScrollView>;
}
export function Entrar() {
  const t = useTema(), ins = useSafeAreaInsets(), conf = useLoja((l) => l.conf);
  const [modo, setModo] = useState<"entrar" | "criar" | "esqueci" | "codigo">("entrar"), [f, setF] = useState({ nome: "", usuario: "", email: "", senha: "", codigo: "" }), [e, setE] = useState(""), [vai, setVai] = useState(false), [ver, setVer] = useState(false);
  const m = (k: keyof typeof f) => (v: string) => { setE(""); setF((x) => ({ ...x, [k]: v })); };
  const troca = (x: typeof modo) => { setModo(x); setE(""); };
  const enviar = async () => {
    setVai(true); setE("");
    try {
      if (modo === "esqueci") { await api("POST", "/api/auth/esqueci", { email: f.email }); avisar("Se existe uma conta com esse e-mail, o link chega em instantes."); troca("entrar"); return; }
      const r = modo === "criar" ? await api("POST", "/api/auth/cadastro", f) : modo === "codigo" ? await api("POST", "/api/auth/nova-senha", { email: f.email, codigo: f.codigo, senha: f.senha }) : await api("POST", "/api/auth/entrar", { email: f.email, senha: f.senha });
      if (r.recuperacao) recem.ver(r.recuperacao);
      await loja.entrar(r);
    } catch (x: any) { setE(x.message); } finally { setVai(false); }
  };
  const senha = <Campo rotulo={modo === "codigo" ? "Nova senha" : "Senha"} value={f.senha} onChangeText={m("senha")} secureTextEntry={!ver} autoCapitalize="none" autoComplete={modo === "entrar" ? "current-password" : "new-password"} dica={modo !== "entrar" ? "Pelo menos 8 caracteres." : undefined} onSubmitEditing={enviar} direita={<BotaoIcone n={ver ? "eye-off-outline" : "eye-outline"} nome={ver ? "Esconder senha" : "Mostrar senha"} cor={t.c.suave} onPress={() => setVer(!ver)} />} />;
  const tit = { entrar: "Combinado", criar: "Crie sua conta", esqueci: "Trocar a senha", codigo: "Usar código de recuperação" }[modo];
  return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: t.c.fundo }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, paddingTop: ins.top + 24, paddingBottom: ins.bottom + 24, width: "100%", maxWidth: 440, alignSelf: "center", gap: 15 }}>
    <Marca s={modo === "entrar" ? 86 : 56} a={t.c.cor} visto={t.c.naCor} />
    <View style={{ gap: 5, marginBottom: 6 }}><T v="titulo" style={modo === "entrar" ? { fontSize: 40, lineHeight: 46, letterSpacing: -1.2 } : undefined}>{tit}</T>
      <T cor={t.c.suave}>{{ entrar: "As tarefas da casa, da turma e do time divididas de um jeito que todo mundo vê.", criar: "Leva menos de um minuto.", esqueci: conf?.email ? "Enviamos um link para o seu e-mail." : "O envio por e-mail ainda não está ligado neste servidor. Use o código de recuperação que você guardou ao criar a conta.", codigo: "É o código de 16 letras e números que apareceu quando você criou a conta." }[modo]}</T></View>
    {modo === "criar" && <><Campo rotulo="Seu nome" value={f.nome} onChangeText={m("nome")} autoComplete="name" maxLength={50} /><Campo rotulo="Identificador" value={f.usuario} onChangeText={(v) => m("usuario")(v.toLowerCase().replace(/[^a-z0-9_.]/g, ""))} autoCapitalize="none" maxLength={20} direita={<T cor={t.c.suave}>@{f.usuario || "voce"}</T>} dica="É por ele que as pessoas te encontram." /></>}
    {!(modo === "esqueci" && !conf?.email) && <Campo rotulo={modo === "entrar" ? "E-mail ou identificador" : "E-mail"} value={f.email} onChangeText={m("email")} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />}
    {modo === "codigo" && <Campo rotulo="Código de recuperação" value={f.codigo} onChangeText={m("codigo")} autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX" />}
    {modo !== "esqueci" && senha}
    {!!e && <View style={{ flexDirection: "row", gap: 8 }}><Icone n="alert-circle-outline" s={20} cor={t.c.perigo} /><T v="menorM" cor={t.c.perigo} style={{ flex: 1 }} accessibilityLiveRegion="polite">{e}</T></View>}
    {!(modo === "esqueci" && !conf?.email) && <Botao texto={{ entrar: "Entrar", criar: "Criar conta", esqueci: "Enviar link", codigo: "Salvar nova senha" }[modo]} onPress={enviar} carregando={vai} />}
    {conf?.google && (modo === "entrar" || modo === "criar") && <Botao tipo="fraco" icone="google" texto="Continuar com Google" onPress={() => void entrarGoogle().catch(erro)} />}
    {modo === "entrar" ? <><Botao tipo="fraco" texto="Criar conta" onPress={() => troca("criar")} /><Botao tipo="texto" texto="Esqueci a senha" onPress={() => troca("esqueci")} /></>
      : <>{modo === "esqueci" && <Botao tipo="fraco" icone="key-variant" texto="Tenho o código de recuperação" onPress={() => troca("codigo")} />}<Botao tipo="texto" texto="Voltar para entrar" onPress={() => troca("entrar")} /></>}
  </ScrollView>;
}
async function entrarGoogle() {
  const segredo = [...Crypto.getRandomBytes(32)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const desafio = (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, segredo, { encoding: Crypto.CryptoEncoding.BASE64 })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await kv.gravar("google", segredo);
  const u = `${SERVIDOR}/auth/google?desafio=${desafio}&volta=${Platform.OS === "web" ? "web" : "app"}`;
  if (Platform.OS === "web") { window.location.href = u; return; }
  const r = await WebBrowser.openAuthSessionAsync(u, "combinado://entrar-google");
  if (r.type === "success") { const q = new URL(r.url).searchParams; await fimGoogle(q.get("codigo"), q.get("erro")); }
}
export async function fimGoogle(codigo?: string | null, er?: string | null) {
  if (er === "existe") throw new Error("Já existe uma conta com esse e-mail. Entre com a senha.");
  if (er || !codigo) throw new Error("O login com Google não foi concluído.");
  const segredo = await kv.ler("google");
  await loja.entrar(await api("POST", "/api/auth/google", { codigo, segredo }));
}
export function VoltaGoogle({ route }: any) {
  useEffect(() => { fimGoogle(route.params?.codigo, route.params?.erro).catch((e) => { erro(e); ir("Entrar"); }); }, []);
  return <Tela titulo="Entrando com Google"><T>Só um instante…</T></Tela>;
}
export function NovaSenha({ route }: any) {
  const [s, setS] = useState(""), [v, setV] = useState(false);
  return <Tela titulo="Criar nova senha" voltar={() => ir("Entrar")}><Campo rotulo="Nova senha" secureTextEntry value={s} onChangeText={setS} dica="Pelo menos 8 caracteres." autoFocus />
    <Botao texto="Salvar nova senha" carregando={v} onPress={async () => { setV(true); try { const r = await api("POST", "/api/auth/nova-senha", { token: route.params.token, senha: s }); recem.ver(r.recuperacao); await loja.entrar(r); } catch (e) { erro(e); } setV(false); }} /></Tela>;
}
export { F };
