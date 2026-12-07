import {useEffect, useRef, useState} from "react";
import MicIcon from "@mui/icons-material/MicRounded";
import MicOffIcon from "@mui/icons-material/MicOffRounded";
import VideocamIcon from "@mui/icons-material/VideocamRounded";
import VideocamOffIcon from "@mui/icons-material/VideocamOffRounded";
import CallEndIcon from "@mui/icons-material/CallEndRounded";
import CallIcon from "@mui/icons-material/CallRounded";
import {
    acceptCall, endCall, formatCallTime, getCall, getCallStreams,
    rejectCall, subscribeCall, toggleCamera, toggleMute,
} from "../utils/Calls";
import {canChooseSpeaker, getCallPrefs} from "../utils/CallDevices";
import "./css/call.css";

// Окно звонка поверх всего: входящий (принять/отклонить), исходящий, разговор.
export default function CallOverlay() {
    const [call, setCall] = useState(getCall());
    const audioRef = useRef(null);
    const remoteRef = useRef(null);
    const localRef = useRef(null);
    useEffect(() => subscribeCall(setCall), []);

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
        <div className={`call-overlay is-${phase}${hasRemoteVideo || selfFull ? " has-video" : ""}${selfFull ? " is-self-video" : ""}${gallery ? " is-gallery" : ""}`}
             role="dialog" aria-label="Call">
            {/* звук собеседника отдельно; его видео на весь экран, пока камера включена */}
            <audio ref={audioRef} autoPlay/>
            <video ref={remoteRef} className="call-remote" autoPlay playsInline muted hidden={!hasRemoteVideo}/>
            <div className="call-center">
                {selfFull && phase === "active" && (
                    <div className="call-peer-off" role="status">
                        <span className="call-peer-off-avatar">{peerPicture}</span>
                        <VideocamOffIcon/>
                        <span>{peerName}'s camera is off</span>
                    </div>
                )}
                {!hasRemoteVideo && !selfFull && (
                    <div className={`call-avatar${phase === "incoming" || phase === "outgoing" ? " is-pulsing" : ""}`}>
                        {peerPicture}
                    </div>
                )}
                <h2 className="call-name">{peerName}</h2>
                <p className="call-status" aria-live="polite">{(phase !== "ended" && cameraError) || title}</p>
            </div>

            {hasLocalVideo && (
                <video ref={localRef} className={`call-local${selfFull ? " is-full" : ""}`} autoPlay playsInline muted/>
            )}
            {gallery && (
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
