import dbmgr from "./IDB";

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
const MAX_BYTES = 120 * 1024 * 1024;
const MAX_ITEMS = 600;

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

// Фото из кеша устройства (data: URL) или null.
export async function getStoredPhoto(hash, variant = "full") {
    if (!hash) return null;
    const key = keyOf(hash, variant);
    try {
        const record = await dbmgr(DB, STORE, "get", {key});
        if (!record?.src) return null;
        const idx = await loadIndex();
        idx[key] = {at: Date.now(), size: record.src.length};
        saveIndexSoon();
        return record.src;
    } catch {
        return null;
    }
}

// Положить фото в кеш устройства.
export async function storePhoto(hash, variant, src) {
    if (!hash || !src) return;
    const key = keyOf(hash, variant);
    try {
        const idx = await loadIndex();
        if (idx[key]) {
            idx[key].at = Date.now(); // уже есть — только «свежее»
        } else {
            await dbmgr(DB, STORE, "set", {key, value: {src}});
            idx[key] = {at: Date.now(), size: src.length};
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
