// Este arquivo é idêntico em servidor/src e app/src/nucleo. Mudou um, mude o outro (há teste conferindo).
export interface Recorrencia {
  u: "dia" | "semana" | "mes";
  n: number;          // a cada n unidades
  wd?: number[];      // dias da semana (0 = domingo) quando u = semana
  dia?: number;       // dia do mês original, para não "escorregar" de 31 para 28
  ate?: number | null;
  tzo: number;        // Date.getTimezoneOffset() de quem criou
}

/** Próximo vencimento depois de `due`. Pula ocorrências que já passaram de `agora`. */
export function proximoPrazo(due: number, r: Recorrencia, agora = 0): number | null {
  let t = due;
  for (let i = 0; i < 1500; i++) {
    t = passo(t, r);
    if (r.ate && t > r.ate) return null;
    if (t > agora) return t;
  }
  return null;
}

function passo(due: number, r: Recorrencia): number {
  const l = new Date(due - r.tzo * 60000); // "hora local" lida com métodos UTC
  const n = Math.max(1, r.n | 0);
  if (r.u === "dia") l.setUTCDate(l.getUTCDate() + n);
  else if (r.u === "semana") {
    const wd = [...new Set(r.wd?.length ? r.wd : [l.getUTCDay()])].sort((a, b) => a - b);
    const hoje = l.getUTCDay();
    const prox = wd.find((d) => d > hoje);
    l.setUTCDate(l.getUTCDate() + (prox !== undefined ? prox - hoje : 7 * n - hoje + wd[0]));
  } else {
    const alvo = r.dia ?? l.getUTCDate();
    l.setUTCDate(1);
    l.setUTCMonth(l.getUTCMonth() + n);
    const ultimo = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + 1, 0)).getUTCDate();
    l.setUTCDate(Math.min(alvo, ultimo));
  }
  return l.getTime() + r.tzo * 60000;
}

/** Quem é o próximo do rodízio, pulando quem já saiu do grupo. */
export function proximoDaVez(roda: string[], atual: string | undefined, ativos: Set<string>): string | null {
  const vivos = roda.filter((u) => ativos.has(u));
  if (!vivos.length) return null;
  const i = roda.indexOf(atual ?? "");
  for (let k = 1; k <= roda.length; k++) {
    const u = roda[(i + k + roda.length) % roda.length];
    if (ativos.has(u)) return u;
  }
  return vivos[0];
}
