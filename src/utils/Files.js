// Файлы в сообщениях: до 50 МБ за раз и 200 МБ в сутки на пользователя (по всем
// чатам; лимиты временные — сервер присылает их в file-quota). Файл уходит
// кусками (file-upload-part), потом сообщением с media.file; скачивается тоже
// кусками (file-part).
import {onWS, sendWS} from "./Websocket";
import {getStoredMedia, storeMedia} from "./MediaStore";

export const FILE_MAX_BYTES = 50 * 1024 * 1024;
export const FILE_DAILY_BYTES = 200 * 1024 * 1024;
export const FILE_MAX_COUNT = 10;
const PART_BYTES = 512 * 1024;
const PARALLEL_PARTS = 3;

export function fileSizeLabel(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
}

export function messageFile(message) {
    const file = message?.contents?.media?.file;
    return file && typeof file === "object" && file.id ? file : null;
}

export function newUploadId() {
    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 32);
}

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

// сколько уже загружено сегодня: {limit_bytes, used_bytes, remaining_bytes, max_file_bytes, resets_at}
export async function fetchUploadQuota() {
    const reqId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const res = await ask("file-quota", {req_id: reqId}, (p) => p?.req_id === reqId, 10000);
    return res?.is_ok ? res : null;
}

function sliceToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const text = String(reader.result);
            resolve(text.slice(text.indexOf(",") + 1));
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

export class UploadError extends Error {
    constructor(message, code) {
        super(message);
        this.code = code;
    }
}

// Загружает файл кусками; onProgress(0…1). Возвращает число кусков.
export async function uploadFileParts(file, uploadId, onProgress) {
    const total = Math.max(1, Math.ceil(file.size / PART_BYTES));
    let done = 0;
    let next = 0;
    let failure = null;
    const worker = async () => {
        while (!failure) {
            const i = next++;
            if (i >= total) return;
            const data = await sliceToBase64(file.slice(i * PART_BYTES, Math.min(file.size, (i + 1) * PART_BYTES)));
            let sent = false;
            for (let attempt = 0; attempt < 3 && !sent && !failure; attempt++) {
                try {
                    const res = await ask(
                        "file-upload-part",
                        {upload_id: uploadId, i, n: total, size: file.size, data},
                        (p) => p?.upload_id === uploadId && Number(p?.i) === i,
                    );
                    if (!res?.is_ok) throw new UploadError(res?.error || "Upload failed", res?.code);
                    sent = true;
                } catch (e) {
                    if (e instanceof UploadError) {
                        failure = e;
                        return;
                    }
                    if (attempt === 2) failure = e; // нет ответа три раза подряд
                }
            }
            done += 1;
            onProgress?.(done / total);
        }
    };
    await Promise.all(Array.from({length: Math.min(PARALLEL_PARTS, total)}, worker));
    if (failure) throw failure;
    return total;
}

function base64ToBytes(text) {
    const raw = atob(text);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
}

// В плеер и на скачивание идёт только то, что сервер определил по содержимому как
// звук или видео; всё остальное — всегда application/octet-stream (никаких text/html
// и тому подобного: такой файл не может быть открыт как страница).
const SAFE_MEDIA_TYPE = /^(audio|video)\/(mpeg|mp4|wav|ogg|webm|aac|flac|aiff|quicktime)$/;

export function safeMediaType(mime) {
    const type = String(mime || "").split(";")[0].trim().toLowerCase();
    return SAFE_MEDIA_TYPE.test(type) ? type : "application/octet-stream";
}

export function messageVoice(message) {
    const voice = message?.contents?.media?.voice;
    return voice && typeof voice === "object" ? voice : null;
}

// Достаёт файл из сообщения по кускам; число кусков берёт из ответов сервера
// (для голосовых старого формата в сообщении его нет).
export async function fetchMessageBytes(chatId, messageId, file, onProgress) {
    let total = Math.max(1, Number(file?.parts) || 1);
    const chunks = [];
    for (let i = 0; i < total; i++) {
        let res = null;
        for (let attempt = 0; attempt < 3 && !res?.is_ok; attempt++) {
            try {
                res = await ask(
                    "file-part",
                    {chat_id: chatId, message_id: messageId, i},
                    (p) => Number(p?.message_id) === Number(messageId) && Number(p?.i) === i,
                );
            } catch (e) {
                if (attempt === 2) throw e;
            }
            if (res && !res.is_ok) throw new Error(res.error || "Download failed");
        }
        if (Number(res.n) > 0) total = Math.min(Number(res.n), 400);
        chunks.push(base64ToBytes(res.data));
        onProgress?.((i + 1) / total);
    }
    return chunks;
}

export async function fetchMessageFileBlob(chatId, messageId, file, mimeHint, onProgress) {
    // уже скачивали — берём с устройства, пока сообщение не удалено
    const stored = await getStoredMedia(chatId, messageId, file?.size);
    if (stored) {
        onProgress?.(1);
        // тип берём заново из безопасного списка: в кеше он мог быть записан иначе
        return new Blob([stored], {type: safeMediaType(file?.mime || mimeHint)});
    }
    const chunks = await fetchMessageBytes(chatId, messageId, file, onProgress);
    const blob = new Blob(chunks, {type: safeMediaType(file?.mime || mimeHint)});
    storeMedia(chatId, messageId, blob);
    return blob;
}

// Скачивает файл из сообщения и отдаёт его браузеру как загрузку.
export async function downloadMessageFile(chatId, messageId, file, onProgress) {
    const blob = await fetchMessageFileBlob(chatId, messageId, file, "", onProgress);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file?.name || "file";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
