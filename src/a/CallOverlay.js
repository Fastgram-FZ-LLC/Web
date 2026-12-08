import {useEffect, useLayoutEffect, useRef, useState} from "react";
import MicIcon from "@mui/icons-material/MicRounded";
import MicOffIcon from "@mui/icons-material/MicOffRounded";
import VideocamIcon from "@mui/icons-material/VideocamRounded";
import VideocamOffIcon from "@mui/icons-material/VideocamOffRounded";
import CallEndIcon from "@mui/icons-material/CallEndRounded";
import CallIcon from "@mui/icons-material/CallRounded";
import LockIcon from "@mui/icons-material/LockRounded";
import MinimizeIcon from "@mui/icons-material/CloseFullscreenRounded";
import ExpandIcon from "@mui/icons-material/OpenInFullRounded";
import SettingsIcon from "@mui/icons-material/SettingsRounded";
import ScreenShareIcon from "@mui/icons-material/ScreenShareRounded";
import StopScreenShareIcon from "@mui/icons-material/StopScreenShareRounded";
import {
    acceptCall, endCall, formatCallTime, getCall, getCallStreams,
    canShareScreen, rejectCall, subscribeCall, toggleCamera, toggleMute, toggleScreenShare,
} from "../utils/Calls";
import {canChooseSpeaker, getCallPrefs} from "../utils/CallDevices";
import {useSettingsPanel} from "./CallSettingsPanel";
import "./css/call.css";

// свёрнутое окошко (те же размеры в call.css)
const MINI_WIDTH = 260;
const MINI_HEIGHT = 250;

const MINI_GAP = 8; // зазор до края экрана
const miniMaxX = () => Math.max(MINI_GAP, window.innerWidth - MINI_WIDTH - MINI_GAP);
const miniMaxY = () => Math.max(MINI_GAP, window.innerHeight - MINI_HEIGHT - MINI_GAP);

// не даём утащить окошко за край экрана
const clampMini = ({x, y, edge}) => ({
    x: Math.max(MINI_GAP, Math.min(x, miniMaxX())),
    y: Math.max(MINI_GAP, Math.min(y, miniMaxY())),
    edge,
});

// прижать к своему краю (и после изменения размеров окна тоже)
const stickMini = (p) => {
    const next = clampMini(p);
    if (p.edge === "left") next.x = MINI_GAP;
    if (p.edge === "right") next.x = miniMaxX();
    if (p.edge === "top") next.y = MINI_GAP;
    if (p.edge === "bottom") next.y = miniMaxY();
    return next;
};

// отпустили — окошко прилипает к ближайшему краю
const nearestEdge = ({x, y}) => Object.entries({
    left: x - MINI_GAP,
    right: miniMaxX() - x,
    top: y - MINI_GAP,
    bottom: miniMaxY() - y,
}).sort((a, b) => a[1] - b[1])[0][0];

