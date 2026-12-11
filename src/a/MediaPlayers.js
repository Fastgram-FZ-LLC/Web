import {useEffect, useRef, useState} from "react";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import PauseIcon from "@mui/icons-material/PauseRounded";
import {getUploadProgress, subscribeUploadProgress} from "../utils/UploadProgress";
import {fetchMessageFileBlob, fileSizeLabel} from "../utils/Files";

// Проигрыватели звука и видео из сообщений. Защита: сервер определяет тип файла по
// содержимому, здесь в плеер идёт только Blob с типом audio/* или video/* из
// белого списка (см. safeMediaType); в DOM нет ничего, кроме <audio>/<video>, а
// имя файла и подписи выводятся только текстом.

const urlCache = new Map(); // «чат:сообщение» → Promise<адрес Blob>
let activeAudio = null; // играет одно за раз

function loadUrl(key, chatId, messageId, file, mimeHint, onProgress) {
    let pending = urlCache.get(key);
    if (!pending) {
        pending = fetchMessageFileBlob(chatId, messageId, file, mimeHint, onProgress).then((blob) => URL.createObjectURL(blob));
        urlCache.set(key, pending);
        pending.catch(() => urlCache.delete(key));
        // не копим бесконечно: старые адреса отпускаем
        if (urlCache.size > 12) {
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

    function seek(value) {
        const audio = audioRef.current;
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
                <input
                    type="range"
                    className="message-audio-seek"
                    aria-label="Position"
                    min={0}
                    max={duration || 1}
                    step={0.05}
                    value={Math.min(time, duration || 1)}
                    disabled={state !== "ready"}
                    onChange={(e) => seek(e.target.value)}
                />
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

export function VideoPlayer({chatId, messageId, file, uploadId, failed, onError}) {
    const key = `${chatId}:${messageId}`;
    const [state, setState] = useState("idle"); // idle | loading | ready
    const [loaded, setLoaded] = useState(0);
    const [url, setUrl] = useState(null);
    const sent = useUploadFraction(uploadId);
    const uploading = Boolean(uploadId) && !failed;

    async function open() {
        if (uploading || state !== "idle" || !(Number(messageId) > 0)) return;
        setState("loading");
        try {
            setUrl(await loadUrl(key, chatId, messageId, file, "video/mp4", setLoaded));
            setState("ready");
        } catch (e) {
            setState("idle");
            onError?.(e);
        }
    }

    if (state === "ready" && url) {
        return (
            <video
                className="message-video"
                src={url}
                controls
                autoPlay
                playsInline
                preload="metadata"
                controlsList="nodownload noremoteplayback"
                disablePictureInPicture
            />
        );
    }
    const busy = uploading || state === "loading";
    return (
        <div className="message-video is-placeholder" role="button" tabIndex={0} onClick={open}
             onKeyDown={(e) => {
                 if (e.key === "Enter" || e.key === " ") {
                     e.preventDefault();
                     open();
                 }
             }}>
            <span className="message-audio-btn">
                {busy
                    ? <span className="message-file-ring" style={{"--p": Math.round(((uploading ? sent : loaded) || 0) * 100)}}/>
                    : <PlayIcon/>}
            </span>
            <span className="message-video-info">
                <span className="message-audio-name">{file?.name || "Video"}</span>
                <span className="message-audio-time">{fileSizeLabel(file?.size)}</span>
            </span>
        </div>
    );
}
