import {useEffect, useRef, useState} from "react";
import MutedIcon from "@mui/icons-material/VolumeOffRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import PauseIcon from "@mui/icons-material/PauseRounded";
import {getUploadProgress, subscribeUploadProgress} from "../utils/UploadProgress";
import {downloadMessageFile, fetchMessageFileBlob, fileSizeLabel} from "../utils/Files";
import RetryIcon from "@mui/icons-material/ReplayRounded";
import VideoViewer, {formatClock} from "./VideoViewer";
import Marquee from "./Marquee";
import {readAudioTags} from "../utils/AudioTags";
import {
    getAudioState, playTrack, seekTrack, setNeighborProbe, setTrackEndedHandler, setTrackRate, setTrackSkipHandler,
    subscribeAudio, syncMediaSession, toggleTrack
} from "../utils/AudioController";

// Проигрыватели звука и видео из сообщений. Защита: сервер определяет тип файла по
// содержимому, здесь в плеер идёт только Blob с типом audio/* или video/* из
// белого списка (см. safeMediaType); в DOM нет ничего, кроме <audio>/<video>, а
// имя файла и подписи выводятся только текстом.

const urlCache = new Map(); // «чат:сообщение» → Promise<адрес Blob>
const tagCache = new Map(); // «чат:сообщение» → Promise<{title, artist, cover}>
const peakCache = new Map(); // «чат:сообщение» → высоты столбиков дорожки
export const WAVE_BARS = 44;

// Громкость по отрезкам записи: для дорожки голосового.
async function readPeaks(blob) {
    const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Context) return null;
    const data = await blob.arrayBuffer();
    const context = new Context(1, 1, 44100);
    const audio = await new Promise((resolve, reject) => context.decodeAudioData(data, resolve, reject));
    const samples = audio.getChannelData(0);
    const size = Math.max(1, Math.floor(samples.length / WAVE_BARS));
    const peaks = Array.from({length: WAVE_BARS}, (_, bar) => {
        let sum = 0;
        let count = 0;
        for (let i = bar * size; i < Math.min(samples.length, (bar + 1) * size); i += 8) {
            sum += samples[i] * samples[i];
            count++;
        }
        return count ? Math.sqrt(sum / count) : 0;
    });
    const max = Math.max(...peaks) || 1;
    return peaks.map((peak) => peak / max);
}

function loadUrl(key, chatId, messageId, file, mimeHint, onProgress) {
    let pending = urlCache.get(key);
    if (!pending) {
        pending = fetchMessageFileBlob(chatId, messageId, file, mimeHint, onProgress).then((blob) => {
            if (mimeHint.startsWith("audio/") && !peakCache.has(key)) {
                peakCache.set(key, readPeaks(blob).catch(() => null));
            }
            if (mimeHint.startsWith("audio/") && !tagCache.has(key)) {
                tagCache.set(key, readAudioTags(blob, file?.name).catch(() => null));
            }
            return URL.createObjectURL(blob);
        });
        urlCache.set(key, pending);
        pending.catch(() => urlCache.delete(key));
        // не копим бесконечно: старые адреса отпускаем
        if (urlCache.size > 24) {
            const [oldKey, oldPending] = urlCache.entries().next().value;
            urlCache.delete(oldKey);
            oldPending.then((url) => URL.revokeObjectURL(url), () => {});
        }
    }
    return pending;
}

