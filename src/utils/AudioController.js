// Единственный проигрыватель звука на всю страницу. Сообщения (музыка, голосовые) только
// просят его сыграть дорожку, поэтому звук не обрывается ни при смене чата, ни при
// сворачивании вкладки, а управление дорожкой есть и в верхней панели, и в системной
// шторке/на экране блокировки (Media Session). Защита: сюда попадает только адрес Blob,
// который уже собрал MediaPlayers из файла с проверенным типом audio/*; название и автор
// выводятся только текстом.

const listeners = new Set();
let audio = null;
let endedHandler = null;
let skipHandler = null;
let state = {track: null, playing: false, loading: false, time: 0, duration: 0, rate: 1, headerSlots: 0};

function emit(patch) {
    state = {...state, ...patch};
    listeners.forEach((fn) => fn(state));
}

// Шапка открытого чата занимает место под плеер: пока она есть, плавающая панель не нужна.
export function registerHeaderSlot() {
    emit({headerSlots: state.headerSlots + 1});
    return () => emit({headerSlots: Math.max(0, state.headerSlots - 1)});
}

// Что делать, когда дорожка доиграла (например, включить следующую в чате).
export function setTrackEndedHandler(handler) {
    endedHandler = handler;
}

// «Предыдущая/следующая песня» из системной шторки и с клавиатуры: решает тот, кто знает очередь.
export function setTrackSkipHandler(handler) {
    skipHandler = handler;
}

export function getAudioState() {
    return state;
}

export function subscribeAudio(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function mediaSession() {
    return typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null;
}

function publishPosition() {
    const session = mediaSession();
    if (!session || !audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    try {
        session.setPositionState({duration: audio.duration, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime, audio.duration)});
    } catch {
        // старый браузер без setPositionState
    }
}

function publishTrack(track) {
    const session = mediaSession();
    if (!session) return;
    if (typeof window.MediaMetadata === "function") {
        session.metadata = new window.MediaMetadata({
            title: track.title || "Audio",
            artist: track.subtitle || "Fastgram",
            album: track.album || "Fastgram",
            artwork: [track.cover
                ? {src: track.cover, type: track.coverType || undefined}
                : {src: `${process.env.PUBLIC_URL || ""}/notification-icon.png`, type: "image/png"}],
        });
    }
}

// Кто знает очередь, говорит, есть ли у дорожки соседи: {prev, next}.
let neighborProbe = null;

export function setNeighborProbe(probe) {
    neighborProbe = probe;
}

// Кнопки браузера (шторка, медиаклавиши, экран блокировки) повторяют кнопки страницы: есть соседние
// песни — «назад/вперёд» по песням, нет — перемотка на 10 секунд. Вызывается и при смене очереди.
export function syncMediaSession() {
    const session = mediaSession();
    if (!session) return;
    const set = (action, handler) => {
        try {
            session.setActionHandler(action, handler);
        } catch {
            // действие не поддерживается этим браузером
        }
    };
    const neighbors = state.track && neighborProbe ? neighborProbe(state.track) : {prev: false, next: false};
    const queue = Boolean(neighbors.prev || neighbors.next);
    const skip = (direction) => () => {
        if (state.track && skipHandler) Promise.resolve(skipHandler(state.track, direction)).catch(() => {});
    };
    set("play", () => resumeTrack());
    set("pause", () => pauseTrack());
    set("stop", () => stopTrack());
    set("seekto", (d) => seekTrack(d?.seekTime || 0));
    set("previoustrack", queue ? skip("prev") : null);
    set("nexttrack", queue && neighbors.next ? skip("next") : null);
    set("seekbackward", queue ? null : (d) => skipBy(-(d?.seekOffset || 10)));
    set("seekforward", queue ? null : (d) => skipBy(d?.seekOffset || 10));
}

function ensureAudio() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = "auto";
    audio.addEventListener("timeupdate", () => emit({time: audio.currentTime}));
    audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) emit({duration: audio.duration});
        publishPosition();
    });
    audio.addEventListener("play", () => {
        emit({playing: true, loading: false});
        const session = mediaSession();
        if (session) session.playbackState = "playing";
    });
    audio.addEventListener("pause", () => {
        emit({playing: false});
        const session = mediaSession();
        if (session) session.playbackState = state.track ? "paused" : "none";
        publishPosition();
    });
    audio.addEventListener("seeked", publishPosition);
    audio.addEventListener("ratechange", publishPosition);
    audio.addEventListener("waiting", () => emit({loading: true}));
    audio.addEventListener("playing", () => emit({loading: false}));
    audio.addEventListener("ended", () => {
        const finished = state.track;
        emit({playing: false, time: 0});
        const session = mediaSession();
        if (session) session.playbackState = "paused";
        if (finished && endedHandler) Promise.resolve(endedHandler(finished)).catch(() => {});
    });
    syncMediaSession();
    return audio;
}

// track: {key, url, title, subtitle, voice, duration}; startAt — секунда, с которой начать.
export async function playTrack(track, startAt = 0) {
    const element = ensureAudio();
    if (state.track?.key === track.key && element.src) {
        if (startAt > 0) element.currentTime = startAt;
        return resumeTrack();
    }
    element.src = track.url;
    element.playbackRate = state.rate;
    emit({track, time: startAt || 0, duration: track.duration || 0, playing: false, loading: true});
    publishTrack(track);
    syncMediaSession();
    if (startAt > 0) {
        element.addEventListener("loadedmetadata", () => {
            element.currentTime = startAt;
        }, {once: true});
    }
    try {
        await element.play();
    } catch (error) {
        emit({loading: false});
        throw error;
    }
}

export async function resumeTrack() {
    if (!audio || !state.track) return;
    try {
        await audio.play();
    } catch {
        emit({loading: false});
    }
}

export function pauseTrack() {
    if (audio) audio.pause();
}

export function toggleTrack() {
    if (state.playing) pauseTrack();
    else resumeTrack();
}

export function seekTrack(seconds) {
    if (!audio || !state.track) return;
    const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : Infinity;
    audio.currentTime = Math.min(Math.max(0, Number(seconds) || 0), max);
    emit({time: audio.currentTime});
}

export function skipBy(seconds) {
    if (audio) seekTrack(audio.currentTime + seconds);
}

export function setTrackRate(rate) {
    const next = Number(rate) > 0 ? Number(rate) : 1;
    if (audio) audio.playbackRate = next;
    emit({rate: next});
}

export function stopTrack() {
    if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
    }
    const session = mediaSession();
    if (session) {
        session.playbackState = "none";
        session.metadata = null;
    }
    emit({track: null, playing: false, loading: false, time: 0, duration: 0});
}
