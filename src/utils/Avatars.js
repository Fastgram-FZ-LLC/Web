// Аватарки приходят с сервера как «сырой» base64 (без data:-префикса).
// Здесь превращаем их в ссылки на картинку и подставляем заглушку, если аватарки нет.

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

// --- Аватарка по умолчанию: инициалы на градиенте ---

// Пары цветов градиента, подобранные под тёмно-зелёную тему.
const GRADIENTS = [
    ["#2fd3b5", "#127a68"],
    ["#4facfe", "#1f5fbf"],
    ["#a78bfa", "#6d3fd1"],
    ["#f78ca0", "#c2416b"],
    ["#ffb36b", "#d4672a"],
    ["#7ee081", "#2f9a52"],
    ["#5ce1e6", "#1b8aa6"],
    ["#f6d365", "#d18a1f"],
];

const LETTER_RE = /[\p{L}\p{N}]/u;

// Первая буква слова (пропуская кавычки, эмодзи и прочие символы).
function firstLetter(text) {
    for (const ch of String(text || "")) {
        if (LETTER_RE.test(ch)) return ch.toLocaleUpperCase();
    }
    return "";
}

function getInitials(user) {
    if (!user || typeof user !== "object") return "";
    const first = firstLetter(user.first_name);
    const last = firstLetter(user.last_name);
    if (first || last) return first + last;
    // у чатов вместо first/last_name — готовое имя «Имя Фамилия»
    const words = String(user.name || user.title || "").trim().split(/\s+/).filter(Boolean);
    if (words.length) return firstLetter(words[0]) + (words.length > 1 ? firstLetter(words[words.length - 1]) : "");
    return firstLetter(user.username);
}

// Цвет постоянный для одного человека: считаем по id (или по имени).
function pickGradient(user, initials) {
    const seed = String(user?.id ?? user?.user_id ?? user?.username ?? user?.name ?? initials);
    let hash = 0;
    for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
}

function escapeXml(text) {
    return text.replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"}[c]));
}

