// Данные для панели смайликов: полный набор Unicode по категориям + ключевые
// слова для поиска. Файлы большие (~700 КБ), поэтому грузим их лениво —
// только при первом открытии панели, отдельным чанком.

import {emojiUrl} from "./emoji/Emoji";

// Windows 11 (шрифт Segoe UI Emoji) пока рисует смайлики до Emoji 15.0 —
// более новые показались бы пустыми квадратиками.
const MAX_EMOJI_VERSION = 15.0;

// Флаги стран Windows не рисует (вместо них — две буквы, напр. «US»), поэтому
// у нас для них свои картинки (scripts/build-flag-emoji.js). Флаг без картинки
// в панель не попадает — на Windows он был бы просто буквами.
const COUNTRY_FLAG_RE = /[\u{1F1E6}-\u{1F1FF}\u{E0020}-\u{E007F}]/u;

export const CATEGORY_META = {
    smileys_emotion: {label: "Smileys & emotion", icon: "😀"},
    people_body: {label: "People & body", icon: "👋"},
    animals_nature: {label: "Animals & nature", icon: "🐻"},
    food_drink: {label: "Food & drink", icon: "🍔"},
    travel_places: {label: "Travel & places", icon: "🚗"},
    activities: {label: "Activities", icon: "⚽"},
    objects: {label: "Objects", icon: "💡"},
    symbols: {label: "Symbols", icon: "❤️"},
    flags: {label: "Flags", icon: "🏁"},
};

let dataPromise = null;

export function loadEmojiData() {
    if (!dataPromise) {
        dataPromise = Promise.all([
            import("unicode-emoji-json/data-by-group.json"),
            import("emojilib"),
        ]).then(([groupsModule, keywordsModule]) => {
            const groups = groupsModule.default ?? groupsModule;
            const keywords = keywordsModule.default ?? keywordsModule;
            return groups
                .filter((group) => CATEGORY_META[group.slug])
                .map((group) => ({
                    slug: group.slug,
                    ...CATEGORY_META[group.slug],
                    emojis: group.emojis
                        .filter((e) => parseFloat(e.emoji_version) <= MAX_EMOJI_VERSION)
                        .filter((e) => group.slug !== "flags" || !COUNTRY_FLAG_RE.test(e.emoji) || emojiUrl(e.emoji))
                        .map((e) => ({
                            emoji: e.emoji,
                            name: e.name,
                            // строка для поиска: название + ключевые слова emojilib;
                            // пробел в начале — чтобы искать по началу слов (" cat")
                            search: " " + [e.name, ...(keywords[e.emoji] ?? [])]
                                .join(" ")
                                .replace(/[_:-]/g, " ")
                                .toLowerCase(),
                        })),
                }))
                .filter((group) => group.emojis.length > 0);
        }).catch((err) => {
            dataPromise = null; // дадим попробовать ещё раз при следующем открытии
            throw err;
        });
    }
    return dataPromise;
}

// ---------- русский и украинский ----------
// Названия и ключевые слова из CLDR (пакет emojibase-data). Это ещё ~1,5 МБ,
// поэтому грузим только когда в поиске впервые появилась кириллица.
const CYRILLIC_RE = /[Ѐ-ӿ]/;

export const hasCyrillic = (text) => CYRILLIC_RE.test(text);

// ё → е, разные апострофы (пʼять, п'ять) → один
export const normalizeSearchText = (text) =>
    text.toLowerCase().replace(/ё/g, "е").replace(/[ʼ’‘`]/g, "'");

// у разных наборов смайлик то с U+FE0F, то без — сравниваем без него
const emojiKey = (emoji) => emoji.replace(/️/g, "");

let localesPromise = null;

export function loadLocalizedKeywords(groups) {
    if (!localesPromise) {
        localesPromise = Promise.all([
            import("emojibase-data/ru/compact.json"),
            import("emojibase-data/uk/compact.json"),
        ]).then((modules) => {
            const extra = new Map(); // смайлик → {labels: названия, words: всё для поиска}
            const clean = (text) => normalizeSearchText(" " + text.replace(/[_:-]/g, " "));
            for (const module of modules) {
                for (const e of module.default ?? module) {
                    const key = emojiKey(e.unicode);
                    const entry = extra.get(key) ?? {labels: [], words: ""};
                    entry.labels.push(clean(e.label));
                    entry.words += clean([e.label, ...(e.tags ?? [])].join(" "));
                    extra.set(key, entry);
                }
            }
            for (const group of groups) {
                for (const item of group.emojis) {
                    const entry = extra.get(emojiKey(item.emoji));
                    if (!entry) continue;
                    item.localLabels = entry.labels;
                    item.search += entry.words;
                }
            }
        }).catch((err) => {
            localesPromise = null; // попробуем ещё раз при следующем запросе
            throw err;
        });
    }
    return localesPromise;
}

export function searchEmojis(groups, query) {
    const words = normalizeSearchText(query.trim()).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    // каждое слово запроса — начало какого-то слова в названии или ключах:
    // «cat» найдёт котов, но не «communication»
    const needles = words.map((w) => " " + w);
    const results = [];
    for (const group of groups) {
        for (const item of group.emojis) {
            if (needles.every((n) => item.search.includes(n))) results.push(item);
        }
    }
    // выше — где запрос есть в самом названии, а не только в ключевых словах
    const rank = (item) => {
        // названия на всех языках: английское + русское/украинское (если загружены)
        const names = [" " + item.name.toLowerCase(), ...(item.localLabels ?? [])];
        if (names.some((name) => name.startsWith(needles[0]))) return 0;
        if (names.some((name) => needles.every((n) => name.includes(n)))) return 1;
        return 2;
    };
    return results
        .map((item, i) => ({item, i, r: rank(item)}))
        .sort((a, b) => a.r - b.r || a.i - b.i)
        .map(({item}) => item);
}

// Недавно использованные — как в панели Windows: последние сверху.
const RECENT_KEY = "fg-emoji-recent";
const RECENT_LIMIT = 32;

export function readRecentEmojis() {
    try {
        const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
        return Array.isArray(list) ? list.filter((x) => typeof x === "string").slice(0, RECENT_LIMIT) : [];
    } catch {
        return [];
    }
}

export function rememberRecentEmoji(emoji) {
    const next = [emoji, ...readRecentEmojis().filter((x) => x !== emoji)].slice(0, RECENT_LIMIT);
    try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
        // переполненное хранилище — просто не запоминаем
    }
    return next;
}
