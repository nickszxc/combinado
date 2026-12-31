import React from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { abrirMenu, Avatar, Avatares, Barra, Bloco, BotaoIcone, Icone, IconeCor, Linha, pedirTexto, Secao, T, Toque, Vazio, Conta } from "../ui/base";
import { trocarTema, useTema } from "../ui/tema";
import { ListaTarefas, novaTarefa } from "../ui/tarefa";
import { loja, useLoja } from "../nucleo/loja";
import { aberta, atrasada, feitos, feitosHoje, feitosSemana, livre, minha, ordenar, progressoPasta, sequencia } from "../nucleo/tarefas";
import { dataLonga, difDias, haQuanto, maiuscula } from "../nucleo/datas";
import { ir } from "../nav";
import { CabecalhoAba } from "./abas";

export const BLOCOS: Record<string, string> = { busca: "Barra de pesquisa", resumo: "Resumo do dia", atrasadas: "Atrasadas", hoje: "Para hoje", livres: "Livres para pegar", proximas: "Depois (próximos 14 dias)", progresso: "Progresso e metas", grupos: "Grupos", pastas: "Pastas favoritas", atividade: "Atividade recente" };
export const ordemHome = (h: string[]) => { const o = h.filter((x) => BLOCOS[x]); Object.keys(BLOCOS).forEach((x, i) => { if (!o.includes(x)) o.splice(i, 0, x); }); return o; };

