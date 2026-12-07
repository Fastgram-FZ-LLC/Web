import {useEffect, useRef, useState} from "react";
import MicIcon from "@mui/icons-material/MicRounded";
import MicOffIcon from "@mui/icons-material/MicOffRounded";
import VideocamIcon from "@mui/icons-material/VideocamRounded";
import VideocamOffIcon from "@mui/icons-material/VideocamOffRounded";
import CallEndIcon from "@mui/icons-material/CallEndRounded";
import CallIcon from "@mui/icons-material/CallRounded";
import MinimizeIcon from "@mui/icons-material/CloseFullscreenRounded";
import ExpandIcon from "@mui/icons-material/OpenInFullRounded";
import {
    acceptCall, endCall, formatCallTime, getCall, getCallStreams,
    rejectCall, subscribeCall, toggleCamera, toggleMute,
} from "../utils/Calls";
import {canChooseSpeaker, getCallPrefs} from "../utils/CallDevices";
import "./css/call.css";

// свёрнутое окошко (те же размеры в call.css)
const MINI_WIDTH = 260;
const MINI_HEIGHT = 190;

// не даём утащить окошко за край экрана
const clampMini = ({x, y}) => ({
    x: Math.max(8, Math.min(x, window.innerWidth - MINI_WIDTH - 8)),
    y: Math.max(8, Math.min(y, window.innerHeight - MINI_HEIGHT - 8)),
});

