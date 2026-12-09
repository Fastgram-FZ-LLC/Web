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

// «Белая»: светлая тема. Текст и линии — тёмные (ink), стекло — белое.
const white = {
    id: "white", name: "White", mode: "light", swatch: "#ffffff",
    accent: "#0b8f7b", accentRgb: "11, 143, 123", accent2: "#0fa690", accent2Rgb: "15, 166, 144",
    soft: "#2f9a88", softRgb: "47, 154, 136", deep: "#08705f", deepRgb: "8, 112, 95", lightest: "#0f2a25",
    bgTop: "#f4f8f7", bg: "#ebf1ef", bgBottom: "#e0e9e6", surface: "#ffffff", surfaceHi: "#f6faf9", bgDeep: "#cfdcd8",
    dark: "255, 255, 255", darker: "12, 34, 30", glow: "150, 214, 200", doodle: "70, 110, 100",
    ink: "#10231f", inkRgb: "16, 35, 31", sheenRgb: "255, 255, 255", onAccent: "#ffffff",
    night: darkBase(171, 62),
};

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

export const getTheme = (id = getThemeId()) => THEMES.find((t) => t.id === id) || green;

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

export function applyTheme(id) {
    const theme = getTheme(id);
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

export const applyStoredTheme = () => applyTheme(getThemeId());
