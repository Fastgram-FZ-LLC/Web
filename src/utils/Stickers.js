// Стикеры: паки лежат на сервере; в сообщении только ссылка (pack_id, sticker_id),
// сам файл берётся запросом sticker-file и хранится в памяти страницы.
// Картинка идёт в <img> из blob-адреса, Lottie — как данные для lottie_light
// (в нём нет выражений: код из анимации не выполняется).
import {onWS, sendWS} from "./Websocket";

const SAFE_ID = /^[A-Za-z0-9_-]{1,48}$/;

function ask(type, extra, match, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            reject(new Error(`${type}: no reply`));
        }, timeoutMs);
        off = onWS(type, (payload) => {
            if (!match(payload)) return;
            clearTimeout(timer);
            off();
            resolve(payload);
        });
        sendWS({type, token: localStorage.getItem("DC1-DEVICE-TOKEN"), ...extra});
    });
}

export function messageSticker(message) {
    const sticker = message?.contents?.media?.sticker;
    return sticker && typeof sticker === "object" && SAFE_ID.test(String(sticker.pack_id || "")) && Number(sticker.sticker_id) > 0
        ? sticker
        : null;
}

let packsCache = null;
const packCache = new Map();

export async function fetchStickerPacks(force = false) {
    if (packsCache && !force) return packsCache;
    const res = await ask("sticker-packs", {}, () => true);
    if (!res?.is_ok) throw new Error(res?.error || "Could not load stickers");
    packsCache = (res.packs || []).filter((p) => p.installed && SAFE_ID.test(String(p.id)));
    return packsCache;
}

export async function fetchStickerPack(packId) {
    if (packCache.has(packId)) return packCache.get(packId);
    if (!SAFE_ID.test(String(packId))) throw new Error("Bad pack");
    const res = await ask("sticker-pack", {pack_id: packId}, (p) => p?.pack?.id === packId || p?.is_ok === false);
    if (!res?.is_ok) throw new Error(res?.error || "Could not load the pack");
    packCache.set(packId, res.pack);
    return res.pack;
}

const fileCache = new Map(); // "pack:id" -> Promise<{url?: string, data?: object}>

function bytesOf(base64) {
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return bytes;
}

// Что нужно показать: адрес картинки или разобранный Lottie.
export function loadStickerFile(packId, stickerId, format) {
    const key = `${packId}:${stickerId}`;
    if (!SAFE_ID.test(String(packId)) || !(Number(stickerId) > 0)) return Promise.reject(new Error("Bad sticker"));
    if (!fileCache.has(key)) {
        const job = ask("sticker-file", {pack_id: packId, sticker_id: Number(stickerId)},
            (p) => (String(p?.pack_id) === packId && Number(p?.sticker_id) === Number(stickerId)) || p?.is_ok === false)
            .then((res) => {
                if (!res?.is_ok) throw new Error(res?.error || "Sticker not found");
                const bytes = bytesOf(res.data);
                if (res.format === "lottie" || format === "lottie") {
                    return {data: JSON.parse(new TextDecoder().decode(bytes))};
                }
                // тип берём не у сервера, а по содержимому: только PNG или WebP
                const png = bytes[0] === 0x89 && bytes[1] === 0x50;
                return {url: URL.createObjectURL(new Blob([bytes], {type: png ? "image/png" : "image/webp"}))};
            });
        job.catch(() => fileCache.delete(key));
        fileCache.set(key, job);
    }
    return fileCache.get(key);
}