// Окно звонка поверх всего: входящий (принять/отклонить), исходящий, разговор.
// Звонок можно свернуть в перетаскиваемое окошко и пользоваться мессенджером.
export default function CallOverlay() {
    const [call, setCall] = useState(getCall());
    const audioRef = useRef(null);
    const remoteRef = useRef(null);
    const localRef = useRef(null);
    useEffect(() => subscribeCall(setCall), []);
    const [minimized, setMinimized] = useState(false);
    const [position, setPosition] = useState(null);
    const dragRef = useRef(null);

    // новый звонок всегда открывается на весь экран
    useEffect(() => setMinimized(false), [call?.callId]);
    useEffect(() => {
        const keepInside = () => setPosition((p) => p && clampMini(p));
        window.addEventListener("resize", keepInside);
        return () => window.removeEventListener("resize", keepInside);
    }, []);

    const {remoteStream, remoteVideoStream, localStream} = getCallStreams();
    // подключаем потоки после каждого изменения (дорожки приходят по одной)
    useEffect(() => {
        [[audioRef, remoteStream], [remoteRef, remoteVideoStream], [localRef, localStream]].forEach(([ref, stream]) => {
            if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
        });
        // выбранный динамик (где браузер это умеет)
        const {speakerId} = getCallPrefs();
        const audio = audioRef.current;
        if (audio && speakerId && canChooseSpeaker() && audio.sinkId !== speakerId) {
            audio.setSinkId(speakerId).catch(() => {}); // отключили — играет обычный
        }
    });

    if (!call || call.phase === "idle") return null;
    const {phase, peerName, peerAvatar, muted, cameraOn, peerCamera, cameraError, seconds, reason, reconnecting, direction} = call;
    const hasRemoteVideo = Boolean(peerCamera && remoteVideoStream && phase === "active");
    const hasLocalVideo = Boolean(cameraOn && localStream && phase !== "ended");
    // обе камеры — экран пополам; только моя (и пока дозваниваемся) — она на весь экран
    const gallery = hasLocalVideo && hasRemoteVideo;
    const selfFull = hasLocalVideo && !hasRemoteVideo;
    const mini = minimized && phase !== "incoming";
    const minimize = () => {
        // в первый раз — справа под шапкой чата, дальше — где оставили
        setPosition((p) => clampMini(p || {x: window.innerWidth, y: 76}));
        setMinimized(true);
    };
    const startDrag = (e) => {
        if (!mini || e.button !== 0 || e.target.closest("button")) return;
        dragRef.current = {dx: e.clientX - position.x, dy: e.clientY - position.y};
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };
    const moveDrag = (e) => {
        const drag = dragRef.current;
        if (drag) setPosition(clampMini({x: e.clientX - drag.dx, y: e.clientY - drag.dy}));
    };
    const stopDrag = () => { dragRef.current = null; };
    const peerPicture = peerAvatar
        ? <img src={peerAvatar} alt=""/>
        : <span>{(peerName || "?").slice(0, 1).toUpperCase()}</span>;
    const title = phase === "incoming"
        ? "Incoming call"
        : phase === "outgoing" ? "Calling…"
            : phase === "connecting" ? "Connecting…"
                : phase === "ended" ? (reason || "Call ended")
                    : reconnecting ? "Reconnecting…" : formatCallTime(seconds);

    return (
        <div className={mini
            ? `call-overlay is-mini is-${phase}${hasRemoteVideo || hasLocalVideo ? " has-video" : ""}`
            : `call-overlay is-${phase}${hasRemoteVideo || selfFull ? " has-video" : ""}${selfFull ? " is-self-video" : ""}${gallery ? " is-gallery" : ""}`}
             style={mini ? {left: position.x, top: position.y} : undefined}
             onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}
             role="dialog" aria-label="Call">
            {!mini && phase !== "incoming" && phase !== "ended" && (
                <button type="button" className="call-minimize" onClick={minimize} aria-label="Minimize call" title="Minimize">
                    <MinimizeIcon/>
                </button>
            )}
            {/* звук собеседника отдельно; его видео на весь экран, пока камера включена */}
            <audio ref={audioRef} autoPlay/>
            <video ref={remoteRef} className="call-remote" autoPlay playsInline muted hidden={!hasRemoteVideo}/>
            <div className="call-center">
                {!hasRemoteVideo && !hasLocalVideo && (
                    <div className={`call-avatar${phase === "incoming" || phase === "outgoing" ? " is-pulsing" : ""}`}>
                        {peerPicture}
                    </div>
                )}
                <div className="call-title">
                    {/* на экране своё видео — аватарка собеседника рядом с именем */}
                    {!mini && selfFull && <span className="call-title-avatar">{peerPicture}</span>}
                    <h2 className="call-name">{peerName}</h2>
                </div>
                {!mini && selfFull && phase === "active" && (
                    <div className="call-peer-off" role="status">
                        <VideocamOffIcon/>
                        <span>{peerName}'s camera is off</span>
                    </div>
                )}
                <p className="call-status" aria-live="polite">{(phase !== "ended" && cameraError) || title}</p>
            </div>

            {hasLocalVideo && (
                <video ref={localRef} className={`call-local${selfFull ? " is-full" : ""}`} autoPlay playsInline muted/>
            )}
            {gallery && !mini && (
                <>
                    <span className="call-tile-label is-peer">{peerName}</span>
                    <span className="call-tile-label is-me">You</span>
                </>
            )}

            <div className="call-controls">
                {phase === "incoming" ? (
                    <>
                        <button type="button" className="call-btn is-decline" onClick={rejectCall} aria-label="Decline">
                            <CallEndIcon/>
                        </button>
                        <button type="button" className="call-btn is-accept" onClick={acceptCall} aria-label="Accept">
                            <CallIcon/>
                        </button>
                    </>
                ) : phase === "ended" ? null : (
                    <>
                        <button type="button" className={`call-btn${muted ? " is-active" : ""}`} onClick={toggleMute}
                                aria-label={muted ? "Unmute microphone" : "Mute microphone"}>
                            {muted ? <MicOffIcon/> : <MicIcon/>}
                        </button>
                        <button type="button" className={`call-btn${cameraOn ? " is-active" : ""}`} onClick={toggleCamera}
                                aria-label={cameraOn ? "Turn camera off" : "Turn camera on"} aria-pressed={cameraOn}>
                            {cameraOn ? <VideocamIcon/> : <VideocamOffIcon/>}
                        </button>
                        {mini && (
                            <button type="button" className="call-btn" onClick={() => setMinimized(false)}
                                    aria-label="Expand call" title="Expand">
                                <ExpandIcon/>
                            </button>
                        )}
                        <button type="button" className="call-btn is-decline" onClick={endCall}
                                aria-label={direction === "out" && phase === "outgoing" ? "Cancel call" : "End call"}>
                            <CallEndIcon/>
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
