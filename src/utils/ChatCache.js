import dbmgr from "./IDB";
import {withoutMediaData} from "./Photos";

// Кэш чатов и сообщений в IndexedDB: при открытии приложения список чатов и
// переписка показываются сразу из кэша, а свежие данные с сервера заменяют их,
// как только придут. Лежит в том же хранилище, что и профили собеседников
// ("acc1" / "users"), поэтому выход из аккаунта (LogoutConfirm) стирает и его.

const DB = "acc1";
const STORE = "users";

function cacheKey() {
    try {
        const id = JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id;
        return id ? `fg-cache:${id}` : null;
    } catch {
        return null;
    }
}

let primed = null; // {key, promise} — чтение, начатое заранее

function read(key) {
    return dbmgr(DB, STORE, "get", {key}).catch(() => null);
}

// Начать чтение заранее (при старте приложения, пока идёт подключение).
export function primeChatCache() {
    const key = cacheKey();
    if (key && (!primed || primed.key !== key)) primed = {key, promise: read(key)};
}

// Данные кэша ({chats, messages} или null). Забирает заранее начатое чтение.
export function takeChatCache() {
    const key = cacheKey();
    if (!key) return Promise.resolve(null);
    if (primed && primed.key === key) {
        const {promise} = primed;
        primed = null;
        return promise;
    }
    return read(key);
}

let pending = null;
let timer = 0;

// Сохранить часть кэша ({chats} и/или {messages}); записи склеиваются
// и пишутся не чаще раза в полсекунды.
export function writeChatCache(patch) {
    const key = cacheKey();
    if (!key) return;
    // содержимое фото (мегабайты base64) в кэш не кладём — догрузится с сервера
    if (patch?.messages) patch = {...patch, messages: withoutMediaData(patch.messages)};
    pending = {...(pending ?? {}), ...patch};
    clearTimeout(timer);
    timer = setTimeout(async () => {
        const data = pending;
        pending = null;
        try {
            const prev = (await read(key)) ?? {};
            await dbmgr(DB, STORE, "set", {key, value: {...prev, ...data, savedAt: Date.now()}});
        } catch (e) {
            console.error("Failed to save chat cache:", e);
        }
    }, 500);
}

export function clearChatCache() {
    const key = cacheKey();
    primed = null;
    pending = null;
    clearTimeout(timer);
    if (key) dbmgr(DB, STORE, "del", {key}).catch(() => {});
}
