import {onWS, sendWS, isSessionReady} from "./Websocket";
import {getStoredPhoto, storePhoto, getPhotoAlias, setPhotoAlias} from "./PhotoStore";
import {base64ToBlob, dataUrlToBlob, holdUrl, releaseUrl} from "./PhotoBlobs";

// ===== Фото в сообщениях =====
// Отправляем сжатую копию (JPEG, длинная сторона до PHOTO_MAX_SIDE) и крошечное
// размытое превью (thumb): переписка приходит без содержимого фото
// (without_media), превью видно сразу, а само фото догружается запросом
// get_message_media, когда сообщение на экране.

export const PHOTO_MAX_COUNT = 10; // столько фото в одном сообщении принимает сервер
const PHOTO_MAX_SIDE = 1280;
const PHOTO_QUALITY = 0.8;
const THUMB_SIDE = 32;
const THUMB_QUALITY = 0.5;
const PREVIEW_SIDE = 240;
const SMALL_SIDE = 480; // лёгкая версия для сетки в чате (полное — при открытии)
const SMALL_QUALITY = 0.72;

// То, что уходит на сервер: без нашего превью и служебного размера.
export function photoForUpload({preview, size, ...photo}) {
    return photo;
}

// Фото из сообщения: media.photos (новый вид) или media.photo (старый, один снимок).
export function messagePhotos(m) {
    const media = m?.contents?.media;
    if (!media || typeof media !== "object") return [];
    if (Array.isArray(media.photos) && media.photos.length) return media.photos.filter((p) => p && typeof p === "object");
    const photo = media.photo;
    if (photo && typeof photo === "object") {
        if (Array.isArray(photo.items) && photo.items.length) return photo.items.filter((p) => p && typeof p === "object");
        return [photo];
    }
    return [];
}

function canvasToBase64(canvas, quality) {
    return canvas.toDataURL("image/jpeg", quality).split(",")[1] || "";
}

async function decodeImage(file) {
    // createImageBitmap сам поворачивает снимок по EXIF (фото с телефона)
    if (typeof createImageBitmap === "function") {
        try {
            return await createImageBitmap(file, {imageOrientation: "from-image"});
        } catch (e) { /* ниже — через <img> */ }
    }
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.decoding = "async";
        img.src = url;
        await img.decode();
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function drawScaled(source, maxSide) {
    const w0 = source.width || source.naturalWidth;
    const h0 = source.height || source.naturalHeight;
    const k = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k));
    const h = Math.max(1, Math.round(h0 * k));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    // прозрачный PNG в JPEG — на тёмном фоне, а не на чёрном
    ctx.fillStyle = "#0b2a24";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    return canvas;
}

// Хеш содержимого фото — тот же, что считает сервер (sha256 по base64-строке,
// первые 32 символа): по нему сервер узнаёт фото, которое у него уже есть.
export async function photoHash(base64) {
    try {
        const bytes = new TextEncoder().encode(base64);
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
    } catch (e) {
        return null; // нет crypto.subtle (не https) — просто без дедупликации
    }
}

// Файл → то, что уходит на сервер: {data, mime, width, height, thumb, size}
export async function preparePhoto(file) {
    const source = await decodeImage(file);
    try {
        const canvas = drawScaled(source, PHOTO_MAX_SIDE);
        const data = canvasToBase64(canvas, PHOTO_QUALITY);
        const thumb = canvasToBase64(drawScaled(canvas, THUMB_SIDE), THUMB_QUALITY);
        // для ячеек сетки: в чате фото крошечное, тянуть все мегабайты ни к чему
        const small = Math.max(canvas.width, canvas.height) > SMALL_SIDE
            ? canvasToBase64(drawScaled(canvas, SMALL_SIDE), SMALL_QUALITY)
            : "";
        // превью для полосы над полем ввода (только у нас, на сервер не уходит)
        const preview = drawScaled(canvas, PREVIEW_SIDE).toDataURL("image/jpeg", 0.75);
        const hash = await photoHash(data);
        return {
            data,
            ...(hash ? {hash} : {}),
            mime: "image/jpeg",
            width: canvas.width,
            height: canvas.height,
            thumb,
            ...(small ? {small} : {}),
            preview,
            size: Math.round((data.length * 3) / 4),
        };
    } finally {
        source.close?.();
    }
}

export function isImageFile(file) {
    return Boolean(file && typeof file.type === "string" && file.type.startsWith("image/"));
}

// ----- фото, которые уже есть на сервере -----
// Хеши, про которые известно, что сервер их хранит: отправленные или полученные
// нами (из ответов сервера) и подтверждённые запросом photo_have.
const onServer = new Set();
let haveSupported = true; // старый сервер photo_have не знает — тогда не ждём ответа

