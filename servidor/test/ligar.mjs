// Sobe um servidor limpo e fica no ar: node test/ligar.mjs 8800
import { subir } from "./subir.mjs";
const s = await subir(Number(process.argv[2] ?? 8800)); console.log("NO AR " + s.base);
process.on("SIGTERM", () => { s.fechar(); process.exit(); }); setInterval(() => {}, 1e9);
