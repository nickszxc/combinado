import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createECDH, randomBytes, createHash, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import * as ece from "http_ece";
import WebSocket from "ws";
import { subir } from "./subir.mjs";

let S, B, falso, pushes = [], emails = [], fcm = [];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ate(f, ms = 5000) { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error("tempo esgotado: " + f); await espera(60); } }

class Cliente {
  constructor(token, eu) { this.token = token; this.eu = eu; this.ev = []; this.n = 0; }
  static async novo(nome) {
    const r = await req("POST", "/api/auth/cadastro", { nome, usuario: nome.toLowerCase(), email: nome.toLowerCase() + "@teste.com", senha: "senha-forte-1" });
    assert.equal(r.s, 200, JSON.stringify(r.d));
    const c = new Cliente(r.d.token, r.d.eu); c.recuperacao = r.d.recuperacao; return c;
  }
  api(m, p, b) { return req(m, p, b, this.token); }
  async ops(s, ...ops) { const r = await this.api("POST", `/api/e/${s}/ops`, { ops: ops.map((o) => ({ op: "o" + ++this.n, ...o })) }); return r; }
  async ok(s, ...ops) { const r = await this.ops(s, ...ops); assert.equal(r.s, 200, JSON.stringify(r.d)); for (const x of r.d.res) assert.ok(x.ok, x.err); return r.d; }
  async nega(s, op, re) { const r = await this.ops(s, op); const x = r.d.res?.[0] ?? { ok: false, err: r.d.erro }; assert.equal(x.ok, false, "deveria negar"); if (re) assert.match(x.err, re); return x; }
  async sync(s, desde = 0) { const r = await this.api("POST", "/api/sincronizar", { desde: { [s]: desde } }); return r.d.espacos[s]; }
  async ent(s, id) { return (await this.sync(s))?.e.find((e) => e.id === id)?.d; }
  async ws() { this.w = new WebSocket(B.replace("http", "ws") + "/ws", ["combinado", this.token]); this.w.on("message", (m) => { if (String(m) !== "pong") this.ev.push(JSON.parse(m)); }); await new Promise((r, j) => { this.w.on("open", r); this.w.on("error", j); }); return this; }
  evento(f) { return ate(() => this.ev.find(f)); }
}
async function req(m, p, b, token, h = {}) {
  const r = await fetch(B + p, { method: m, redirect: "manual", headers: { ...(token && { authorization: "Bearer " + token }), ...(b && !(b instanceof Uint8Array) && { "content-type": "application/json" }), ...h }, body: b instanceof Uint8Array ? b : b && JSON.stringify(b) });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
  return { s: r.status, d, h: r.headers };
}
let k = 0; const id = (p) => `${p}_teste${String(++k).padStart(6, "0")}`;

before(async () => {
  falso = http.createServer(async (rq, rs) => {
    const ps = []; for await (const c of rq) ps.push(c); const b = Buffer.concat(ps);
    if (rq.url === "/push") { pushes.push({ h: rq.headers, b }); rs.writeHead(201).end(); }
    else if (rq.url === "/morto") { falso.mortos = (falso.mortos ?? 0) + 1; rs.writeHead(410).end(); }
    else if (rq.url === "/email") { emails.push(JSON.parse(b)); rs.end("{}"); }
    else if (rq.url === "/token") {
      const q = new URLSearchParams(b.toString()), e = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
      if (q.get("grant_type")?.includes("jwt")) return rs.end(JSON.stringify({ access_token: "fcm-ok", expires_in: 3600 }));
      const em = q.get("code") === "novo" ? "googler@gmail.com" : "ana@teste.com";
      rs.end(JSON.stringify({ id_token: `${e({})}.${e({ aud: "cid", exp: Date.now() / 1000 + 600, sub: "g-" + em, email: em, email_verified: true, name: "José Google" })}.x` }));
    } else if (rq.url.startsWith("/v1/projects/")) { fcm.push({ h: rq.headers, b: JSON.parse(b) }); rs.end("{}"); }
    else rs.writeHead(404).end();
  }).listen(8899, "127.0.0.1");
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  S = await subir(8791, {
    TESTE_PUSH: "1", RESEND_API_KEY: "x", EMAIL_FROM: "a@b.c", EMAIL_URL: "http://127.0.0.1:8899/email",
    GOOGLE_CLIENT_ID: "cid", GOOGLE_CLIENT_SECRET: "cs", GOOGLE_TOKEN_URL: "http://127.0.0.1:8899/token",
    FCM_SERVICE_ACCOUNT: JSON.stringify({ project_id: "p1", client_email: "x@y", token_uri: "http://127.0.0.1:8899/token", fcm_url: "http://127.0.0.1:8899", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) }),
  });
  B = S.base;
});
after(() => { S?.fechar(); falso?.close(); });

