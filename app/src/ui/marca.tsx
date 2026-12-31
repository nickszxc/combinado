import React from "react";
import Svg, { Circle, ClipPath, Defs, Path, Rect } from "react-native-svg";
/** Dois círculos (duas pessoas) que se encontram; onde se encontram, está combinado. */
export function Marca({ s = 64, a = "#0C7550", b = "#F2B53A", visto = "#FFFFFF" }: { s?: number; a?: string; b?: string; visto?: string }) {
  return <Svg width={s} height={s} viewBox="0 0 100 100" accessibilityLabel="Combinado">
    <Defs><ClipPath id="esq"><Circle cx="37" cy="50" r="31" /></ClipPath></Defs>
    <Circle cx="63" cy="50" r="31" fill={b} /><Circle cx="37" cy="50" r="31" fill={a} /><Rect x="0" y="0" width="100" height="100" fill="none" />
    <Path d="M23 51 L34 62 L55 38" stroke={visto} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" clipPath="url(#esq)" />
  </Svg>;
}
