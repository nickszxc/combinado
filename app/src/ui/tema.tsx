import React, { createContext, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";
import { loja, useLoja } from "../nucleo/loja";

/** Nomes de cor em português de feira e quintal. [claro, escuro] */
export const CORES: Record<string, { nome: string; c: [string, string] }> = {
  mata: { nome: "Mata", c: ["#0C7550", "#62D2A2"] }, mar: { nome: "Mar", c: ["#0A6C80", "#6BD0E3"] }, anil: { nome: "Anil", c: ["#3450C8", "#A3B4FF"] },
  jabuticaba: { nome: "Jabuticaba", c: ["#77379F", "#D6A8F2"] }, goiaba: { nome: "Goiaba", c: ["#C5344F", "#FF9AAA"] }, caju: { nome: "Caju", c: ["#B9500F", "#FFAE75"] },
  manga: { nome: "Manga", c: ["#8D6200", "#FFCE57"] }, grafite: { nome: "Grafite", c: ["#49575F", "#B9C6CE"] },
};
const CLARO = { fundo: "#EFF4F1", sup: "#FFFFFF", sup2: "#E3EBE6", linha: "#D5E0DA", tinta: "#12241B", suave: "#55665D", perigo: "#B3261E", alerta: "#9A5B00", sombra: "rgba(10,40,26,.16)", veu: "rgba(9,28,19,.45)" };
const ESCURO: typeof CLARO = { fundo: "#12211A", sup: "#1B2E25", sup2: "#273D32", linha: "#2F473B", tinta: "#EAF3EE", suave: "#A3B8AD", perigo: "#FFB1A8", alerta: "#FFC46B", sombra: "rgba(0,0,0,.5)", veu: "rgba(0,0,0,.6)" };
export const alfa = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
/** Cor sólida resultante de `hex` com opacidade `a` sobre `fundo`. */
const mistura = (hex: string, fundo: string, a: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(hex), y = p(fundo); return "#" + x.map((v, i) => Math.round(v * a + y[i] * (1 - a)).toString(16).padStart(2, "0")).join(""); };

export const F = { tit: "Bricolage", titM: "BricolageM", n: "Figtree", m: "FigtreeM", b: "FigtreeB" };
export interface Tema { c: typeof CLARO & { cor: string; naCor: string; corFraca: string }; escuro: boolean; esc: number; anima: boolean; de: (nome?: string | null) => string; fraca: (nome?: string | null) => string }
const Ctx = createContext<Tema>(null as any);
export const useTema = () => useContext(Ctx);
export function ProvedorTema({ children }: { children: React.ReactNode }) {
  const sis = useColorScheme();
  const p = useLoja((l) => l.prefs);
  const escuro = p.tema === "sistema" ? sis === "dark" : p.tema === "escuro";
  const v = useMemo<Tema>(() => {
    const b = escuro ? ESCURO : CLARO, i = escuro ? 1 : 0;
    const de = (n?: string | null) => (CORES[n ?? ""] ?? CORES[p.cor] ?? CORES.mata).c[i];
    const fraca = (n?: string | null) => mistura(de(n), b.sup, escuro ? 0.2 : 0.12);
    return { c: { ...b, cor: de(p.cor), naCor: escuro ? "#10211A" : "#FFFFFF", corFraca: fraca(p.cor) }, escuro, esc: p.escala, anima: p.animacoes, de, fraca };
  }, [escuro, p.cor, p.escala, p.animacoes]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
/** Troca rápida entre claro e escuro. */
export const trocarTema = (escuro: boolean) => void loja.definirPrefs({ tema: escuro ? "claro" : "escuro" });
export const corPrio = (t: Tema, p: number) => [t.de("grafite"), t.de("anil"), t.de("caju"), t.c.perigo][p];
