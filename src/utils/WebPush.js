import {onWS, sendWS} from "./Websocket";

// Уведомления в браузер (Web Push): приходят, даже когда сайт закрыт.
// Показывает их сервис-воркер сайта (public/emoji-sw.js) — всегда
// «Fastgram — You have a new message», текст сообщения сервер не присылает.

const BASE = process.env.PUBLIC_URL || "";
const SW_URL = `${BASE}/emoji-sw.js`;

export function webPushSupported() {
    return typeof window !== "undefined"
        && window.isSecureContext
        && "Notification" in window
        && "serviceWorker" in navigator
        && "PushManager" in window;
}

// "granted" | "denied" | "default" | "unsupported"
export function notificationPermission() {
    return webPushSupported() ? Notification.permission : "unsupported";
}

function keyBytes(b64url) {
    const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
    const raw = atob(b64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
}

function sameKey(buffer, bytes) {
    if (!buffer) return false;
    const a = new Uint8Array(buffer);
    return a.length === bytes.length && a.every((v, i) => v === bytes[i]);
}

function askServerKey(timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            reject(new Error("webpush_key: no reply"));
        }, timeoutMs);
        off = onWS("webpush_key", (payload) => {
            clearTimeout(timer);
            off();
            if (payload?.is_ok && payload.public_key) resolve(payload.public_key);
            else reject(new Error("webpush_key: refused"));
        });
        sendWS({type: "webpush_key", token: localStorage.getItem("DC1-DEVICE-TOKEN")});
    });
}

let subscribing = null;

// Разрешение уже есть — подписываемся (или берём прежнюю подписку) и сообщаем
// серверу, куда слать уведомления этого браузера. Можно звать при каждом
// входе: сервер просто обновит запись.
export function ensureWebPushSubscription() {
    if (notificationPermission() !== "granted") return Promise.resolve(false);
    if (subscribing) return subscribing;
    subscribing = (async () => {
        await navigator.serviceWorker.register(SW_URL).catch(() => {});
        const registration = await navigator.serviceWorker.ready;
        const key = keyBytes(await askServerKey());
        let subscription = await registration.pushManager.getSubscription();
        // ключ сервера сменился — старая подписка ему уже не подходит
        if (subscription && !sameKey(subscription.options?.applicationServerKey, key)) {
            await subscription.unsubscribe().catch(() => {});
            subscription = null;
        }
        if (!subscription) {
            subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: key,
            });
        }
        sendWS({
            type: "register_push_token",
            token: localStorage.getItem("DC1-DEVICE-TOKEN"),
            provider: "webpush",
            push_token: JSON.stringify(subscription.toJSON()),
            device_platform: "web",
            device_model: navigator.userAgent.slice(0, 200),
        });
        return true;
    })().catch((err) => {
        console.warn("web push:", err);
        return false;
    }).finally(() => {
        subscribing = null;
    });
    return subscribing;
}

// По нажатию кнопки: браузер спрашивает разрешение, затем подписываемся.
export async function requestWebPush() {
    if (!webPushSupported()) return "unsupported";
    let permission = Notification.permission;
    if (permission === "default") {
        permission = await Notification.requestPermission();
    }
    if (permission === "granted") await ensureWebPushSubscription();
    return permission;
}
