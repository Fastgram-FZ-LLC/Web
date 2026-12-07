import {useCallback, useEffect, useRef, useState} from "react";
import MicIcon from "@mui/icons-material/MicRounded";
import MicOffIcon from "@mui/icons-material/MicOffRounded";
import VideocamIcon from "@mui/icons-material/VideocamRounded";
import VideocamOffIcon from "@mui/icons-material/VideocamOffRounded";
import CallIcon from "@mui/icons-material/CallRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import {cameraConstraints, canChooseSpeaker, getCallPrefs, micConstraints, saveCallPrefs} from "../utils/CallDevices";
import "./css/call.css";

const stopStream = (stream) => stream?.getTracks().forEach((t) => t.stop());

function mediaError(e, device) {
    if (e?.name === "NotAllowedError") return `Allow ${device} access in the browser`;
    if (e?.name === "NotFoundError") return `No ${device} found`;
    return `Could not start the ${device}`;
}

// Окно перед звонком: превью камеры, выбор устройств, проверка микрофона.
// Всё это только на этом устройстве — собеседнику ничего не уходит, пока не нажали «Call».
export default function CallSetup({peer, onCall, onClose}) {
    const [prefs, setPrefs] = useState(getCallPrefs);
    const [muted, setMuted] = useState(false);
    const [devices, setDevices] = useState([]);
    const [permitted, setPermitted] = useState(0); // растёт после разрешения: тогда видны названия
    const [micError, setMicError] = useState("");
    const [cameraError, setCameraError] = useState("");
    const [cameraStream, setCameraStream] = useState(null);
    const [closing, setClosing] = useState(false);
    const closeTimer = useRef(0);
    const videoRef = useRef(null);
    const levelRef = useRef(null);
    const callRef = useRef(null);

    // сначала проигрываем уход окна, потом делаем само действие
    const leave = useCallback((then) => {
        if (closeTimer.current) return;
        setClosing(true);
        closeTimer.current = setTimeout(then, 200);
    }, []);
    const close = useCallback(() => leave(onClose), [leave, onClose]);
    useEffect(() => () => clearTimeout(closeTimer.current), []);

    const update = (patch) => {
        saveCallPrefs(patch);
        setPrefs((prev) => ({...prev, ...patch}));
    };

    // список устройств (обновляется, когда что-то подключили или отключили)
    useEffect(() => {
        const media = navigator.mediaDevices;
        if (!media?.enumerateDevices) return undefined;
        let alive = true;
        const load = () => media.enumerateDevices().then((list) => alive && setDevices(list), () => {});
        load();
        media.addEventListener?.("devicechange", load);
        return () => {
            alive = false;
            media.removeEventListener?.("devicechange", load);
        };
    }, [permitted]);

    // микрофон и индикатор громкости
    useEffect(() => {
        let alive = true;
        let stream = null;
        let context = null;
        let frame = 0;
        if (!navigator.mediaDevices?.getUserMedia) {
            setMicError("Calls need a secure (https) connection");
            return undefined;
        }
        navigator.mediaDevices.getUserMedia({audio: micConstraints(prefs.micId)}).then((got) => {
            if (!alive) {
                stopStream(got);
                return;
            }
            stream = got;
            setMicError("");
            setPermitted((n) => n + 1);
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) return;
            context = new Context();
            const analyser = context.createAnalyser();
            analyser.fftSize = 512;
            context.createMediaStreamSource(stream).connect(analyser);
            const samples = new Uint8Array(analyser.fftSize);
            const draw = () => {
                analyser.getByteTimeDomainData(samples);
                let sum = 0;
                for (const v of samples) sum += ((v - 128) / 128) ** 2;
                const level = Math.min(1, Math.sqrt(sum / samples.length) * 5);
                if (levelRef.current) levelRef.current.style.transform = `scaleX(${level})`;
                frame = requestAnimationFrame(draw);
            };
            draw();
        }).catch((e) => alive && setMicError(mediaError(e, "microphone")));
        return () => {
            alive = false;
            cancelAnimationFrame(frame);
            context?.close().catch(() => {});
            stopStream(stream);
        };
    }, [prefs.micId]);

    // камера (превью); выключена — освобождаем, чтобы индикатор камеры погас
    useEffect(() => {
        let alive = true;
        let stream = null;
        setCameraError("");
        if (prefs.camera && navigator.mediaDevices?.getUserMedia) {
            navigator.mediaDevices.getUserMedia({video: cameraConstraints(prefs.cameraId)}).then((got) => {
                if (!alive) {
                    stopStream(got);
                    return;
                }
                stream = got;
                setCameraStream(got);
                setPermitted((n) => n + 1);
            }).catch((e) => alive && setCameraError(mediaError(e, "camera")));
        }
        return () => {
            alive = false;
            stopStream(stream);
            setCameraStream(null);
        };
    }, [prefs.camera, prefs.cameraId]);

    useEffect(() => {
        if (videoRef.current) videoRef.current.srcObject = cameraStream;
    }, [cameraStream]);

    useEffect(() => {
        callRef.current?.focus();
        const onKey = (e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation(); // Esc закрывает только это окно, а не чат под ним
            close();
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [close]);

    const select = (kind, label, value, key) => {
        const options = devices.filter((d) => d.kind === kind && d.deviceId);
        if (!options.length) return null;
        return (
            <label className="call-setup-field">
                <span>{label}</span>
                <select value={options.some((d) => d.deviceId === value) ? value : options[0].deviceId}
                        onChange={(e) => update({[key]: e.target.value})}>
                    {options.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `${label} ${i + 1}`}</option>)}
                </select>
            </label>
        );
    };

    return (
        <div className={`call-setup${closing ? " is-closing" : ""}`} onClick={close}>
            <div className="call-setup-card" role="dialog" aria-modal="true" aria-label={`Call ${peer.name}`}
                 onClick={(e) => e.stopPropagation()}>
                <div className="call-setup-head">
                    <h2>Call {peer.name}</h2>
                    <button type="button" className="call-setup-close" onClick={close} aria-label="Close"><CloseIcon/></button>
                </div>

                <div className="call-setup-preview">
                    {prefs.camera && cameraStream ? (
                        <video ref={videoRef} autoPlay playsInline muted/>
                    ) : (
                        <div className="call-setup-placeholder">
                            <VideocamOffIcon/>
                            <p>{!prefs.camera ? "Camera is off" : cameraError || "Starting camera…"}</p>
                        </div>
                    )}
                    <div className="call-setup-toggles">
                        <button type="button" className={`call-btn${muted ? " is-active" : ""}`} onClick={() => setMuted(!muted)}
                                aria-label={muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={muted}>
                            {muted ? <MicOffIcon/> : <MicIcon/>}
                        </button>
                        <button type="button" className={`call-btn${prefs.camera ? " is-active" : ""}`}
                                onClick={() => update({camera: !prefs.camera})}
                                aria-label={prefs.camera ? "Turn camera off" : "Turn camera on"} aria-pressed={prefs.camera}>
                            {prefs.camera ? <VideocamIcon/> : <VideocamOffIcon/>}
                        </button>
                    </div>
                </div>

                <div className={`call-setup-level${muted ? " is-muted" : ""}`} aria-hidden="true"><i ref={levelRef}/></div>
                <p className={`call-setup-hint${micError ? " is-error" : ""}`}>
                    {micError || (muted ? "You will join with the microphone off" : "Say something to test the microphone")}
                </p>

                {select("audioinput", "Microphone", prefs.micId, "micId")}
                {select("videoinput", "Camera", prefs.cameraId, "cameraId")}
                {canChooseSpeaker() && select("audiooutput", "Speaker", prefs.speakerId, "speakerId")}

                <button ref={callRef} type="button" className="call-setup-go" disabled={Boolean(micError)}
                        onClick={() => {
                            const options = {muted, camera: prefs.camera && Boolean(cameraStream)};
                            leave(() => onCall(options));
                        }}>
                    <CallIcon/> Call
                </button>
            </div>
        </div>
    );
}
