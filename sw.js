/* Service worker: rende disponibile OFFLINE la pagina e le librerie CDN.
   I file del modello (huggingface.co) sono gestiti e cachati direttamente
   da transformers.js nella Cache API del browser — qui li lasciamo passare
   per non duplicare centinaia di MB. */

const SHELL_CACHE = "trad-shell-v1";
const RUNTIME_CACHE = "trad-runtime-v1";
const SHELL = ["./", "./index.html", "./sw.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => ![SHELL_CACHE, RUNTIME_CACHE].includes(k)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // Modello: lascia gestire a transformers.js (ha la sua cache)
  if (url.hostname.includes("huggingface.co") || url.hostname.includes("hf.co")) return;

  // Shell locale: cache-first
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(SHELL_CACHE).then((c) => c.put(e.request, copy));
        return res;
      }))
    );
    return;
  }

  // CDN (transformers.js, onnxruntime .wasm, pinyin-pro): cache-first runtime
  if (url.hostname.includes("jsdelivr.net")) {
    e.respondWith(
      caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }))
    );
  }
});
