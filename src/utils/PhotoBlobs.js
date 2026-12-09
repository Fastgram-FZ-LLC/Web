// Фото в браузере живут как Blob (blob: URL), а не как base64-строки: сервер шлёт
// base64 в ответе, но сразу после получения оно превращается в Blob. Так фото не
// раздувает память строками (+33%), не кодируется заново при каждом показе, а в
// кеше устройства (IndexedDB) лежит двоичным файлом.

export function base64ToBlob(base64, mime = "image/jpeg") {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], {type: mime});
}

// data:image/jpeg;base64,... → Blob (или null, если это не data: URL)
export function dataUrlToBlob(src) {
    const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(src || "");
    if (!match || !match[2]) return null;
    return base64ToBlob(match[3], match[1] || "image/jpeg");
}

// Сколько кеш-записей держат blob: URL; когда не держит никто — отпускаем память
// (с задержкой: картинка на экране может ещё показываться).
const refs = new Map();
const REVOKE_DELAY_MS = 60000;

export function holdUrl(url) {
    if (typeof url === "string" && url.startsWith("blob:")) refs.set(url, (refs.get(url) || 0) + 1);
}

export function releaseUrl(url) {
    if (typeof url !== "string" || !url.startsWith("blob:") || !refs.has(url)) return;
    const left = refs.get(url) - 1;
    if (left > 0) {
        refs.set(url, left);
        return;
    }
    refs.set(url, 0);
    setTimeout(() => {
        if (refs.get(url) === 0) {
            refs.delete(url);
            URL.revokeObjectURL(url);
        }
    }, REVOKE_DELAY_MS);
}

// Фото-объект из сообщения (с base64 в data/small) → blob: URL; на объект один раз.
const byPhoto = new WeakMap();
const Registry = typeof window !== "undefined" ? window.FinalizationRegistry : null;
const registry = Registry ? new Registry((urls) => urls.forEach((u) => URL.revokeObjectURL(u))) : null;

export function photoBlobUrl(photo, field, mime) {
    const base64 = photo?.[field];
    if (!base64) return null;
    let urls = byPhoto.get(photo);
    if (!urls) {
        urls = {};
        byPhoto.set(photo, urls);
    }
    if (!urls[field] || urls[field].source !== base64) {
        const url = URL.createObjectURL(base64ToBlob(base64, mime));
        urls[field] = {url, source: base64};
        registry?.register(photo, [url]);
    }
    return urls[field].url;
}
