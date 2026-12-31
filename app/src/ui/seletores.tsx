import React, { useEffect, useState } from "react";
import { TextInput, View, Platform } from "react-native";
import { Avatar, Bloco, Botao, BotaoIcone, Campo, Folha, Icone, Linha, Pilula, T, Toque, avisar } from "./base";
import { CORES, F, useTema } from "./tema";
import { DIAS3, inicioDia, maiuscula, MESES, mesmoDia, somaDias } from "../nucleo/datas";
import { loja, useLoja } from "../nucleo/loja";
import type { Pasta } from "../nucleo/tipos";
import type { Recorrencia } from "../nucleo/recorrencia";

export const ICONES = ["folder-outline", "home-outline", "silverware-fork-knife", "fridge-outline", "washing-machine", "shower", "toilet", "broom", "bed-outline", "sofa-outline", "tree-outline", "flower-outline", "cart-outline", "basket-outline", "pill", "medical-bag", "stethoscope", "tooth-outline", "school-outline", "book-open-page-variant-outline", "pencil-outline", "briefcase-outline", "laptop", "video-outline", "palette-outline", "music", "gamepad-variant-outline", "soccer", "dumbbell", "bike", "car-outline", "bus", "airplane", "beach", "cake-variant-outline", "gift-outline", "party-popper", "calendar-outline", "cash", "credit-card-outline", "file-document-outline", "dog", "cat", "baby-face-outline", "account-group-outline", "heart-outline", "star-outline", "lightbulb-outline", "wrench-outline", "hammer-screwdriver", "trash-can-outline", "recycle"];

export function EscolheCor({ v, muda, nenhuma }: { v: string | null; muda: (c: string | null) => void; nenhuma?: boolean }) {
  const t = useTema();
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
    {nenhuma && <Toque accessibilityLabel="Sem cor" onPress={() => muda(null)} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: v === null ? t.c.tinta : t.c.linha, alignItems: "center", justifyContent: "center" }}><Icone n="cancel" s={18} cor={t.c.suave} /></Toque>}
    {Object.entries(CORES).map(([k, x]) => <Toque key={k} accessibilityLabel={x.nome} accessibilityState={{ selected: v === k }} onPress={() => muda(k)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.de(k), alignItems: "center", justifyContent: "center" }}>{v === k && <Icone n="check-bold" s={20} cor={t.c.naCor} />}</Toque>)}
  </View>;
}
export function EscolheIcone({ v, muda, cor }: { v: string; muda: (n: string) => void; cor: string }) {
  const t = useTema();
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{ICONES.map((n) => <Toque key={n} accessibilityLabel={`Ícone ${n}`} accessibilityState={{ selected: v === n }} onPress={() => muda(n)} style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: v === n ? t.de(cor) : t.c.sup, alignItems: "center", justifyContent: "center" }}><Icone n={n} s={22} cor={v === n ? t.c.naCor : t.c.suave} /></Toque>)}</View>;
}

