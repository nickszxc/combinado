let db: Promise<IDBDatabase> | null = null;
const abrir = () => (db ??= new Promise((ok, erro) => {
  const r = indexedDB.open("combinado", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("kv");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => erro(r.error);
}));
async function tx<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const s = (await abrir()).transaction("kv", modo).objectStore("kv");
  return new Promise((ok, erro) => { const r = f(s); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
}
export const kv = {
  ler: async (k: string) => ((await tx("readonly", (s) => s.get(k))) as string | undefined) ?? null,
  gravar: async (k: string, v: string) => { await tx("readwrite", (s) => s.put(v, k)); },
  apagar: async (k: string) => { await tx("readwrite", (s) => s.delete(k)); },
  limpar: async () => { await tx("readwrite", (s) => s.clear()); },
};
export const cofre = {
  ler: async () => localStorage.getItem("combinado.token"),
  gravar: async (t: string) => localStorage.setItem("combinado.token", t),
  apagar: async () => { localStorage.removeItem("combinado.token"); navigator.serviceWorker?.controller?.postMessage("limpar"); },
};
