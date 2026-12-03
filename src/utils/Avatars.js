// Аватарки приходят с сервера как «сырой» base64 (без data:-префикса).
// Здесь превращаем их в data URL и подставляем заглушку, если аватарки нет.

export const DEFAULT_AVATAR = "/DefaultUser.png";

function detectImageMime(base64) {
    try {
        const head = atob(base64.slice(0, 24));
        const b = (i) => head.charCodeAt(i);

        if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "image/png";
        if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "image/jpeg";
        if (b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x38) return "image/gif";
        if (
            b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 &&
            b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50
        ) return "image/webp";
        if (b(0) === 0x42 && b(1) === 0x4d) return "image/bmp";
    } catch (e) {
        // битый base64 — отдадим как jpeg, браузер сам решит
    }
    return "image/jpeg";
}

// Кэш, чтобы не собирать одну и ту же длинную data URL на каждый рендер.
const cache = new Map();
const CACHE_LIMIT = 100;

export function avatarSrc(userOrBase64) {
    const raw = typeof userOrBase64 === "string"
        ? userOrBase64
        : userOrBase64?.avatar_base64;

    if (!raw || typeof raw !== "string") return DEFAULT_AVATAR;

    const value = raw.trim();
    if (!value) return DEFAULT_AVATAR;
    if (value.startsWith("data:")) return value;

    const cached = cache.get(value);
    if (cached) return cached;

    const src = `data:${detectImageMime(value)};base64,${value}`;

    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(value, src);

    return src;
}
