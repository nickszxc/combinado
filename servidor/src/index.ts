import { Erro, type Env, type Op } from "./tipos";
import type { Pessoa } from "./espaco";
import { aleatorio, b64u, codigo, lerPasse, novoId, passeMidia, sha256 } from "./util";
import { vapid } from "./push";
import { limpar } from "./regras";
import esquema from "./esquema.sql";
export { Espaco } from "./espaco";
export { Usuario } from "./usuario";
export { Cofre } from "./cofre";
export { Arquivo } from "./arquivo";

const MAX_ARQUIVO = 15 * 1024 * 1024;
const DIA = 86400e3;
interface U { id: string; email: string; nome: string; usuario: string; foto: string | null; bio: string; google_sub: string | null; tem_senha: number }
interface Sessao { u: U; sid: string }

const j = (d: unknown, status = 200) => Response.json(d, { status, headers: { "Cache-Control": "no-store" } });
const pessoa = (u: U): Pessoa => ({ uid: u.id, nome: u.nome, usuario: u.usuario, foto: u.foto });
const eu = (u: U) => ({ id: u.id, email: u.email, nome: u.nome, usuario: u.usuario, foto: u.foto, bio: u.bio, senha: !!u.tem_senha, google: !!u.google_sub });
const ID = /^[\w-]{1,64}$/;

async function corpo(req: Request, max = 400_000): Promise<any> {
  if (Number(req.headers.get("content-length") ?? 0) > max) throw new Erro(413, "Dados demais de uma vez.");
  const t = await req.text();
  if (t.length > max) throw new Erro(413, "Dados demais de uma vez.");
  try { const d = JSON.parse(t || "{}"); if (d && typeof d === "object") return d; } catch {}
  throw new Erro(400, "Dados inválidos.");
}

/** Cria as tabelas na primeira vez que o servidor roda. Depois disso, custa uma leitura por instância. */
let bancoPronto: Promise<unknown> | null = null;
const prepararBanco = (env: Env) => (bancoPronto ??= env.DB.prepare("SELECT 1 FROM temporarios LIMIT 1").first().catch(() =>
  env.DB.batch(esquema.replace(/--.*$/gm, "").split(";").map((x) => x.trim()).filter(Boolean).map((x) => env.DB.prepare(x))))
  .catch((e) => { bancoPronto = null; throw e; }));

/* ---------- limites ---------- */
async function limite(env: Env, req: Request, oque: string, max: number, janela: number) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  if (!(await env.COFRE.getByName("ip:" + ip).tentar(oque, max, janela))) throw new Erro(429, "Muitas tentativas. Espere um pouco e tente de novo.");
}
const baldes = new Map<string, { n: number; t: number }>();
function ritmo(uid: string) {
  const agora = Date.now(), b = baldes.get(uid) ?? { n: 60, t: agora };
  b.n = Math.min(60, b.n + ((agora - b.t) / 1000) * 5); b.t = agora;
  if (b.n < 1) throw new Erro(429, "Calma aí, são muitas ações em sequência. Espere alguns segundos.");
  b.n--; baldes.set(uid, b);
  if (baldes.size > 5000) baldes.clear();
}

/* ---------- sessão ---------- */
async function sessao(env: Env, token: string | null): Promise<Sessao> {
  if (!token || token.length > 100) throw new Erro(401, "Entre na sua conta de novo.");
  const sid = await sha256(token);
  const r = await env.DB.prepare("SELECT u.*, s.visto AS s_visto FROM sessoes s JOIN users u ON u.id=s.user_id WHERE s.hash=?").bind(sid).first<U & { s_visto: number }>();
  if (!r) throw new Erro(401, "Entre na sua conta de novo.");
  if (r.s_visto < Date.now() - 180 * DIA) { await env.DB.prepare("DELETE FROM sessoes WHERE hash=?").bind(sid).run(); throw new Erro(401, "Sua sessão expirou. Entre de novo."); }
  if (r.s_visto < Date.now() - DIA) await env.DB.prepare("UPDATE sessoes SET visto=? WHERE hash=?").bind(Date.now(), sid).run();
  return { u: r, sid };
}
async function abrir(env: Env, u: U, req: Request) {
  const token = aleatorio(32), agora = Date.now();
  await env.DB.prepare("INSERT INTO sessoes VALUES (?,?,?,?,?)").bind(await sha256(token), u.id, aparelho(req), agora, agora).run();
  return { token, eu: eu(u) };
}
function aparelho(req: Request) {
  const a = req.headers.get("x-aparelho");
  if (a) return a.slice(0, 60);
  const ua = req.headers.get("user-agent") ?? "";
  const n = /Edg/.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Navegador";
  const s = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : "Linux";
  return `${n} no ${s}`;
}

