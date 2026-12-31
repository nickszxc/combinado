import { DurableObject } from "cloudflare:workers";
import type { Env } from "./tipos";
import { b64u, codigo, deB64u, igual, sha256 } from "./util";

/**
 * Um cofre por usuário (senha, código de recuperação) e um por IP (limite de tentativas).
 * O hash roda aqui porque Durable Objects têm limite de CPU maior que o Worker no plano gratuito.
 */
export class Cofre extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); }

  private async derivar(senha: string, sal: Uint8Array) {
    let chave: Uint8Array = new TextEncoder().encode(senha.normalize("NFKC"));
    // 6 x 100 mil: o runtime limita cada chamada a 100 mil iterações, então encadeamos.
    for (let i = 0; i < 6; i++) {
      const k = await crypto.subtle.importKey("raw", chave, "PBKDF2", false, ["deriveBits"]);
      const s = new Uint8Array([...sal, i]);
      chave = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: s, iterations: 100000 }, k, 256));
    }
    return b64u(chave);
  }

  async definir(senha: string) {
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const h = await this.derivar(senha, sal);
    await this.ctx.storage.put("senha", { sal: b64u(sal), h });
    await this.ctx.storage.delete("falhas");
  }

  /** 'ok' | 'errada' | 'bloqueado' */
  async conferir(senha: string): Promise<"ok" | "errada" | "bloqueado"> {
    if (!(await this.tentar("falhas", 8, 15 * 60e3))) return "bloqueado";
    const g = await this.ctx.storage.get<{ sal: string; h: string }>("senha");
    const h = await this.derivar(senha, g ? deB64u(g.sal) : new Uint8Array(16));
    if (!g || !igual(h, g.h)) return "errada";
    await this.ctx.storage.delete("falhas");
    return "ok";
  }

  async novoCodigo() {
    const c = codigo(16).replace(/(.{4})(?=.)/g, "$1-");
    await this.ctx.storage.put("recuperacao", await sha256(c.replace(/-/g, "")));
    return c;
  }

  async conferirCodigo(c: string) {
    if (!(await this.tentar("falhasCodigo", 6, 60 * 60e3))) return "bloqueado" as const;
    const g = await this.ctx.storage.get<string>("recuperacao");
    const ok = !!g && igual(g, await sha256(c.toUpperCase().replace(/[^A-Z0-9]/g, "")));
    if (ok) await this.ctx.storage.delete(["falhasCodigo", "recuperacao"]);
    return ok ? ("ok" as const) : ("errada" as const);
  }

  /** Conta uma tentativa na janela. Devolve false quando passou do limite. */
  async tentar(chave: string, max: number, janela: number) {
    const agora = Date.now();
    let f = await this.ctx.storage.get<{ n: number; ate: number }>(chave);
    if (!f || f.ate < agora) f = { n: 0, ate: agora + janela };
    f.n++;
    await this.ctx.storage.put(chave, f);
    return f.n <= max;
  }

  async apagar() { await this.ctx.storage.deleteAll(); }
}