let ana, bia, caio, davi, G;

test("cadastro, login, erros em português e bloqueio de força bruta", async () => {
  ana = await Cliente.novo("Ana"); bia = await Cliente.novo("Bia"); caio = await Cliente.novo("Caio"); davi = await Cliente.novo("Davi");
  assert.equal((await req("POST", "/api/auth/cadastro", { nome: "Ana2", usuario: "ana", email: "z@z.com", senha: "12345678" })).s, 409);
  assert.equal((await req("POST", "/api/auth/cadastro", { nome: "Ana2", usuario: "ana9", email: "z@z.com", senha: "123" })).s, 400);
  const ok = await req("POST", "/api/auth/entrar", { email: "ANA@teste.com", senha: "senha-forte-1" });
  assert.equal(ok.s, 200);
  const ruim = await req("POST", "/api/auth/entrar", { email: "ana@teste.com", senha: "errada" });
  assert.equal(ruim.s, 401); assert.match(ruim.d.erro, /não conferem/);
  const semConta = await req("POST", "/api/auth/entrar", { email: "nao@existe.com", senha: "errada" });
  assert.equal(semConta.d.erro, ruim.d.erro, "não revela se a conta existe");
  let st; for (let i = 0; i < 9; i++) st = (await req("POST", "/api/auth/entrar", { email: "davi@teste.com", senha: "x" + i })).s;
  assert.equal(st, 429);
  assert.equal((await req("GET", "/api/inicio")).s, 401);
  assert.equal((await req("GET", "/api/inicio", null, "token-falso")).s, 401);
});

test("recuperação por código, por e-mail, e sessões antigas caem", async () => {
  const r = await req("POST", "/api/auth/nova-senha", { email: "davi@teste.com", codigo: davi.recuperacao.toLowerCase(), senha: "nova-senha-22" });
  assert.equal(r.s, 200, JSON.stringify(r.d));
  assert.equal((await davi.api("GET", "/api/inicio")).s, 401, "sessão antiga encerrada");
  davi.token = r.d.token;
  assert.equal((await req("POST", "/api/auth/nova-senha", { email: "davi@teste.com", codigo: davi.recuperacao, senha: "outra-senha-3" })).s, 400, "código é de uso único");
  await req("POST", "/api/auth/esqueci", { email: "davi@teste.com" });
  const t = emails[0].html.match(/nova-senha\/([\w-]+)/)[1];
  const e = await req("POST", "/api/auth/nova-senha", { token: t, senha: "terceira-senha" });
  assert.equal(e.s, 200); davi.token = e.d.token;
  assert.equal((await req("POST", "/api/auth/nova-senha", { token: t, senha: "terceira-senha" })).s, 400, "link é de uso único");
});

test("login com Google (servidor de teste), com segredo do aparelho", async () => {
  const segredo = randomBytes(32).toString("base64url"), desafio = createHash("sha256").update(segredo).digest("base64url");
  const vai = async (code) => {
    const a = await req("GET", `/auth/google?desafio=${desafio}&volta=app`);
    assert.equal(a.s, 302);
    const st = new URL(a.h.get("location")).searchParams.get("state");
    return (await req("GET", `/auth/google/volta?state=${st}&code=${code}`)).h.get("location");
  };
  const l = await vai("novo"); assert.match(l, /^combinado:\/\/entrar-google\?codigo=/);
  const cod = l.split("codigo=")[1];
  assert.equal((await req("POST", "/api/auth/google", { codigo: cod, segredo: "errado" })).s, 400);
  const l2 = await vai("novo");
  const r = await req("POST", "/api/auth/google", { codigo: l2.split("codigo=")[1], segredo });
  assert.equal(r.s, 200); assert.equal(r.d.eu.nome, "José Google");
  assert.match(await vai("ana"), /erro=existe/, "não toma conta de senha já existente");
  assert.match((await req("GET", "/auth/google/volta?state=inventado&code=novo")).h.get("location"), /erro=/);
});

