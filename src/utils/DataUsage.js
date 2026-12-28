// Сколько данных приложение отправило и получило по соединению с сервером.
// Считается на этом устройстве, как «Data usage» в Android; можно сбросить.
const KEY = "fg-data-usage";
let usage = {sent: 0, received: 0, since: Date.now()};
let timer = null;

try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && Number.isFinite(saved.sent) && Number.isFinite(saved.received)) usage = {...usage, ...saved};
} catch {
    // счётчик начнётся с нуля
}

function flushSoon() {
    if (timer) return;
    timer = setTimeout(() => {
        timer = null;
        try {
            localStorage.setItem(KEY, JSON.stringify(usage));
        } catch {
            // не сохранилось — не страшно
        }
    }, 3000);
}

export function sizeOfFrame(data) {
    if (typeof data === "string") return data.length;
    return data?.byteLength || data?.size || 0;
}

export function addSent(bytes) {
    if (bytes > 0) {
        usage.sent += bytes;
        flushSoon();
    }
}

export function addReceived(bytes) {
    if (bytes > 0) {
        usage.received += bytes;
        flushSoon();
    }
}

export function getDataUsage() {
    return {...usage};
}

export function resetDataUsage() {
    usage = {sent: 0, received: 0, since: Date.now()};
    try {
        localStorage.setItem(KEY, JSON.stringify(usage));
    } catch {
        // сброшено только в памяти
    }
}