/* ---------- validação de conta ---------- */
const vEmail = (x: any) => { const e = String(x ?? "").trim().toLowerCase(); if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 200) throw new Erro(400, "Confira o e-mail: ele parece incompleto."); return e; };
const vSenha = (x: any) => { if (typeof x !== "string" || x.length < 8) throw new Erro(400, "A senha precisa de pelo menos 8 caracteres."); if (x.length > 200) throw new Erro(400, "A senha é longa demais."); return x; };
const vNome = (x: any) => { const n = String(x ?? "").replace(/\s+/g, " ").trim(); if (n.length < 2 || n.length > 50) throw new Erro(400, "O nome precisa ter entre 2 e 50 letras."); return n; };
const vUsuario = (x: any) => { const n = String(x ?? "").trim().replace(/^@/, "").toLowerCase(); if (!/^[a-z0-9_.]{3,20}$/.test(n)) throw new Erro(400, "O identificador usa de 3 a 20 letras, números, ponto ou _."); return n; };

async function novaConta(env: Env, d: { email: string; nome: string; usuario: string; google?: string }) {
  const u: U = { id: novoId("u_"), email: d.email, nome: d.nome, usuario: d.usuario, foto: null, bio: "", google_sub: d.google ?? null, tem_senha: d.google ? 0 : 1 };
  try {
    await env.DB.prepare("INSERT INTO users (id,email,nome,usuario,google_sub,tem_senha,criado) VALUES (?,?,?,?,?,?,?)")
      .bind(u.id, u.email, u.nome, u.usuario, u.google_sub, u.tem_senha, Date.now()).run();
  } catch (e: any) {
    if (/users\.usuario/.test(e.message)) throw new Erro(409, "Esse identificador já está em uso. Tente outro.");
    if (/users\.email/.test(e.message)) throw new Erro(409, "Já existe uma conta com esse e-mail. Tente entrar.");
    throw e;
  }
  const sid = "e_" + aleatorio(12);
  await env.ESPACO.getByName(sid).criar(sid, "pessoal", { nome: "Pessoal", icone: "account-heart-outline" }, [pessoa(u)]);
  return u;
}
const espacosDe = async (env: Env, uid: string) =>
  (await env.DB.prepare("SELECT space_id AS id, tipo, papel FROM participacoes WHERE user_id=? ORDER BY entrou").bind(uid).all<{ id: string; tipo: string; papel: string }>()).results;

async function email(env: Env, para: string, assunto: string, html: string) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const r = await fetch(env.EMAIL_URL ?? "https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [para], subject: assunto, html }),
  });
  if (!r.ok) console.error("email", r.status);
  return r.ok;
}
async function trocarSenha(env: Env, u: U, senha: string, menos?: string) {
  await env.COFRE.getByName(u.id).definir(senha);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET tem_senha=1 WHERE id=?").bind(u.id),
    env.DB.prepare("DELETE FROM sessoes WHERE user_id=? AND hash!=?").bind(u.id, menos ?? ""),
  ]);
  await env.USUARIO.getByName(u.id).derrubar(null, menos);
}
const errSenha = (r: string) => { if (r === "bloqueado") throw new Erro(429, "Muitas tentativas erradas. Tente de novo em alguns minutos."); };

/* ---------- temporários de uso único ---------- */
const guardar = (env: Env, k: string, v: any, ms: number) => env.DB.batch([
  env.DB.prepare("DELETE FROM temporarios WHERE expira<?").bind(Date.now()),
  env.DB.prepare("INSERT OR REPLACE INTO temporarios VALUES (?,?,?)").bind(k, JSON.stringify(v), Date.now() + ms)]);
async function consumir(env: Env, k: string) {
  const r = await env.DB.prepare("DELETE FROM temporarios WHERE chave=? AND expira>? RETURNING valor").bind(k, Date.now()).first<string>("valor");
  return r ? JSON.parse(r) : null;
}