test("grupo, convites, cargos e transferência", async () => {
  G = (await ana.api("POST", "/api/grupos", { nome: "Família", cor: "goiaba" })).d.id;
  assert.equal(await bia.sync(G), undefined, "quem não é do grupo não vê nada");
  assert.equal((await bia.ops(G, { k: "new", type: "tarefa", id: id("t"), d: { titulo: "invasão" } })).s, 403);
  const c = (await ana.api("POST", `/api/e/${G}/convite`, {})).d.codigo;
  assert.equal((await req("GET", `/api/convites/${c}`)).d.grupo.nome, "Família");
  await bia.ws(); await ana.ws();
  assert.equal((await bia.api("POST", `/api/convites/${c}/aceitar`)).s, 200);
  await bia.evento((e) => e.t === "entrou" && e.s === G);
  await ana.evento((e) => e.t === "mud" && e.e.some((x) => x.id === bia.eu.id));
  assert.equal((await bia.api("POST", `/api/e/${G}/convite`, {})).s, 403, "membro comum não convida");
  // convite pessoal por identificador
  assert.equal((await ana.api("POST", `/api/e/${G}/convite`, { usuario: "@caio" })).d.enviado, "Caio");
  const av = (await caio.api("GET", "/api/inicio")).d.avisos.find((a) => a.kind === "convite");
  assert.equal((await davi.api("POST", `/api/convites/${av.code}/aceitar`)).s, 403, "convite pessoal não serve para outro");
  assert.equal((await caio.api("POST", `/api/convites/${av.code}/aceitar`)).s, 200);
  await bia.nega(G, { k: "set", id: caio.eu.id, d: { papel: "admin" } }, /administradores/);
  await ana.ok(G, { k: "set", id: bia.eu.id, d: { papel: "moderador" } });
  await bia.nega(G, { k: "del", id: ana.eu.id }, /abaixo/);
  await bia.nega(G, { k: "set", id: "espaco", d: { nome: "Hackeado" } });
  await ana.nega(G, { k: "set", id: bia.eu.id, d: { papel: "dono" } });
  assert.equal((await ana.api("POST", `/api/e/${G}/sair`)).s, 409, "dono não sai sem transferir");
  assert.equal((await caio.api("POST", `/api/e/${G}/transferir`, { para: caio.eu.id })).s, 403);
});

test("tarefa em tempo real, aviso de atribuição e histórico", async () => {
  const t = id("t");
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Lavar o banheiro", resp: [bia.eu.id], prio: 2, criadoPorFalso: "x", por: "x" } });
  const ev = await bia.evento((e) => e.t === "mud" && e.e.some((x) => x.id === t));
  const d = ev.e.find((x) => x.id === t).d;
  assert.equal(d.por, ana.eu.id, "autor é decidido pelo servidor"); assert.equal(d.criadoPorFalso, undefined);
  await bia.evento((e) => e.t === "aviso" && e.n.kind === "atribuida");
  await bia.ok(G, { k: "set", id: t, d: { status: "concluida" } });
  await ana.evento((e) => e.t === "aviso" && e.n.kind === "concluida");
  const s = await ana.sync(G);
  const f = s.e.find((e) => e.id === "f_" + t).d; assert.equal(f.uid, bia.eu.id); assert.equal(f.pts, 15);
  assert.ok(s.e.some((e) => e.type === "atividade" && e.d.acao === "concluiu" && e.d.tarefa === t));
  await bia.ok(G, { k: "set", id: t, d: { status: "pendente" } });
  assert.equal(await ana.ent(G, "f_" + t), undefined, "reabrir tira os pontos");
});

