// LULLU DIARY offline cache. Bump CACHE_NAME whenever index.html changes.
const CACHE_NAME = "lullu-diary-apple-v4";
const APP_SHELL = [
  "./", "./index.html", "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png",
  "./icons/icon-512-maskable.png", "./icons/apple-touch-icon.png"
];
// Outside scripts used by the app (bill photo OCR and PDF export)
const CDN_FILES = [
  "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    for (const url of CDN_FILES) {
      try {
        const res = await fetch(url, { mode: "no-cors" });
        await cache.put(url, res);
      } catch (e) { /* offline during install: the file is cached on the next online visit */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith("lullu-diary-") && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const sameOrigin = new URL(req.url).origin === self.location.origin;
  const isCdn = CDN_FILES.includes(req.url);
  if (!sameOrigin && !isCdn) return;

  // Opening the app: use the saved page at once (works offline); refresh it in the background when online.
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match("./index.html");
      if (cached) {
        event.waitUntil(fetch(req).then(r => { if (r.ok) cache.put("./index.html", r.clone()); }).catch(() => {}));
        return cached;
      }
      try { return await fetch(req); }
      catch (e) { return new Response("LULLU DIARY: internet needed for the first open.", { status: 503 }); }
    })());
    return;
  }

  // Other files: saved copy first, otherwise fetch and save it.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
      return res;
    } catch (e) {
      return cached || Response.error();
    }
  })());
});
