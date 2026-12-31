import { loja, novoId, type Op } from "./loja";
import { documento } from "./midia";
import { lerTexto, salvarTexto } from "./salvar";
const LEVA = ["espaco", "membro", "pasta", "etiqueta", "tarefa", "comentario", "canal", "mensagem", "arquivo", "atividade", "feito"] as const;
export async function exportar(ids: string[], tudo: boolean) {
  const espacos = ids.map((s) => ({ id: s, nome: loja.espaco(s)?.nome, itens: LEVA.flatMap((t) => loja.lista(s, t)).map(({ id, type, d }) => ({ id, type, d })) }));
  await salvarTexto(`combinado-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: "combinado", versao: 1, em: Date.now(), ...(tudo ? { perfil: loja.eu, preferencias: loja.prefs } : {}), espacos }, null, 1));
}
export async function lerBackup() {
  const f = await documento(); if (!f) return null;
  let d: any; try { d = JSON.parse(await lerTexto(f.uri)); } catch {}
  if (d?.app !== "combinado" || !Array.isArray(d.espacos)) throw new Error("Este arquivo não é um backup do Combinado.");
  return d;
}
/** Recria pastas, etiquetas e tarefas com identificadores novos, sem mexer no que já existe. */
export function restaurar(b: any, s: string, pasta: string | null) {
  let n = 0; const ops: Op[] = [], membros = new Set(loja.membros(s).map((m) => m.uid));
  for (const e of b.espacos) {
    const de = new Map<string, string>(), t = (x: string) => e.itens.filter((i: any) => i.type === x);
    for (const p of t("pasta")) de.set(p.id, novoId("g")); for (const q of t("etiqueta")) de.set(q.id, novoId("q"));
    let raiz = pasta;
    if (b.espacos.length > 1) { raiz = novoId("g"); ops.push({ k: "new", type: "pasta", id: raiz, d: { nome: String(e.nome || "Backup").slice(0, 60), pai: pasta, ordem: Date.now() } }); }
    const prof = (p: any): number => { let k = 0, x = p; while (x?.d.pai && k < 12) { x = t("pasta").find((y: any) => y.id === x.d.pai); k++; } return k; };
    for (const p of t("pasta").sort((a: any, c: any) => prof(a) - prof(c))) ops.push({ k: "new", type: "pasta", id: de.get(p.id)!, d: { nome: p.d.nome, icone: p.d.icone, cor: p.d.cor, ordem: p.d.ordem, pai: de.get(p.d.pai) ?? raiz } });
    for (const q of t("etiqueta")) ops.push({ k: "new", type: "etiqueta", id: de.get(q.id)!, d: { nome: q.d.nome, cor: q.d.cor } });
    for (const x of t("tarefa")) if (!x.d.lixo) {
      const { titulo, desc, status, prio, prazo, diaTodo, cor, check, prog, lembretes, recur, ordem, arquivada } = x.d;
      ops.push({ k: "new", type: "tarefa", id: novoId("t"), d: { titulo, desc, status, prio, prazo, diaTodo, cor, check, prog, lembretes, recur, ordem, arquivada, pasta: de.get(x.d.pasta) ?? raiz, etiquetas: x.d.etiquetas.map((y: string) => de.get(y)).filter(Boolean), resp: x.d.resp.filter((u: string) => membros.has(u)), roda: x.d.roda.filter((u: string) => membros.has(u)) } }); n++;
    }
  }
  loja.op(s, ...ops); return n;
}