function formatTime(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function useUploadFraction(uploadId) {
    const [sent, setSent] = useState(() => (uploadId ? getUploadProgress(uploadId) : 0));
    useEffect(() => {
        if (!uploadId) return undefined;
        setSent(getUploadProgress(uploadId));
        return subscribeUploadProgress(uploadId, setSent);
    }, [uploadId]);
    return sent;
}

const RATES = [1, 1.5, 2];

// Название дорожки без расширения: «.mp3» в плашке ни к чему.
function trackTitle(file, voice) {
    if (voice) return "Voice message";
    return String(file?.name || "Audio").replace(/\.[^./\\]{1,5}$/, "") || "Audio";
}

// Музыка каждого чата по порядку отправки: когда песня доиграла, включается та, что была
// отправлена прямо перед ней (в ленте она выше).
const musicQueues = new Map();

export function setMusicQueue(chatId, items) {
    musicQueues.set(String(chatId), items);
    syncMediaSession();
}

// Соседняя песня в чате: "next" — та, что включится сама (отправлена раньше, в ленте выше),
// "prev" — отправленная после текущей.
function neighborOf(track, direction) {
    if (!track || track.voice) return null;
    const [chatId, messageId] = String(track.key).split(":");
    const list = musicQueues.get(chatId) || [];
    const at = list.findIndex((item) => String(item.id) === messageId);
    const item = at < 0 ? null : list[at + (direction === "next" ? -1 : 1)];
    return item ? {chatId, item} : null;
}

export function musicNeighbors(track) {
    return {next: Boolean(neighborOf(track, "next")), prev: Boolean(neighborOf(track, "prev"))};
}

export async function skipMusic(track, direction) {
    const found = neighborOf(track, direction);
    if (!found) return false;
    const {chatId, item} = found;
    const key = `${chatId}:${item.id}`;
    const url = await loadUrl(key, chatId, item.id, item.file, "audio/mp4", () => {});
    const tags = await tagCache.get(key);
    await playTrack({
        key,
        url,
        title: tags?.title || trackTitle(item.file, false),
        subtitle: tags?.artist || "Music",
        cover: tags?.cover || "",
        coverType: tags?.coverType || "",
        voice: false,
        duration: 0,
    });
    return true;
}

setNeighborProbe((track) => musicNeighbors(track));
setTrackEndedHandler((track) => skipMusic(track, "next"));
setTrackSkipHandler((track, direction) => {
    if (direction === "prev" && getAudioState().time > 3) return seekTrack(0);
    return skipMusic(track, direction);
});

function useAudioState() {
    const [snapshot, setSnapshot] = useState(getAudioState);
    useEffect(() => {
        setSnapshot(getAudioState());
        return subscribeAudio(setSnapshot);
    }, []);
    return snapshot;
}

export function AudioPlayer({chatId, messageId, file, voice, uploadId, failed, onError}) {
    const key = `${chatId}:${messageId}`;
    const [loading, setLoading] = useState(false);
    const [loaded, setLoaded] = useState(0);
    const sent = useUploadFraction(uploadId);
    const uploading = Boolean(uploadId) && !failed;
    const [peaks, setPeaks] = useState(null);
    const [tags, setTags] = useState(null);
    const global = useAudioState();
    const mine = global.track?.key === key;
    const playing = mine && global.playing;
    const time = mine ? global.time : 0;
    const duration = (mine && global.duration) || (voice?.duration_ms ? voice.duration_ms / 1000 : 0);
    const rate = global.rate;

    // Голосовое подгружается сразу: дорожка видна ещё до нажатия. Музыка (не очень большая) тоже,
    // чтобы показать обложку, название и исполнителя из файла.
    const preload = Boolean(voice) || (Number(file?.size) > 0 && Number(file.size) <= 12 * 1024 * 1024);
    useEffect(() => {
        if (!preload || uploading || !(Number(messageId) > 0)) return undefined;
        let alive = true;
        loadUrl(key, chatId, messageId, file, voice?.mime_type || "audio/mp4", () => {})
            .then(() => Promise.all([peakCache.get(key), tagCache.get(key)]))
            .then(([foundPeaks, foundTags]) => {
                if (!alive) return;
                if (voice && foundPeaks) setPeaks(foundPeaks);
                if (!voice && foundTags) setTags(foundTags);
            })
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, [key, uploading]); // eslint-disable-line react-hooks/exhaustive-deps

    async function start(startAt = 0) {
        if (uploading || !(Number(messageId) > 0)) return;
        setLoading(true);
        try {
            const url = await loadUrl(key, chatId, messageId, file, voice?.mime_type || "audio/mp4", setLoaded);
            const found = voice ? null : (tags || await tagCache.get(key));
            if (found && !tags) setTags(found);
            await playTrack({
                key,
                url,
                title: found?.title || trackTitle(file, voice),
                subtitle: voice ? "Fastgram" : (found?.artist || "Music"),
                cover: found?.cover || "",
                coverType: found?.coverType || "",
                voice: Boolean(voice),
                duration: voice?.duration_ms ? voice.duration_ms / 1000 : 0,
            }, startAt);
        } catch (e) {
            onError?.(e);
        } finally {
            setLoading(false);
        }
    }

    function toggle() {
        if (mine) toggleTrack();
        else start();
    }

    function seek(value) {
        const seconds = Number(value) || 0;
        if (mine) seekTrack(seconds);
        else if (voice) start(seconds);
    }

    function nextRate() {
        setTrackRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length]);
    }

    const busy = uploading || loading;
    const fraction = uploading ? sent : loaded;
    const shown = playing || time > 0 ? time : duration;
    const progress = duration ? Math.min(1, time / duration) : 0;
    return (
        <div className={`message-audio${voice ? " is-voice" : ""}${mine ? " is-current" : ""}${playing ? " is-playing" : ""}`}>
            <button
                type="button"
                className={`message-audio-btn${tags?.cover ? " has-cover" : ""}`}
                aria-label={playing ? "Pause" : "Play"}
                onClick={toggle}
            >
                {/* обложка — отдельным слоем: на кнопку не действуют её фоны (наведение, «играет»),
                    и слой можно вращать, как пластинку */}
                {tags?.cover && <span className="message-audio-disc" style={{backgroundImage: `url("${tags.cover}")`}} aria-hidden="true"/>}
                {busy
                    ? <span
                        className={`message-audio-ring${fraction > 0 ? "" : " is-spinning"}`}
                        style={{"--p": Math.round((fraction || 0) * 100)}}
                    />
                    : playing ? <PauseIcon/> : <PlayIcon/>}
            </button>
            <div className="message-audio-body">
                {!voice && <Marquee className="message-audio-name" text={tags?.title || trackTitle(file, false)}/>}
                {!voice && tags?.artist && <Marquee className="message-audio-artist" text={tags.artist}/>}
                <span className={voice ? "message-wave" : "message-audio-track"}>
                    {voice && (
                        <span className="message-wave-bars" aria-hidden="true">
                            {Array.from({length: WAVE_BARS}, (_, bar) => (
                                <i
                                    key={bar}
                                    className={bar / WAVE_BARS < progress ? "is-played" : undefined}
                                    style={{"--h": peaks ? peaks[bar] : 0}}
                                />
                            ))}
                        </span>
                    )}
                    <input
                        type="range"
                        className={`message-audio-seek${voice ? "" : " is-plain"}`}
                        style={{"--p": `${Math.round(progress * 100)}%`}}
                        aria-label="Position"
                        min={0}
                        max={duration || 1}
                        step={0.05}
                        value={Math.min(time, duration || 1)}
                        disabled={!voice && !mine}
                        onChange={(e) => seek(e.target.value)}
                    />
                </span>
                <span className="message-audio-time">
                    {formatTime(shown)}{!voice && file?.size ? ` · ${fileSizeLabel(file.size)}` : ""}
                </span>
            </div>
            {voice && (
                <button type="button" className="message-audio-rate" onClick={nextRate} aria-label="Speed">
                    {rate}x
                </button>
            )}
        </div>
    );
}

