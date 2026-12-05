import dbmgr from "./IDB";
import {withoutMediaData} from "./Photos";

// История чатов, сохранённая в браузере (IndexedDB): всё, что загружено с
// сервера, — последние сообщения и догруженные ранние (прокруткой, календарём
// и в фоне). При следующем запуске она показывается сразу, а с сервера
// догружается только то, чего в ней нет.
//
// Каждый чат — отдельная запись (переписываем только изменившиеся чаты):
//   fg-history:<id аккаунта>:<chat_id> -> {messages: [...по возрастанию id], complete}
// messages — без пропусков от самого раннего до самого нового на момент
// записи; complete — раньше этих сообщений в чате ничего нет.
//   fg-history-meta:<id аккаунта> -> {syncedAt}
// syncedAt — время сервера, с которого спрашиваем, что удалили, пока
// приложение было закрыто (get_deleted_messages).
//
// Лежит в том же хранилище, что и кэш чатов: выход из аккаунта стирает и её.

const DB = "acc1";
const STORE = "users";
const WRITE_DELAY_MS = 1500;

function accountId() {
    try {
        return JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id ?? null;
    } catch {
        return null;
    }
}

const chatPrefix = (id) => `fg-history:${id}:`;
const metaKey = (id) => `fg-history-meta:${id}`;

// {syncedAt, chats: Map(chat_id -> {messages, complete})} или null.
export async function loadHistory() {
    const id = accountId();
    if (id == null) return null;
    try {
        const prefix = chatPrefix(id);
        const [meta, keys] = await Promise.all([
            dbmgr(DB, STORE, "get", {key: metaKey(id)}),
            dbmgr(DB, STORE, "keys"),
        ]);
        const chatKeys = (keys ?? []).filter((k) => typeof k === "string" && k.startsWith(prefix));
        const entries = await Promise.all(chatKeys.map((key) => dbmgr(DB, STORE, "get", {key})));
        const chats = new Map();
        chatKeys.forEach((key, i) => {
            const entry = entries[i];
            const chatId = Number(key.slice(prefix.length));
            if (Number.isFinite(chatId) && entry && Array.isArray(entry.messages) && entry.messages.length) {
                chats.set(chatId, {messages: entry.messages, complete: Boolean(entry.complete)});
            }
        });
        return {syncedAt: Number(meta?.syncedAt) || null, chats};
    } catch (e) {
        console.warn("Could not read saved chat history:", e);
        return null;
    }
}

// Записи копятся и пишутся пачкой не чаще раза в WRITE_DELAY_MS.
let pending = new Map(); // ключ -> значение (null — удалить)
let timer = 0;

function schedule() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
        const batch = pending;
        pending = new Map();
        for (const [key, value] of batch) {
            try {
                if (value === null) await dbmgr(DB, STORE, "del", {key});
                else await dbmgr(DB, STORE, "set", {key, value});
            } catch (e) {
                console.warn("Could not save chat history:", e);
            }
        }
    }, WRITE_DELAY_MS);
}

export function saveHistoryChat(chatId, messages, complete) {
    const id = accountId();
    if (id == null || chatId == null) return;
    pending.set(`${chatPrefix(id)}${chatId}`, messages?.length ? {messages: withoutMediaData(messages), complete: Boolean(complete)} : null);
    schedule();
}

export function dropHistoryChat(chatId) {
    const id = accountId();
    if (id == null || chatId == null) return;
    pending.set(`${chatPrefix(id)}${chatId}`, null);
    schedule();
}

export function setHistorySyncedAt(syncedAt) {
    const id = accountId();
    if (id == null) return;
    pending.set(metaKey(id), {syncedAt});
    schedule();
}

// Выход из аккаунта: несохранённое не пишем (само хранилище стирает LogoutConfirm).
export function cancelHistoryWrites() {
    clearTimeout(timer);
    pending = new Map();
}
