// Сервис-воркер смайликов Windows 11: картинки из /emoji/ отдаёт из хранилища
// браузера (Cache Storage), куда их заранее скачивает src/utils/EmojiCache.js.
// Хранилище — отдельное, при выходе из аккаунта не очищается.
// Всё остальное (страницы, API, сокет) воркер не трогает.
// Он же показывает уведомления о новых сообщениях (Web Push, внизу файла).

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

// ===== Уведомления (Web Push) =====
// Сервер шлёт пуш без содержимого — показываем всегда одно и то же, текст
// сообщения в уведомление не попадает. Пока сайт открыт, сервер пушей не шлёт
// (сообщения и так видны), поэтому показываем каждый пришедший: браузер
// требует показать уведомление на каждый пуш.
self.addEventListener("push", (event) => {
    event.waitUntil((async () => {
        await self.registration.showNotification("Fastgram", {
            body: "You have a new message",
            icon: new URL("notification-icon.png", self.registration.scope).href,
            badge: new URL("notification-icon.png", self.registration.scope).href,
            tag: "fg-new-message", // новые не копятся стопкой, а заменяют прежнее
            renotify: true,
        });
    })());
});

// Нажали на уведомление — открываем сайт (или переключаемся на открытую вкладку)
self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    event.waitUntil((async () => {
        const appUrl = new URL("a", self.registration.scope).href;
        const windows = await self.clients.matchAll({type: "window", includeUncontrolled: true});
        const open = windows.find((c) => c.url.startsWith(self.registration.scope));
        if (open) {
            await open.focus();
            return;
        }
        await self.clients.openWindow(appUrl);
    })());
});