export function MesGrade({ mes, sel, aoDia, marca }: { mes: number; sel?: number | null; aoDia: (d: number) => void; marca?: (d: number) => React.ReactNode }) {
  const t = useTema(), m = new Date(mes), ini = somaDias(new Date(m.getFullYear(), m.getMonth(), 1).getTime(), -new Date(m.getFullYear(), m.getMonth(), 1).getDay());
  const sem = Math.ceil((new Date(m.getFullYear(), m.getMonth(), 1).getDay() + new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()) / 7);
  return <View><View style={{ flexDirection: "row" }}>{DIAS3.map((d) => <T key={d} v="mini" centro cor={t.c.suave} style={{ flex: 1, paddingVertical: 6 }}>{d}</T>)}</View>
    {Array.from({ length: sem }, (_, s) => <View key={s} style={{ flexDirection: "row" }}>{DIAS3.map((_, i) => {
      const d = somaDias(ini, s * 7 + i), fora = new Date(d).getMonth() !== m.getMonth(), on = !!sel && mesmoDia(d, sel), hoje = mesmoDia(d, Date.now());
      return <Toque key={i} accessibilityLabel={`${new Date(d).getDate()} de ${MESES[new Date(d).getMonth()]}`} onPress={() => aoDia(d)} style={{ flex: 1, alignItems: "center", paddingVertical: 2 }}><View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: on ? t.c.cor : "transparent" }}><T v="medio" cor={on ? t.c.naCor : hoje ? t.c.cor : fora ? t.c.linha : undefined} style={hoje ? { fontFamily: F.b } : undefined}>{new Date(d).getDate()}</T></View>{marca?.(d)}</Toque>;
    })}</View>)}</View>;
}
function Num({ v, muda, max, nome }: { v: number; muda: (n: number) => void; max: number; nome: string }) {
  const t = useTema(), [x, setX] = useState(String(v).padStart(2, "0"));
  useEffect(() => { if (Number(x) !== v) setX(String(v).padStart(2, "0")); }, [v]);
  return <TextInput accessibilityLabel={nome} keyboardType="number-pad" value={x} maxLength={2} selectTextOnFocus onChangeText={(s) => { const n = s.replace(/\D/g, ""); setX(n); if (n) muda(Math.min(max, Number(n))); }} onBlur={() => setX(String(v).padStart(2, "0"))}
    style={[{ width: 62, height: 52, borderRadius: 14, backgroundColor: t.c.sup, textAlign: "center", fontFamily: F.tit, fontSize: 24, color: t.c.tinta }, Platform.OS === "web" && ({ outlineStyle: "none" } as any)]} />;
}
export function Hora({ v, muda }: { v: number; muda: (min: number) => void }) { return <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Num nome="Hora" v={Math.floor(v / 60)} max={23} muda={(h) => muda(h * 60 + (v % 60))} /><T v="titulo">:</T><Num nome="Minutos" v={v % 60} max={59} muda={(m) => muda(Math.floor(v / 60) * 60 + m)} /></View>; }

export function EscolheData({ aberta, fechar, valor, diaTodo, aplicar }: { aberta: boolean; fechar: () => void; valor: number | null; diaTodo: boolean; aplicar: (v: number | null, diaTodo: boolean) => void }) {
  const t = useTema(), pad = () => inicioDia(Date.now());
  const [dia, setDia] = useState(pad()), [min, setMin] = useState(18 * 60), [todo, setTodo] = useState(true), [mes, setMes] = useState(pad());
  useEffect(() => { if (!aberta) return; const b = valor ?? pad(), d = new Date(b); setDia(inicioDia(b)); setMes(inicioDia(b)); setTodo(valor ? diaTodo : true); setMin(valor && !diaTodo ? d.getHours() * 60 + d.getMinutes() : 18 * 60); }, [aberta]);
  const hoje = pad(), sab = somaDias(hoje, (6 - new Date(hoje).getDay() + 7) % 7 || 7);
  const m = new Date(mes), vai = (n: number) => setMes(new Date(m.getFullYear(), m.getMonth() + n, 1).getTime());
  const fim = () => { const d = new Date(dia); if (todo) d.setHours(23, 59, 0, 0); else d.setHours(Math.floor(min / 60), min % 60, 0, 0); aplicar(d.getTime(), todo); fechar(); };
  return <Folha aberta={aberta} fechar={fechar} titulo="Prazo" rodape={<View style={{ flexDirection: "row", gap: 10 }}>{!!valor && <Botao texto="Tirar prazo" tipo="fraco" cor={t.c.perigo} onPress={() => { aplicar(null, false); fechar(); }} />}<Botao texto="Definir prazo" onPress={fim} style={{ flex: 1 }} /></View>}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{([["Hoje", hoje], ["Amanhã", somaDias(hoje, 1)], ["Sábado", sab], ["Daqui a 7 dias", somaDias(hoje, 7)]] as const).map(([n, d]) => <Pilula key={n} texto={n} ativo={mesmoDia(d, dia)} onPress={() => { setDia(d); setMes(d); }} />)}</View>
    <Bloco style={{ padding: 8 }}><View style={{ flexDirection: "row", alignItems: "center" }}><BotaoIcone n="chevron-left" nome="Mês anterior" onPress={() => vai(-1)} /><T v="h3" centro style={{ flex: 1 }}>{maiuscula(MESES[m.getMonth()])} {m.getFullYear()}</T><BotaoIcone n="chevron-right" nome="Próximo mês" onPress={() => vai(1)} /></View><MesGrade mes={mes} sel={dia} aoDia={setDia} /></Bloco>
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}><Pilula texto="Dia todo" icone="weather-sunny" ativo={todo} onPress={() => setTodo(true)} /><Pilula texto="Com horário" icone="clock-outline" ativo={!todo} onPress={() => setTodo(false)} />{!todo && <Hora v={min} muda={setMin} />}</View>
  </Folha>;
}