test("conflito offline: campos diferentes se juntam, o mesmo campo avisa e guarda o valor antigo", async () => {
  const t = id("t"); const base = (await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Original", check: { i1: { t: "a", f: false, o: 0 }, i2: { t: "b", f: false, o: 1 } } } })).seq;
  await ana.ok(G, { k: "set", id: t, base, d: { titulo: "Título da Ana", "check.i1": { t: "a", f: true, o: 0 } } });
  const r = await bia.ok(G, { k: "set", id: t, base, d: { desc: "Descrição da Bia", "check.i2": { t: "b", f: true, o: 1 } } });
  assert.equal(r.res[0].conf, undefined);
  let d = await ana.ent(G, t);
  assert.equal(d.titulo, "Título da Ana"); assert.equal(d.desc, "Descrição da Bia"); assert.ok(d.check.i1.f && d.check.i2.f);
  const c = await bia.ok(G, { k: "set", id: t, base, d: { titulo: "Título da Bia" } });
  assert.deepEqual(c.res[0].conf, ["titulo"]);
  const s = await ana.sync(G);
  assert.ok(s.e.some((e) => e.type === "atividade" && e.d.tarefa === t && e.d.det?.some((x) => x.c === "titulo" && x.de === "Título da Ana")));
});

test("reenvio da mesma operação não duplica; sincronização parcial só traz o que mudou", async () => {
  const t = id("t"), op = { k: "new", type: "tarefa", id: t, d: { titulo: "Uma vez só" } };
  await ana.ok(G, op); await ana.ok(G, op);
  const s = await ana.sync(G); assert.equal(s.e.filter((e) => e.id === t).length, 1);
  await ana.ok(G, { k: "set", id: t, d: { prio: 3 } });
  const p = await ana.sync(G, s.seq); assert.equal(p.cheio, false); assert.ok(p.e.length <= 2, String(p.e.length));
});

test("foto obrigatória e aprovação por administrador", async () => {
  const t = id("t");
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Quarto", resp: [caio.eu.id], exigeFoto: true, exigeAprov: true } });
  await caio.nega(G, { k: "set", id: t, d: { status: "concluida" } }, /foto/);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const f = await req("POST", `/api/e/${G}/arquivo?nome=foto.png&tarefa=${t}`, new Uint8Array(png), caio.token, { "content-type": "image/png" });
  assert.equal(f.s, 200, JSON.stringify(f.d));
  await caio.ok(G, { k: "set", id: t, d: { foto: f.d.id, status: "concluida" } });
  assert.equal((await caio.ent(G, t)).status, "aguardando");
  await caio.nega(G, { k: "set", id: t, d: { exigeAprov: false } }, /administradores/);
  await caio.ok(G, { k: "set", id: t, d: { status: "concluida" } });
  assert.equal((await caio.ent(G, t)).status, "aguardando", "não dá para aprovar a si mesmo");
  await ana.ok(G, { k: "set", id: t, d: { status: "concluida" } });
  const d = await caio.ent(G, t); assert.equal(d.status, "concluida"); assert.equal(d.feitoPor, caio.eu.id);
  // acesso ao arquivo
  const passe = (await caio.api("GET", "/api/inicio")).d.passe, fora = (await davi.api("GET", "/api/inicio")).d.passe;
  const ok = await fetch(`${B}/api/arquivos/${G}/${f.d.id}?p=${passe}`); assert.equal(ok.status, 200); assert.deepEqual(Buffer.from(await ok.arrayBuffer()), png);
  assert.equal((await fetch(`${B}/api/arquivos/${G}/${f.d.id}?p=${fora}`)).status, 403);
  assert.equal((await fetch(`${B}/api/arquivos/${G}/${f.d.id}?p=${passe.slice(0, -3)}aaa`)).status, 403);
  const rg = await fetch(`${B}/api/arquivos/${G}/${f.d.id}?p=${passe}`, { headers: { range: "bytes=0-3" } }); assert.equal(rg.status, 206); assert.equal((await rg.arrayBuffer()).byteLength, 4);
});

test("arquivo grande em pedaços volta idêntico; acima do limite é recusado; HTML não abre no navegador", async () => {
  const b = randomBytes(5_000_000);
  const f = await req("POST", `/api/e/${G}/arquivo?nome=v.mp4`, new Uint8Array(b), ana.token, { "content-type": "video/mp4" });
  const p = (await ana.api("GET", "/api/inicio")).d.passe;
  assert.ok(Buffer.from(await (await fetch(`${B}/api/arquivos/${G}/${f.d.id}?p=${p}`)).arrayBuffer()).equals(b));
  assert.equal((await req("POST", `/api/e/${G}/arquivo?nome=g`, new Uint8Array(16 * 1024 * 1024), ana.token)).s, 413);
  const h = await req("POST", `/api/e/${G}/arquivo?nome=x.html`, new Uint8Array(Buffer.from("<script>1</script>")), ana.token, { "content-type": "text/html" });
  const r = await fetch(`${B}/api/arquivos/${G}/${h.d.id}?p=${p}`); assert.match(r.headers.get("content-disposition"), /attachment/); assert.equal(r.headers.get("content-type"), "application/octet-stream");
});

test("rodízio: todo sábado, alternando entre as pessoas", async () => {
  const { proximoPrazo } = await import("../src/recorrencia.ts");
  const sab = Date.UTC(2099, 0, 3, 15); assert.equal(new Date(sab).getUTCDay(), 6);
  const t = id("t"), roda = [ana.eu.id, bia.eu.id, caio.eu.id];
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Lavar banheiro", prazo: sab, roda, recur: { u: "semana", n: 1, wd: [6], tzo: 180 }, check: { x: { t: "Pia", f: true, o: 0 } } } });
  let atual = t, vez = [];
  for (let i = 0; i < 4; i++) {
    const d = await ana.ent(G, atual); vez.push(d.resp[0]); assert.equal(new Date(d.prazo - 180 * 60000).getUTCDay(), 6);
    assert.equal(d.prazo, sab + i * 7 * 86400e3); if (i) assert.equal(d.check.x.f, false);
    await ana.ok(G, { k: "set", id: atual, d: { status: "concluida" } }); atual = (await ana.ent(G, atual)).prox;
  }
  assert.deepEqual(vez, [...roda, ana.eu.id]);
  // concluir, reabrir e concluir de novo não cria ocorrência repetida
  const antes = (await ana.sync(G)).e.filter((e) => e.type === "tarefa").length;
  await ana.ok(G, { k: "set", id: t, d: { status: "pendente" } }); await ana.ok(G, { k: "set", id: t, d: { status: "concluida" } });
  assert.equal((await ana.sync(G)).e.filter((e) => e.type === "tarefa").length, antes);
  // datas
  const L = (y, m, d) => Date.UTC(y, m, d, 15), tzo = 180;
  assert.equal(proximoPrazo(L(2027, 0, 31), { u: "mes", n: 1, dia: 31, tzo }), L(2027, 1, 28));
  assert.equal(proximoPrazo(L(2027, 1, 28), { u: "mes", n: 1, dia: 31, tzo }), L(2027, 2, 31));
  assert.equal(proximoPrazo(L(2027, 0, 1), { u: "dia", n: 3, tzo }), L(2027, 0, 4));
  assert.equal(proximoPrazo(L(2027, 0, 4), { u: "semana", n: 1, wd: [1, 3, 5], tzo }), L(2027, 0, 6));
  assert.equal(proximoPrazo(L(2027, 0, 8), { u: "semana", n: 2, wd: [1, 5], tzo }), L(2027, 0, 18));
  assert.equal(proximoPrazo(L(2027, 0, 8), { u: "dia", n: 1, ate: L(2027, 0, 8), tzo }), null);
  assert.equal(readFileSync("src/recorrencia.ts", "utf8"), readFileSync("../app/src/nucleo/recorrencia.ts", "utf8"), "cópias iguais");
});

test("tarefa livre: só a primeira pessoa pega, mesmo ao mesmo tempo, e volta a ficar livre ao repetir", async () => {
  const t = id("t"); await ana.ok(G, { k: "set", id: "espaco", d: { edicaoLivre: false } });
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Livre", prazo: Date.now() + 9e8, recur: { u: "dia", n: 1, tzo: 180 } } });
  const r = await Promise.all([bia.ops(G, { k: "pegar", id: t }), caio.ops(G, { k: "pegar", id: t })]), ok = r.map((x) => x.d.res[0].ok);
  assert.equal(ok.filter(Boolean).length, 1); assert.match(r[ok[0] ? 1 : 0].d.res[0].err, /pegou essa primeiro/);
  const dono = ok[0] ? bia : caio; assert.deepEqual((await ana.ent(G, t)).resp, [dono.eu.id]);
  await dono.ok(G, { k: "set", id: t, d: { status: "concluida" } }); assert.deepEqual((await ana.ent(G, (await ana.ent(G, t)).prox)).resp, []);
  await ana.ok(G, { k: "set", id: "espaco", d: { edicaoLivre: true } });
});

test("pontos definidos por tarefa: valor exato, e membro comum não dá pontos sem permissão", async () => {
  const t = id("t"), u = id("t");
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Vale 50", pts: 50, prazo: Date.now() + 9e8, resp: [caio.eu.id] } });
  await caio.nega(G, { k: "set", id: t, d: { pts: 500 } }, /moderadores/);
  await caio.ok(G, { k: "set", id: t, d: { status: "concluida" } }); assert.equal((await ana.ent(G, "f_" + t)).pts, 50);
  await caio.ok(G, { k: "new", type: "tarefa", id: u, d: { titulo: "Esperto", pts: 500 } }); assert.equal((await ana.ent(G, u)).pts, null);
  await ana.ok(G, { k: "set", id: "espaco", d: { pontosLivres: true } }); await caio.ok(G, { k: "set", id: u, d: { pts: 30 } }); assert.equal((await ana.ent(G, u)).pts, 30);
  await ana.ok(G, { k: "set", id: u, d: { pts: 9999 } }); assert.equal((await ana.ent(G, u)).pts, 500);
});

test("prazo vence sozinho: alarme avisa e o rodízio segue mesmo sem concluir", async () => {
  const t = id("t");
  bia.ev = [];
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Vence já", prazo: Date.now() + 1500, resp: [bia.eu.id], lembretes: [0] } });
  await ate(() => bia.ev.some((e) => e.t === "aviso" && e.n.kind === "atrasada" && e.n.body === "Vence já"), 8000);
  // tarefa diária vencida há 13 h e nunca concluída: a vez do próximo nasce sozinha
  const v = id("t");
  await ana.ok(G, { k: "new", type: "tarefa", id: v, d: { titulo: "Louça", prazo: Date.now() - 13 * 3600e3, roda: [ana.eu.id, bia.eu.id], recur: { u: "dia", n: 1, tzo: 180 } } });
  const px = await ate(async () => (await ana.ent(G, v)).prox); const d = await ana.ent(G, px);
  assert.deepEqual(d.resp, [bia.eu.id]); assert.equal(d.status, "pendente"); assert.equal((await ana.ent(G, v)).status, "pendente");
});

test("pastas: ciclos, acesso restrito e entrada/saída de visibilidade", async () => {
  const p1 = id("g"), p2 = id("g"), t = id("t"), c = id("c");
  await ana.ok(G, { k: "new", type: "pasta", id: p1, d: { nome: "Casa" } }, { k: "new", type: "pasta", id: p2, d: { nome: "Presentes", pai: p1 } });
  await ana.nega(G, { k: "set", id: p1, d: { pai: p2 } }, /dentro dela mesma/);
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Presente surpresa do Caio", pasta: p2 } }, { k: "new", type: "comentario", id: c, d: { tarefa: t, texto: "segredo" } });
  assert.ok(await caio.ent(G, t));
  const s0 = (await caio.sync(G)).seq;
  await ana.ok(G, { k: "set", id: p2, d: { ver: "lista", lista: [bia.eu.id] } });
  for (const x of [p2, t, c]) assert.equal(await caio.ent(G, x), undefined);
  const parcial = await caio.sync(G, s0);
  assert.ok(parcial.e.find((e) => e.id === t).x && parcial.e.find((e) => e.id === c).x, "quem perdeu acesso recebe a remoção");
  assert.ok(!JSON.stringify(parcial).includes("segredo") && !JSON.stringify(parcial).includes("surpresa"));
  await caio.nega(G, { k: "set", id: t, d: { titulo: "achei" } });
  await caio.nega(G, { k: "new", type: "comentario", id: id("c"), d: { tarefa: t, texto: "oi" } });
  assert.deepEqual((await caio.api("GET", `/api/e/${G}/buscar?q=segredo`)).d, []);
  assert.equal((await bia.api("GET", `/api/e/${G}/buscar?q=SEGREDO`)).d.length, 1);
  assert.ok(await bia.ent(G, t));
  await ana.ok(G, { k: "del", id: p1 });
  assert.ok((await ana.ent(G, t)).lixo, "tarefas da pasta excluída vão para a lixeira");
  await ana.ok(G, { k: "set", id: t, d: { lixo: false } }); assert.equal((await ana.ent(G, t)).pasta, null);
});

test("conversas: menção, resposta, reação, edição, fixar, leitura, digitando, apagar", async () => {
  const m1 = id("m"), m2 = id("m"); ana.ev = []; bia.ev = [];
  await ana.ok(G, { k: "new", type: "mensagem", id: m1, d: { canal: "geral", texto: "@bia compra pão?", men: [bia.eu.id] } });
  await bia.evento((e) => e.t === "aviso" && e.n.kind === "mencao");
  assert.ok(!bia.ev.some((e) => e.t === "aviso" && e.n.kind === "mensagem"), "menção não avisa duas vezes");
  await bia.ok(G, { k: "new", type: "mensagem", id: m2, d: { canal: "geral", texto: "compro", resp: m1 } }, { k: "react", id: m1, emoji: "👍", on: true }, { k: "read", ch: "geral", at: Date.now() });
  await bia.ok(G, { k: "react", id: m1, emoji: "👍", on: true });
  assert.deepEqual((await ana.ent(G, m1)).rx, { "👍": [bia.eu.id] });
  await ana.nega(G, { k: "set", id: m2, d: { texto: "falsificado" } }, /quem escreveu/);
  await caio.nega(G, { k: "set", id: m1, d: { fixada: true } }, /moderadores/);
  await bia.ok(G, { k: "set", id: m1, d: { fixada: true } });
  bia.w.send(JSON.stringify({ t: "dig", s: G, c: "geral" })); await ana.evento((e) => e.t === "dig" && e.u === bia.eu.id);
  await bia.ok(G, { k: "del", id: m2 }); const ap = await ana.ent(G, m2); assert.ok(ap.apagada); assert.equal(ap.texto, "");
  assert.ok((await ana.ent(G, `l_geral_${bia.eu.id}`)).at);
  const cn = id("n"); await caio.nega(G, { k: "new", type: "canal", id: cn, d: { nome: "x" } }); await bia.ok(G, { k: "new", type: "canal", id: cn, d: { nome: "Compras" } });
  await bia.nega(G, { k: "del", id: "geral" });
});

test("conversa privada só existe para as duas pessoas", async () => {
  const p = (await ana.api("POST", "/api/conversas", { usuario: "bia" })).d.id;
  assert.equal((await bia.api("POST", "/api/conversas", { usuario: "ana" })).d.id, p, "mesma conversa dos dois lados");
  await ana.ok(p, { k: "new", type: "mensagem", id: id("m"), d: { canal: "geral", texto: "só nós" } });
  assert.equal((await bia.sync(p)).e.filter((e) => e.type === "mensagem").length, 1);
  assert.equal((await caio.ops(p, { k: "read", ch: "geral", at: 1 })).s, 403); assert.equal((await caio.api("GET", `/api/e/${p}/historico`)).s, 403);
  await bia.nega(p, { k: "del", id: ana.eu.id });
});

test("push real cifrado chega com o app fechado; respeita silêncio, grupo silenciado e inscrição morta", async () => {
  const ec = createECDH("prime256v1"); ec.generateKeys(); const auth = randomBytes(16);
  const d = { endpoint: "http://127.0.0.1:8899/push", p256dh: ec.getPublicKey().toString("base64url"), auth: auth.toString("base64url") };
  assert.equal((await caio.api("POST", "/api/push", { tipo: "web", d: { ...d, endpoint: "https://interno.exemplo.com/x" } })).s, 400);
  assert.equal((await caio.api("POST", "/api/push", { tipo: "web", d })).s, 200);
  await caio.api("POST", "/api/push", { tipo: "fcm", d: { token: "aparelho-1" } });
  pushes = []; fcm = [];
  const msg = (t) => ana.ok(G, { k: "new", type: "mensagem", id: id("m"), d: { canal: "geral", texto: t } });
  await msg("Chegou?"); await ate(() => pushes.length && fcm.length);
  const claro = JSON.parse(ece.decrypt(pushes[0].b, { version: "aes128gcm", privateKey: ec, authSecret: auth }).toString());
  assert.equal(claro.title, "Família"); assert.equal(claro.body, "Ana: Chegou?"); assert.equal(claro.url, `/e/${G}/c/geral`);
  assert.match(pushes[0].h.authorization, /^vapid t=.+, k=.+/);
  assert.equal(fcm[0].b.message.token, "aparelho-1"); assert.equal(fcm[0].b.message.android.notification.channel_id, "c_11"); assert.equal(fcm[0].h.authorization, "Bearer fcm-ok");
  await caio.api("POST", "/api/push", { tipo: "web", d: { ...d, endpoint: "http://127.0.0.1:8899/morto" } });
  const mortos = () => falso.mortos ?? 0; await msg("limpa"); await ate(() => mortos() === 1); await espera(300); await msg("de novo"); await espera(500); assert.equal(mortos(), 1, "inscrição morta é apagada");
  pushes = [];
  await caio.api("PATCH", "/api/prefs", { silenciados: { [G]: Date.now() + 1e7 } }); await msg("shh"); await espera(500); assert.equal(pushes.length, 0);
  await caio.api("PATCH", "/api/prefs", { silenciados: {}, silencioso: { ligado: true, de: 0, ate: 1440 } }); await msg("shh2"); await espera(500); assert.equal(pushes.length, 0);
  await caio.api("PATCH", "/api/prefs", { silencioso: { ligado: false, de: 0, ate: 0 }, grupos: { [G]: "mencoes" } }); await msg("shh3"); await espera(500); assert.equal(pushes.length, 0);
  await caio.api("PATCH", "/api/prefs", { grupos: {} }); await caio.ws(); await msg("com app aberto"); await espera(500); assert.equal(pushes.length, 0, "app na tela não recebe push");
  caio.w.close();
});

test("presença: online, offline, e só para quem divide um grupo", async () => {
  ana.ev = []; await caio.ws(); await ana.evento((e) => e.t === "pres" && e.u === caio.eu.id && e.p.on);
  assert.equal((await ana.api("POST", "/api/presenca", { ids: [caio.eu.id, davi.eu.id] })).d[caio.eu.id].on, true);
  assert.equal((await ana.api("POST", "/api/presenca", { ids: [davi.eu.id] })).d[davi.eu.id], undefined);
  caio.w.close(); await ana.evento((e) => e.t === "pres" && e.u === caio.eu.id && !e.p.on);
});

test("saída, remoção e exclusão de conta limpam tudo", async () => {
  const t = id("t");
  await ana.ok(G, { k: "new", type: "tarefa", id: t, d: { titulo: "Roda", prazo: Date.now() + 9e8, roda: [caio.eu.id, bia.eu.id], recur: { u: "dia", n: 1, tzo: 180 } } });
  await ana.ok(G, { k: "del", id: caio.eu.id });
  const d = await ana.ent(G, t); assert.deepEqual(d.roda, [bia.eu.id]); assert.deepEqual(d.resp, [bia.eu.id]);
  assert.equal(await caio.sync(G), undefined); assert.equal((await caio.ops(G, { k: "read", ch: "geral", at: 1 })).s, 403);
  assert.equal((await ana.api("POST", "/api/eu/excluir", { senha: "errada" })).s, 403);
  assert.equal((await ana.api("POST", "/api/eu/excluir", { senha: "senha-forte-1" })).s, 200);
  assert.equal((await ana.api("GET", "/api/inicio")).s, 401);
  const s = await bia.sync(G); assert.equal(s.e.find((e) => e.id === bia.eu.id).d.papel, "dono", "posse passa adiante");
  assert.equal(s.e.find((e) => e.id === ana.eu.id).d.nome, "Conta excluída"); assert.ok(!JSON.stringify(s).includes('"nome":"Ana"'));
  assert.equal((await req("POST", "/api/auth/entrar", { email: "ana@teste.com", senha: "senha-forte-1" })).s, 401);
  assert.equal((await bia.api("DELETE", `/api/e/${G}`)).s, 200); assert.equal(await bia.sync(G), undefined);
});