function initialsAvatar(user) {
    const initials = getInitials(user);
    if (!initials) return DEFAULT_AVATAR;
    const [from, to] = pickGradient(user, initials);
    const key = `initials:${initials}:${from}:${to}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const fontSize = initials.length > 1 ? 40 : 46;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">`
        + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`
        + `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>`
        + `</linearGradient></defs>`
        + `<rect width="100" height="100" fill="url(#g)"/>`
        + `<text x="50" y="50" dy="0.35em" text-anchor="middle" fill="#ffffff" `
        + `font-family="Segoe UI, system-ui, -apple-system, Roboto, Arial, sans-serif" `
        + `font-size="${fontSize}" font-weight="600" letter-spacing="1">${escapeXml(initials)}</text>`
        + `</svg>`;
    const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(key, src);
    return src;
}

// Фотографии превращаем в короткие blob:-ссылки, один раз на фотографию.
// Раньше в каждый <img> (у каждого сообщения с аватаркой, в списке чатов, в
// шапке) подставлялась data URL длиной до ~3 МБ: браузер разбирал и
// раскодировал её для каждой картинки отдельно, и открытие чата с длинной
// перепиской «замирало» на десятки секунд. Одна blob:-ссылка раскодируется
// один раз, остальные картинки берут готовое изображение.
const photoCache = new Map(); // исходная строка → blob:-ссылка
const PHOTO_CACHE_LIMIT = 64;

function photoUrl(raw) {
    // поиск по той же строке — без копирования и пересчёта её хэша
    const hit = photoCache.get(raw);
    if (hit) {
        // освежаем позицию: давно не нужные ссылки вытесняются первыми
        photoCache.delete(raw);
        photoCache.set(raw, hit);
        return hit;
    }

    let mime;
    let base64;
    const value = raw.trim();
    if (value.startsWith("data:")) {
        const comma = value.indexOf(",");
        const header = value.slice(5, comma);
        if (comma === -1 || !header.endsWith(";base64")) return value; // не base64 — как есть
        mime = header.slice(0, -7) || "image/jpeg";
        base64 = value.slice(comma + 1);
    } else {
        mime = detectImageMime(value);
        base64 = value;
    }

    let url;
    try {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        url = URL.createObjectURL(new Blob([bytes], {type: mime}));
    } catch (e) {
        // битый base64 — пусть браузер сам попробует показать
        url = value.startsWith("data:") ? value : `data:${mime};base64,${value}`;
    }

    if (photoCache.size >= PHOTO_CACHE_LIMIT) {
        const [oldRaw, oldUrl] = photoCache.entries().next().value;
        photoCache.delete(oldRaw);
        if (oldUrl.startsWith("blob:")) URL.revokeObjectURL(oldUrl);
    }
    photoCache.set(raw, url);
    return url;
}

// «Saved Messages» (чат с самим собой) — облако: личное облачное хранилище.
// Белое облако с тенью на мятно-синем градиенте со стеклянным бликом.
const SAVED_MESSAGES_AVATAR = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">`
    + `<defs>`
    + `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">`
    + `<stop offset="0" stop-color="#34d9b9"/><stop offset="0.5" stop-color="#159aa0"/><stop offset="1" stop-color="#16568f"/>`
    + `<radialGradient id="gl" cx="0.28" cy="0.12" r="0.7">`
    + `<stop offset="0" stop-color="#ffffff" stop-opacity="0.42"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>`
    + `</radialGradient>`
    + `</linearGradient>`
    + `<filter id="sh" x="-20%" y="-20%" width="140%" height="160%">`
    + `<feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#04283a" flood-opacity="0.35"/>`
    + `</filter>`
    + `</defs>`
    + `<rect width="100" height="100" fill="url(#bg)"/>`
    + `<rect width="100" height="100" fill="url(#gl)"/>`
    + `<g filter="url(#sh)" fill="#ffffff" transform="translate(-2.5 1)">`
    + `<circle cx="37" cy="56" r="13"/><circle cx="53" cy="45" r="17"/><circle cx="68" cy="57" r="12"/>`
    + `<rect x="25" y="55" width="55" height="15" rx="7.5"/>`
    + `</g>`
    + `</svg>`,
)}`;

// Удалённый аккаунт: сервер называет его так и ставит is_deleted.
export const DELETED_ACCOUNT_NAME = "Deleted account";

export function isDeletedChat(profile) {
    return Boolean(profile && typeof profile === "object" && !profile.is_saved_messages
        && (profile.is_deleted === true || profile.name === DELETED_ACCOUNT_NAME));
}

// Серый силуэт, перечёркнутый наискосок.
let deletedAvatar = null;
function deletedAvatarSrc() {
    if (!deletedAvatar) {
        // тихий серый круг, приглушённый силуэт и тонкая светлая черта поверх
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">`
            + `<defs><linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a5754"/><stop offset="1" stop-color="#34403d"/></linearGradient></defs>`
            + `<rect width="100" height="100" fill="url(#d)"/>`
            + `<g fill="#8f9c98" fill-opacity="0.55"><circle cx="50" cy="40" r="14"/><path d="M22 84c0-15 12-25 28-25s28 10 28 25z"/></g>`
            + `<path d="M26 26L74 74" stroke="#34403d" stroke-width="7" stroke-linecap="round"/>`
            + `<path d="M26 26L74 74" stroke="#dfe7e4" stroke-opacity="0.9" stroke-width="3" stroke-linecap="round"/>`
            + `</svg>`;
        deletedAvatar = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }
    return deletedAvatar;
}

export function avatarSrc(userOrBase64) {
    if (userOrBase64 && typeof userOrBase64 === "object" && userOrBase64.is_saved_messages) {
        return SAVED_MESSAGES_AVATAR;
    }
    if (isDeletedChat(userOrBase64)) return deletedAvatarSrc();
    const raw = typeof userOrBase64 === "string"
        ? userOrBase64
        : userOrBase64?.avatar_base64;

    // нет фотографии — инициалы на градиенте (для объекта пользователя/чата)
    if (!raw || typeof raw !== "string" || (raw.length < 64 && !raw.trim())) return initialsAvatar(userOrBase64);

    return photoUrl(raw);
}
