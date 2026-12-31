import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Platform, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { tatil } from "./base";
import { useTema } from "./tema";

/**
 * Segurar e arrastar. Segurar e soltar no lugar abre o menu; segurar e mover arrasta.
 * No computador, o botão direito também abre o menu.
 */
export type VistaRef = React.ComponentRef<typeof View>;
export type RolagemRef = React.ComponentRef<typeof ScrollView>;
interface Zona { ref: React.RefObject<VistaRef | null>; solta: (d: any) => void; aceita?: (d: any) => boolean; q?: { x: number; y: number; w: number; h: number } }
interface C { ini: (d: any, el: React.ReactNode, x: number, y: number) => void; mover: (x: number, y: number) => void; fim: (ok: boolean) => void; zona: (id: string, z: Zona | null) => void; sobre: string | null; ativo: any }
const Ctx = createContext<C | null>(null);
let travaToque = 0;
/** Enquanto algo é arrastado (ou o quadro está aberto), deslizar para o lado não troca de aba. */
const travas = new Set<string>(), ouvem = new Set<() => void>();
export const travarAbas = (k: string, on: boolean) => { if (on === travas.has(k)) return; if (on) travas.add(k); else travas.delete(k); ouvem.forEach((f) => f()); };
export const useAbasLivres = () => useSyncExternalStore((f) => { ouvem.add(f); return () => { ouvem.delete(f); }; }, () => travas.size === 0, () => true);

