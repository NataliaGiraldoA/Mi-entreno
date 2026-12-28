const cacheName = "mi-entreno-shell-v10";
const shell = ["/", "/app.js?v=cuadriceps-gluteos", "/style.css?v=rutina-optimizada",
  "/register-pwa.js", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    for (const path of shell) {
      const response = await fetch(path, { redirect: "error", cache: "reload" });
      if (!response.ok) throw new Error("No se pudo cargar " + path);
      await cache.put(path, response);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("mi-entreno-shell-") && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin ||
      !shell.includes(url.pathname + url.search)) return;
  // Preserve sign-in redirects. Use the shell cache only when the network fails.
  event.respondWith(fetch(event.request).catch(async () =>
    (await caches.match(url.pathname + url.search)) || Response.error()));
});
