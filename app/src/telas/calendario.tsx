import React, { useMemo, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { avisar, Bloco, BotaoIcone, Pilula, T, Toque, Vazio } from "../ui/base";
import { useTema } from "../ui/tema";
import { AreaArrasto, Arrastavel, Soltavel } from "../ui/arrastar";
import { ConteudoLinha, menuTarefa, novaTarefa } from "../ui/tarefa";
import { useLoja } from "../nucleo/loja";
import { aberta, atrasada, minha, mudar, ordenar } from "../nucleo/tarefas";
import { dataLonga, DIAS3, hora, inicioDia, inicioSemana, maiuscula, MESES, mesmoDia, prazoTexto, somaDias } from "../nucleo/datas";
import { ir } from "../nav";
import { CabecalhoAba } from "./abas";
import type { Item } from "./tarefas";

type M = "mes" | "semana" | "dia";
export function Calendario() {
  const t = useTema(), ins = useSafeAreaInsets(), { width } = useWindowDimensions();
  const [modo, setModo] = useState<M>("mes"), [dia, setDia] = useState(inicioDia(Date.now())), [so, setSo] = useState(false);
  const tudo = useLoja((l) => l.tarefas().filter((x) => x.e.d.prazo && x.e.d.status !== "cancelada" && (!so || minha(x.e.d, x.s))).sort((a, b) => ordenar(a.e, b.e)), [so]);
  const por = useMemo(() => { const m = new Map<number, Item[]>(); for (const x of tudo) { const k = inicioDia(x.e.d.prazo!); m.set(k, [...(m.get(k) ?? []), x]); } return m; }, [tudo]);
  const d = new Date(dia), pula = (n: number) => setDia(modo === "mes" ? new Date(d.getFullYear(), d.getMonth() + n, 1).getTime() : somaDias(dia, modo === "semana" ? 7 * n : n));
  const reagendar = (para: number, min?: number) => (x: Item) => {
    const o = new Date(x.e.d.prazo!), n = new Date(para); if (min === undefined) n.setHours(o.getHours(), o.getMinutes(), 0, 0); else n.setHours(Math.floor(min / 60), min % 60, 0, 0);
    if (n.getTime() === x.e.d.prazo) return; mudar(x.s, x.e.id, { prazo: n.getTime(), ...(min === undefined ? {} : { diaTodo: false }) }); avisar(`Novo prazo: ${prazoTexto(n.getTime(), min === undefined && x.e.d.diaTodo).toLowerCase()}.`);
  };
  const cor = (x: Item) => (atrasada(x.e.d) ? t.c.perigo : x.e.d.cor ? t.de(x.e.d.cor) : t.de(x.e.d.prio === 3 ? "goiaba" : undefined));
  const linha = (x: Item, i: number, l: Item[]) => <Arrastavel key={x.e.id} dados={x} nome={x.e.d.titulo} fantasma={<T v="medio" numberOfLines={1} style={{ padding: 12 }}>{x.e.d.titulo}</T>} aoTocar={() => ir("Tarefa", { s: x.s, id: x.e.id })} aoMenu={() => menuTarefa(x.s, x.e)}><ConteudoLinha {...x} lugar ultimo={i === l.length - 1} /></Arrastavel>;
  const criar = (k: number) => { const n = new Date(k); n.setHours(23, 59, 0, 0); novaTarefa({ prazo: n.getTime(), diaTodo: true }); };
  const titulo = modo === "dia" ? maiuscula(dataLonga(dia)) : modo === "mes" ? `${maiuscula(MESES[d.getMonth()])} ${d.getFullYear()}` : (() => { const a = new Date(inicioSemana(dia)), b = new Date(somaDias(+a, 6)); return a.getMonth() === b.getMonth() ? `${a.getDate()} a ${b.getDate()} de ${MESES[a.getMonth()]}` : `${a.getDate()} ${MESES[a.getMonth()].slice(0, 3)} a ${b.getDate()} ${MESES[b.getMonth()].slice(0, 3)}`; })();
  const doDia = por.get(dia) ?? [], altC = width > 700 ? 84 : 62;
  const m1 = new Date(d.getFullYear(), d.getMonth(), 1), ini = inicioSemana(+m1), sem = Math.ceil((m1.getDay() + new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) / 7);
  return <View style={{ flex: 1 }}><CabecalhoAba titulo="Calendário" />
    <View style={{ flexDirection: "row", gap: 7, paddingHorizontal: 16, paddingBottom: 4 }}>{(["mes", "semana", "dia"] as M[]).map((x) => <Pilula key={x} texto={{ mes: "Mês", semana: "Semana", dia: "Dia" }[x]} ativo={modo === x} onPress={() => setModo(x)} />)}<View style={{ flex: 1 }} /><Pilula texto="Só as minhas" ativo={so} onPress={() => setSo(!so)} /></View>
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}><BotaoIcone n="chevron-left" nome="Anterior" onPress={() => pula(-1)} /><Toque style={{ paddingVertical: 8 }} onPress={() => setDia(inicioDia(Date.now()))} accessibilityLabel="Voltar para hoje"><T v="h3">{titulo}</T></Toque><BotaoIcone n="chevron-right" nome="Próximo" onPress={() => pula(1)} /><View style={{ flex: 1 }} />{!mesmoDia(dia, Date.now()) && <Pilula texto="Hoje" onPress={() => setDia(inicioDia(Date.now()))} />}</View>
    <AreaArrasto><ScrollView key={modo} contentOffset={modo === "dia" ? { x: 0, y: 7 * 58 } : undefined} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 110 + ins.bottom, gap: 14, width: "100%", maxWidth: 1000, alignSelf: "center" }}>
      {modo === "mes" && <><Bloco style={{ padding: 5 }}><View style={{ flexDirection: "row" }}>{DIAS3.map((x) => <T key={x} v="mini" centro cor={t.c.suave} style={{ flex: 1, paddingVertical: 6 }}>{x}</T>)}</View>
        {Array.from({ length: sem }, (_, s) => <View key={s} style={{ flexDirection: "row" }}>{DIAS3.map((_, i) => { const k = inicioDia(somaDias(ini, s * 7 + i)), l = por.get(k) ?? [], n = new Date(k), fora = n.getMonth() !== d.getMonth(), on = k === dia, hj = mesmoDia(k, Date.now());
          return <Soltavel key={i} id={"d" + k} solta={reagendar(k)} style={(q) => ({ flex: 1, margin: 1.5, borderRadius: 12, backgroundColor: q ? t.c.corFraca : on ? t.c.sup2 : "transparent", borderWidth: 1.5, borderColor: q ? t.c.cor : "transparent", minWidth: 0 })}><Toque escala={0.95} accessibilityLabel={`${n.getDate()} de ${MESES[n.getMonth()]}, ${l.length} tarefas`} onPress={() => setDia(k)} onLongPress={() => criar(k)} style={{ height: altC, padding: 3, gap: 2, overflow: "hidden" }}>
            <View style={{ alignSelf: "center", minWidth: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: hj ? t.c.cor : "transparent" }}><T v="menorM" cor={hj ? t.c.naCor : fora ? t.c.suave : undefined} style={fora && !hj ? { opacity: 0.55 } : undefined}>{n.getDate()}</T></View>
            {width > 700 ? l.slice(0, 2).map((x) => <View key={x.e.id} style={{ backgroundColor: cor(x), borderRadius: 5, paddingHorizontal: 5, opacity: aberta(x.e.d) ? 1 : 0.4 }}><T v="mini" cor={t.c.naCor} numberOfLines={1}>{x.e.d.titulo}</T></View>) : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, justifyContent: "center" }}>{l.slice(0, 6).map((x) => <View key={x.e.id} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: cor(x), opacity: aberta(x.e.d) ? 1 : 0.35 }} />)}</View>}
            {width > 700 && l.length > 2 && <T v="mini" cor={t.c.suave}>+{l.length - 2}</T>}</Toque></Soltavel>; })}</View>)}</Bloco>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 4 }}><T v="h2" style={{ flex: 1 }}>{maiuscula(dataLonga(dia))}</T><BotaoIcone n="plus" nome="Criar tarefa neste dia" onPress={() => criar(dia)} cor={t.c.cor} /></View>
        {doDia.length ? <><Bloco>{doDia.map(linha)}</Bloco><T v="menor" centro cor={t.c.suave}>Segure uma tarefa e arraste para outro dia para reagendar.</T></> : <Bloco><Vazio icone="calendar-blank-outline" titulo="Nada marcado neste dia" botao="Criar tarefa" onPress={() => criar(dia)} /></Bloco>}</>}
      {modo === "semana" && Array.from({ length: 7 }, (_, i) => { const k = inicioDia(somaDias(inicioSemana(dia), i)), l = por.get(k) ?? [], hj = mesmoDia(k, Date.now()); return <Soltavel key={k} id={"s" + k} solta={reagendar(k)} style={(q) => ({ borderRadius: 20, backgroundColor: q ? t.c.corFraca : t.c.sup, borderWidth: 1.5, borderColor: q ? t.c.cor : "transparent", flexDirection: "row", overflow: "hidden" })}>
        <Toque onPress={() => { setDia(k); setModo("dia"); }} accessibilityLabel={dataLonga(k)} style={{ width: 62, alignItems: "center", paddingVertical: 12 }}><T v="mini" cor={hj ? t.c.cor : t.c.suave}>{DIAS3[i]}</T><T v="h2" cor={hj ? t.c.cor : undefined}>{new Date(k).getDate()}</T></Toque>
        <View style={{ flex: 1, minWidth: 0, minHeight: 58, justifyContent: "center" }}>{l.length ? l.map(linha) : <Toque onPress={() => criar(k)} accessibilityLabel="Criar tarefa" style={{ padding: 14 }}><T v="menor" cor={t.c.suave}>Livre</T></Toque>}</View></Soltavel>; })}
      {modo === "dia" && <>{doDia.some((x) => x.e.d.diaTodo) && <Bloco>{doDia.filter((x) => x.e.d.diaTodo).map(linha)}</Bloco>}
        <Bloco>{Array.from({ length: 24 }, (_, h) => { const l = doDia.filter((x) => !x.e.d.diaTodo && new Date(x.e.d.prazo!).getHours() === h); return <Soltavel key={h} id={"h" + h} solta={reagendar(dia, h * 60)} style={(q) => ({ flexDirection: "row", minHeight: 58, borderTopWidth: h ? 1 : 0, borderColor: t.c.linha, backgroundColor: q ? t.c.corFraca : "transparent" })}><T v="mini" cor={t.c.suave} style={{ width: 52, paddingTop: 7, textAlign: "center" }}>{hora(new Date(2020, 0, 1, h).getTime())}</T><View style={{ flex: 1, minWidth: 0 }}>{l.length ? l.map(linha) : <Toque style={{ height: 56 }} accessibilityLabel={`Criar tarefa às ${h} horas`} onPress={() => { const n = new Date(dia); n.setHours(h); novaTarefa({ prazo: n.getTime(), diaTodo: false }); }} />}</View></Soltavel>; })}</Bloco></>}
    </ScrollView></AreaArrasto></View>;
}
