import {onWS, sendWS, isSessionReady} from "./Websocket";

// ===== Фото в сообщениях =====
// Отправляем сжатую копию (JPEG, длинная сторона до PHOTO_MAX_SIDE) и крошечное
// размытое превью (thumb): переписка приходит без содержимого фото
// (without_media), превью видно сразу, а само фото догружается запросом
// get_message_media, когда сообщение на экране.

export const PHOTO_MAX_COUNT = 10; // столько фото в одном сообщении принимает сервер
const PHOTO_MAX_SIDE = 1600;
const PHOTO_QUALITY = 0.82;
const THUMB_SIDE = 32;
const THUMB_QUALITY = 0.5;
const PREVIEW_SIDE = 240;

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

// Файл → то, что уходит на сервер: {data, mime, width, height, thumb, size}
export async function preparePhoto(file) {
    const source = await decodeImage(file);
    try {
        const canvas = drawScaled(source, PHOTO_MAX_SIDE);
        const data = canvasToBase64(canvas, PHOTO_QUALITY);
        const thumb = canvasToBase64(drawScaled(canvas, THUMB_SIDE), THUMB_QUALITY);
        // превью для полосы над полем ввода (только у нас, на сервер не уходит)
        const preview = drawScaled(canvas, PREVIEW_SIDE).toDataURL("image/jpeg", 0.75);
        return {
            data,
            mime: "image/jpeg",
            width: canvas.width,
            height: canvas.height,
            thumb,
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

// ----- догрузка фото с сервера -----
const MAX_PARALLEL = 3;
const LOAD_RETRY_MS = [1500, 4000, 10000];
const CACHE_LIMIT = 120;
const cache = new Map(); // ключ → data: URL (последние CACHE_LIMIT)
const inflight = new Map(); // ключ → Promise
const queue = [];
let running = 0;

const mediaKey = (chatId, messageId, index) => `${chatId}:${messageId}:${index}`;

export function cachedPhotoSrc(chatId, messageId, index) {
    return cache.get(mediaKey(chatId, messageId, index)) ?? null;
}

// Фото, которое уже есть у нас (только что отправленное), — сразу в кэш.
export function rememberPhotoSrc(chatId, messageId, index, src) {
    if (chatId == null || !src) return;
    remember(mediaKey(chatId, messageId, index), src);
}

function remember(key, src) {
    cache.delete(key);
    cache.set(key, src);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
}

function jobDone() {
    running -= 1;
    pump();
}

function pump() {
    while (running < MAX_PARALLEL && queue.length) {
        const job = queue.shift();
        running += 1;
        job().finally(jobDone);
    }
}

function askMedia(chatId, messageId, index, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            reject(new Error("get_message_media: no reply"));
        }, timeoutMs);
        off = onWS("get_message_media", (payload) => {
            if (payload?.chat_id !== chatId || payload?.message_id !== messageId || payload?.index !== index) return;
            clearTimeout(timer);
            off();
            if (payload.is_ok && payload.data) resolve(`data:${payload.mime || "image/jpeg"};base64,${payload.data}`);
            else reject(new Error(payload?.error || "Not found"));
        });
        sendWS({
            type: "get_message_media",
            chat_id: chatId,
            message_id: messageId,
            index,
            token: localStorage.getItem("DC1-DEVICE-TOKEN"),
        });
    });
}

// Полное фото сообщения (data: URL). Повторные запросы того же фото ждут первый.
export function loadPhoto(chatId, messageId, index) {
    const key = mediaKey(chatId, messageId, index);
    const hit = cache.get(key);
    if (hit) return Promise.resolve(hit);
    if (inflight.has(key)) return inflight.get(key);
    const promise = new Promise((resolve, reject) => {
        queue.push(async () => {
            // Только что отправленное сервер мог ещё не дописать в базу, а связь —
            // оборваться посреди ответа: пробуем ещё несколько раз, с паузами
            let lastError = null;
            for (let attempt = 0; attempt <= LOAD_RETRY_MS.length; attempt++) {
                if (attempt > 0) await new Promise((r) => setTimeout(r, LOAD_RETRY_MS[attempt - 1]));
                if (!isSessionReady()) await waitSession();
                try {
                    const src = await askMedia(chatId, messageId, index, attempt === 0 ? 15000 : 30000);
                    remember(key, src);
                    resolve(src);
                    return;
                } catch (e) {
                    lastError = e;
                }
            }
            reject(lastError);
        });
        pump();
    }).finally(() => inflight.delete(key));
    inflight.set(key, promise);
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
            ? (({data, ...rest}) => ({...rest, data_omitted: true}))(item)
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
