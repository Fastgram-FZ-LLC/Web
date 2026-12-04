// Сервис-воркер смайликов Windows 11: картинки из /emoji/ отдаёт из хранилища
// браузера (Cache Storage), куда их заранее скачивает src/utils/EmojiCache.js.
// Хранилище — отдельное, при выходе из аккаунта не очищается.
// Всё остальное (страницы, API, сокет) воркер не трогает.

const CACHE_PREFIX = "fg-emoji-";
const EMOJI_PATH = new URL("emoji/", self.registration.scope).pathname;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || !url.pathname.startsWith(EMOJI_PATH)) return;
    if (!url.pathname.endsWith(".webp")) return; // manifest.json — всегда из сети

    event.respondWith((async () => {
        const keys = (await caches.keys()).filter((k) => k.startsWith(CACHE_PREFIX));
        for (const key of keys.reverse()) {
            const hit = await (await caches.open(key)).match(url.pathname);
            if (hit) return hit;
        }
        return fetch(request);
    })());
});