// Видео скачиваются сами, но не больше двух сразу: чат с десятком роликов не должен забивать канал.
let videosRunning = 0;
const videosWaiting = [];
function queueVideo(task) {
    return new Promise((resolve, reject) => {
        const run = () => {
            videosRunning++;
            task().then(resolve, reject).finally(() => {
                videosRunning--;
                videosWaiting.shift()?.();
            });
        };
        if (videosRunning < 2) run();
        else videosWaiting.push(run);
    });
}

// Видео в пузыре: как только оно отправлено или пришло, оно скачивается и показывает первый
// кадр; нажатие открывает его в своём проигрывателе.
export function VideoPlayer({chatId, messageId, file, uploadId, failed, onError}) {
    const key = `${chatId}:${messageId}`;
    const [url, setUrl] = useState(null);
    const [loaded, setLoaded] = useState(0);
    const [broken, setBroken] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [open, setOpen] = useState(false);
    const [duration, setDuration] = useState(0);
    const [ratio, setRatio] = useState(16 / 9);
    const boxRef = useRef(null);
    const clipRef = useRef(null);
    const sent = useUploadFraction(uploadId);
    const uploading = Boolean(uploadId) && !failed;
    const ready = !uploading && Number(messageId) > 0;

    useEffect(() => {
        if (!ready) return undefined;
        let alive = true;
        setBroken(false);
        queueVideo(() => loadUrl(key, chatId, messageId, file, "video/mp4", (fraction) => alive && setLoaded(fraction)))
            .then((found) => alive && setUrl(found))
            .catch((e) => {
                if (!alive) return;
                setBroken(true);
                onError?.(e);
            });
        return () => {
            alive = false;
        };
    }, [key, ready, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

    // Превью играет само, пока видно на экране; вне экрана и при открытом плеере стоит.
    useEffect(() => {
        const clip = clipRef.current;
        if (!clip || !url) return undefined;
        const watch = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && !open) clip.play().catch(() => {});
            else clip.pause();
        }, {threshold: 0.35});
        watch.observe(clip);
        return () => watch.disconnect();
    }, [url, open]);

    const retry = () => {
        urlCache.delete(key);
        setUrl(null);
        setLoaded(0);
        setAttempt((n) => n + 1);
    };
    const press = () => {
        if (url) setOpen(true);
        else if (broken) retry();
    };
    const fraction = (uploading ? sent : loaded) || 0;
    const style = {aspectRatio: String(Math.min(2.4, Math.max(0.6, ratio)))};
    return (
        <>
            <div
                ref={boxRef}
                className={`message-video${url ? " is-ready" : " is-placeholder"}`}
                style={style}
                role="button"
                tabIndex={0}
                aria-label={file?.name || "Video"}
                onClick={press}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        press();
                    }
                }}
            >
                {url && (
                    <video
                        ref={clipRef}
                        className="message-video-frame"
                        src={url}
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="auto"
                        disablePictureInPicture
                        onLoadedMetadata={(e) => {
                            const v = e.currentTarget;
                            if (Number.isFinite(v.duration)) setDuration(v.duration);
                            if (v.videoWidth && v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
                        }}
                        // Адрес мог быть отпущен кэшем: тогда берём видео заново.
                        onError={retry}
                    />
                )}
                {!url && (
                    <span className="message-video-loader" aria-hidden="true">
                        {broken ? (
                            <span className="message-video-retry"><RetryIcon/></span>
                        ) : (
                            <>
                                <svg viewBox="0 0 48 48" className={`message-video-arc${fraction > 0 ? "" : " is-spinning"}`}>
                                    <circle cx="24" cy="24" r="20" className="message-video-arc-bg"/>
                                    <circle cx="24" cy="24" r="20" className="message-video-arc-fg"
                                            style={{strokeDashoffset: 125.7 * (1 - Math.max(0.06, fraction))}}/>
                                </svg>
                                <span className="message-video-percent">{fraction > 0 ? `${Math.round(fraction * 100)}%` : ""}</span>
                            </>
                        )}
                    </span>
                )}
                {url && (
                    <span className="message-video-play"><PlayIcon/></span>
                )}
                {url && (
                    <span className="message-video-muted" title="Preview without sound" aria-label="Preview without sound">
                        <MutedIcon/>
                    </span>
                )}
                <span className="message-video-badge">
                    {duration ? `${formatClock(duration)} · ` : ""}{fileSizeLabel(file?.size)}
                </span>
            </div>
            {open && url && (
                <VideoViewer
                    url={url}
                    name={file?.name}
                    anchor={boxRef}
                    onClose={() => setOpen(false)}
                    onDownload={() => downloadMessageFile(chatId, messageId, file).catch((e) => onError?.(e))}
                />
            )}
        </>
    );
}
