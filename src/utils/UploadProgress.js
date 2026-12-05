// Сколько уже ушло на сервер у отправляемого сообщения с фото (0…1), по
// client_message_id. Пишет Websocket (по мере того, как сокет отдаёт данные),
// читает пузырь сообщения — без лишних перерисовок, подпиской.

const values = new Map();
const listeners = new Map();

export function setUploadProgress(id, value) {
    if (id == null) return;
    const v = Math.max(0, Math.min(1, Number(value) || 0));
    values.set(id, v);
    listeners.get(id)?.forEach((fn) => fn(v));
}

export function getUploadProgress(id) {
    return values.get(id) ?? 0;
}

export function clearUploadProgress(id) {
    values.delete(id);
}

export function subscribeUploadProgress(id, fn) {
    if (!listeners.has(id)) listeners.set(id, new Set());
    const set = listeners.get(id);
    set.add(fn);
    return () => {
        set.delete(fn);
        if (!set.size) listeners.delete(id);
    };
}
