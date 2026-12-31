import Storage from "expo-sqlite/kv-store";
import * as SecureStore from "expo-secure-store";
/** Cache permanente no celular (SQLite). O token de acesso fica no cofre do sistema. */
export const kv = {
  ler: async (k: string) => (await Storage.getItem(k)) ?? null,
  gravar: async (k: string, v: string) => { await Storage.setItem(k, v); },
  apagar: async (k: string) => { await Storage.removeItem(k); },
  limpar: async () => { await Storage.clear(); },
};
export const cofre = {
  ler: () => SecureStore.getItemAsync("token"),
  gravar: (t: string) => SecureStore.setItemAsync("token", t),
  apagar: () => SecureStore.deleteItemAsync("token"),
};
