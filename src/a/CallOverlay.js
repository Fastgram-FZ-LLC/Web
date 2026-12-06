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
import "./css/call.css";

// Окно звонка поверх всего: входящий (принять/отклонить), исходящий, разговор.
export default function CallOverlay() {
    const [call, setCall] = useState(getCall());
    const remoteRef = useRef(null);
    const localRef = useRef(null);
    useEffect(() => subscribeCall(setCall), []);

    const {remoteStream, localStream} = getCallStreams();
    // подключаем потоки к <video> после каждого изменения (дорожки приходят по одной)
    useEffect(() => {
        if (remoteRef.current && remoteRef.current.srcObject !== remoteStream) remoteRef.current.srcObject = remoteStream;
        if (localRef.current && localRef.current.srcObject !== localStream) localRef.current.srcObject = localStream;
    });

    if (!call || call.phase === "idle") return null;
    const {phase, video, peerName, peerAvatar, muted, cameraOff, seconds, reason, reconnecting, direction} = call;
    const hasRemoteVideo = Boolean(video && remoteStream?.getVideoTracks().length && phase === "active");
    const title = phase === "incoming"
        ? (video ? "Incoming video call" : "Incoming call")
        : phase === "outgoing" ? "Calling…"
            : phase === "connecting" ? "Connecting…"
                : phase === "ended" ? (reason || "Call ended")
                    : reconnecting ? "Reconnecting…" : formatCallTime(seconds);

    return (
        <div className={`call-overlay is-${phase}${hasRemoteVideo ? " has-video" : ""}`} role="dialog" aria-label="Call">
            {/* собеседник: видео на весь экран, а без видео — только звук (видео скрыто) */}
            <video ref={remoteRef} className="call-remote" autoPlay playsInline hidden={!hasRemoteVideo}/>
            <div className="call-center">
                {!hasRemoteVideo && (
                    <div className={`call-avatar${phase === "incoming" || phase === "outgoing" ? " is-pulsing" : ""}`}>
                        {peerAvatar ? <img src={peerAvatar} alt=""/> : <span>{(peerName || "?").slice(0, 1).toUpperCase()}</span>}
                    </div>
                )}
                <h2 className="call-name">{peerName}</h2>
                <p className="call-status" aria-live="polite">{title}</p>
            </div>

            {video && localStream && phase !== "incoming" && phase !== "ended" && (
                <video ref={localRef} className={`call-local${cameraOff ? " is-off" : ""}`} autoPlay playsInline muted/>
            )}

            <div className="call-controls">
                {phase === "incoming" ? (
                    <>
                        <button type="button" className="call-btn is-decline" onClick={rejectCall} aria-label="Decline">
                            <CallEndIcon/>
                        </button>
                        <button type="button" className="call-btn is-accept" onClick={acceptCall} aria-label="Accept">
                            {video ? <VideocamIcon/> : <CallIcon/>}
                        </button>
                    </>
                ) : phase === "ended" ? null : (
                    <>
                        <button type="button" className={`call-btn${muted ? " is-active" : ""}`} onClick={toggleMute}
                                aria-label={muted ? "Unmute microphone" : "Mute microphone"}>
                            {muted ? <MicOffIcon/> : <MicIcon/>}
                        </button>
                        {video && (
                            <button type="button" className={`call-btn${cameraOff ? " is-active" : ""}`} onClick={toggleCamera}
                                    aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}>
                                {cameraOff ? <VideocamOffIcon/> : <VideocamIcon/>}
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
