export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export const DIAS3 = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const DIA = 86400e3;
const p2 = (n: number) => String(n).padStart(2, "0");
export const inicioDia = (t: number | Date) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const somaDias = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
export const inicioSemana = (t: number) => somaDias(inicioDia(t), -new Date(t).getDay());
export const mesmoDia = (a: number, b: number) => inicioDia(a) === inicioDia(b);
export const difDias = (a: number, b = Date.now()) => Math.round((inicioDia(a) - inicioDia(b)) / DIA);
export const hora = (t: number) => { const d = new Date(t); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function dataLonga(t: number) { const d = new Date(t); return `${DIAS[d.getDay()]}${[0, 6].includes(d.getDay()) ? "" : "-feira"}, ${d.getDate()} de ${MESES[d.getMonth()]}`; }
export function dataCurta(t: number) { const d = new Date(t); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ""}`; }
export function diaRelativo(t: number) {
  const n = difDias(t);
  if (n === 0) return "Hoje"; if (n === 1) return "Amanhã"; if (n === -1) return "Ontem";
  if (n > 1 && n < 7) return maiuscula(DIAS[new Date(t).getDay()]);
  return dataCurta(t);
}
export function prazoTexto(t: number, diaTodo?: boolean) { return diaRelativo(t) + (diaTodo ? "" : `, ${hora(t)}`); }
export function haQuanto(t: number) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "agora"; if (s < 3600) return `há ${Math.floor(s / 60)} min`; if (s < 86400 && mesmoDia(t, Date.now())) return `há ${Math.floor(s / 3600)} h`;
  return difDias(t) === -1 ? `ontem, ${hora(t)}` : dataCurta(t);
}
export const minutos = (m: number) => `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
export function lembreteTexto(m: number) {
  if (!m) return "Na hora"; if (m % 1440 === 0) return m === 1440 ? "1 dia antes" : `${m / 1440} dias antes`;
  if (m % 60 === 0) return m === 60 ? "1 hora antes" : `${m / 60} horas antes`; return `${m} min antes`;
}
export function tamanho(b: number) { return b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1).replace(".", ",")} MB`; }
