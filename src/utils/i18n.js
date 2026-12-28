// Язык интерфейса. Тексты на сайте написаны по-английски; для остальных языков
// есть словарь «английская строка → перевод» (src/i18n/<язык>.json, переводы взяты
// из приложения Android). Переводчик подменяет в DOM только готовые подписи
// интерфейса — точное совпадение всей строки, — а тексты людей (сообщения, имена,
// превью чатов, поля ввода) не трогает.
const KEY = "fg-language";

export const LANGUAGES = [
    {id: "en", name: "English"},
    {id: "ru", name: "Русский"},
    {id: "uk", name: "Українська"},
    {id: "de", name: "Deutsch"},
    {id: "es", name: "Español"},
    {id: "fr", name: "Français"},
    {id: "pl", name: "Polski"},
    {id: "tr", name: "Türkçe"},
];

export function getLanguage() {
    try {
        const saved = localStorage.getItem(KEY);
        if (LANGUAGES.some((l) => l.id === saved)) return saved;
    } catch {
        // без хранилища — по языку браузера
    }
    const browser = String(navigator.language || "en").slice(0, 2).toLowerCase();
    return LANGUAGES.some((l) => l.id === browser) ? browser : "en";
}

export function setLanguage(id) {
    try {
        localStorage.setItem(KEY, id);
    } catch {
        // язык сменится до перезагрузки
    }
    window.location.reload();
}

// Куда не лезем: чужой текст и поля ввода.
const SKIP = [
    "input", "textarea", "[contenteditable]", "script", "style", "code", "pre",
    ".message", ".chat-item-text", "#ChatTitle", ".message-reply", ".composer-reply-text",
    ".forward-chat-name", ".chat-msg-search-result-text", ".profile-card-title", "[data-no-i18n]",
].join(",");
const ALLOW = "[data-i18n]";
const ATTRS = ["placeholder", "title", "aria-label"];

let dict = null;

function translateText(value) {
    const trimmed = value.trim();
    if (!trimmed) return value;
    const hit = dict[trimmed];
    return hit ? value.replace(trimmed, hit) : value;
}

function skipped(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return true;
    if (el.closest(ALLOW)) return false;
    return Boolean(el.closest(SKIP));
}

function translateNode(node) {
    if (node.nodeType === 3) {
        const next = translateText(node.data);
        if (next !== node.data && !skipped(node)) node.data = next;
        return;
    }
    if (node.nodeType !== 1) return;
    if (/^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(node.tagName) && !node.hasAttribute("placeholder")) return;
    if (!skipped(node)) {
        for (const attr of ATTRS) {
            const v = node.getAttribute(attr);
            if (v && dict[v.trim()]) node.setAttribute(attr, translateText(v));
        }
    }
    node.childNodes.forEach(translateNode);
}

export async function startTranslator() {
    const lang = getLanguage();
    document.documentElement.lang = lang;
    if (lang === "en") return;
    try {
        dict = (await import(`../i18n/${lang}.json`)).default;
    } catch {
        return;
    }
    translateNode(document.body);
    new MutationObserver((records) => {
        for (const rec of records) {
            if (rec.type === "childList") rec.addedNodes.forEach(translateNode);
            else if (rec.type === "characterData") translateNode(rec.target);
            else if (rec.type === "attributes") translateNode(rec.target);
        }
    }).observe(document.body, {
        childList: true, subtree: true, characterData: true,
        attributes: true, attributeFilter: ATTRS,
    });
}
