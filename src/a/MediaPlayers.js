import {useEffect, useRef, useState} from "react";
import MutedIcon from "@mui/icons-material/VolumeOffRounded";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import PauseIcon from "@mui/icons-material/PauseRounded";
import {getUploadProgress, subscribeUploadProgress} from "../utils/UploadProgress";
import {downloadMessageFile, fetchMessageFileBlob, fileSizeLabel} from "../utils/Files";
import RetryIcon from "@mui/icons-material/ReplayRounded";
import VideoViewer, {formatClock} from "./VideoViewer";

// Проигрыватели звука и видео из сообщений. Защита: сервер определяет тип файла по
// содержимому, здесь в плеер идёт только Blob с типом audio/* или video/* из
// белого списка (см. safeMediaType); в DOM нет ничего, кроме <audio>/<video>, а
// имя файла и подписи выводятся только текстом.

const urlCache = new Map(); // «чат:сообщение» → Promise<адрес Blob>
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
let activeAudio = null; // играет одно за раз

function loadUrl(key, chatId, messageId, file, mimeHint, onProgress) {
    let pending = urlCache.get(key);
    if (!pending) {
        pending = fetchMessageFileBlob(chatId, messageId, file, mimeHint, onProgress).then((blob) => {
            if (mimeHint.startsWith("audio/") && !peakCache.has(key)) {
                peakCache.set(key, readPeaks(blob).catch(() => null));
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

export function AudioPlayer({chatId, messageId, file, voice, uploadId, failed, onError}) {
    const key = `${chatId}:${messageId}`;
    const audioRef = useRef(null);
    const [state, setState] = useState("idle"); // idle | loading | ready
    const [loaded, setLoaded] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(voice?.duration_ms ? voice.duration_ms / 1000 : 0);
    const [rate, setRate] = useState(1);
    const sent = useUploadFraction(uploadId);
    const uploading = Boolean(uploadId) && !failed;
    const [peaks, setPeaks] = useState(null);

    // Голосовое подгружается сразу: дорожка видна ещё до нажатия.
    useEffect(() => {
        if (!voice || uploading || !(Number(messageId) > 0)) return undefined;
        let alive = true;
        loadUrl(key, chatId, messageId, file, voice.mime_type || "audio/mp4", () => {})
            .then(() => peakCache.get(key))
            .then((found) => alive && found && setPeaks(found))
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, [key, uploading]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => {
        const audio = audioRef.current;
        if (audio) {
            audio.pause();
            if (activeAudio === audio) activeAudio = null;
        }
    }, []);

    async function ensureAudio() {
        if (audioRef.current) return audioRef.current;
        setState("loading");
        const url = await loadUrl(key, chatId, messageId, file, voice?.mime_type || "audio/mp4", setLoaded);
        const audio = new Audio();
        audio.preload = "auto";
        audio.src = url;
        audio.addEventListener("timeupdate", () => setTime(audio.currentTime));
        audio.addEventListener("loadedmetadata", () => {
            if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration);
        });
        audio.addEventListener("play", () => setPlaying(true));
        audio.addEventListener("pause", () => setPlaying(false));
        audio.addEventListener("ended", () => {
            setPlaying(false);
            setTime(0);
        });
        audioRef.current = audio;
        setState("ready");
        return audio;
    }

    async function toggle() {
        if (uploading || !(Number(messageId) > 0)) return;
        try {
            const audio = await ensureAudio();
            if (audio.paused) {
                if (activeAudio && activeAudio !== audio) activeAudio.pause();
                activeAudio = audio;
                audio.playbackRate = rate;
                await audio.play();
            } else {
                audio.pause();
            }
        } catch (e) {
            setState(audioRef.current ? "ready" : "idle");
            onError?.(e);
        }
    }

    async function seek(value) {
        const audio = audioRef.current || (voice && !uploading && Number(messageId) > 0
            ? await ensureAudio().catch(() => null) : null);
        if (!audio) return;
        audio.currentTime = Number(value) || 0;
        setTime(audio.currentTime);
    }

    function nextRate() {
        const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
        setRate(next);
        if (audioRef.current) audioRef.current.playbackRate = next;
    }

    const busy = uploading || state === "loading";
    const fraction = uploading ? sent : loaded;
    const shown = playing || time > 0 ? time : duration;
    return (
        <div className={`message-audio${voice ? " is-voice" : ""}`}>
            <button
                type="button"
                className="message-audio-btn"
                aria-label={playing ? "Pause" : "Play"}
                onClick={toggle}
            >
                {busy
                    ? <span className="message-file-ring" style={{"--p": Math.round((fraction || 0) * 100)}}/>
                    : playing ? <PauseIcon/> : <PlayIcon/>}
            </button>
            <div className="message-audio-body">
                {!voice && <span className="message-audio-name">{file?.name || "Audio"}</span>}
                <span className={voice ? "message-wave" : "message-audio-track"}>
                    {voice && (
                        <span className="message-wave-bars" aria-hidden="true">
                            {Array.from({length: WAVE_BARS}, (_, bar) => (
                                <i
                                    key={bar}
                                    className={bar / WAVE_BARS < time / (duration || 1) ? "is-played" : undefined}
                                    style={{"--h": peaks ? peaks[bar] : 0}}
                                />
                            ))}
                        </span>
                    )}
                    <input
                        type="range"
                        className="message-audio-seek"
                        aria-label="Position"
                        min={0}
                        max={duration || 1}
                        step={0.05}
                        value={Math.min(time, duration || 1)}
                        disabled={!voice && state !== "ready"}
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
