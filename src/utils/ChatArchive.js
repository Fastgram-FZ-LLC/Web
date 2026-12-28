// Архив чатов: список chat_id, спрятанных из основного списка. Как и в Android,
// хранится на этом устройстве. Поиск находит и архивные чаты.
const KEY = "fg-archived-chats";

export function loadArchived() {
    try {
        const list = JSON.parse(localStorage.getItem(KEY) || "[]");
        return new Set(Array.isArray(list) ? list.map(Number).filter((n) => Number.isFinite(n)) : []);
    } catch {
        return new Set();
    }
}

export function saveArchived(set) {
    try {
        localStorage.setItem(KEY, JSON.stringify([...set]));
    } catch {
        // без хранилища архив живёт до перезагрузки
    }
}
