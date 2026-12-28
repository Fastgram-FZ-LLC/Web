import {useEffect, useRef, useState} from "react";
import PlayIcon from "@mui/icons-material/PlayArrowRounded";
import PauseIcon from "@mui/icons-material/PauseRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import Replay10Icon from "@mui/icons-material/Replay10Rounded";
import Forward10Icon from "@mui/icons-material/Forward10Rounded";
import PrevIcon from "@mui/icons-material/SkipPreviousRounded";
import NextIcon from "@mui/icons-material/SkipNextRounded";
import {musicNeighbors, skipMusic} from "./MediaPlayers";
import MusicIcon from "@mui/icons-material/MusicNoteRounded";
import MicIcon from "@mui/icons-material/MicRounded";
import {
    getAudioState, registerHeaderSlot, seekTrack, setTrackRate, skipBy, stopTrack, subscribeAudio, toggleTrack
} from "../utils/AudioController";
import {formatClock} from "./VideoViewer";
import Marquee from "./Marquee";
import "./css/audio-bar.css";

const RATES = [1, 1.5, 2];

// Кнопка: нажатие — одно действие, удержание — перемотка, пока держат.
function HoldButton({label, onTap, onHold, disabled, children}) {
    const timer = useRef(null);
    const repeat = useRef(null);
    const held = useRef(false);
    const stop = () => {
        clearTimeout(timer.current);
        clearInterval(repeat.current);
    };
    useEffect(() => stop, []);
    const down = () => {
        held.current = false;
        stop();
        timer.current = setTimeout(() => {
            held.current = true;
            onHold();
            repeat.current = setInterval(onHold, 200);
        }, 450);
    };
    return (
        <button
            type="button"
            className={`audio-bar-btn${disabled ? " is-dim" : ""}`}
            aria-label={label}
            title={`${label} (hold to seek)`}
            onPointerDown={down}
            onPointerUp={stop}
            onPointerLeave={stop}
            onPointerCancel={stop}
            onClick={() => {
                if (held.current) {
                    held.current = false;
                    return;
                }
                onTap();
            }}
        >
            {children}
        </button>
    );
}

// Панель сверху: появляется, пока что-то играет или стоит на паузе, и не пропадает при смене
// чата. Название и автор выводятся только текстом.
export default function AudioBar({inline = false, offsetLeft = 0, chatId = null}) {
    const [audio, setAudio] = useState(getAudioState);
    const [shown, setShown] = useState(() => Boolean(getAudioState().track));
    const [leaving, setLeaving] = useState(false);
    const lastTrack = useRef(audio.track);

    useEffect(() => subscribeAudio(setAudio), []);
    // Внутри шапки чата: занимаем её место, пока шапка открыта.
    useEffect(() => (inline ? registerHeaderSlot() : undefined), [inline]);

    useEffect(() => {
        if (audio.track) {
            lastTrack.current = audio.track;
            setLeaving(false);
            setShown(true);
            return undefined;
        }
        if (!shown) return undefined;
        setLeaving(true);
        const timer = setTimeout(() => {
            setShown(false);
            setLeaving(false);
        }, 220);
        return () => clearTimeout(timer);
    }, [audio.track]); // eslint-disable-line react-hooks/exhaustive-deps

    // Плавающая панель уступает место той, что в шапке чата.
    if (!inline && audio.headerSlots > 0) return null;
    if (!shown) return null;
    const track = audio.track || lastTrack.current;
    if (!track) return null;
    const duration = audio.duration || track.duration || 0;
    const progress = duration ? Math.min(1, audio.time / duration) : 0;
    // Очередь песен принадлежит своему чату: в другом чате кнопок «назад/вперёд» по песням нет, там перемотка.
    const ownChat = !inline || chatId == null || String(track.key).split(":")[0] === String(chatId);
    const neighbors = ownChat ? musicNeighbors(track) : {prev: false, next: false};
    const nextRate = () => setTrackRate(RATES[(RATES.indexOf(audio.rate) + 1) % RATES.length]);

    return (
        <div
            className={`audio-bar${inline ? " is-inline" : ""}${leaving ? " is-leaving" : ""}${audio.playing ? " is-playing" : ""}`}
            role="region"
            aria-label="Now playing"
            // Без чата плашка стоит по центру окна чата, а не всей страницы: сайдбар слева не считается.
            style={!inline && offsetLeft > 0 ? {
                left: `calc(${offsetLeft}px + (100vw - ${offsetLeft}px) / 2)`,
                width: `min(620px, calc(100vw - ${offsetLeft}px - 20px))`,
            } : undefined}
        >
            <span className={`audio-bar-art${track.cover ? " has-cover" : ""}`} aria-hidden="true">
                {track.cover ? <img src={track.cover} alt="" draggable={false}/> : track.voice ? <MicIcon/> : <MusicIcon/>}
            </span>
            <div className="audio-bar-main">
                <div className="audio-bar-text">
                    <Marquee className="audio-bar-title" text={track.title}/>
                    <Marquee className="audio-bar-sub" text={track.subtitle}/>
                </div>
                <div className="audio-bar-seekrow">
                    <span className="audio-bar-time">{formatClock(audio.time)}</span>
                    <input
                        type="range"
                        className="audio-bar-seek"
                        style={{"--p": `${Math.round(progress * 100)}%`}}
                        aria-label="Position"
                        min={0}
                        max={duration || 1}
                        step={0.05}
                        value={Math.min(audio.time, duration || 1)}
                        onChange={(e) => seekTrack(e.target.value)}
                    />
                    <span className="audio-bar-time">{formatClock(duration)}</span>
                </div>
            </div>
            <div className="audio-bar-controls">
                {neighbors.prev || neighbors.next ? (
                    <HoldButton
                        label="Previous song"
                        onTap={() => (audio.time > 3 || !neighbors.prev ? seekTrack(0) : skipMusic(track, "prev"))}
                        onHold={() => skipBy(-5)}
                    >
                        <PrevIcon/>
                    </HoldButton>
                ) : (
                    <button type="button" className="audio-bar-btn" aria-label="Back 10 seconds" onClick={() => skipBy(-10)}>
                        <Replay10Icon/>
                    </button>
                )}
                <button type="button" className="audio-bar-btn is-main" aria-label={audio.playing ? "Pause" : "Play"} onClick={toggleTrack}>
                    {audio.playing ? <PauseIcon/> : <PlayIcon/>}
                </button>
                {neighbors.prev || neighbors.next ? (
                    <HoldButton
                        label="Next song"
                        disabled={!neighbors.next}
                        onTap={() => neighbors.next && skipMusic(track, "next")}
                        onHold={() => skipBy(5)}
                    >
                        <NextIcon/>
                    </HoldButton>
                ) : (
                    <button type="button" className="audio-bar-btn" aria-label="Forward 10 seconds" onClick={() => skipBy(10)}>
                        <Forward10Icon/>
                    </button>
                )}
                <button type="button" className="audio-bar-rate" aria-label="Speed" onClick={nextRate}>{audio.rate}x</button>
                <button type="button" className="audio-bar-btn" aria-label="Close player" onClick={stopTrack}>
                    <CloseIcon/>
                </button>
            </div>
        </div>
    );
}
