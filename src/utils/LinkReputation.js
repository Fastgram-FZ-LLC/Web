import {onWS, sendWS} from "./Websocket";

// Репутация домена из ссылки: сервер собирает её из нескольких баз (см. link_reputation.py
// на сервере), сюда приходит только оценка. Адрес целиком наружу не уходит — только домен.

// Домены самого Fastgram: подтверждены его представителями, в сети не проверяются.
export const FASTGRAM_DOMAINS = ["fastgram.pp.ua", "fast.pp.ua", "fstgrm.pp.ua", "fstg.pp.ua", "fstgr.pp.ua"];

// Домены, которые представители Fastgram пометили вручную: оценка минимальная, причина в окне.
const TELEGRAM_REASON = "Not today, Pavel Durov";
export const FLAGGED_DOMAINS = Object.fromEntries([
    "telegram.org", "t.me", "telegram.me", "telegram.dog", "telegram.space", "telesco.pe", "tg.dev",
    "telegra.ph", "graph.org", "tdesktop.com", "telegram-cdn.org", "cdn-telegram.org", "comments.app", "contest.com",
].map((domain) => [domain, TELEGRAM_REASON]));

export function hostOf(href) {
    try {
        return new URL(href).hostname.toLowerCase().replace(/\.$/, "");
    } catch {
        return "";
    }
}

const isOrSub = (host, domain) => host === domain || host.endsWith(`.${domain}`);

// Точно домен или его поддомен; «evilfast.pp.ua» и «fast.pp.ua.evil.com» — не наши.
export function isFastgramHost(host) {
    return FASTGRAM_DOMAINS.some((domain) => isOrSub(host, domain));
}

function flaggedReason(host) {
    const domain = Object.keys(FLAGGED_DOMAINS).find((d) => isOrSub(host, d));
    return domain ? FLAGGED_DOMAINS[domain] : null;
}

// Что знаем без сети: свои домены и помеченные вручную.
function localResult(host) {
    if (isFastgramHost(host)) {
        return {
            is_ok: true, host, verdict: "safe", score: 100, checked: 1, total: 1,
            brand: {kind: "fastgram", name: "Fastgram"}, signals: [{id: "fastgram", good: true}],
        };
    }
    const reason = flaggedReason(host);
    if (reason) {
        return {
            is_ok: true, host, verdict: "danger", score: 2, checked: 1, total: 1, brand: null,
            reason, verified_by: "fastgram", signals: [],
        };
    }
    return null;
}

const cache = new Map(); // домен → {at, promise}
const CACHE_MS = 30 * 60 * 1000;

function ask(url) {
    return new Promise((resolve, reject) => {
        const reqId = `lc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            reject(new Error("link-check: no reply"));
        }, 15000);
        off = onWS("link-check", (payload) => {
            if (payload?.req_id !== reqId) return;
            clearTimeout(timer);
            off();
            resolve(payload);
        });
        sendWS({type: "link-check", token: localStorage.getItem("DC1-DEVICE-TOKEN"), req_id: reqId, url});
    });
}

// {verdict: "safe"|"unknown"|"warning"|"danger", score, brand, signals, checked, total, host}
// Запрос один на домен: наведение на ссылку запускает проверку заранее, клик подхватывает её.
export function checkLink(href) {
    const host = hostOf(href);
    if (!host) return Promise.reject(new Error("bad link"));
    const local = localResult(host);
    if (local) return Promise.resolve(local);
    const known = cache.get(host);
    if (known && Date.now() - known.at < CACHE_MS) return known.promise;
    const promise = ask(href).then((result) => {
        if (!result?.is_ok) throw new Error(result?.error || "link-check failed");
        return result;
    });
    cache.set(host, {at: Date.now(), promise});
    promise.catch(() => cache.delete(host));
    return promise;
}

// Тихо запускает проверку, пока человек только целится в ссылку.
export function prefetchLink(href) {
    checkLink(href).catch(() => {});
}
