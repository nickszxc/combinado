export async function salvarTexto(nome: string, texto: string) {
  const u = URL.createObjectURL(new Blob([texto], { type: "application/json" })), a = document.createElement("a");
  a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
export const lerTexto = async (uri: string) => (await fetch(uri)).text();