export function Inicio() {
  const t = useTema(), ins = useSafeAreaInsets(), { width } = useWindowDimensions(), p = useLoja((l) => l.prefs), eu = useLoja((l) => l.eu), pronto = useLoja((l) => l.carregado);
  const mi = useLoja((l) => l.tarefas().filter((x) => minha(x.e.d, x.s)).sort((a, b) => ordenar(a.e, b.e)));
  const ab = mi.filter((x) => aberta(x.e.d)), atr = ab.filter((x) => atrasada(x.e.d)), hoje = ab.filter((x) => x.e.d.prazo && !atrasada(x.e.d) && difDias(x.e.d.prazo) === 0), prox = ab.filter((x) => x.e.d.prazo && difDias(x.e.d.prazo) > 0 && difDias(x.e.d.prazo) <= 14), sem = ab.filter((x) => !x.e.d.prazo);
  const fs = useLoja((l) => (l.eu ? feitos(l.eu.id) : [])), nh = feitosHoje(fs), ns = feitosSemana(fs), h = new Date().getHours();
  const gs = useLoja((l) => l.espacos().filter((x) => x.meta.tipo === "grupo").map((x) => ({ ...x, ms: l.membros(x.id), ab: l.lista(x.id, "tarefa").filter((y) => !y.d.lixo && !y.d.arquivada && aberta(y.d)).length, ult: Math.max(x.meta.criado, ...l.lista(x.id, "atividade").map((a) => a.d.em)) })).sort((a, b) => b.ult - a.ult));
  const atv = useLoja((l) => gs.flatMap((g) => l.lista(g.id, "atividade").map((a) => ({ g, a }))).sort((x, y) => y.a.d.em - x.a.d.em).slice(0, 6), [gs]);
  const fav = useLoja((l) => l.prefs.favoritos.map((f) => { const [s, id] = f.split("/"); const x = l.pega(s, id); return x && { s, x, pr: progressoPasta(s, id) }; }).filter(Boolean) as any[]);
  const liv = useLoja((l) => l.tarefas().filter((x) => livre(x.e.d, x.s)).sort((a, b) => ordenar(a.e, b.e)));
  const total = nh + atr.length + hoje.length;
  const partes: Record<string, React.ReactNode> = {
    busca: <Toque onPress={() => ir("Busca")} accessibilityLabel="Pesquisar tarefas, conversas e arquivos" style={{ flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: t.c.sup, borderRadius: 18, paddingHorizontal: 16, height: 52 }}><Icone n="magnify" cor={t.c.suave} /><T cor={t.c.suave} numberOfLines={1} style={{ flex: 1 }}>Pesquisar tarefas, conversas, arquivos</T></Toque>,
    resumo: <View style={{ backgroundColor: t.c.cor, borderRadius: 26, padding: 20, gap: 12 }}>
      <T v="titulo" cor={t.c.naCor}>{total === 0 ? (sem.length ? `Nada com prazo hoje. ${sem.length === 1 ? "Uma tarefa espera" : `${sem.length} tarefas esperam`} sem data.` : "Hoje está livre.") : atr.length + hoje.length === 0 ? "Tudo de hoje está feito." : `${atr.length + hoje.length === 1 ? "Falta 1 tarefa" : `Faltam ${atr.length + hoje.length} tarefas`} para fechar o dia.`}</T>
      {total > 0 && <View style={{ flexDirection: "row", gap: 5 }}>{Array.from({ length: Math.min(total, 14) }, (_, i) => <View key={i} style={{ flex: 1, maxWidth: 46, height: 9, borderRadius: 5, backgroundColor: t.c.naCor, opacity: i < (nh / total) * Math.min(total, 14) ? 1 : 0.28 }} />)}</View>}
      {total > 0 && <T v="menorM" cor={t.c.naCor} style={{ opacity: 0.9 }}>{nh === 1 ? "1 concluída hoje" : `${nh} concluídas hoje`}{atr.length ? `, ${atr.length} em atraso` : ""}</T>}</View>,
    atrasadas: atr.length > 0 && <Secao titulo="Atrasadas"><ListaTarefas l={atr.slice(0, 6)} lugar /></Secao>,
    hoje: hoje.length > 0 && <Secao titulo="Para hoje"><ListaTarefas l={hoje} lugar /></Secao>,
    livres: liv.length > 0 && <Secao titulo="Livres para pegar"><ListaTarefas l={liv.slice(0, 5)} lugar /></Secao>,
    proximas: (prox.length > 0 || sem.length > 0) && <Secao titulo="Depois" acao="Ver tudo" aoAgir={() => ir("Abas", { screen: "Tarefas" })}><ListaTarefas l={[...prox, ...sem].slice(0, 5)} lugar /></Secao>,
    progresso: <Secao titulo="Seu ritmo" acao={p.jogo ? "Ver detalhes" : undefined} aoAgir={() => ir("Abas", { screen: "Perfil" })}><Bloco style={{ padding: 16, gap: 14 }}>
      {([["Hoje", nh, p.metaDia], ["Esta semana", ns, p.metaSemana]] as const).map(([n, v, m]) => <View key={n} style={{ gap: 7 }}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><T v="medio">{n}</T><T v="menorM" cor={t.c.suave}>{v} de {m}</T></View><Barra v={Math.min(100, (v / m) * 100)} cor={v >= m ? t.de("manga") : undefined} /></View>)}
      {p.jogo && sequencia(fs).atual > 0 && <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icone n="fire" s={20} cor={t.de("caju")} /><T v="menorM">{sequencia(fs).atual === 1 ? "1 dia produtivo. Volte amanhã para manter." : `${sequencia(fs).atual} dias produtivos seguidos`}</T></View>}</Bloco></Secao>,
    grupos: <Secao titulo="Grupos" acao="Novo grupo" aoAgir={() => ir("NovoGrupo")}>{gs.length ? <Bloco>{gs.map((g, i) => <Linha key={g.id} ultimo={i === gs.length - 1} esquerda={<IconeCor n={g.meta.icone} cor={g.meta.cor} />} titulo={g.nome} sub={g.ab === 0 ? "Tudo em dia" : g.ab === 1 ? "1 tarefa aberta" : `${g.ab} tarefas abertas`} direita={<Avatares l={g.ms} s={26} />} onPress={() => ir("Grupo", { s: g.id })} />)}</Bloco>
      : <Bloco><Vazio icone="account-group-outline" titulo="Divida com alguém" texto="Crie um grupo para a família, a turma ou o time. Cada tarefa mostra de quem é a vez." botao="Criar grupo" onPress={() => ir("NovoGrupo")} /></Bloco>}</Secao>,
    pastas: fav.length > 0 && <Secao titulo="Pastas favoritas"><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{fav.map(({ s, x, pr }) => <Toque key={x.id} onPress={() => ir("Pasta", { s, id: x.id })} accessibilityLabel={x.d.nome} style={{ width: 158, backgroundColor: t.c.sup, borderRadius: 18, padding: 14, gap: 9 }}><Icone n={x.d.icone} s={26} cor={t.de(x.d.cor)} /><T v="medio" numberOfLines={1}>{x.d.nome}</T><Barra h={5} v={pr.total ? (pr.feitas / pr.total) * 100 : 0} cor={t.de(x.d.cor)} /></Toque>)}</View></Secao>,
    atividade: atv.length > 0 && <Secao titulo="Atividade recente"><Bloco style={{ paddingVertical: 6 }}>{atv.map(({ g, a }) => <Atividade key={a.id} s={g.id} a={a} grupo={gs.length > 1 ? g.nome : undefined} />)}</Bloco></Secao>,
  };
  const ord = ordemHome(p.home).filter((b) => !p.homeOculto.includes(b)), duas = width >= 1080, dir = new Set(["grupos", "pastas", "atividade", "progresso"]);
  return <View style={{ flex: 1 }}><CabecalhoAba titulo="Início" menu={[{ icone: "tune-variant", nome: "Personalizar início", acao: () => ir("Personalizar") }, { icone: t.escuro ? "white-balance-sunny" : "weather-night", nome: t.escuro ? "Usar tema claro" : "Usar tema escuro", acao: () => trocarTema(t.escuro) }]} />
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 2, paddingBottom: 110 + ins.bottom, gap: 22, width: "100%", maxWidth: duas ? 1080 : 680, alignSelf: "center" }}>
      <Toque escala={0.99} onPress={() => ir("Abas", { screen: "Perfil" })} accessibilityLabel="Abrir seu perfil" style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>{!!eu && <Avatar p={{ uid: eu.id, nome: eu.nome, foto: eu.foto }} s={44} />}<View style={{ flex: 1 }}><T v="h2">{h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}, {eu?.nome.split(" ")[0]}</T><T v="menor" cor={t.c.suave}>{maiuscula(dataLonga(Date.now()))}</T></View></Toque>
      {!pronto ? <T cor={t.c.suave}>Buscando suas tarefas…</T> : !gs.length && !mi.length ? <BoasVindas /> : duas ? <View style={{ flexDirection: "row", gap: 24 }}>{[false, true].map((d) => <View key={String(d)} style={{ flex: d ? 1 : 1.25, gap: 22, minWidth: 0 }}>{ord.filter((b) => dir.has(b) === d).map((b) => <React.Fragment key={b}>{partes[b]}</React.Fragment>)}</View>)}</View> : ord.map((b) => <React.Fragment key={b}>{partes[b]}</React.Fragment>)}
    </ScrollView></View>;
}
function BoasVindas() {
  const t = useTema(), l = [["account-group-outline", "Criar um grupo", "Família, casal, amigos ou trabalho", () => ir("NovoGrupo"), true], ["ticket-outline", "Entrar com um convite", "Alguém te passou um código", () => void pedirTexto("Código do grupo", { dica: "8 letras e números", botao: "Abrir convite", max: 8 }).then((c) => c && ir("Convite", { codigo: c.toUpperCase().trim() })), false], ["lock-outline", "Usar só para mim", "Criar minha primeira tarefa", () => novaTarefa(), false]] as const;
  return <View style={{ gap: 12 }}><View style={{ gap: 4, marginBottom: 6 }}><T v="titulo">Vamos começar?</T><T cor={t.c.suave}>Você cria a tarefa, escolhe quem faz e todo mundo vê quando fica pronta.</T></View>
    {l.map(([i, n, d, f, forte]) => <Toque key={n} onPress={f} accessibilityLabel={n} style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 20, borderRadius: 22, backgroundColor: forte ? t.c.cor : t.c.sup }}><Icone n={i} s={32} cor={forte ? t.c.naCor : t.c.cor} /><View style={{ flex: 1 }}><T v="h2" cor={forte ? t.c.naCor : undefined}>{n}</T><T v="menor" cor={forte ? t.c.naCor : t.c.suave}>{d}</T></View><Icone n="chevron-right" cor={forte ? t.c.naCor : t.c.suave} /></Toque>)}</View>;
}
export function Atividade({ s, a, grupo }: { s: string; a: any; grupo?: string }) {
  const t = useTema(), m = loja.membro(s, a.d.por), abre = a.d.tarefa && loja.pega(s, a.d.tarefa);
  return <Toque disabled={false} escala={0.99} onPress={() => abre && ir("Tarefa", { s, id: a.d.tarefa })} style={{ flexDirection: "row", gap: 11, paddingHorizontal: 14, paddingVertical: 8 }}><Avatar p={m} s={30} /><View style={{ flex: 1, minWidth: 0 }}><T v="menor"><T v="menorM">{a.d.por === loja.eu?.id ? "Você" : m.nome.split(" ")[0]}</T> {a.d.acao}{a.d.alvo ? <T v="menorM"> {a.d.alvo}</T> : null}</T><T v="mini" cor={t.c.suave}>{haQuanto(a.d.em)}{grupo ? `, em ${grupo}` : ""}</T></View></Toque>;
}
export { abrirMenu, BotaoIcone, Conta };
