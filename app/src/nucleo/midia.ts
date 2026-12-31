import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";
import { subirBytes } from "./subir";
import { loja } from "./loja";
import type { Arq, Ent } from "./tipos";
export interface Local { uri: string; nome: string; mime: string; larg?: number; alt?: number; dur?: number }

async function encolher(uri: string, w: number, h: number, max: number, q = 0.8): Promise<Local> {
  const c = ImageManipulator.manipulate(uri), k = Math.max(w, h);
  if (k > max) c.resize(w >= h ? { width: max } : { height: max });
  const r = await (await c.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: q });
  return { uri: r.uri, nome: `foto-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.jpg`, mime: "image/jpeg", larg: r.width, alt: r.height };
}
export async function foto(origem: "camera" | "galeria", o: { video?: boolean; quadrada?: boolean } = {}): Promise<Local | null> {
  if (origem === "camera") { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) throw new Error("Libere a câmera nas configurações do celular para tirar a foto."); }
  const op: ImagePicker.ImagePickerOptions = { mediaTypes: o.video ? ["images", "videos"] : ["images"], quality: 1, allowsEditing: !!o.quadrada && Platform.OS !== "web", aspect: [1, 1] };
  const r = origem === "camera" ? await ImagePicker.launchCameraAsync(op) : await ImagePicker.launchImageLibraryAsync(op);
  if (r.canceled) return null;
  const a = r.assets[0];
  if (a.type === "video") return { uri: a.uri, nome: a.fileName ?? "video.mp4", mime: a.mimeType ?? "video/mp4", larg: a.width, alt: a.height };
  return encolher(a.uri, a.width, a.height, o.quadrada ? 512 : 1600);
}
export async function documento(): Promise<Local | null> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, base64: false } as any);
  if (r.canceled) return null;
  const a = r.assets[0]; return { uri: a.uri, nome: a.name, mime: a.mimeType ?? "application/octet-stream" };
}
export async function enviarArquivo(s: string, f: Local, ref: { tarefa?: string; canal?: string; pasta?: string | null }): Promise<Ent<Arq>> {
  const q = new URLSearchParams({ nome: f.nome });
  for (const [k, v] of Object.entries({ ...ref, larg: f.larg, alt: f.alt, dur: f.dur })) if (v) q.set(k, String(v));
  const e = await subirBytes(`/api/e/${s}/arquivo?${q}`, f.uri, f.mime);
  loja.guardaArquivo(s, e); return e;
}
export async function trocarFoto(origem: "camera" | "galeria") {
  const f = await foto(origem, { quadrada: true }); if (!f) return false;
  loja.trocaEu((await subirBytes("/api/eu/foto", f.uri, f.mime, "PUT")).eu); return true;
}
