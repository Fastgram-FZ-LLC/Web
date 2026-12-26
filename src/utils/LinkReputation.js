import {onWS, sendWS} from "./Websocket";

// Репутация домена из ссылки: сервер собирает её из нескольких баз (см. link_reputation.py
// на сервере), сюда приходит только оценка. Адрес целиком наружу не уходит — только домен.

// Домены самого Fastgram: подтверждены его представителями, в сети не проверяются.
export const FASTGRAM_DOMAINS = ["fastgram.pp.ua", "fast.pp.ua", "fstgrm.pp.ua", "fstg.pp.ua", "fstgr.pp.ua"];

export function hostOf(href) {
    try {
        return new URL(href).hostname.toLowerCase().replace(/\.$/, "");
    } catch {
        return "";
    }
}

// Точно домен или его поддомен; «evilfast.pp.ua» и «fast.pp.ua.evil.com» — не наши.
export function isFastgramHost(host) {
    return FASTGRAM_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

const cache = new Map(); // домен → {at, result}
const CACHE_MS = 30 * 60 * 1000;

function ask(url) {
    return new Promise((resolve, reject) => {
        const reqId = `lc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            reject(new Error("link-check: no reply"));
        }, 25000);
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
export async function checkLink(href) {
    const host = hostOf(href);
    if (!host) throw new Error("bad link");
    if (isFastgramHost(host)) {
        return {
            is_ok: true, host, verdict: "safe", score: 100, checked: 1, total: 1,
            brand: {kind: "fastgram", name: "Fastgram"}, signals: [{id: "fastgram", good: true}],
        };
    }
    const known = cache.get(host);
    if (known && Date.now() - known.at < CACHE_MS) return known.result;
    const result = await ask(href);
    if (!result?.is_ok) throw new Error(result?.error || "link-check failed");
    cache.set(host, {at: Date.now(), result});
    return result;
}
