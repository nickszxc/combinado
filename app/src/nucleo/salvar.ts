import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
export async function salvarTexto(nome: string, texto: string) {
  const f = new File(Paths.cache, nome); if (f.exists) f.delete(); f.create(); f.write(texto);
  await Sharing.shareAsync(f.uri, { mimeType: "application/json", dialogTitle: "Guardar backup" });
}
export const lerTexto = async (uri: string) => new File(uri).text();