// где внутри <video> сама картинка (поля object-fit не в счёт): центр и ширина
const pictureRect = (video) => {
    const box = video.getBoundingClientRect();
    const ratio = video.videoWidth / video.videoHeight || box.width / box.height;
    return {x: box.left + box.width / 2, y: box.top + box.height / 2, width: Math.min(box.width, box.height * ratio)};
};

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
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef(null);
    const [snapping, setSnapping] = useState(false); // плавно доезжает до края после перетаскивания

    const settings = useSettingsPanel();

    // клик по видео растягивает его на всё окно звонка, ещё клик — обратно
    const [zoom, setZoom] = useState(null); // "remote" | "local"
    const [zoomIdle, setZoomIdle] = useState(false); // мышь замерла — кнопки прячутся
    const stretchRef = useRef(null); // откуда начинать растягивание или сжатие

    // новый звонок всегда открывается на весь экран и без настроек
    useEffect(() => {
        setMinimized(false);
        settings.reset();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [call?.callId]);
    useEffect(() => {
        const keepInside = () => setPosition((p) => p && stickMini(p));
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

    const hasRemoteVideo = Boolean(call?.peerCamera && remoteVideoStream && call.phase === "active");
    const hasLocalVideo = Boolean((call?.cameraOn || call?.screenOn) && localStream && call.phase !== "ended");
    // разворачивать есть смысл, когда видео несколько или идёт демонстрация экрана
    const zoomable = call?.phase === "active" && !minimized
        && (call.screenOn || (hasRemoteVideo && (call.peerScreen || hasLocalVideo)));
    const zoomed = zoomable && ((zoom === "remote" && hasRemoteVideo) || (zoom === "local" && hasLocalVideo)) ? zoom : null;
    const isZoomed = Boolean(zoomed);
    useEffect(() => {
        if (zoom && !zoomed) setZoom(null); // это видео выключили или звонок свернули
    }, [zoom, zoomed]);
    useEffect(() => {
        if (!isZoomed) return undefined;
        let timer = 0;
        const wake = () => {
            setZoomIdle(false);
            clearTimeout(timer);
            timer = setTimeout(() => setZoomIdle(true), 2500);
        };
        const onKey = (e) => e.key === "Escape" && setZoom(null);
        wake();
        window.addEventListener("pointermove", wake);
        window.addEventListener("pointerdown", wake);
        window.addEventListener("keydown", onKey);
        return () => {
            clearTimeout(timer);
            setZoomIdle(false);
            window.removeEventListener("pointermove", wake);
            window.removeEventListener("pointerdown", wake);
            window.removeEventListener("keydown", onKey);
        };
    }, [isZoomed]);
    // картинка плавно едет с прежнего места на новое
    useLayoutEffect(() => {
        const start = stretchRef.current;
        stretchRef.current = null;
        if (!start?.video.isConnected || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        const to = pictureRect(start.video);
        if (!to.width || !start.from.width) return;
        start.video.animate?.([
            {translate: `${start.from.x - to.x}px ${start.from.y - to.y}px`, scale: start.from.width / to.width, zIndex: 6},
            {translate: "0px 0px", scale: 1, zIndex: 6},
        ], {duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)"});
    }, [zoomed]);

    if (!call || call.phase === "idle") return null;
    const {phase, peerName, peerAvatar, muted, cameraOn, peerScreen, screenOn, peerMuted, cameraError, seconds, reason, reconnecting, direction, securityCode, unsupported} = call;
    const peerSharing = hasRemoteVideo && peerScreen;
    // обе камеры — экран пополам; только моя (и пока дозваниваемся) — она на весь экран.
    // При демонстрации экрана своё всегда маленькое в углу
    const gallery = hasLocalVideo && hasRemoteVideo && !screenOn && !peerSharing;
    const selfFull = hasLocalVideo && !hasRemoteVideo && !screenOn;
    const mini = minimized && phase !== "incoming";
    const showSettings = !mini && phase !== "incoming" && phase !== "ended";
    const showCode = !mini && phase === "active";
    const minimize = () => {
        // в первый раз — справа под шапкой чата, дальше — где оставили
        setPosition((p) => stickMini(p || {x: miniMaxX(), y: 76, edge: "right"}));
        setSnapping(false);
        settings.reset();
        setMinimized(true);
    };
    const startDrag = (e) => {
        if (!mini || e.button !== 0 || e.target.closest("button")) return;
        dragRef.current = {dx: e.clientX - position.x, dy: e.clientY - position.y};
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setDragging(true);
    };
    const moveDrag = (e) => {
        const drag = dragRef.current;
        if (drag) setPosition(clampMini({x: e.clientX - drag.dx, y: e.clientY - drag.dy}));
    };
    const stopDrag = () => {
        if (!dragRef.current) return;
        dragRef.current = null;
        setDragging(false);
        setSnapping(true);
        setPosition((p) => stickMini({...p, edge: nearestEdge(p)}));
    };
    const toggleZoom = (which, e) => {
        // второй щелчок двойного клика не должен тут же всё вернуть
        if (!zoomable || e.detail > 1) return;
        stretchRef.current = {video: e.currentTarget, from: pictureRect(e.currentTarget)};
        if (!zoomed) settings.reset();
        setZoom(zoomed ? null : which);
    };
    const zoomClass = (which) => (zoomed === which ? " is-zoomed" : "");
    const peerMicOff = peerMuted && phase === "active" && (
        <span className="call-peer-muted" role="img" aria-label="Microphone is off" title="Microphone is off">
            <MicOffIcon/>
        </span>
    );
    const peerPicture = peerAvatar
        ? <img src={peerAvatar} alt=""/>
        : <span>{(peerName || "?").slice(0, 1).toUpperCase()}</span>;
    const title = phase === "incoming"
        ? (unsupported || "Incoming call")
        : phase === "outgoing" ? "Calling…"
            : phase === "connecting" ? "Connecting…"
                : phase === "ended" ? (reason || "Call ended")
                    : reconnecting ? "Reconnecting…" : formatCallTime(seconds);

    return (
        <div className={mini
            ? `call-overlay is-mini is-${phase}${reason ? " has-reason" : ""}${hasRemoteVideo || hasLocalVideo ? " has-video" : ""}${gallery ? " is-both" : ""}${peerSharing ? " is-peer-screen" : ""}${dragging ? " is-dragging" : ""}${snapping && !dragging ? " is-snapping" : ""}`
            : `call-overlay is-${phase}${reason ? " has-reason" : ""}${hasRemoteVideo || selfFull ? " has-video" : ""}${selfFull ? " is-self-video" : ""}${gallery ? " is-gallery" : ""}${peerSharing ? " is-peer-screen" : ""}${showSettings && settings.open ? " has-panel" : ""}${showCode ? " has-code" : ""}${zoomable ? " is-zoomable" : ""}${zoomed ? " is-zoom" : ""}${zoomed && zoomIdle ? " is-idle" : ""}`}
             style={mini ? {left: position.x, top: position.y} : undefined}
             onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}
             role="dialog" aria-label="Call">
            {!mini && phase !== "incoming" && phase !== "ended" && (
                <button type="button" className="call-minimize" onClick={minimize} aria-label="Minimize call" title="Minimize">
                    <MinimizeIcon/>
                </button>
            )}
            {showSettings && settings.panel}
            {/* звук собеседника отдельно; его видео на весь экран, пока камера включена */}
            <audio ref={audioRef} autoPlay/>
            {/* код сверки — наверху по центру */}
            {showCode && (
                <div className="call-secure">
                    {securityCode ? (
                        <>
                            <span className="call-secure-code"><LockIcon/><span>{securityCode}</span></span>
                            <span className="call-secure-text">If {peerName} sees the same numbers, the call is secure</span>
                        </>
                    ) : <span className="call-secure-text">Securing the call…</span>}
                </div>
            )}
            <div className="call-center">
                {!hasRemoteVideo && (!hasLocalVideo || screenOn) && (
                    <div className={`call-avatar${phase === "incoming" || phase === "outgoing" ? " is-pulsing" : ""}`}>
                        {peerPicture}
                    </div>
                )}
                <h2 className="call-name"><span>{peerName}</span>{peerMicOff}</h2>
                {!mini && selfFull && phase === "active" && (
                    <div className="call-peer-off" role="status">
                        <VideocamOffIcon/>
                        <span>{peerName}'s camera is off</span>
                    </div>
                )}
                {!mini && screenOn && phase === "active" && (
                    <div className="call-peer-off" role="status">
                        <ScreenShareIcon/>
                        <span>You are sharing your screen</span>
                    </div>
                )}
                <p key={`${phase}-${reconnecting ? "re" : ""}`} className={`call-status${phase === "active" && !reconnecting && !cameraError ? " is-timer" : ""}`}
                   aria-live={phase === "active" ? "off" : "polite"}>
                    {(phase !== "ended" && cameraError) || title}
                </p>
            </div>

            <div className="call-stage">
                <div className="call-tile">
                    <video ref={remoteRef} className={`call-remote${zoomClass("remote")}`} autoPlay playsInline muted hidden={!hasRemoteVideo}
                           onClick={(e) => toggleZoom("remote", e)}/>
                    {gallery && !mini && <span className="call-tile-label"><span>{peerName}</span>{peerMicOff}</span>}
                </div>
                {hasLocalVideo && (
                    <div className="call-tile">
                        <video ref={localRef} className={`call-local${selfFull ? " is-full" : ""}${screenOn ? " is-screen" : ""}${zoomClass("local")}`} autoPlay playsInline muted
                               onClick={(e) => toggleZoom("local", e)}/>
                        {gallery && !mini && <span className="call-tile-label is-me">You</span>}
                    </div>
                )}
            </div>

            <div className="call-controls">
                {phase === "incoming" ? (
                    <>
                        <button type="button" className="call-btn is-decline" onClick={rejectCall} aria-label="Decline">
                            <CallEndIcon/>
                        </button>
                        {!unsupported && (
                            <button type="button" className="call-btn is-accept" onClick={acceptCall} aria-label="Accept">
                                <CallIcon/>
                            </button>
                        )}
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
                        {!mini && phase === "active" && canShareScreen() && (
                            <button type="button" className={`call-btn${screenOn ? " is-active" : ""}`} onClick={toggleScreenShare}
                                    aria-label={screenOn ? "Stop sharing the screen" : "Share the screen"}
                                    title={screenOn ? "Stop sharing" : "Share screen"} aria-pressed={Boolean(screenOn)}>
                                {screenOn ? <StopScreenShareIcon/> : <ScreenShareIcon/>}
                            </button>
                        )}
                        {!mini && (
                            <button type="button" className="call-btn" onClick={settings.toggle}
                                    aria-label="Video and audio settings" title="Video and audio settings"
                                    aria-expanded={settings.open}>
                                <SettingsIcon/>
                            </button>
                        )}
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
