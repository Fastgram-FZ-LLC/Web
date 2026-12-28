import dbmgr from "./IDB";

// Логотипы каналов и групп на устройстве: после перезагрузки страницы они
// показываются сразу из кеша, а не после загрузки с сервера. Запись одна на все
// каналы, {id: {stamp, data}}; stamp — avatar_updated_at, по нему видно, что логотип сменили.
// Хранилище то же, что у остального кеша ("acc1" / "users"): выход из аккаунта стирает и его.

const DB = "acc1";
const STORE = "users";
const KEY = "fg-channel-avatars";

let loading = null;
let all = null;
let timer = 0;

export function loadChannelAvatars() {
    if (!loading) {
        loading = dbmgr(DB, STORE, "get", {key: KEY})
            .catch(() => null)
            .then((value) => {
                all = value && typeof value === "object" ? value : {};
                return all;
            });
    }
    return loading;
}

function writeSoon() {
    clearTimeout(timer);
    timer = setTimeout(() => {
        if (all) dbmgr(DB, STORE, "set", {key: KEY, value: all}).catch(() => {});
    }, 800);
}

export async function saveChannelAvatar(id, stamp, data) {
    await loadChannelAvatars();
    if (data) all[id] = {stamp: Number(stamp) || 0, data};
    else delete all[id];
    writeSoon();
}
