import React from "react";
import { View } from "react-native";
import { T } from "./base";
import { useTema } from "./tema";
/** Barras de uma série só: valor em cima de cada barra que não é zero, dia de hoje em destaque. */
export function Barras({ v, r, hoje, alt = 74 }: { v: number[]; r: string[]; hoje?: number; alt?: number }) {
  const t = useTema(), m = Math.max(1, ...v);
  return <View accessibilityRole="image" accessibilityLabel={`Gráfico: ${v.map((x, i) => `${r[i]} ${x}`).join(", ")}`} style={{ flexDirection: "row", gap: v.length > 10 ? 2 : 8, alignItems: "flex-end" }}>{v.map((x, i) => <View key={i} style={{ flex: 1, alignItems: "center", gap: 4, minWidth: 0 }}><View style={{ height: alt + 17, justifyContent: "flex-end", alignSelf: "stretch", alignItems: "center" }}>{x > 0 && v.length <= 14 && <T v="mini" cor={t.c.suave}>{x}</T>}<View style={{ width: "100%", maxWidth: 34, height: x ? Math.max(6, (x / m) * alt) : 3, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: x ? t.c.cor : t.c.sup2, opacity: hoje === undefined || hoje === i || !x ? 1 : 0.55 }} /></View><T v="mini" cor={hoje === i ? t.c.cor : t.c.suave} numberOfLines={1}>{r[i]}</T></View>)}</View>;
}
