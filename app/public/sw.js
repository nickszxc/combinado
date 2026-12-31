// Abre o app sem internet e mostra os avisos com ele fechado.
const CASCA = "casca-v1";
self.addEventListener("install", (e) => e.waitUntil(caches.open(CASCA).then((c) => c.add(new Request("/", { cache: "reload" }))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (/^\/(auth|ws)/.test(u.pathname) || (u.pathname.startsWith("/api/") && !u.pathname.startsWith("/api/fotos/") && !u.pathname.startsWith("/api/arquivos/"))) return;
  if (e.request.mode === "navigate") { // página: rede primeiro, cópia guardada se não houver internet
    e.respondWith(fetch(e.request).then((r) => { if (r.ok && r.headers.get("content-type")?.includes("html")) { const k = r.clone(); caches.open(CASCA).then((c) => c.put("/", k)); } return r; }).catch(() => caches.match("/")));
    return;
  }
  if (e.request.headers.has("range")) return;
  // Arquivos do app têm nome único por versão; fotos e anexos nunca mudam depois de enviados.
  const chave = u.origin + u.pathname;
  e.respondWith(caches.match(chave).then((r) => r || fetch(e.request).then((n) => { if (n.ok && n.type === "basic" && u.pathname !== "/sw.js" && !u.searchParams.has("baixar")) { const k = n.clone(); caches.open(CASCA).then((c) => c.put(chave, k)); } return n; })));
});
self.addEventListener("message", (e) => { if (e.data === "limpar") e.waitUntil(caches.open(CASCA).then(async (c) => { for (const r of await c.keys()) if (new URL(r.url).pathname.startsWith("/api/")) await c.delete(r); })); });
self.addEventListener("push", (e) => {
  const d = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(d.title ?? "Combinado", { body: d.body, icon: "/icone-192.png", badge: "/aviso.png", tag: d.tag, renotify: !!d.tag, silent: d.som === false && d.vibrar === false, vibrate: d.vibrar === false ? [] : [180, 90, 180], data: { url: d.url ?? "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close(); const url = e.notification.data?.url ?? "/";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => { const c = l[0]; if (c) { c.postMessage({ abrir: url }); return c.focus(); } return clients.openWindow(url); }));
});
