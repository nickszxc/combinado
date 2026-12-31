import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
/** Sobe um servidor limpo (banco vazio) numa porta e devolve o endereço. */
export async function subir(porta, vars = {}) {
  const dir = mkdtempSync(join(tmpdir(), "comb-"));
  const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };
  const envFile = join(dir, "vars.env");
  writeFileSync(envFile, Object.entries(vars).map(([k, v]) => `${k}='${v}'`).join("\n"));
  const p = spawn("npx", ["wrangler", "dev", "--port", String(porta), "--ip", "127.0.0.1", "--persist-to", dir, "--env-file", envFile, "--inspector-port", String(porta + 1000), "--show-interactive-dev-session=false"], { env, detached: true });
  let log = "";
  p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${porta}`;
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + "/api/config")).ok) return { base, log: () => log, fechar: () => { try { process.kill(-p.pid); } catch {} } }; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("servidor não subiu:\n" + log);
}
