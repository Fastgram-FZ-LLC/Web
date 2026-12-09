// Цветовые темы сайта. Все цвета интерфейса в CSS — переменные (--fg-*); тема —
// это набор значений для них. Выбор хранится на устройстве и применяется до
// первого кадра (applyStoredTheme в index.js), чтобы не было вспышки зелёного.

const STORAGE_KEY = "fg-theme";
export const THEME_EVENT = "fg:theme-changed";

const hsl = (h, s, l) => {
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const f = (n) => {
        const k = (n + h / 30) % 12;
        const c = l / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * c);
    };
    return [f(0), f(8), f(4)];
};
const hex = ([r, g, b]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const rgb = (c) => c.join(", ");

// Тёмная основа оттенка h (sat — насыщенность фона): сайдбар, панели, обои.
function darkBase(h, sat) {
    const c = (l, s = sat) => hsl(h, s, l);
    return {
        bgTop: hex(c(10.5)), bg: hex(c(8)), bgBottom: hex(c(5)), surface: hex(c(11)), surfaceHi: hex(c(14.5)),
        bgDeep: hex(c(3.5)), dark: rgb(c(8)), darker: rgb(c(3.5)),
        glow: rgb(hsl(h, sat * 0.6, 37)), doodle: rgb(hsl(h, 55, 85)),
    };
}

// Акценты оттенка h: из зелёного (171°) взяты соотношения яркости и насыщенности.
function accents(h, sat = 1) {
    const a1 = hsl(h, 72 * sat, 62), a2 = hsl(h, 67 * sat, 50), soft = hsl(h, 64 * sat, 72), deep = hsl(h, 75 * sat, 37);
    return {
        accent: hex(a1), accentRgb: rgb(a1), accent2: hex(a2), accent2Rgb: rgb(a2),
        soft: hex(soft), softRgb: rgb(soft), deep: hex(deep), deepRgb: rgb(deep), lightest: hex(hsl(h, 100, 97)),
    };
}

function darkTheme(id, name, h, {sat = 62, accentSat = 1, swatch} = {}) {
    const base = darkBase(h, sat);
    return {
        id, name, mode: "dark", swatch: swatch || hex(hsl(h, 67 * accentSat, 52)),
        ...accents(h, accentSat), ...base,
        ink: "#ffffff", inkRgb: "255, 255, 255", sheenRgb: "255, 255, 255", onAccent: "#ffffff",
        night: {...base},
    };
}

// Исходная тема приложения — значения как были в стилях до тем.
const green = {
    id: "green", name: "Green", mode: "dark", swatch: "#2fd3b5",
    accent: "#5fe6cc", accentRgb: "95, 230, 204", accent2: "#2fd3b5", accent2Rgb: "47, 211, 181",
    soft: "#8fe9cf", softRgb: "143, 233, 207", deep: "#17a58c", deepRgb: "23, 165, 140", lightest: "#f2fffb",
    bgTop: "#0b2a24", bg: "#08211c", bgBottom: "#051713", surface: "#0c2c25", surfaceHi: "#11392f", bgDeep: "#04120f",
    dark: "8, 33, 28", darker: "4, 18, 15", glow: "58, 132, 108", doodle: "196, 236, 214",
    ink: "#ffffff", inkRgb: "255, 255, 255", sheenRgb: "255, 255, 255", onAccent: "#ffffff",
};
green.night = {bgTop: green.bgTop, bg: green.bg, bgBottom: green.bgBottom, surface: green.surface, surfaceHi: green.surfaceHi,
    bgDeep: green.bgDeep, dark: green.dark, darker: green.darker};

// «Чёрная»: нейтральный чёрный (удобно на OLED) и серебристый акцент.
const blackBase = {
    bgTop: "#121212", bg: "#0a0a0a", bgBottom: "#050505", surface: "#161616", surfaceHi: "#1f1f1f", bgDeep: "#000000",
    dark: "10, 10, 10", darker: "0, 0, 0", glow: "90, 90, 90", doodle: "200, 200, 200",
};
const black = {
    id: "black", name: "Black", mode: "dark", swatch: "#0a0a0a",
    accent: "#e4e7eb", accentRgb: "228, 231, 235", accent2: "#a9afb8", accent2Rgb: "169, 175, 184",
    soft: "#c9ced5", softRgb: "201, 206, 213", deep: "#6f7782", deepRgb: "111, 119, 130", lightest: "#ffffff",
    ...blackBase, ink: "#ffffff", inkRgb: "255, 255, 255", sheenRgb: "255, 255, 255", onAccent: "#101214",
    night: {...blackBase},
};

// «Белая»: светлая тема, приглушённая (не режет глаза): серо-зелёные подложки
// вместо чистого белого. Текст и линии — тёмные (ink), стекло — светлое.
const lightBase = (h, sat = 14) => {
    const c = (l, s = sat) => hsl(h, s, l);
    return {
        bgTop: hex(c(89)), bg: hex(c(85)), bgBottom: hex(c(80)), surface: hex(c(92)), surfaceHi: hex(c(90)), bgDeep: hex(c(72)),
        dark: rgb(c(91)), darker: rgb(hsl(h, 40, 14)), glow: rgb(hsl(h, 30, 70)), doodle: rgb(hsl(h, 30, 30)),
    };
};
const lightAccents = (h) => {
    const a1 = hsl(h, 85, 30), a2 = hsl(h, 82, 35), soft = hsl(h, 55, 38), deep = hsl(h, 88, 24);
    return {
        accent: hex(a1), accentRgb: rgb(a1), accent2: hex(a2), accent2Rgb: rgb(a2),
        soft: hex(soft), softRgb: rgb(soft), deep: hex(deep), deepRgb: rgb(deep), lightest: hex(hsl(h, 60, 10)),
    };
};
const white = {
    id: "white", name: "White", mode: "light", swatch: "#dfe6e4",
    ...lightAccents(171), ...lightBase(171),
    ink: "#10231f", inkRgb: "16, 35, 31", sheenRgb: "255, 255, 255", onAccent: "#ffffff",
    night: darkBase(171, 62),
};

// Оттенки акцента для «Black» и «White» (у цветных тем оттенок — сама тема).
export const ACCENTS = [
    {id: "default", name: "Default", swatch: null},
    {id: "green", name: "Green", hue: 171},
    {id: "blue", name: "Blue", hue: 212},
    {id: "purple", name: "Purple", hue: 268},
    {id: "pink", name: "Pink", hue: 330},
    {id: "red", name: "Red", hue: 358},
    {id: "orange", name: "Orange", hue: 26},
].map((a) => ({...a, swatch: a.hue == null ? null : hex(hsl(a.hue, 70, 52))}));

const ACCENT_KEY = "fg-accent";
export const ACCENT_THEMES = ["black", "white"];
export function getAccentId() {
    try {
        const id = localStorage.getItem(ACCENT_KEY);
        return ACCENTS.some((a) => a.id === id) ? id : "default";
    } catch {
        return "default";
    }
}

export const THEMES = [
    green,
    darkTheme("blue", "Blue", 212, {sat: 58}),
    darkTheme("purple", "Purple", 268, {sat: 48}),
    darkTheme("pink", "Pink", 330, {sat: 46}),
    darkTheme("red", "Red", 358, {sat: 50}),
    darkTheme("orange", "Orange", 26, {sat: 52}),
    black,
    white,
];

export const DEFAULT_THEME = "green";

export function getThemeId() {
    try {
        const id = localStorage.getItem(STORAGE_KEY);
        return THEMES.some((t) => t.id === id) ? id : DEFAULT_THEME;
    } catch {
        return DEFAULT_THEME;
    }
}

export function getTheme(id = getThemeId(), accentId = getAccentId()) {
    const theme = THEMES.find((t) => t.id === id) || green;
    const accent = ACCENTS.find((a) => a.id === accentId);
    if (!ACCENT_THEMES.includes(theme.id) || !accent || accent.hue == null) return theme;
    if (theme.mode === "light") return {...theme, ...lightAccents(accent.hue), ...lightBase(accent.hue)};
    return {...theme, ...accents(accent.hue), onAccent: "#ffffff"};
}

const VARS = (t) => ({
    "--fg-accent": t.accent, "--fg-accent-rgb": t.accentRgb, "--fg-accent2": t.accent2, "--fg-accent2-rgb": t.accent2Rgb,
    "--fg-soft": t.soft, "--fg-soft-rgb": t.softRgb, "--fg-deep": t.deep, "--fg-deep-rgb": t.deepRgb, "--fg-lightest": t.lightest,
    "--fg-bg-top": t.bgTop, "--fg-bg": t.bg, "--fg-bg-bottom": t.bgBottom, "--fg-surface": t.surface, "--fg-surface-hi": t.surfaceHi,
    "--fg-bg-deep": t.bgDeep, "--fg-dark-rgb": t.dark, "--fg-darker-rgb": t.darker, "--fg-glow-rgb": t.glow, "--fg-doodle": `rgb(${t.doodle})`,
    "--fg-ink": t.ink, "--fg-ink-rgb": t.inkRgb, "--fg-sheen-rgb": t.sheenRgb, "--fg-on-accent": t.onAccent,
    "--fg-night-bg-top": t.night.bgTop, "--fg-night-bg": t.night.bg, "--fg-night-bg-bottom": t.night.bgBottom,
    "--fg-night-surface": t.night.surface, "--fg-night-surface-hi": t.night.surfaceHi, "--fg-night-bg-deep": t.night.bgDeep,
    "--fg-night-dark-rgb": t.night.dark, "--fg-night-darker-rgb": t.night.darker,
});

export function applyTheme(id, accentId) {
    const theme = getTheme(id, accentId);
    const root = document.documentElement;
    Object.entries(VARS(theme)).forEach(([name, value]) => root.style.setProperty(name, value));
    root.style.colorScheme = theme.mode;
    root.dataset.fgTheme = theme.id;
    root.dataset.fgMode = theme.mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.bg);
    return theme;
}

export function setTheme(id) {
    try {
        localStorage.setItem(STORAGE_KEY, id);
    } catch {
        // хранилище недоступно — тема действует до перезагрузки
    }
    const theme = applyTheme(id);
    window.dispatchEvent(new CustomEvent(THEME_EVENT, {detail: theme}));
    return theme;
}

export function setAccent(accentId) {
    try {
        localStorage.setItem(ACCENT_KEY, accentId);
    } catch {
        // см. setTheme
    }
    const theme = applyTheme(getThemeId(), accentId);
    window.dispatchEvent(new CustomEvent(THEME_EVENT, {detail: theme}));
    return theme;
}

export const applyStoredTheme = () => applyTheme(getThemeId());
