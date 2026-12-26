import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import PauseIcon from "@mui/icons-material/PauseRounded";
import VolumeIcon from "@mui/icons-material/VolumeUpRounded";
import VolumeLowIcon from "@mui/icons-material/VolumeDownRounded";
import MuteIcon from "@mui/icons-material/VolumeOffRounded";
import FullscreenIcon from "@mui/icons-material/FullscreenRounded";
import FullscreenExitIcon from "@mui/icons-material/FullscreenExitRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import DownloadIcon from "@mui/icons-material/FileDownloadOutlined";
import BackIcon from "@mui/icons-material/Replay10Rounded";
import ForwardIcon from "@mui/icons-material/Forward10Rounded";
import ReplayIcon from "@mui/icons-material/ReplayRounded";

// Свой проигрыватель видео из сообщений: без встроенных кнопок браузера. Видео идёт в <video>
// только как Blob с проверенным типом (см. safeMediaType), всё остальное здесь — наши кнопки.

const RATES = [0.5, 1, 1.25, 1.5, 2];
const HIDE_AFTER_MS = 2600;

export function formatClock(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rest = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}

// Название без расширения: «.mp4» в углу плеера ни к чему.
function plainName(name) {
    return String(name || "").replace(/\.[^./\\]{1,8}$/, "");
}