export function markPhotoOnServer(hash) {
    if (hash) onServer.add(hash);
}

export function unmarkPhotoOnServer(hash) {
    onServer.delete(hash);
}

// после переподключения (возможно, к обновлённому серверу) пробуем снова
if (typeof window !== "undefined") window.addEventListener("fg:session-ready", () => { haveSupported = true; });

function askHave(hashes, timeoutMs = 1500) {
    return new Promise((resolve) => {
        const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            haveSupported = false;
            resolve([]);
        }, timeoutMs);
        off = onWS("photo_have", (payload) => {
            if (payload?.request_id !== requestId) return;
            clearTimeout(timer);
            off();
            haveSupported = true;
            resolve(payload.is_ok && Array.isArray(payload.have) ? payload.have : []);
        });
        sendWS({type: "photo_have", hashes, request_id: requestId, token: localStorage.getItem("DC1-DEVICE-TOKEN")});
    });
}

// Фото сообщения для отправки: те, что сервер уже хранит, уходят только с хешем
// (без содержимого), остальные — целиком. forceFull — сервер сказал, что чего-то
// не хватает: шлём всё.
export async function dedupePhotos(media, forceFull = false) {
    if (forceFull || !media || typeof media !== "object") return media;
    const items = Array.isArray(media.photos) ? media.photos : (media.photo ? [media.photo] : []);
    const unknown = items.filter((p) => p?.hash && p.data && !onServer.has(p.hash)).map((p) => p.hash);
    if (unknown.length && haveSupported && isSessionReady()) {
        try {
            (await askHave([...new Set(unknown)])).forEach(markPhotoOnServer);
        } catch (e) { /* без дедупликации */ }
    }
    const trim = (p) => (p?.hash && p.data && onServer.has(p.hash)
        ? (({data, small, ...rest}) => rest)(p)
        : p);
    const next = {...media};
    if (Array.isArray(next.photos)) next.photos = next.photos.map(trim);
    if (next.photo) next.photo = trim(next.photo);
    return next;
}

// ----- догрузка фото с сервера -----
const MAX_PARALLEL = 12;
const LOAD_RETRY_MS = [1500, 4000, 10000];
const CACHE_LIMIT = 200;
const cache = new Map(); // ключ → blob: URL (последние CACHE_LIMIT)
const inflight = new Map(); // ключ → Promise
const queue = [];
let running = 0;

// variant: "full" — само фото, "small" — лёгкая версия для сетки в чате.
// Если известен хеш содержимого — ключ по нему: одно и то же фото в разных
// сообщениях и чатах лежит в кеше один раз и не качается повторно.
const mediaKey = (chatId, messageId, index, variant = "full") => `${chatId}:${messageId}:${index}:${variant}`;
const baseKey = (chatId, messageId, index) => `${chatId}:${messageId}:${index}`;
const hashKey = (hash, variant = "full") => `h:${hash}:${variant}`;

export function cachedPhotoSrc(chatId, messageId, index, variant = "full", hash = null) {
    return cache.get(mediaKey(chatId, messageId, index, variant))
        ?? (hash ? cache.get(hashKey(hash, variant)) : null)
        // для плитки сойдёт и полное фото, если оно уже у нас (из любого чата)
        ?? (hash && variant === "small" ? cache.get(hashKey(hash, "full")) : null)
        ?? null;
}

// Фото, которое уже есть у нас (только что отправленное), — сразу в кэш.
export function rememberPhotoSrc(chatId, messageId, index, src, variant = "full", hash = null) {
    if (!src) return;
    // пришло как data: URL (base64) — дальше держим как Blob
    const blob = dataUrlToBlob(src);
    if (blob) src = URL.createObjectURL(blob);
    if (chatId != null) remember(mediaKey(chatId, messageId, index, variant), src);
    if (hash) {
        markPhotoOnServer(hash);
        remember(hashKey(hash, variant), src);
        if (blob) storePhoto(hash, variant, blob);
    }
}

function remember(key, src) {
    const old = cache.get(key);
    if (old !== undefined) {
        cache.delete(key);
        releaseUrl(old);
    }
    cache.set(key, src);
    holdUrl(src);
    if (cache.size > CACHE_LIMIT) {
        const oldest = cache.keys().next().value;
        const gone = cache.get(oldest);
        cache.delete(oldest);
        releaseUrl(gone);
    }
}

function jobDone() {
    running -= 1;
    pump();
}

function pump() {
    while (running < MAX_PARALLEL && queue.length) {
        // последним запрошенным — первое место: при открытии чата снизу — свежие фото
        const job = queue.pop();
        running += 1;
        job().finally(jobDone);
    }
}

