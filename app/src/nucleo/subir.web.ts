import { api } from "./base";
export async function subirBytes(rota: string, uri: string, mime: string, metodo: "POST" | "PUT" = "POST") {
  return api(metodo, rota, undefined, { tipo: mime, dados: await (await fetch(uri)).blob() });
}
