import React, { useCallback, useMemo, useRef, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { abrirMenu, Avatar, Bloco, Botao, BotaoIcone, Conta, Folha, Icone, Pilula, Secao, T, Vazio } from "../ui/base";
import { corPrio, useTema } from "../ui/tema";
import { AreaArrasto, Arrastavel, Soltavel, travarAbas, type RolagemRef } from "../ui/arrastar";
import { Cartao, ListaTarefas, menuTarefa, novaTarefa, trocarStatus } from "../ui/tarefa";
import { loja, useLoja } from "../nucleo/loja";
import { aberta, atrasada, livre, minha, mudar, ordenar } from "../nucleo/tarefas";
import { difDias } from "../nucleo/datas";
import { PRIOS, STATUS, type Ent, type Status, type Tarefa } from "../nucleo/tipos";
import { ir } from "../nav";
import { CabecalhoAba } from "./abas";

export interface Item { s: string; e: Ent<Tarefa> }
interface Filtro { esp: string[]; quem: string[]; prio: number[]; prazo: "" | "atrasadas" | "hoje" | "semana" | "sem"; etq: string[] }
const LIMPO: Filtro = { esp: [], quem: [], prio: [], prazo: "", etq: [] };
type Modo = "lista" | "cartoes" | "quadro";

/** Lista, cartões ou quadro, com filtros. Usado na aba Tarefas, dentro dos grupos e nas pastas. */
export function Painel({ itens, s, topo, novo, semMinhas }: { itens: Item[]; s?: string; topo?: React.ReactNode; novo?: Partial<Tarefa> & { s?: string }; semMinhas?: boolean }) {
  const t = useTema(), { width } = useWindowDimensions(), ins = useSafeAreaInsets();
  const [modo, setModo] = useState<Modo>("lista"), [f, setF] = useState<Filtro>(LIMPO), [ab, setAb] = useState(false), [ver, setVer] = useState<"minhas" | "todas">(semMinhas ? "todas" : "minhas"), [feitas, setFeitas] = useState(false);
  const es = useLoja((l) => l.espacos().filter((x) => x.meta.tipo !== "privada")), n = f.esp.length + f.quem.length + f.prio.length + f.etq.length + (f.prazo ? 1 : 0);
  const l = useMemo(() => itens.filter(({ s: x, e: { d } }) => (ver === "todas" || minha(d, x)) && (!f.esp.length || f.esp.includes(x)) && (!f.quem.length || d.resp.some((u) => f.quem.includes(u)) || (f.quem.includes("livre") && livre(d, x))) && (!f.prio.length || f.prio.includes(d.prio)) && (!f.etq.length || d.etiquetas.some((q) => f.etq.includes(q)))
    && (!f.prazo || (f.prazo === "sem" ? !d.prazo : !!d.prazo && (f.prazo === "atrasadas" ? atrasada(d) : f.prazo === "hoje" ? difDias(d.prazo) === 0 : difDias(d.prazo) >= 0 && difDias(d.prazo) < 7)))).sort((a, b) => ordenar(a.e, b.e)), [itens, f, ver]);
  const pessoas = useLoja((x) => { const m = new Map(); for (const e of s ? es.filter((y) => y.id === s) : es) for (const p of x.membros(e.id)) m.set(p.uid, p); return [...m.values()]; }, [es, s]);
  const etqs = useLoja((x) => (s ? [s] : es.map((y) => y.id)).flatMap((y) => x.lista(y, "etiqueta")), [es, s]);
  const vira = <K extends "esp" | "quem" | "prio" | "etq">(k: K, v: any) => setF((x) => ({ ...x, [k]: (x[k] as any[]).includes(v) ? (x[k] as any[]).filter((y) => y !== v) : [...x[k], v] }));
  const IC = { lista: "format-list-bulleted", cartoes: "view-grid-outline", quadro: "view-column-outline" } as const;
  const barra = <View style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 16, paddingVertical: 8 }}>
    {!semMinhas && <><Pilula texto="Minhas" ativo={ver === "minhas"} onPress={() => setVer("minhas")} /><Pilula texto="Todas" ativo={ver === "todas"} onPress={() => setVer("todas")} /></>}{semMinhas && <Pilula texto="Só as minhas" ativo={ver === "minhas"} onPress={() => setVer(ver === "minhas" ? "todas" : "minhas")} />}
    <View style={{ flex: 1 }} /><BotaoIcone n={n ? "filter" : "filter-outline"} nome="Filtros" cor={n ? t.c.cor : t.c.suave} onPress={() => setAb(true)} ponto={n} /><BotaoIcone n={IC[modo]} nome="Mudar visualização" cor={t.c.suave} onPress={() => abrirMenu("Ver tarefas como", (["lista", "cartoes", "quadro"] as Modo[]).map((m) => ({ icone: IC[m], nome: { lista: "Lista", cartoes: "Cartões", quadro: "Quadro Kanban" }[m], marcado: m === modo, acao: () => setModo(m) })))} />
  </View>;
  const vazio = <Vazio icone={n ? "filter-off-outline" : "check-circle-outline"} titulo={n ? "Nada com esses filtros" : ver === "minhas" ? "Nada na sua lista" : "Nenhuma tarefa por aqui"} texto={n ? "Tire algum filtro para ver mais." : "Crie a primeira e, se for em grupo, diga quem faz."} botao={n ? "Limpar filtros" : "Criar tarefa"} onPress={() => (n ? setF(LIMPO) : novaTarefa(novo ?? { s }))} />;
  const ab2 = l.filter((x) => aberta(x.e.d)), fim = l.filter((x) => !aberta(x.e.d)).sort((a, b) => (b.e.d.feitoEm ?? b.e.upd) - (a.e.d.feitoEm ?? a.e.upd));
  const partes = [["Atrasadas", ab2.filter((x) => atrasada(x.e.d))], ["Hoje", ab2.filter((x) => x.e.d.prazo && !atrasada(x.e.d) && difDias(x.e.d.prazo) <= 0)], ["Próximos 7 dias", ab2.filter((x) => x.e.d.prazo && difDias(x.e.d.prazo) > 0 && difDias(x.e.d.prazo) <= 7)], ["Mais para a frente", ab2.filter((x) => x.e.d.prazo && difDias(x.e.d.prazo) > 7)], ["Sem prazo", ab2.filter((x) => !x.e.d.prazo)]] as const;
  const cols = width >= 1000 ? 3 : width >= 360 ? 2 : 1, lugar = !s, pad = { padding: 16, paddingTop: 4, paddingBottom: 110 + ins.bottom, gap: 20, width: "100%" as const, maxWidth: 900, alignSelf: "center" as const };
  return <View style={{ flex: 1 }}>
    {modo === "quadro" ? <>{topo}{barra}<Quadro l={l} lugar={lugar} /></> : <ScrollView contentContainerStyle={{ paddingBottom: 0 }}>{topo}{barra}<View style={pad}>
      {!l.length && vazio}
      {modo === "lista" ? partes.map(([nome, x]) => x.length > 0 && <Secao key={nome} titulo={nome}><ListaTarefas l={x} lugar={lugar} /></Secao>)
        : ab2.length > 0 && <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>{Array.from({ length: cols }, (_, c) => <View key={c} style={{ flex: 1, gap: 10, minWidth: 0 }}>{ab2.filter((_, i) => i % cols === c).map((x) => <CartaoToque key={x.e.id} {...x} lugar={lugar} />)}</View>)}</View>}
      {fim.length > 0 && <Secao titulo="Encerradas" acao={feitas ? "Esconder" : `Mostrar ${fim.length}`} aoAgir={() => setFeitas(!feitas)}>{feitas ? <ListaTarefas l={fim.slice(0, 60)} lugar={lugar} /> : null}</Secao>}
    </View></ScrollView>}
    <Folha aberta={ab} fechar={() => setAb(false)} titulo="Filtros" rodape={<View style={{ flexDirection: "row", gap: 10 }}><Botao tipo="fraco" texto="Limpar" onPress={() => setF(LIMPO)} style={{ flex: 1 }} /><Botao texto={`Ver ${l.length} ${l.length === 1 ? "tarefa" : "tarefas"}`} onPress={() => setAb(false)} style={{ flex: 1 }} /></View>}>
      <Grupo n="Prazo">{([["atrasadas", "Atrasadas"], ["hoje", "Hoje"], ["semana", "Próximos 7 dias"], ["sem", "Sem prazo"]] as const).map(([k, x]) => <Pilula key={k} texto={x} ativo={f.prazo === k} onPress={() => setF({ ...f, prazo: f.prazo === k ? "" : k })} />)}</Grupo>
      <Grupo n="Prioridade">{PRIOS.map((p) => <Pilula key={p.id} texto={p.nome} icone="flag-outline" cor={corPrio(t, p.id)} ativo={f.prio.includes(p.id)} onPress={() => vira("prio", p.id)} />)}</Grupo>
      {!s && <Grupo n="Grupo">{es.map((x) => <Pilula key={x.id} texto={x.nome} icone={x.meta.icone} cor={t.de(x.meta.cor)} ativo={f.esp.includes(x.id)} onPress={() => vira("esp", x.id)} />)}</Grupo>}
      {pessoas.length > 1 && <Grupo n="Responsável"><Pilula texto="Livre para pegar" icone="hand-back-right-outline" ativo={f.quem.includes("livre")} onPress={() => { setVer("todas"); vira("quem", "livre"); }} />{pessoas.map((p) => <Pilula key={p.uid} texto={p.nome} ativo={f.quem.includes(p.uid)} onPress={() => { setVer("todas"); vira("quem", p.uid); }} />)}</Grupo>}
      {etqs.length > 0 && <Grupo n="Etiquetas">{etqs.map((q) => <Pilula key={q.id} texto={q.d.nome} cor={t.de(q.d.cor)} ativo={f.etq.includes(q.id)} onPress={() => vira("etq", q.id)} />)}</Grupo>}
    </Folha>
  </View>;
}
const Grupo = ({ n, children }: { n: string; children: React.ReactNode }) => { const t = useTema(); return <View style={{ gap: 8 }}><T v="menorM" cor={t.c.suave}>{n}</T><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>{children}</View></View>; };
export function CartaoToque({ s, e, lugar }: Item & { lugar?: boolean }) { return <Arrastavel dados={{ s, e }} fantasma={null} nome={e.d.titulo} aoTocar={() => ir("Tarefa", { s, id: e.id })} aoMenu={() => menuTarefa(s, e)}><Cartao s={s} e={e} lugar={lugar} /></Arrastavel>; }

