import dbmgr from "./IDB";

// Файлы сообщений (музыка, видео, голосовые, документы) на устройстве.
// Раз скачанный файл лежит в IndexedDB как Blob и больше не качается с сервера —
// до тех пор, пока сообщение не удалено (см. forgetMessageMedia). Хранилище то же,
// что у остального кеша ("acc1" / "users"), поэтому выход из аккаунта стирает и его.
// Автоматически что-то выкидывается только при очень большом объёме — потолок ниже.

const DB = "acc1";
const STORE = "users";
const PREFIX = "fg-media:";
const INDEX_KEY = "fg-media-index"; // {ключ: {at, size}}
const MAX_BYTES = 4 * 1024 * 1024 * 1024;

let index = null;
let indexLoading = null;
let saveTimer = 0;

const keyOf = (chatId, messageId) => `${PREFIX}${chatId}:${messageId}`;

function loadIndex() {
    if (index) return Promise.resolve(index);
    if (!indexLoading) {
        indexLoading = dbmgr(DB, STORE, "get", {key: INDEX_KEY})
            .catch(() => null)
            .then((value) => {
                index = value && typeof value === "object" ? value : {};
                return index;
            });
    }
    return indexLoading;
}

function saveIndexSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        if (index) dbmgr(DB, STORE, "set", {key: INDEX_KEY, value: index}).catch(() => {});
    }, 1500);
}

// Просим браузер не выселять наши данные при нехватке места (один раз за сеанс).
let persistAsked = false;
export function requestPersistentStorage() {
    if (persistAsked) return;
    persistAsked = true;
    try {
        navigator.storage?.persist?.().catch(() => {});
    } catch {
        // не поддерживается — кеш просто останется «обычным»
    }
}

async function trim() {
    const idx = await loadIndex();
    let bytes = Object.values(idx).reduce((sum, v) => sum + (v?.size || 0), 0);
    if (bytes <= MAX_BYTES) return;
    const entries = Object.entries(idx).sort((a, b) => (a[1]?.at || 0) - (b[1]?.at || 0));
    for (const [key, v] of entries) {
        if (bytes <= MAX_BYTES * 0.8) break;
        delete idx[key];
        bytes -= v?.size || 0;
        dbmgr(DB, STORE, "del", {key}).catch(() => {});
    }
}

// Файл сообщения из кеша устройства или null. expectedSize — размер из сообщения:
// не совпал (запись битая или неполная) — считаем, что файла нет.
export async function getStoredMedia(chatId, messageId, expectedSize) {
    if (chatId == null || !(Number(messageId) > 0)) return null;
    const key = keyOf(chatId, messageId);
    try {
        const record = await dbmgr(DB, STORE, "get", {key});
        const blob = record?.blob instanceof Blob ? record.blob : null;
        if (!blob) return null;
        if (Number(expectedSize) > 0 && blob.size !== Number(expectedSize)) return null;
        const idx = await loadIndex();
        idx[key] = {at: Date.now(), size: blob.size};
        saveIndexSoon();
        return blob;
    } catch {
        return null;
    }
}

export async function storeMedia(chatId, messageId, blob) {
    if (chatId == null || !(Number(messageId) > 0) || !(blob instanceof Blob) || !blob.size) return;
    const key = keyOf(chatId, messageId);
    try {
        requestPersistentStorage();
        const idx = await loadIndex();
        await dbmgr(DB, STORE, "set", {key, value: {blob}});
        idx[key] = {at: Date.now(), size: blob.size};
        await trim();
        saveIndexSoon();
    } catch {
        // место кончилось или хранилище недоступно — кеш не критичен
    }
}

export async function removeStoredMedia(chatId, messageId) {
    const key = keyOf(chatId, messageId);
    try {
        const idx = await loadIndex();
        if (idx[key]) {
            delete idx[key];
            saveIndexSoon();
        }
        await dbmgr(DB, STORE, "del", {key});
    } catch {
        // нечего удалять
    }
}

export async function removeChatStoredMedia(chatId) {
    try {
        const idx = await loadIndex();
        const prefix = `${PREFIX}${chatId}:`;
        const keys = Object.keys(idx).filter((k) => k.startsWith(prefix));
        keys.forEach((k) => delete idx[k]);
        if (keys.length) saveIndexSoon();
        await Promise.all(keys.map((k) => dbmgr(DB, STORE, "del", {key: k}).catch(() => {})));
    } catch {
        // нечего удалять
    }
}

// Всё, что устройство хранит у сообщения: файлы и фото. Вызывать, когда сообщение удалено.
export async function forgetMessageMedia(chatId, messageId) {
    const {forgetMessagePhotos} = await import("./PhotoStore");
    await Promise.all([removeStoredMedia(chatId, messageId), forgetMessagePhotos(chatId, messageId)]);
}

export async function forgetChatMedia(chatId) {
    const {forgetChatPhotos} = await import("./PhotoStore");
    await Promise.all([removeChatStoredMedia(chatId), forgetChatPhotos(chatId)]);
}

// Сколько файлов и байт лежит в кеше сообщений (по индексу, сами файлы не читаем).
export async function getMediaStats() {
    try {
        const idx = await loadIndex();
        const sizes = Object.values(idx).map((v) => Number(v?.size) || 0);
        return {count: sizes.length, bytes: sizes.reduce((a, b) => a + b, 0)};
    } catch {
        return {count: 0, bytes: 0};
    }
}

// Очистка кеша: файлы скачаются снова, когда понадобятся.
export async function clearAllStoredMedia() {
    try {
        const idx = await loadIndex();
        const keys = Object.keys(idx);
        keys.forEach((k) => delete idx[k]);
        saveIndexSoon();
        await Promise.all(keys.map((k) => dbmgr(DB, STORE, "del", {key: k}).catch(() => {})));
    } catch {
        // нечего удалять
    }
}