/* ---------- rotas públicas ---------- */
async function publico(req: Request, env: Env, url: URL): Promise<Response | null> {
  const r = `${req.method} ${url.pathname}`;
  switch (r) {
    case "GET /api/config":
      return j({ google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), email: !!(env.RESEND_API_KEY && env.EMAIL_FROM), vapid: (await vapid(env)).pub, maxArquivo: MAX_ARQUIVO });
    case "POST /api/auth/cadastro": {
      const d = await corpo(req);
      const dados = { email: vEmail(d.email), nome: vNome(d.nome), usuario: vUsuario(d.usuario) };
      const senha = vSenha(d.senha);
      await limite(env, req, "cadastro", 20, 3600e3);
      const u = await novaConta(env, dados);
      const c = env.COFRE.getByName(u.id);
      await c.definir(senha);
      return j({ ...(await abrir(env, u, req)), recuperacao: await c.novoCodigo() });
    }
    case "POST /api/auth/entrar": {
      const d = await corpo(req);
      await limite(env, req, "entrar", 60, 15 * 60e3);
      const quem = String(d.email ?? "").trim().toLowerCase().replace(/^@/, "").slice(0, 200);
      const u = await env.DB.prepare("SELECT * FROM users WHERE email=? OR usuario=?").bind(quem, quem).first<U>();
      const res = await env.COFRE.getByName(u?.id ?? "ninguem:" + (await sha256(quem))).conferir(String(d.senha ?? "").slice(0, 200));
      errSenha(res);
      if (!u || res !== "ok") throw new Erro(401, "E-mail ou senha não conferem.");
      return j(await abrir(env, u, req));
    }
    case "POST /api/auth/esqueci": {
      const d = await corpo(req);
      await limite(env, req, "esqueci", 6, 3600e3);
      if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Erro(501, "O envio de e-mail ainda não está configurado. Use o seu código de recuperação.");
      const u = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(vEmail(d.email)).first<U>();
      if (u) {
        const t = aleatorio(32);
        await guardar(env, "senha:" + (await sha256(t)), u.id, 3600e3);
        await email(env, u.email, "Crie uma nova senha no Combinado",
          `<p>Oi! Recebemos um pedido para trocar a senha da sua conta.</p><p><a href="${url.origin}/nova-senha/${t}">Criar nova senha</a></p><p>O link vale por 1 hora. Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>`);
      }
      return j({ ok: true });
    }
    case "POST /api/auth/nova-senha": {
      const d = await corpo(req);
      const senha = vSenha(d.senha);
      await limite(env, req, "novasenha", 15, 3600e3);
      let u: U | null = null;
      if (d.token) {
        const uid = await consumir(env, "senha:" + (await sha256(String(d.token))));
        if (uid) u = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(uid).first<U>();
        if (!u) throw new Erro(400, "Este link já foi usado ou venceu. Peça outro.");
      } else {
        u = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(vEmail(d.email)).first<U>();
        const res = await env.COFRE.getByName(u?.id ?? "ninguem").conferirCodigo(String(d.codigo ?? "").slice(0, 60));
        if (u) errSenha(res);
        if (!u || res !== "ok") throw new Erro(400, "E-mail ou código de recuperação não conferem.");
      }
      await trocarSenha(env, u, senha);
      return j({ ...(await abrir(env, { ...u, tem_senha: 1 }, req)), recuperacao: await env.COFRE.getByName(u.id).novoCodigo() });
    }
    case "GET /auth/google": {
      if (!env.GOOGLE_CLIENT_ID) throw new Erro(501, "O login com Google ainda não está configurado.");
      const desafio = url.searchParams.get("desafio") ?? "", volta = url.searchParams.get("volta") === "app" ? "app" : "web";
      if (!/^[\w-]{43}$/.test(desafio)) throw new Erro(400, "Pedido de login inválido.");
      const estado = aleatorio(24);
      await guardar(env, "google:" + estado, { desafio, volta }, 10 * 60e3);
      const g = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      g.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${url.origin}/auth/google/volta`, response_type: "code", scope: "openid email profile", state: estado, prompt: "select_account" }).toString();
      return Response.redirect(g.toString(), 302);
    }
    case "GET /auth/google/volta": {
      const est = await consumir(env, "google:" + (url.searchParams.get("state") ?? ""));
      const base = est?.volta === "app" ? `${env.APP_SCHEME}://entrar-google` : `${url.origin}/entrar-google`;
      const fim = (q: string) => new Response(null, { status: 302, headers: { Location: `${base}?${q}` } });
      if (!est || !url.searchParams.get("code")) return fim("erro=cancelado");
      const t = await fetch(env.GOOGLE_TOKEN_URL ?? "https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({
        code: url.searchParams.get("code")!, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${url.origin}/auth/google/volta`, grant_type: "authorization_code" }) });
      if (!t.ok) return fim("erro=google");
      // O id_token veio direto do Google por TLS com o nosso segredo, então a assinatura não precisa ser reconferida (OIDC Core 3.1.3.7).
      const p = JSON.parse(atob(((await t.json()) as any).id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (p.aud !== env.GOOGLE_CLIENT_ID || p.exp * 1000 < Date.now() || !p.email_verified) return fim("erro=google");
      const nome = (() => { try { return new TextDecoder().decode(Uint8Array.from(p.name ?? "", (c: string) => c.charCodeAt(0))); } catch { return p.name; } })();
      let u = await env.DB.prepare("SELECT * FROM users WHERE google_sub=?").bind(p.sub).first<U>();
      if (!u) {
        // Não juntamos com uma conta de senha já existente: o e-mail dela nunca foi confirmado, e isso abriria brecha.
        if (await env.DB.prepare("SELECT 1 FROM users WHERE email=?").bind(p.email).first()) return fim("erro=existe");
        const b = String(p.email).split("@")[0].toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 14).padEnd(3, "0");
        for (let i = 0; i < 5 && !u; i++) try { u = await novaConta(env, { email: p.email.toLowerCase(), nome: String(nome || b).slice(0, 50), usuario: i ? b + codigo(4).toLowerCase() : b, google: p.sub }); } catch (e) { if (!(e instanceof Erro) || i === 4) throw e; }
      }
      const cod = aleatorio(24);
      await guardar(env, "troca:" + cod, { uid: u!.id, desafio: est.desafio }, 5 * 60e3);
      return fim("codigo=" + cod);
    }
    case "POST /api/auth/google": {
      const d = await corpo(req);
      const t = await consumir(env, "troca:" + String(d.codigo ?? ""));
      if (!t || (await sha256(String(d.segredo ?? ""))) !== t.desafio) throw new Erro(400, "O login com Google não foi concluído. Tente de novo.");
      const u = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(t.uid).first<U>();
      return j(await abrir(env, u!, req));
    }
  }
  const mc = url.pathname.match(/^\/api\/convites\/([A-Za-z0-9]{6,12})$/);
  if (mc && req.method === "GET") {
    await limite(env, req, "convite", 60, 10 * 60e3);
    const c = await convite(env, mc[1]);
    return j({ codigo: c.codigo, grupo: await (env.ESPACO.getByName(c.space_id) as any).resumo() });
  }
  const mf = url.pathname.match(/^\/api\/fotos\/(i_[\w-]{16})$/);
  if (mf && req.method === "GET") {
    const f = await env.ARQUIVO.getByName(mf[1]).ler();
    if (!f) return new Response(null, { status: 404 });
    return new Response(f.bytes, { headers: { "Content-Type": f.mime, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": "*" } });
  }
  const ma = url.pathname.match(/^\/api\/arquivos\/(e_[\w-]+|p_[\w-]+)\/(i_[\w-]{16})$/);
  if (ma && req.method === "GET") {
    const uid = await lerPasse(env, url.searchParams.get("p") ?? "");
    const v = uid && (await env.ESPACO.getByName(ma[1]).veArquivo(uid, ma[2]));
    if (!v) throw new Erro(403, "Você não tem acesso a este arquivo.");
    const f = await env.ARQUIVO.getByName(ma[2]).ler();
    if (!f) throw new Erro(404, "Este arquivo não existe mais.");
    const inline = /^(image\/(png|jpe?g|webp|gif)|audio\/[\w.+-]+|video\/[\w.+-]+)$/.test(f.mime) && !url.searchParams.has("baixar");
    const h: Record<string, string> = {
      "Content-Type": inline ? f.mime : "application/octet-stream", "Accept-Ranges": "bytes",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(v.nome)}`,
      "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'",
    };
    const rg = req.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
    if (rg) {
      const a = Number(rg[1]), b = Math.min(rg[2] ? Number(rg[2]) : f.tam - 1, f.tam - 1);
      if (a > b) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${f.tam}` } });
      return new Response(f.bytes.slice(a, b + 1), { status: 206, headers: { ...h, "Content-Range": `bytes ${a}-${b}/${f.tam}` } });
    }
    return new Response(f.bytes, { headers: h });
  }
  return null;
}
async function convite(env: Env, cod: string) {
  const c = await env.DB.prepare("SELECT * FROM convites WHERE codigo=?").bind(cod.toUpperCase()).first<{ codigo: string; space_id: string; para: string | null; expira: number; usos: number; max_usos: number }>();
  if (!c || c.expira < Date.now() || c.usos >= c.max_usos) throw new Erro(404, "Este convite não existe ou venceu. Peça outro para quem te chamou.");
  return c;
}

/* ---------- rotas com login ---------- */
async function privado(req: Request, env: Env, url: URL, { u, sid }: Sessao, ctx: ExecutionContext): Promise<Response> {
  const m = req.method, r = `${m} ${url.pathname}`;
  const central = env.USUARIO.getByName(u.id);
  if (m !== "GET") ritmo(u.id);
  switch (r) {
    case "GET /api/inicio": {
      const espacos = await espacosDe(env, u.id);
      const [prefs, avisos, passe] = await Promise.all([central.prefs(), central.notificacoes(), passeMidia(env, u.id)]);
      return j({ eu: eu(u), espacos, prefs, avisos, passe });
    }
    case "POST /api/sincronizar": {
      const d = await corpo(req);
      const meus = await espacosDe(env, u.id);
      const res = await Promise.all(meus.map(async (e) => [e.id, await (env.ESPACO.getByName(e.id) as any).sincronizar(u.id, Number(d.desde?.[e.id]) || 0)] as const));
      return j({ espacos: Object.fromEntries(res.filter(([, x]) => !("fora" in x))) });
    }
    case "POST /api/presenca": {
      const d = await corpo(req);
      const ids = (Array.isArray(d.ids) ? d.ids : []).filter((x: any) => ID.test(x)).slice(0, 60);
      // Só devolve presença de quem divide algum grupo ou conversa com você.
      const { results } = await env.DB.prepare(`SELECT DISTINCT b.user_id AS u FROM participacoes a JOIN participacoes b ON a.space_id=b.space_id WHERE a.user_id=? AND a.tipo!='pessoal'`).bind(u.id).all<{ u: string }>();
      const pode = new Set(results.map((x) => x.u));
      const l = await Promise.all(ids.filter((i: string) => pode.has(i)).map(async (i: string) => [i, await env.USUARIO.getByName(i).presenca()]));
      return j(Object.fromEntries(l));
    }
    case "PATCH /api/eu": {
      const d = await corpo(req);
      const n = { ...u };
      if (d.nome !== undefined) n.nome = vNome(d.nome);
      if (d.usuario !== undefined) n.usuario = vUsuario(d.usuario);
      if (d.bio !== undefined) n.bio = String(d.bio).slice(0, 160);
      if (d.foto === null) n.foto = null;
      if (d.email !== undefined && vEmail(d.email) !== u.email) {
        if (u.tem_senha) { const s = await env.COFRE.getByName(u.id).conferir(String(d.senha ?? "")); errSenha(s); if (s !== "ok") throw new Erro(403, "Senha incorreta."); }
        n.email = vEmail(d.email);
      }
      await salvarPerfil(env, u, n, ctx);
      return j({ eu: eu(n) });
    }
    case "PUT /api/eu/foto": {
      const mime = req.headers.get("content-type") ?? "";
      if (!/^image\/(jpeg|png|webp)$/.test(mime)) throw new Erro(415, "Use uma foto JPG, PNG ou WebP.");
      const b = await req.arrayBuffer();
      if (!b.byteLength || b.byteLength > 1024 * 1024) throw new Erro(413, "A foto de perfil pode ter até 1 MB.");
      const id = novoId("i_");
      await env.ARQUIVO.getByName(id).gravar(b, mime, "foto");
      const n = { ...u, foto: id };
      await salvarPerfil(env, u, n, ctx);
      return j({ eu: eu(n) });
    }
    case "POST /api/eu/senha": {
      const d = await corpo(req);
      const nova = vSenha(d.nova);
      if (u.tem_senha) { const s = await env.COFRE.getByName(u.id).conferir(String(d.atual ?? "")); errSenha(s); if (s !== "ok") throw new Erro(403, "A senha atual não confere."); }
      await trocarSenha(env, u, nova, sid);
      return j({ ok: true });
    }
    case "POST /api/eu/recuperacao": {
      const d = await corpo(req);
      if (u.tem_senha) { const s = await env.COFRE.getByName(u.id).conferir(String(d.senha ?? "")); errSenha(s); if (s !== "ok") throw new Erro(403, "Senha incorreta."); }
      return j({ recuperacao: await env.COFRE.getByName(u.id).novoCodigo() });
    }
    case "POST /api/eu/excluir": {
      const d = await corpo(req);
      if (u.tem_senha) { const s = await env.COFRE.getByName(u.id).conferir(String(d.senha ?? "")); errSenha(s); if (s !== "ok") throw new Erro(403, "Senha incorreta."); }
      else if (d.confirmo !== u.usuario) throw new Erro(400, "Digite seu identificador para confirmar.");
      for (const e of await espacosDe(env, u.id)) await env.ESPACO.getByName(e.id).esquecer(u.id);
      await env.DB.batch([
        env.DB.prepare("DELETE FROM sessoes WHERE user_id=?").bind(u.id), env.DB.prepare("DELETE FROM participacoes WHERE user_id=?").bind(u.id),
        env.DB.prepare("DELETE FROM convites WHERE por=? OR para=?").bind(u.id, u.id), env.DB.prepare("DELETE FROM users WHERE id=?").bind(u.id)]);
      if (u.foto) await env.ARQUIVO.getByName(u.foto).apagar();
      await env.COFRE.getByName(u.id).apagar();
      await central.apagar();
      return j({ ok: true });
    }
    case "GET /api/sessoes": {
      const { results } = await env.DB.prepare("SELECT hash,aparelho,criado,visto FROM sessoes WHERE user_id=? ORDER BY visto DESC").bind(u.id).all<any>();
      return j(results.map((s) => ({ id: s.hash.slice(0, 16), aparelho: s.aparelho, criado: s.criado, visto: s.visto, atual: s.hash === sid })));
    }
    case "POST /api/sessoes/encerrar": {
      const d = await corpo(req);
      if (d.outras) {
        await env.DB.prepare("DELETE FROM sessoes WHERE user_id=? AND hash!=?").bind(u.id, sid).run();
        await central.derrubar(null, sid);
      } else {
        const alvo = d.id ? await env.DB.prepare("SELECT hash FROM sessoes WHERE user_id=? AND substr(hash,1,16)=?").bind(u.id, String(d.id)).first<string>("hash") : sid;
        if (alvo) { await env.DB.prepare("DELETE FROM sessoes WHERE hash=?").bind(alvo).run(); await central.derrubar(alvo); }
      }
      return j({ ok: true });
    }
    case "PATCH /api/prefs": return j(await central.setPrefs(await corpo(req)));
    case "POST /api/avisos/lidos": { const d = await corpo(req); await central.marcarLidas(Array.isArray(d.ids) ? d.ids.map(String) : null); return j({ ok: true }); }
    case "POST /api/push": {
      const d = await corpo(req);
      if (d.sair) { await central.desinscrever(sid); return j({ ok: true }); }
      if (!(await central.inscrever(d.tipo === "fcm" ? "fcm" : "web", d.d, sid))) throw new Erro(400, "Este aparelho não conseguiu ativar os avisos.");
      return j({ ok: true });
    }
    case "POST /api/push/teste":
      await central.avisar({ id: novoId("n_"), at: Date.now(), kind: "alteracao", title: "Avisos funcionando", body: "É assim que o Combinado vai te chamar.", url: "/" });
      return j({ ok: true });
    case "POST /api/grupos": {
      const d = await corpo(req);
      limpar("espaco", d, true);
      if ((await espacosDe(env, u.id)).filter((e) => e.tipo === "grupo").length >= 40) throw new Erro(409, "Você já participa de 40 grupos, que é o limite.");
      const id = "e_" + aleatorio(12);
      await env.ESPACO.getByName(id).criar(id, "grupo", { nome: d.nome, desc: d.desc ?? "", icone: d.icone ?? "account-group-outline", cor: d.cor ?? "mata" }, [pessoa(u)]);
      return j({ id });
    }
    case "GET /api/pessoas": {
      const q = String(url.searchParams.get("q") ?? "").trim().replace(/^@/, "").toLowerCase();
      if (q.length < 3) return j([]);
      await limite(env, req, "pessoas", 120, 10 * 60e3);
      // Só acha pelo identificador exato: ninguém consegue listar os usuários do app.
      const p = await env.DB.prepare("SELECT * FROM users WHERE usuario=? AND id!=?").bind(q, u.id).first<U>();
      return j(p ? [pessoa(p)] : []);
    }
    case "POST /api/conversas": {
      const d = await corpo(req);
      const p = await env.DB.prepare("SELECT * FROM users WHERE id=? OR usuario=?").bind(String(d.uid ?? ""), String(d.usuario ?? "").replace(/^@/, "")).first<U>();
      if (!p || p.id === u.id) throw new Erro(404, "Não achei essa pessoa. Confira o identificador.");
      const id = "p_" + (await sha256([u.id, p.id].sort().join("|"))).slice(0, 22);
      await env.ESPACO.getByName(id).criar(id, "privada", { nome: "", icone: "message-outline" }, [pessoa(u), pessoa(p)]);
      return j({ id });
    }
  }
  let x = url.pathname.match(/^\/api\/convites\/([A-Za-z0-9]{6,12})\/aceitar$/);
  if (x && m === "POST") {
    await limite(env, req, "aceitar", 40, 10 * 60e3);
    const c = await convite(env, x[1]);
    if (c.para && c.para !== u.id) throw new Erro(403, "Este convite foi feito para outra pessoa.");
    const ja = await env.ESPACO.getByName(c.space_id).papel(u.id);
    if (!ja) {
      await env.ESPACO.getByName(c.space_id).entrar(pessoa(u));
      await env.DB.prepare("UPDATE convites SET usos=usos+1 WHERE codigo=?").bind(c.codigo).run();
    }
    return j({ id: c.space_id, ja: !!ja });
  }
  x = url.pathname.match(/^\/api\/e\/((?:e|p)_[\w-]{10,40})(?:\/(\w+))?$/);
  if (x) {
    const s = x[1], acao = x[2] ?? "", esp: any = env.ESPACO.getByName(s);
    switch (`${m} ${acao}`) {
      case "POST ops": {
        const d = await corpo(req);
        if (!Array.isArray(d.ops) || d.ops.length > 60) throw new Erro(400, "Operações inválidas.");
        const res = await esp.operar(u.id, d.ops as Op[]);
        if ("fora" in res) throw new Erro(403, "Você não participa mais deste grupo.");
        return j(res);
      }
      case "GET historico": return j(await esp.historico(u.id, url.searchParams.get("canal") ?? "geral", Number(url.searchParams.get("antes")) || Date.now()));
      case "GET buscar": { const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80); return j(q.length < 2 ? [] : await esp.buscar(u.id, q)); }
      case "POST convite": {
        const papel = await esp.papel(u.id), d = await corpo(req);
        if (!papel || s[0] !== "e") throw new Erro(403, "Você não participa deste grupo.");
        if (papel === "membro") throw new Erro(403, "Só moderadores e administradores podem convidar.");
        const info = await esp.resumo();
        if (info?.tipo !== "grupo") throw new Erro(400, "Este espaço é só seu.");
        const cod = codigo(8), agora = Date.now();
        if (d.usuario) {
          const p = await env.DB.prepare("SELECT * FROM users WHERE usuario=?").bind(vUsuario(d.usuario)).first<U>();
          if (!p) throw new Erro(404, "Não existe ninguém com esse identificador.");
          if (await esp.papel(p.id)) throw new Erro(409, `${p.nome} já está no grupo.`);
          await env.DB.prepare("INSERT INTO convites VALUES (?,?,?,?,?,?,0,1)").bind(cod, s, u.id, p.id, agora, agora + 14 * DIA).run();
          await env.USUARIO.getByName(p.id).avisar({ id: novoId("n_"), at: agora, kind: "convite", title: `${u.nome} chamou você para “${info.nome}”`, body: "Toque para entrar no grupo.", url: `/convite/${cod}`, code: cod });
          return j({ enviado: p.nome });
        }
        const at = await env.DB.prepare("SELECT codigo,expira FROM convites WHERE space_id=? AND para IS NULL AND expira>? AND usos<max_usos ORDER BY criado DESC LIMIT 1").bind(s, agora + DIA).first<{ codigo: string; expira: number }>();
        if (at && !d.novo) return j({ codigo: at.codigo, expira: at.expira });
        if (d.novo) await env.DB.prepare("DELETE FROM convites WHERE space_id=? AND para IS NULL").bind(s).run();
        await env.DB.prepare("INSERT INTO convites VALUES (?,?,?,NULL,?,?,0,50)").bind(cod, s, u.id, agora, agora + 7 * DIA).run();
        return j({ codigo: cod, expira: agora + 7 * DIA });
      }
      case "POST sair": await esp.sair(u.id); return j({ ok: true });
      case "POST transferir": await esp.transferir(u.id, String((await corpo(req)).para)); return j({ ok: true });
      case "DELETE ": await esp.excluirGrupo(u.id); return j({ ok: true });
      case "POST arquivo": {
        const q = url.searchParams;
        const mime = (req.headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim().toLowerCase();
        if (Number(req.headers.get("content-length") ?? 0) > MAX_ARQUIVO) throw new Erro(413, "O arquivo pode ter até 15 MB.");
        if (!(await esp.papel(u.id))) throw new Erro(403, "Você não participa deste grupo.");
        const b = await req.arrayBuffer();
        if (!b.byteLength) throw new Erro(400, "O arquivo está vazio.");
        if (b.byteLength > MAX_ARQUIVO) throw new Erro(413, "O arquivo pode ter até 15 MB.");
        const nome = (q.get("nome") ?? "arquivo").replace(/[\u0000-\u001f/\\]/g, "_").slice(0, 120) || "arquivo", id = novoId("i_");
        const ref = (k: string) => { const v = q.get(k); return v && ID.test(v) ? v : undefined; };
        await env.ARQUIVO.getByName(id).gravar(b, /^[\w.+-]+\/[\w.+-]+$/.test(mime) ? mime : "application/octet-stream", nome);
        try {
          const dur = Number(q.get("dur")) || undefined, larg = Number(q.get("larg")) || undefined, alt = Number(q.get("alt")) || undefined;
          return j(await esp.anexar(u.id, { id, nome, mime, tam: b.byteLength, tarefa: ref("tarefa"), canal: ref("canal"), pasta: ref("pasta"), ...(dur && { dur }), ...(larg && alt && { larg, alt }) } as any));
        } catch (e) { ctx.waitUntil(env.ARQUIVO.getByName(id).apagar()); throw e; }
      }
    }
  }
  throw new Erro(404, "Endereço não encontrado.");
}
async function salvarPerfil(env: Env, a: U, n: U, ctx: ExecutionContext) {
  try {
    await env.DB.prepare("UPDATE users SET nome=?,usuario=?,bio=?,email=?,foto=? WHERE id=?").bind(n.nome, n.usuario, n.bio, n.email, n.foto, n.id).run();
  } catch (e: any) {
    if (/users\.usuario/.test(e.message)) throw new Erro(409, "Esse identificador já está em uso. Tente outro.");
    if (/users\.email/.test(e.message)) throw new Erro(409, "Esse e-mail já está em outra conta.");
    throw e;
  }
  if (a.foto && a.foto !== n.foto) ctx.waitUntil(env.ARQUIVO.getByName(a.foto).apagar());
  if (a.nome !== n.nome || a.usuario !== n.usuario || a.foto !== n.foto)
    ctx.waitUntil(espacosDe(env, n.id).then((l) => Promise.allSettled(l.map((e) => env.ESPACO.getByName(e.id).atualizarPerfil(pessoa(n))))));
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type,x-aparelho", "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE", "Access-Control-Max-Age": "86400" };
/** Erros lançados dentro de um Durable Object chegam aqui como Error comum, com a classe no texto. */
function traduzir(e: any): [number, string] {
  if (e instanceof Erro) return [e.status, e.message];
  if (typeof e?.status === "number" && e.status >= 400 && e.status < 600) return [e.status, e.message];
  return [500, "Algo falhou do nosso lado. Tente de novo em instantes."];
}

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    try {
      if (/^\/(ws$|api\/|auth\/)/.test(url.pathname)) await prepararBanco(env);
      if (url.pathname === "/ws") {
        if (req.headers.get("upgrade") !== "websocket") throw new Erro(426, "Só WebSocket.");
        const [marca, token] = (req.headers.get("sec-websocket-protocol") ?? "").split(",").map((s) => s.trim());
        const s = await sessao(env, marca === "combinado" ? token : null);
        const h = new Headers(req.headers);
        h.set("x-uid", s.u.id); h.set("x-sid", s.sid);
        return env.USUARIO.getByName(s.u.id).fetch(new Request(req, { headers: h }));
      }
      if (url.pathname === "/.well-known/assetlinks.json") // liga os convites https ao app instalado
        return j(env.ANDROID_SHA256 ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.nickszxc.combinado", sha256_cert_fingerprints: env.ANDROID_SHA256.split(",").map((x) => x.trim()) } }] : []);
      if (!/^\/(api|auth)\//.test(url.pathname)) return env.ASSETS.fetch(req);
      const pub = await publico(req, env, url);
      const res = pub ?? (await privado(req, env, url, await sessao(env, req.headers.get("authorization")?.replace(/^Bearer /, "") ?? null), ctx));
      if (res.status === 302) return res;
      const out = new Response(res.body, res);
      for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v);
      return out;
    } catch (e) {
      const [st, erro] = traduzir(e);
      if (st === 500) console.error(url.pathname, e);
      return Response.json({ erro }, { status: st, headers: CORS });
    }
  },
} satisfies ExportedHandler<Env>;
