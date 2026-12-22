// Ссылка с fast.pp.ua: /?to=<username> — открыть чат с этим человеком.
// Запоминаем при загрузке (переживает вход и переход на свою версию сайта),
// из адреса сразу убираем.

const KEY = "fg_open_username";
const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{1,31}$/;

const INVITE_KEY = "fg_join";

export function pendingInvite() {
    return sessionStorage.getItem(INVITE_KEY);
}

export function clearInvite() {
    sessionStorage.removeItem(INVITE_KEY);
}

// /join/<код> (и прежняя /?join=<код>) — пригласительная ссылка в группу или канал.
function captureInvite() {
    const path = window.location.pathname.match(/^\/join\/([A-Za-z0-9_-]{8,64})\/?$/);
    if (path) {
        sessionStorage.setItem(INVITE_KEY, path[1]);
        window.history.replaceState(window.history.state, "", "/" + window.location.search + window.location.hash);
    }
    const params = new URLSearchParams(window.location.search);
    if (!params.has("join")) return;
    const code = params.get("join") || "";
    if (/^[A-Za-z0-9_-]{8,64}$/.test(code)) sessionStorage.setItem(INVITE_KEY, code);
    params.delete("join");
    const query = params.toString();
    window.history.replaceState(window.history.state, "",
        window.location.pathname + (query ? `?${query}` : "") + window.location.hash);
}

// fast.pp.ua/<username> — открытый адрес человека, группы или канала.
function capturePath() {
    const match = window.location.pathname.match(/^\/@?([A-Za-z][A-Za-z0-9_]{1,31})\/?$/);
    if (!match || match[1].toLowerCase() === "a") return;
    sessionStorage.setItem(KEY, match[1]);
    window.history.replaceState(window.history.state, "", "/" + window.location.search + window.location.hash);
}

export function captureDeepLink() {
    captureInvite();
    capturePath();
    const params = new URLSearchParams(window.location.search);
    const to = (params.get("to") || "").replace(/^@/, "");
    if (!params.has("to")) return;
    if (USERNAME_RE.test(to)) sessionStorage.setItem(KEY, to);
    params.delete("to");
    const query = params.toString();
    window.history.replaceState(window.history.state, "",
        window.location.pathname + (query ? `?${query}` : "") + window.location.hash);
}

export function pendingDeepLink() {
    return sessionStorage.getItem(KEY);
}

export function clearDeepLink() {
    sessionStorage.removeItem(KEY);
}