export function EscolhePessoas({ aberta, fechar, s, v, aplicar, titulo = "Quem faz?", ordem }: { aberta: boolean; fechar: () => void; s: string; v: string[]; aplicar: (u: string[]) => void; titulo?: string; ordem?: boolean }) {
  const t = useTema(), ms = useLoja((l) => l.membros(s), [s]), [sel, setSel] = useState(v);
  useEffect(() => { if (aberta) setSel(v); }, [aberta]);
  return <Folha aberta={aberta} fechar={fechar} titulo={titulo} rodape={<Botao texto="Pronto" onPress={() => { aplicar(sel); fechar(); }} />}>
    {ordem && <T v="menor" cor={t.c.suave}>Toque nas pessoas na ordem em que vão se revezar.</T>}
    <Bloco>{ms.map((m, i) => { const n = sel.indexOf(m.uid); return <Linha key={m.uid} ultimo={i === ms.length - 1} esquerda={<Avatar p={m} s={38} />} titulo={m.uid === loja.eu?.id ? `${m.nome} (você)` : m.nome} sub={"@" + m.usuario} onPress={() => setSel(n >= 0 ? sel.filter((u) => u !== m.uid) : [...sel, m.uid])}
      direita={<View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: n >= 0 ? t.c.cor : t.c.linha, backgroundColor: n >= 0 ? t.c.cor : "transparent", alignItems: "center", justifyContent: "center" }}>{n >= 0 && (ordem ? <T v="mini" cor={t.c.naCor}>{n + 1}</T> : <Icone n="check-bold" s={15} cor={t.c.naCor} />)}</View>} />; })}</Bloco>
  </Folha>;
}

/** Escolhe um lugar: espaço e pasta. `fixo` limita a um espaço só. */
export function EscolheLugar({ aberta, fechar, aplicar, fixo, titulo = "Onde fica?", fora }: { aberta: boolean; fechar: () => void; aplicar: (s: string, pasta: string | null) => void; fixo?: string; titulo?: string; fora?: Set<string> }) {
  const t = useTema(), es = useLoja((l) => l.espacos().filter((e) => e.meta.tipo !== "privada" && (!fixo || e.id === fixo)), [fixo]);
  return <Folha aberta={aberta} fechar={fechar} titulo={titulo}>{es.map((e) => <Bloco key={e.id}><Linha icone={e.meta.icone} iconeCor={t.de(e.meta.cor)} titulo={e.nome} sub="Sem pasta" direita={<View />} onPress={() => { aplicar(e.id, null); fechar(); }} />
    {arvore(e.id).filter((x) => !fora?.has(x.id)).map((x) => <Linha key={x.id} esquerda={<View style={{ marginLeft: 14 + x.nivel * 18 }}><Icone n={x.p.icone} s={21} cor={t.de(x.p.cor)} /></View>} titulo={x.p.nome} direita={<View />} onPress={() => { aplicar(e.id, x.id); fechar(); }} />)}</Bloco>)}</Folha>;
}
export function arvore(s: string): { id: string; p: Pasta; nivel: number }[] {
  const ps = loja.lista<Pasta>(s, "pasta"), out: { id: string; p: Pasta; nivel: number }[] = [], ids = new Set(ps.map((p) => p.id));
  const desce = (pai: string | null, n: number) => ps.filter((p) => (p.d.pai && ids.has(p.d.pai) ? p.d.pai : null) === pai).sort((a, b) => a.d.ordem - b.d.ordem || a.d.nome.localeCompare(b.d.nome)).forEach((p) => { out.push({ id: p.id, p: p.d, nivel: n }); if (n < 10) desce(p.id, n + 1); });
  desce(null, 0); return out;
}

