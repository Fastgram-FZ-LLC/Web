// Смайлики Windows 11 (public/emoji) — заранее и навсегда в браузере.
//
// При первом открытии сайта (пока человек входит) в фоне скачиваем все
// картинки смайликов по списку public/emoji/manifest.json и кладём в Cache
// Storage. Дальше их отдаёт сервис-воркер (public/emoji-sw.js) прямо оттуда,
// без сети. Хранилище отдельное: выход из аккаунта его не трогает. Новая версия
// набора (другой manifest.version) скачивается заново, старая удаляется.

const BASE = process.env.PUBLIC_URL || "";
const CACHE_PREFIX = "fg-emoji-";
const PARALLEL = 2; // одновременных загрузок — не забивать сеть входу и сокету

const idle = () =>
    new Promise((resolve) => {
        if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), {timeout: 2000});
        else setTimeout(resolve, 200);
    });

async function fillCache() {
    const manifest = await fetch(`${BASE}/emoji/manifest.json`, {cache: "no-cache"}).then((r) => {
        if (!r.ok) throw new Error(`manifest: ${r.status}`);
        return r.json();
    });
    const name = CACHE_PREFIX + manifest.version;
    const cache = await caches.open(name);
    const have = new Set((await cache.keys()).map((req) => new URL(req.url).pathname));
    const pathOf = (file) => `${BASE}/emoji/${file}`;
    // Картинки склеены в несколько pack-файлов (по ~1,5 МБ): скачать 5 файлов
    // намного быстрее, чем 3000 по одному. Качаем только паки, где чего-то нет.
    const packs = manifest.packs.filter((pack) => pack.entries.some(([file]) => !have.has(pathOf(file))));

    let next = 0;
    let failed = 0;
    let downloaded = 0;
    const worker = async () => {
        while (next < packs.length) {
            const pack = packs[next++];
            try {
                const response = await fetch(pathOf(pack.file));
                if (!response.ok) throw new Error(`${pack.file}: ${response.status}`);
                const bytes = await response.arrayBuffer();
                for (const [file, offset, length] of pack.entries) {
                    if (have.has(pathOf(file))) continue;
                    const body = new Blob([bytes.slice(offset, offset + length)], {type: "image/webp"});
                    await cache.put(pathOf(file), new Response(body, {
                        headers: {"Content-Type": "image/webp", "Content-Length": String(length)},
                    }));
                    downloaded++;
                }
            } catch {
                failed++;
            }
            await idle(); // уступаем браузеру между паками — вход и интерфейс не подтормаживают
        }
    };
    await Promise.all(Array.from({length: PARALLEL}, worker));

    // новый набор скачан целиком — старые версии больше не нужны
    if (failed === 0) {
        const old = (await caches.keys()).filter((k) => k.startsWith(CACHE_PREFIX) && k !== name);
        await Promise.all(old.map((k) => caches.delete(k)));
    }
    return {version: manifest.version, downloaded, failed};
}

// Просим браузер не стирать хранилище при нехватке места. Chrome/Edge решают
// сами, без окна; Firefox спросил бы человека — там не просим.
async function askPersistent() {
    try {
        if (!navigator.storage?.persist || !navigator.userAgentData) return;
        if (!(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch {
        // не страшно: кеш всё равно работает
    }
}

let started = null;

export function startEmojiCache() {
    if (started) return started;
    if (!("caches" in window) || !("serviceWorker" in navigator) || !window.isSecureContext) {
        started = Promise.resolve(null); // без них остаётся обычный кеш браузера
        return started;
    }
    started = (async () => {
        await navigator.serviceWorker.register(`${BASE}/emoji-sw.js`).catch(() => {});
        await idle(); // сначала — загрузка самого сайта
        askPersistent();
        return fillCache();
    })().catch((err) => {
        started = null; // попробуем при следующем запуске
        console.warn("emoji cache:", err);
        return null;
    });
    return started;
}
