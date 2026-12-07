// Настройки картинки и микрофона для звонков. Хранятся на этом устройстве,
// действуют и в окне перед звонком, и во время разговора.
const KEY = "fg:call-effects";

const DEFAULTS = {
    mirrorView: true, // вижу себя как в зеркале
    mirrorOthers: false, // отражать то, что видят другие
    light: 0, // подсветка, 0..100
    touchUp: 0, // сглаживание кожи, 0..100
    background: "none", // "none" | "blur" | "preset:<имя>" | "custom:<id>"
    greenScreen: false, // за спиной хромакей (без него человека вырезает нейросеть)
    keyColor: "#00b140",
    keyTolerance: 40, // 0..100
    noiseSuppression: true,
    micVolume: 100, // 0..200 %
};

const listeners = new Set();
let current = null;

export function getEffects() {
    if (!current) {
        try {
            current = {...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}")};
        } catch (e) {
            current = {...DEFAULTS};
        }
    }
    return current;
}

export function saveEffects(patch) {
    current = {...getEffects(), ...patch};
    try {
        localStorage.setItem(KEY, JSON.stringify(current));
    } catch (e) { /* не сохранилось — действует до закрытия вкладки */ }
    listeners.forEach((fn) => fn(current));
}

export function subscribeEffects(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

// нужна ли обработка кадров (без неё камера уходит как есть, без лишней нагрузки)
export function needsVideoProcessing(s = getEffects()) {
    return s.mirrorOthers || s.light > 0 || s.touchUp > 0 || s.background !== "none";
}

// как показывать своё видео: отражение «для других» уже есть в самой картинке
export function mirrorSelfView(s = getEffects()) {
    return s.mirrorView !== s.mirrorOthers;
}

// состояние виртуального фона для окна настроек: "" | "loading" | "failed"
let status = "";
const statusListeners = new Set();

export function getEffectsStatus() {
    return status;
}

export function setEffectsStatus(next) {
    if (status === next) return;
    status = next;
    statusListeners.forEach((fn) => fn());
}

export function subscribeEffectsStatus(fn) {
    statusListeners.add(fn);
    return () => statusListeners.delete(fn);
}
