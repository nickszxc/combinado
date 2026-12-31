import { File, UploadType } from "expo-file-system";
import { cabecalhos, ErroApi, SERVIDOR } from "./base";
/** No celular o arquivo vai direto do disco, sem passar inteiro pela memória do app. */
export async function subirBytes(rota: string, uri: string, mime: string, metodo: "POST" | "PUT" = "POST") {
  const r = await new File(uri).upload(SERVIDOR + rota, { httpMethod: metodo, uploadType: UploadType.BINARY_CONTENT, headers: { ...cabecalhos(), "Content-Type": mime } })
    .catch(() => { throw new ErroApi(0, "Sem conexão. Arquivos só podem ser enviados com internet."); });
  let d: any = null; try { d = JSON.parse(r.body); } catch {}
  if (r.status >= 300) throw new ErroApi(r.status, d?.erro ?? "O arquivo não foi enviado. Tente de novo.");
  return d;
}
