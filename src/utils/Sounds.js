// Звуки отправки и получения сообщений. Файлов нет: тон синтезируется на лету
// (Web Audio), поэтому ничего не грузится и звук не зависит от сети.
// Выключить: localStorage["fg:sounds"] = "0".

const SOUNDS_KEY = "fg:sounds";
const MASTER_GAIN = 0.22;
let ctx = null;
let master = null;
const lastPlayed = {};

function audioContext() {
    if (ctx) return ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    // мягкий ограничитель, чтобы наложение двух звуков не трещало
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter);
    limiter.connect(ctx.destination);
    return ctx;
}

// Браузер разрешает звук только после действия пользователя
function unlock() {
    const c = audioContext();
    if (c && c.state === "suspended") c.resume().catch(() => {});
}
if (typeof window !== "undefined") {
    ["pointerdown", "keydown", "touchstart"].forEach((name) => window.addEventListener(name, unlock, {passive: true}));
}

function enabled() {
    try {
        return localStorage.getItem(SOUNDS_KEY) !== "0";
    } catch (e) {
        return true;
    }
}

// Один тон: частота плавно меняется from → to, огибающая — быстрая атака и мягкий спад.
function tone(c, {at, from, to = from, dur, peak = 0.9, type = "sine"}) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + dur * 0.8);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.03);
}

function play(name, build) {
    if (!enabled()) return;
    const now = Date.now();
    if (now - (lastPlayed[name] || 0) < 90) return; // пачка сообщений — не очередь из звуков
    lastPlayed[name] = now;
    const c = audioContext();
    if (!c || c.state === "suspended") return; // ещё не было ни одного нажатия на странице
    build(c, c.currentTime + 0.01);
}

// Отправка: короткий «пузырь» — тон быстро взлетает вверх
export function playSendSound() {
    play("send", (c, t) => {
        tone(c, {at: t, from: 380, to: 760, dur: 0.11, peak: 0.8});
        tone(c, {at: t, from: 760, to: 1520, dur: 0.09, peak: 0.12});
    });
}

// Получение: два мягких колокольчика, второй выше
export function playReceiveSound() {
    play("receive", (c, t) => {
        tone(c, {at: t, from: 880, dur: 0.32, peak: 0.7});
        tone(c, {at: t, from: 1760, dur: 0.18, peak: 0.1});
        tone(c, {at: t + 0.1, from: 1318.5, dur: 0.42, peak: 0.7});
        tone(c, {at: t + 0.1, from: 2637, dur: 0.22, peak: 0.1});
    });
}

// ----- Звонки: рингтон входящего, гудки исходящего, сигнал конца -----
let ringTimer = 0;

function ringOnce(kind) {
    const c = audioContext();
    if (!c || c.state === "suspended") return;
    const t = c.currentTime + 0.01;
    if (kind === "incoming") {
        // два коротких «трели» подряд
        [0, 0.22].forEach((d) => {
            tone(c, {at: t + d, from: 988, dur: 0.16, peak: 0.55});
            tone(c, {at: t + d, from: 1319, dur: 0.16, peak: 0.35});
        });
    } else {
        // гудок ожидания: ровный низкий тон
        tone(c, {at: t, from: 425, dur: 0.9, peak: 0.45});
    }
}

export function startRingtone(kind) {
    stopRingtone();
    if (!enabled()) return;
    ringOnce(kind);
    ringTimer = setInterval(() => ringOnce(kind), kind === "incoming" ? 1500 : 3000);
}

export function stopRingtone() {
    clearInterval(ringTimer);
    ringTimer = 0;
}

export function playCallEndSound() {
    if (!enabled()) return;
    const c = audioContext();
    if (!c || c.state === "suspended") return;
    const t = c.currentTime + 0.01;
    tone(c, {at: t, from: 520, dur: 0.14, peak: 0.5});
    tone(c, {at: t + 0.16, from: 390, dur: 0.22, peak: 0.5});
}

// Переключатель «Message and call sounds» в настройках
export function isSoundEnabled() {
    return enabled();
}

export function setSoundEnabled(on) {
    try {
        localStorage.setItem(SOUNDS_KEY, on ? "1" : "0");
    } catch (e) { /* не сохранилось */ }
    if (!on) stopRingtone();
}
