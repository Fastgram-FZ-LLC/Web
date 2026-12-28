// Размер текста сообщений (как в Android: от 13 до 24, по умолчанию 16).
// Запоминается на этом устройстве; CSS читает --fg-msg-size у <html>.
const KEY = "fg-message-text-size";
export const TEXT_SIZE_MIN = 13;
export const TEXT_SIZE_MAX = 24;
export const TEXT_SIZE_DEFAULT = 16;

export function getTextSize() {
    try {
        const n = Math.round(Number(localStorage.getItem(KEY)));
        if (n >= TEXT_SIZE_MIN && n <= TEXT_SIZE_MAX) return n;
    } catch {
        // без хранилища — размер по умолчанию
    }
    return TEXT_SIZE_DEFAULT;
}

function apply(size) {
    const root = document.documentElement;
    if (size === TEXT_SIZE_DEFAULT) {
        root.style.removeProperty("--fg-msg-size");
        delete root.dataset.fgTextSize;
    } else {
        root.style.setProperty("--fg-msg-size", `${size / 16}rem`);
        root.dataset.fgTextSize = "custom";
    }
}

export function setTextSize(size) {
    const n = Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, Math.round(Number(size)) || TEXT_SIZE_DEFAULT));
    try {
        localStorage.setItem(KEY, String(n));
    } catch {
        // настройка живёт до перезагрузки
    }
    apply(n);
}

apply(getTextSize());