export function EscolheRepeticao({ aberta, fechar, v, prazo, aplicar }: { aberta: boolean; fechar: () => void; v: Recorrencia | null; prazo: number | null; aplicar: (r: Recorrencia | null) => void }) {
  const t = useTema(), base = new Date(prazo ?? Date.now()), tzo = base.getTimezoneOffset();
  const [r, setR] = useState<Recorrencia>({ u: "semana", n: 1, wd: [base.getDay()], tzo });
  const [ate, setAte] = useState(false);
  useEffect(() => { if (aberta) setR(v ?? { u: "semana", n: 1, wd: [base.getDay()], tzo }); }, [aberta]);
  const un = { dia: ["dia", "dias"], semana: ["semana", "semanas"], mes: ["mês", "meses"] }[r.u];
  return <Folha aberta={aberta} fechar={fechar} titulo="Repetir" rodape={<View style={{ flexDirection: "row", gap: 10 }}>{!!v && <Botao texto="Não repetir" tipo="fraco" cor={t.c.perigo} onPress={() => { aplicar(null); fechar(); }} />}<Botao style={{ flex: 1 }} texto="Repetir assim" onPress={() => { if (r.u === "semana" && !r.wd?.length) return avisar("Escolha pelo menos um dia da semana.", "erro"); aplicar({ ...r, dia: r.u === "mes" ? base.getDate() : undefined, wd: r.u === "semana" ? r.wd : undefined, tzo }); fechar(); }} /></View>}>
    <View style={{ flexDirection: "row", gap: 8 }}>{(["dia", "semana", "mes"] as const).map((u) => <Pilula key={u} texto={{ dia: "Por dia", semana: "Por semana", mes: "Por mês" }[u]} ativo={r.u === u} onPress={() => setR({ ...r, u, wd: r.wd ?? [base.getDay()] })} />)}</View>
    <Bloco style={{ flexDirection: "row", alignItems: "center", padding: 12, gap: 8 }}><T style={{ flex: 1 }}>A cada <T v="h3">{r.n}</T> {un[r.n === 1 ? 0 : 1]}</T><BotaoIcone n="minus" nome="Menos" fundo={t.c.sup2} onPress={() => setR({ ...r, n: Math.max(1, r.n - 1) })} /><BotaoIcone n="plus" nome="Mais" fundo={t.c.sup2} onPress={() => setR({ ...r, n: Math.min(365, r.n + 1) })} /></Bloco>
    {r.u === "semana" && <View style={{ flexDirection: "row", justifyContent: "space-between" }}>{DIAS3.map((d, i) => { const on = r.wd?.includes(i); return <Toque key={d} accessibilityLabel={d} accessibilityState={{ selected: !!on }} onPress={() => setR({ ...r, wd: on ? r.wd!.filter((x) => x !== i) : [...(r.wd ?? []), i] })} style={{ width: 43, height: 43, borderRadius: 22, backgroundColor: on ? t.c.cor : t.c.sup, alignItems: "center", justifyContent: "center" }}><T v="menorM" cor={on ? t.c.naCor : undefined}>{d}</T></Toque>; })}</View>}
    <Bloco><Linha ultimo icone="calendar-end" titulo={r.ate ? `Até ${new Date(r.ate).toLocaleDateString("pt-BR")}` : "Sem data para acabar"} onPress={() => setAte(true)} /></Bloco>
    <EscolheData aberta={ate} fechar={() => setAte(false)} valor={r.ate ?? null} diaTodo aplicar={(x) => setR({ ...r, ate: x })} />
  </Folha>;
}
export { Campo };