function Quadro({ l, lugar }: { l: Item[]; lugar?: boolean }) {
  const t = useTema(), rol = useRef<RolagemRef>(null), off = useRef(0), ins = useSafeAreaInsets(), { width } = useWindowDimensions();
  useFocusEffect(useCallback(() => { travarAbas("quadro", true); return () => travarAbas("quadro", false); }, []));
  const cols = STATUS.filter((x) => x.id !== "aguardando" || l.some((i) => i.e.d.exigeAprov)), larg = width > 1100 ? 260 : Math.min(290, width * 0.74);
  const solta = (st: Status, alvo?: Item) => (d: Item) => { if (d.e.d.status !== st) void trocarStatus(d.s, d.e, st); if (alvo && alvo.s === d.s && alvo.e.id !== d.e.id) mudar(d.s, d.e.id, { ordem: alvo.e.d.ordem - 1 }); };
  return <AreaArrasto rolagem={rol} deslocado={off}><ScrollView ref={rol} horizontal scrollEventThrottle={16} onScroll={(x) => { off.current = x.nativeEvent.contentOffset.x; }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 96 + ins.bottom }}>
    {cols.map((c) => { const x = l.filter((i) => i.e.d.status === c.id).sort((a, b) => a.e.d.ordem - b.e.d.ordem); return <Soltavel key={c.id} id={"col:" + c.id} solta={solta(c.id)} style={(on) => ({ width: larg, borderRadius: 20, backgroundColor: on ? t.c.corFraca : t.c.sup2, borderWidth: 2, borderColor: on ? t.c.cor : "transparent", overflow: "hidden" })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12, paddingBottom: 8 }}><Icone n={c.icone} s={18} cor={t.c.suave} /><T v="h3" style={{ flex: 1 }}>{c.nome}</T><Conta n={x.length} fraco /></View>
      <ScrollView contentContainerStyle={{ padding: 8, paddingTop: 0, gap: 8, minHeight: 140 }}>{x.slice(0, 80).map((i) => <Soltavel key={i.e.id} id={"t:" + i.e.id} solta={solta(c.id, i)} aceita={(d) => d.e.id !== i.e.id} style={(on) => (on ? { borderTopWidth: 3, borderColor: t.c.cor, borderRadius: 18 } : undefined)}><Arrastavel dados={i} nome={i.e.d.titulo} fantasma={<T v="medio" numberOfLines={2} style={{ padding: 12 }}>{i.e.d.titulo}</T>} aoTocar={() => ir("Tarefa", { s: i.s, id: i.e.id })} aoMenu={() => menuTarefa(i.s, i.e)}><Cartao {...i} lugar={lugar} /></Arrastavel></Soltavel>)}</ScrollView>
    </Soltavel>; })}
  </ScrollView></AreaArrasto>;
}
export function Tarefas() {
  const l = useLoja((x) => x.tarefas());
  return <View style={{ flex: 1 }}><CabecalhoAba titulo="Tarefas" menu={[{ icone: "archive-outline", nome: "Arquivadas e lixeira", acao: () => ir("Lixeira") }]} /><Painel itens={l} /></View>;
}
export { Avatar, Bloco, loja };
