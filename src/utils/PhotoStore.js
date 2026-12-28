import dbmgr from "./IDB";
import {dataUrlToBlob} from "./PhotoBlobs";
import {requestPersistentStorage} from "./MediaStore";

// Постоянный кеш фото на устройстве, по хешу содержимого (его считает сервер).
// Одинаковое фото — одна запись, сколько бы сообщений и чатов на него ни
// ссылалось, и после перезагрузки страницы фото берётся отсюда, а не с сервера.
// Лежит в том же хранилище, что и остальной кеш ("acc1" / "users"), поэтому
// выход из аккаунта стирает и его. Старые записи вытесняются: держим не больше
// MAX_BYTES и MAX_ITEMS, убирая давно не показанные.

const DB = "acc1";
const STORE = "users";
const PREFIX = "fg-photo:";
const INDEX_KEY = "fg-photo-index"; // {ключ: {at, size}} — для вытеснения без чтения самих фото
// Фото остаются на устройстве, пока сообщение не удалено; выкидываем только при очень большом объёме.
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_ITEMS = 50000;

let index = null;
let indexLoading = null;
let saveTimer = 0;

const keyOf = (hash, variant) => `${PREFIX}${hash}:${variant}`;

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

async function prune() {
    const idx = await loadIndex();
    let entries = Object.entries(idx);
    let bytes = entries.reduce((sum, [, v]) => sum + (v?.size || 0), 0);
    if (bytes <= MAX_BYTES && entries.length <= MAX_ITEMS) return;
    entries.sort((a, b) => (a[1]?.at || 0) - (b[1]?.at || 0)); // давно не показанные — первыми
    for (const [key, v] of entries) {
        if (bytes <= MAX_BYTES * 0.8 && entries.length <= MAX_ITEMS * 0.8) break;
        delete idx[key];
        entries = entries.filter(([k]) => k !== key);
        bytes -= v?.size || 0;
        dbmgr(DB, STORE, "del", {key}).catch(() => {});
    }
}

// Фото из кеша устройства (blob: URL) или null. Лежит как Blob; старые записи
// (data: URL строкой) при первом чтении переписываются в Blob.
export async function getStoredPhoto(hash, variant = "full") {
    if (!hash) return null;
    const key = keyOf(hash, variant);
    try {
        const record = await dbmgr(DB, STORE, "get", {key});
        let blob = record?.blob instanceof Blob ? record.blob : null;
        if (!blob && typeof record?.src === "string") {
            blob = dataUrlToBlob(record.src);
            if (blob) dbmgr(DB, STORE, "set", {key, value: {blob}}).catch(() => {});
        }
        if (!blob) return null;
        const idx = await loadIndex();
        idx[key] = {at: Date.now(), size: blob.size};
        saveIndexSoon();
        return URL.createObjectURL(blob);
    } catch {
        return null;
    }
}

// Положить фото (Blob) в кеш устройства.
export async function storePhoto(hash, variant, blob) {
    if (!hash || !(blob instanceof Blob)) return;
    const key = keyOf(hash, variant);
    try {
        requestPersistentStorage();
        const idx = await loadIndex();
        if (idx[key]) {
            idx[key].at = Date.now(); // уже есть — только «свежее»
        } else {
            await dbmgr(DB, STORE, "set", {key, value: {blob}});
            idx[key] = {at: Date.now(), size: blob.size};
            await prune();
        }
        saveIndexSoon();
    } catch (e) {
        // место кончилось или хранилище недоступно — кеш не критичен
    }
}

// У старых сообщений хеша в переписке нет: запоминаем, какому хешу соответствует
// фото сообщения (чат:сообщение:номер), чтобы после перезагрузки брать его с
// устройства, а не с сервера.
export async function getPhotoAlias(idKey) {
    try {
        const record = await dbmgr(DB, STORE, "get", {key: `fg-photo-alias:${idKey}`});
        return typeof record === "string" ? record : null;
    } catch {
        return null;
    }
}

export function setPhotoAlias(idKey, hash) {
    if (!idKey || !hash) return;
    dbmgr(DB, STORE, "set", {key: `fg-photo-alias:${idKey}`, value: hash}).catch(() => {});
}

// Сообщение удалено — его фото с устройства тоже убираем (и запись «сообщение → хеш»).
// Тот же снимок мог быть в другом сообщении — тогда он просто скачается снова.
export async function forgetMessagePhotos(chatId, messageId) {
    for (let i = 0; i < 20; i += 1) {
        const aliasKey = `${chatId}:${messageId}:${i}`;
        const hash = await getPhotoAlias(aliasKey);
        if (!hash) {
            if (i > 0) break;
            continue;
        }
        dbmgr(DB, STORE, "del", {key: `fg-photo-alias:${aliasKey}`}).catch(() => {});
        const idx = await loadIndex();
        for (const variant of ["small", "full"]) {
            const key = keyOf(hash, variant);
            if (idx[key]) {
                delete idx[key];
                saveIndexSoon();
            }
            dbmgr(DB, STORE, "del", {key}).catch(() => {});
        }
    }
}

// Чат удалён целиком.
export async function forgetChatPhotos(chatId) {
    try {
        const keys = await dbmgr(DB, STORE, "keys");
        const prefix = `fg-photo-alias:${chatId}:`;
        for (const k of keys) {
            if (typeof k !== "string" || !k.startsWith(prefix)) continue;
            const [, messageId] = k.slice("fg-photo-alias:".length).split(":");
            await forgetMessagePhotos(chatId, messageId);
        }
    } catch {
        // нечего удалять
    }
}

// Сколько фото и байт лежит в кеше (по индексу).
export async function getPhotoStats() {
    try {
        const idx = await loadIndex();
        const sizes = Object.values(idx).map((v) => Number(v?.size) || 0);
        return {count: sizes.length, bytes: sizes.reduce((a, b) => a + b, 0)};
    } catch {
        return {count: 0, bytes: 0};
    }
}

// Очистка кеша фото: они подгрузятся с сервера заново.
export async function clearAllStoredPhotos() {
    try {
        const idx = await loadIndex();
        const keys = Object.keys(idx);
        keys.forEach((k) => delete idx[k]);
        saveIndexSoon();
        const all = await dbmgr(DB, STORE, "keys");
        const alias = (all || []).filter((k) => typeof k === "string" && k.startsWith("fg-photo-alias:"));
        await Promise.all([...keys, ...alias].map((k) => dbmgr(DB, STORE, "del", {key: k}).catch(() => {})));
    } catch {
        // нечего удалять
    }
}