export function AreaArrasto({ children, style, rolagem, deslocado }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; rolagem?: React.RefObject<RolagemRef | null>; deslocado?: React.RefObject<number> }) {
  const t = useTema(), raiz = useRef<VistaRef>(null), zonas = useRef(new Map<string, Zona>()), orig = useRef({ x: 0, y: 0, w: 0 });
  const pos = useRef(new Animated.ValueXY()).current, ult = useRef({ x: 0, y: 0 }), sobreR = useRef<string | null>(null), dados = useRef<any>(null), relogio = useRef<any>(null);
  const [fantasma, setF] = useState<React.ReactNode>(null), [sobre, setSobre] = useState<string | null>(null);
  const medir = () => zonas.current.forEach((z) => z.ref.current?.measureInWindow((x, y, w, h) => { z.q = { x, y, w, h }; }));
  const testar = useCallback(() => {
    const { x, y } = ult.current; let achou: string | null = null, area = Infinity;
    zonas.current.forEach((z, id) => { const q = z.q; if (q && x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h && q.w * q.h < area && (z.aceita?.(dados.current) ?? true)) { achou = id; area = q.w * q.h; } });
    if (achou !== sobreR.current) { sobreR.current = achou; setSobre(achou); if (achou) tatil(); }
  }, []);
  useEffect(() => {
    // No navegador do celular, impede que a página role enquanto se arrasta.
    if (Platform.OS !== "web") return;
    const f = (e: TouchEvent) => { if (dados.current) e.preventDefault(); };
    document.addEventListener("touchmove", f, { passive: false });
    return () => document.removeEventListener("touchmove", f);
  }, []);
  const c = useMemo<C>(() => ({
    ini(d, el, x, y) {
      dados.current = d; tatil(); travarAbas("arrasto", true);
      raiz.current?.measureInWindow((rx, ry, w) => { orig.current = { x: rx, y: ry, w }; pos.setValue({ x: x - rx - 40, y: y - ry - 26 }); });
      ult.current = { x, y }; setF(el); medir();
      relogio.current = setInterval(() => {
        const r = rolagem?.current; if (!r) return;
        const { x: rx, w } = orig.current, px = ult.current.x - rx, v = px < 46 ? -14 : px > w - 46 ? 14 : 0;
        if (v) { r.scrollTo({ x: Math.max(0, (deslocado?.current ?? 0) + v * 2), animated: false }); medir(); setTimeout(testar, 16); }
      }, 32);
    },
    mover(x, y) { ult.current = { x, y }; pos.setValue({ x: x - orig.current.x - 40, y: y - orig.current.y - 26 }); testar(); },
    fim(ok) {
      clearInterval(relogio.current); travarAbas("arrasto", false);
      const id = sobreR.current, z = id ? zonas.current.get(id) : null, d = dados.current;
      dados.current = null; sobreR.current = null; setSobre(null); setF(null);
      if (ok && z) { tatil("ok"); z.solta(d); }
    },
    zona(id, z) { if (z) zonas.current.set(id, z); else zonas.current.delete(id); },
    sobre, ativo: fantasma ? dados.current : null,
  }), [sobre, fantasma]);
  return (
    <Ctx.Provider value={c}>
      <View ref={raiz} style={[{ flex: 1 }, style]} collapsable={false}>{children}
        {!!fantasma && <Animated.View pointerEvents="none" style={{ position: "absolute", zIndex: 50, width: 240, transform: [...pos.getTranslateTransform(), { rotate: "-2deg" }], backgroundColor: t.c.sup, borderRadius: 14, borderWidth: 1.5, borderColor: t.c.cor, boxShadow: `0 10px 24px ${t.c.sombra}` }}>{fantasma}</Animated.View>}
      </View>
    </Ctx.Provider>
  );
}
export function Arrastavel({ dados, fantasma, aoTocar, aoMenu, children, style, nome }: { dados: any; fantasma: React.ReactNode; aoTocar?: () => void; aoMenu?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle>; nome?: string }) {
  const c = useContext(Ctx), v = useRef({ c, dados, fantasma, aoMenu, mexeu: false, ativo: false }); Object.assign(v.current, { c, dados, fantasma, aoMenu });
  const g = useMemo(() => Gesture.Pan().activateAfterLongPress(300).runOnJS(true)
    .onStart(() => { v.current.ativo = true; v.current.mexeu = false; tatil(); })
    .onUpdate((e) => {
      const s = v.current; travaToque = Date.now();
      if (!s.mexeu) { if (Math.hypot(e.translationX, e.translationY) < 9 || !s.c) return; s.mexeu = true; s.c.ini(s.dados, s.fantasma, e.absoluteX, e.absoluteY); }
      s.c?.mover(e.absoluteX, e.absoluteY);
    })
    .onFinalize((_e, ok) => { const s = v.current; if (!s.ativo) return; s.ativo = false; travaToque = Date.now(); if (s.mexeu) s.c?.fim(ok); else if (ok) s.aoMenu?.(); }), []);
  return (
    <GestureDetector gesture={g} {...({ touchAction: "pan-y", userSelect: "none" } as any)}>
      <View collapsable={false} style={style}>
        <Pressable accessibilityRole="button" accessibilityLabel={nome} onPress={() => { if (Date.now() - travaToque > 350) aoTocar?.(); }}
          accessibilityActions={aoMenu ? [{ name: "longpress", label: "Mais opções" }] : undefined} onAccessibilityAction={() => aoMenu?.()}
          {...(Platform.OS === "web" ? ({ onContextMenu: (e: any) => { e.preventDefault(); if (Date.now() - travaToque > 350) aoMenu?.(); } } as any) : {})}>{children}</Pressable>
      </View>
    </GestureDetector>
  );
}
export function Soltavel({ id, solta, aceita, children, style }: { id: string; solta: (d: any) => void; aceita?: (d: any) => boolean; children: React.ReactNode | ((sobre: boolean) => React.ReactNode); style?: StyleProp<ViewStyle> | ((sobre: boolean) => StyleProp<ViewStyle>) }) {
  const c = useContext(Ctx), ref = useRef<VistaRef>(null), f = useRef({ solta, aceita }); f.current = { solta, aceita };
  useEffect(() => { c?.zona(id, { ref, solta: (d) => f.current.solta(d), aceita: (d) => f.current.aceita?.(d) ?? true }); return () => c?.zona(id, null); }, [id]);
  const s = c?.sobre === id;
  return <View ref={ref} collapsable={false} style={typeof style === "function" ? style(s) : style}>{typeof children === "function" ? children(s) : children}</View>;
}
