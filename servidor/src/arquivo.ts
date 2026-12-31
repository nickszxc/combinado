import { DurableObject } from "cloudflare:workers";
import type { Env } from "./tipos";

const PEDACO = 1_500_000;

/** Guarda os bytes de um arquivo em pedaços. Um objeto por arquivo, sem precisar de R2 (que exige cartão). */
export class Arquivo extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS p (i INTEGER PRIMARY KEY, b BLOB NOT NULL)");
  }
  async gravar(bytes: ArrayBuffer, mime: string, nome: string) {
    this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec("DELETE FROM p");
      for (let i = 0; i * PEDACO < bytes.byteLength; i++)
        this.ctx.storage.sql.exec("INSERT INTO p VALUES (?,?)", i, bytes.slice(i * PEDACO, (i + 1) * PEDACO));
    });
    await this.ctx.storage.put("meta", { mime, nome, tam: bytes.byteLength });
  }
  async ler() {
    const meta = await this.ctx.storage.get<{ mime: string; nome: string; tam: number }>("meta");
    if (!meta) return null;
    const out = new Uint8Array(meta.tam);
    let o = 0;
    for (const r of this.ctx.storage.sql.exec<{ b: ArrayBuffer }>("SELECT b FROM p ORDER BY i")) {
      out.set(new Uint8Array(r.b), o);
      o += r.b.byteLength;
    }
    return { ...meta, bytes: out.buffer as ArrayBuffer };
  }
  async apagar() { await this.ctx.storage.deleteAll(); }
}