function askMedia(chatId, messageId, index, variant, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            reject(new Error("get_message_media: no reply"));
        }, timeoutMs);
        off = onWS("get_message_media", (payload) => {
            if (payload?.chat_id !== chatId || payload?.message_id !== messageId || payload?.index !== index) return;
            // старый сервер variant не знает и не отвечает им — тогда это полное фото
            if ((payload?.variant ?? "full") !== variant) return;
            clearTimeout(timer);
            off();
            if (payload.is_ok && payload.data) {
                // base64 из ответа сразу превращаем в Blob
                const blob = base64ToBlob(payload.data, payload.mime || "image/jpeg");
                resolve({src: URL.createObjectURL(blob), blob, hash: payload.hash || null});
            }
            else reject(new Error(payload?.error || "Not found"));
        });
        sendWS({
            type: "get_message_media",
            chat_id: chatId,
            message_id: messageId,
            index,
            variant,
            token: localStorage.getItem("DC1-DEVICE-TOKEN"),
        });
    });
}

// Фото сообщения (data: URL): память → кеш устройства по хешу → сервер.
// Повторные запросы того же фото ждут первый.
export function loadPhoto(chatId, messageId, index, variant = "full", hash = null) {
    const key = mediaKey(chatId, messageId, index, variant);
    const hit = cachedPhotoSrc(chatId, messageId, index, variant, hash);
    if (hit) return Promise.resolve(hit);
    if (inflight.has(key)) return inflight.get(key);
    // то же фото (по хешу) уже грузится для другого сообщения — ждём его, а не качаем второй раз
    const hk = hash ? hashKey(hash, variant) : null;
    if (hk && inflight.has(hk)) return inflight.get(hk);
    const promise = (async () => {
        // у старых сообщений хеша в переписке нет — вспоминаем, какой он был
        if (!hash) hash = await getPhotoAlias(baseKey(chatId, messageId, index));
        if (hash) {
            const stored = (await getStoredPhoto(hash, variant))
                || (variant === "small" ? await getStoredPhoto(hash, "full") : null);
            if (stored) {
                remember(key, stored);
                remember(hashKey(hash, variant), stored);
                return stored;
            }
        }
        return new Promise((resolve, reject) => {
            queue.push(async () => {
                // Только что отправленное сервер мог ещё не дописать в базу, а связь —
                // оборваться посреди ответа: пробуем ещё несколько раз, с паузами
                let lastError = null;
                for (let attempt = 0; attempt <= LOAD_RETRY_MS.length; attempt++) {
                    if (attempt > 0) await new Promise((r) => setTimeout(r, LOAD_RETRY_MS[attempt - 1]));
                    if (!isSessionReady()) await waitSession();
                    try {
                        const got = await askMedia(chatId, messageId, index, variant, attempt === 0 ? 15000 : 30000);
                        remember(key, got.src);
                        const h = got.hash || hash;
                        if (h) {
                            markPhotoOnServer(h);
                            setPhotoAlias(baseKey(chatId, messageId, index), h);
                            remember(hashKey(h, variant), got.src);
                            storePhoto(h, variant, got.blob);
                        }
                        resolve(got.src);
                        return;
                    } catch (e) {
                        lastError = e;
                    }
                }
                reject(lastError);
            });
            pump();
        });
    })().finally(() => {
        inflight.delete(key);
        if (hk) inflight.delete(hk);
    });
    inflight.set(key, promise);
    if (hk) inflight.set(hk, promise);
    return promise;
}

function waitSession() {
    return new Promise((resolve) => {
        const done = () => {
            window.removeEventListener("fg:session-ready", done);
            resolve();
        };
        window.addEventListener("fg:session-ready", done);
    });
}

// Перед записью в кэш браузера: без содержимого фото и голосовых (мегабайты
// base64), только описание и превью — как приходит с сервера (without_media).
export function withoutMediaData(messages) {
    if (!Array.isArray(messages)) return messages;
    let changed = false;
    const out = messages.map((m) => {
        const media = m?.contents?.media;
        if (!media || typeof media !== "object") return m;
        const strip = (item) => (item && typeof item === "object" && "data" in item
            ? (({data, small, ...rest}) => ({...rest, data_omitted: true}))(item)
            : item);
        const next = {...media};
        if (next.photo) next.photo = strip(next.photo);
        if (next.voice) next.voice = strip(next.voice);
        if (Array.isArray(next.photos)) next.photos = next.photos.map(strip);
        changed = true;
        return {...m, contents: {...m.contents, media: next}};
    });
    return changed ? out : messages;
}
