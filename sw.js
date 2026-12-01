// Rummi Duo offline support: the app's own files are fetched fresh when online (so updates
// arrive) and come from the cache when offline. The game itself always syncs via Firebase.
// It only controls this app's own folder, so it never touches other apps on the same site.
const CACHE = "rummiduo-v10";
const FILES = ["./", "index.html", "rules.js", "ai.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-180.png"];
const CACHEABLE = url => url.origin === location.origin || url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com"
  || (url.host === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/"));

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("rummiduo-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (!CACHEABLE(url)) return;
  if (url.origin === location.origin) {
    // Network first for our own files, so a new version comes through.
    // no-cache: always ask the server whether there is a newer version (GitHub otherwise allows 10 min of caching).
    e.respondWith(fetch(req, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html"))));
    return;
  }
  // Fonts and the Firebase library: cache first.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
