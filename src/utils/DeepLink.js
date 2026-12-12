// Ссылка с fast.pp.ua: /?to=<username> — открыть чат с этим человеком.
// Запоминаем при загрузке (переживает вход и переход на свою версию сайта),
// из адреса сразу убираем.

const KEY = "fg_open_username";
const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{1,31}$/;

export function captureDeepLink() {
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
