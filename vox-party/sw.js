// Cache only VOX assets. Room status must always come from the current server.
const prefix = "vox-party-v";
const cacheName = prefix + "2";
const root = new URL("./", self.location.href);
const assets = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "public/icon.svg",
  "bundle/app.css",
  "bundle/app.js?v=rooms1",
  "bundle/hero.webp",
  "bundle/noto.woff2",
  "bundle/montserrat-latin-800-normal.woff2",
  "bundle/montserrat-latin-900-italic.woff2",
  "public/avatar.webp",
  ...Array.from({ length: 6 }, (_, i) => "public/" + i + ".webp"),
  ...Array.from({ length: 16 }, (_, i) => "public/s" + i + ".mp3"),
].map((file) => new URL(file, root).href);
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(cacheName).then((c) => c.addAll(assets))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !assets.includes(req.url)) return;
  event.respondWith(
    fetch(req).catch(async () => (await caches.match(req)) || Response.error()),
  );
});