// anchor — превью в чате: плеер вылетает из него и в него же возвращается.
export default function VideoViewer({url, name, anchor, onClose, onDownload}) {
    const rootRef = useRef(null);
    const closing = useRef(false);
    const stageRef = useRef(null);
    const videoRef = useRef(null);
    const barRef = useRef(null);
    const hideTimer = useRef(0);
    const [playing, setPlaying] = useState(false);
    const [ended, setEnded] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [buffered, setBuffered] = useState(0);
    const [volume, setVolume] = useState(1);
    const [muted, setMuted] = useState(false);
    const [rate, setRate] = useState(1);
    const [full, setFull] = useState(false);
    const [idle, setIdle] = useState(false);
    const [failed, setFailed] = useState(false);
    const [waiting, setWaiting] = useState(true);
    const [hover, setHover] = useState(null); // {x, at}: подсказка времени над полосой
    const [pulse, setPulse] = useState(0); // растёт при каждом нажатии: значок в центре вспыхивает

    // Плеер вылетает из превью: сначала он размером с него и там же, потом растёт до своего места.
    const fly = useCallback((reverse) => {
        const stage = stageRef.current;
        const root = rootRef.current;
        if (!stage || !root || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
        const from = anchor?.current?.getBoundingClientRect?.();
        const to = stage.getBoundingClientRect();
        let start = {transform: "scale(0.9)", opacity: 0};
        if (from && from.width > 0 && to.width > 0) {
            const dx = from.left + from.width / 2 - (to.left + to.width / 2);
            const dy = from.top + from.height / 2 - (to.top + to.height / 2);
            start = {transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})`, opacity: 0.55, borderRadius: "40px"};
        }
        const end = {transform: "none", opacity: 1, borderRadius: "18px"};
        const options = {duration: reverse ? 260 : 420, easing: reverse ? "cubic-bezier(.4,0,.8,.4)" : "cubic-bezier(.16,1,.3,1)", fill: "both"};
        root.animate([{opacity: reverse ? 1 : 0}, {opacity: reverse ? 0 : 1}], {duration: options.duration, easing: "ease-out", fill: "both"});
        const run = stage.animate(reverse ? [end, start] : [start, end], options);
        return run.finished.catch(() => {});
    }, [anchor]);
    useLayoutEffect(() => {
        fly(false);
    }, [fly]);
    const requestClose = useCallback(() => {
        if (closing.current) return;
        closing.current = true;
        videoRef.current?.pause();
        fly(true).then(onClose);
    }, [fly, onClose]);

    const wake = useCallback(() => {
        setIdle(false);
        window.clearTimeout(hideTimer.current);
        hideTimer.current = window.setTimeout(() => setIdle(true), HIDE_AFTER_MS);
    }, []);
    useEffect(() => {
        wake();
        return () => window.clearTimeout(hideTimer.current);
    }, [wake]);

    const toggle = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;
        setPulse((n) => n + 1);
        if (video.paused || video.ended) video.play().catch(() => {});
        else video.pause();
    }, []);
    const skip = useCallback((seconds) => {
        const video = videoRef.current;
        if (!video || !Number.isFinite(video.duration)) return;
        video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + seconds));
        setTime(video.currentTime);
    }, []);
    const toggleFull = useCallback(() => {
        const stage = stageRef.current;
        if (!stage) return;
        if (document.fullscreenElement) document.exitFullscreen?.();
        else stage.requestFullscreen?.().catch(() => {});
    }, []);
    const changeVolume = useCallback((value) => {
        const video = videoRef.current;
        const next = Math.min(1, Math.max(0, value));
        setVolume(next);
        setMuted(next === 0);
        if (video) {
            video.volume = next;
            video.muted = next === 0;
        }
    }, []);
    const toggleMute = useCallback(() => {
        const video = videoRef.current;
        const next = !muted;
        setMuted(next);
        if (video) video.muted = next;
        if (!next && volume === 0) changeVolume(0.6);
    }, [muted, volume, changeVolume]);
    const nextRate = useCallback(() => {
        const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
        setRate(next);
        if (videoRef.current) videoRef.current.playbackRate = next;
    }, [rate]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape") {
                if (!document.fullscreenElement) requestClose();
                return;
            }
            wake();
            if (e.key === " " || e.key === "k") {
                e.preventDefault();
                toggle();
            } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                skip(-5);
            } else if (e.key === "ArrowRight") {
                e.preventDefault();
                skip(5);
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                changeVolume((muted ? 0 : volume) + 0.1);
            } else if (e.key === "ArrowDown") {
                e.preventDefault();
                changeVolume((muted ? 0 : volume) - 0.1);
            } else if (e.key === "f") {
                toggleFull();
            } else if (e.key === "m") {
                toggleMute();
            }
        };
        const onFull = () => setFull(Boolean(document.fullscreenElement));
        window.addEventListener("keydown", onKey);
        document.addEventListener("fullscreenchange", onFull);
        return () => {
            window.removeEventListener("keydown", onKey);
            document.removeEventListener("fullscreenchange", onFull);
        };
    }, [requestClose, wake, toggle, skip, changeVolume, toggleFull, toggleMute, muted, volume]);

    // Полоса времени: нажать или потянуть.
    const seekFrom = (clientX) => {
        const bar = barRef.current;
        const video = videoRef.current;
        if (!bar || !video || !Number.isFinite(video.duration)) return null;
        const box = bar.getBoundingClientRect();
        const fraction = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
        return {fraction, at: fraction * video.duration, x: fraction * box.width};
    };
    const onBarDown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const found = seekFrom(e.clientX);
        if (!found) return;
        videoRef.current.currentTime = found.at;
        setTime(found.at);
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.dataset.drag = "1";
    };
    const onBarMove = (e) => {
        const found = seekFrom(e.clientX);
        if (!found) return;
        setHover({x: found.x, at: found.at});
        if (e.currentTarget.dataset.drag) {
            videoRef.current.currentTime = found.at;
            setTime(found.at);
        }
    };
    const onBarUp = (e) => {
        delete e.currentTarget.dataset.drag;
    };

    const media = () => ({
        onLoadedMetadata: (e) => {
            if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
            setWaiting(false);
        },
        onTimeUpdate: (e) => {
            setTime(e.currentTarget.currentTime);
            const ranges = e.currentTarget.buffered;
            if (ranges.length) setBuffered(ranges.end(ranges.length - 1));
        },
        onPlay: () => { setPlaying(true); setEnded(false); },
        onPause: () => setPlaying(false),
        onEnded: () => { setPlaying(false); setEnded(true); setIdle(false); },
        onWaiting: () => setWaiting(true),
        onPlaying: () => setWaiting(false),
        onCanPlay: () => setWaiting(false),
        onError: () => { setFailed(true); setWaiting(false); },
    });

    const shownVolume = muted ? 0 : volume;
    const VolumeGlyph = shownVolume === 0 ? MuteIcon : shownVolume < 0.5 ? VolumeLowIcon : VolumeIcon;
    const played = duration ? (time / duration) * 100 : 0;
    const loaded = duration ? (buffered / duration) * 100 : 0;
    const hiding = idle && playing && !hover;

    return createPortal(
        <div ref={rootRef} className="vv" role="dialog" aria-modal="true" aria-label="Video" onClick={requestClose}>
            <div
                ref={stageRef}
                className={`vv-stage${hiding ? " is-idle" : ""}${full ? " is-full" : ""}`}
                onClick={(e) => e.stopPropagation()}
                onMouseMove={wake}
                onTouchStart={wake}
            >
                <video
                    ref={videoRef}
                    className="vv-video"
                    src={url}
                    autoPlay
                    playsInline
                    preload="auto"
                    disablePictureInPicture
                    controlsList="nodownload noremoteplayback"
                    onClick={toggle}
                    onDoubleClick={toggleFull}
                    {...media()}
                />
                {waiting && !failed && <span className="vv-spinner" aria-hidden="true"/>}
                {pulse > 0 && !failed && (
                    <span key={pulse} className="vv-pulse" aria-hidden="true">
                        {playing ? <PlayIcon/> : <PauseIcon/>}
                    </span>
                )}
                {(ended || (!playing && !waiting && time === 0 && !failed)) && (
                    <button type="button" className="vv-bigplay" aria-label={ended ? "Replay" : "Play"} onClick={toggle}>
                        {ended ? <ReplayIcon/> : <PlayIcon/>}
                    </button>
                )}
                {failed && (
                    <div className="vv-failed">
                        <p>This video cannot be played here.</p>
                        {onDownload && (
                            <button type="button" className="vv-pill" onClick={onDownload}><DownloadIcon/> Download</button>
                        )}
                    </div>
                )}

                <div className="vv-top">
                    <span className="vv-title">{plainName(name)}</span>
                    <span className="vv-actions">
                        {onDownload && (
                            <button type="button" className="vv-btn" aria-label="Download" title="Download" onClick={onDownload}>
                                <DownloadIcon/>
                            </button>
                        )}
                        <button type="button" className="vv-btn" aria-label="Close" title="Close (Esc)" onClick={requestClose}>
                            <CloseIcon/>
                        </button>
                    </span>
                </div>

                <div className="vv-bottom">
                    <div
                        ref={barRef}
                        className="vv-bar"
                        role="slider"
                        aria-label="Position"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(duration)}
                        aria-valuenow={Math.round(time)}
                        tabIndex={0}
                        onPointerDown={onBarDown}
                        onPointerMove={onBarMove}
                        onPointerUp={onBarUp}
                        onPointerCancel={onBarUp}
                        onPointerLeave={() => setHover(null)}
                    >
                        <span className="vv-bar-track">
                            <span className="vv-bar-loaded" style={{width: `${loaded}%`}}/>
                            <span className="vv-bar-played" style={{width: `${played}%`}}/>
                        </span>
                        <span className="vv-bar-thumb" style={{left: `${played}%`}}/>
                        {hover && <span className="vv-tip" style={{left: hover.x}}>{formatClock(hover.at)}</span>}
                    </div>
                    <div className="vv-row">
                        <button type="button" className="vv-btn" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
                            {playing ? <PauseIcon/> : <PlayIcon/>}
                        </button>
                        <button type="button" className="vv-btn is-small" aria-label="Back 10 seconds" title="−10 s" onClick={() => skip(-10)}>
                            <BackIcon/>
                        </button>
                        <button type="button" className="vv-btn is-small" aria-label="Forward 10 seconds" title="+10 s" onClick={() => skip(10)}>
                            <ForwardIcon/>
                        </button>
                        <span className="vv-clock">{formatClock(time)} <i>/</i> {formatClock(duration)}</span>
                        <span className="vv-space"/>
                        <span className="vv-volume">
                            <button type="button" className="vv-btn" aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>
                                <VolumeGlyph/>
                            </button>
                            <input
                                type="range"
                                className="vv-range"
                                aria-label="Volume"
                                min={0}
                                max={1}
                                step={0.02}
                                value={shownVolume}
                                style={{"--v": `${shownVolume * 100}%`}}
                                onChange={(e) => changeVolume(Number(e.target.value))}
                            />
                        </span>
                        <button type="button" className="vv-btn vv-rate" aria-label="Speed" title="Speed" onClick={nextRate}>
                            {rate}x
                        </button>
                        <button type="button" className="vv-btn" aria-label={full ? "Exit full screen" : "Full screen"} title="Full screen (F)" onClick={toggleFull}>
                            {full ? <FullscreenExitIcon/> : <FullscreenIcon/>}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}
