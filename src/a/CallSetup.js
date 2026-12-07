import {useCallback, useEffect, useRef, useState} from "react";
import MicIcon from "@mui/icons-material/MicRounded";
import MicOffIcon from "@mui/icons-material/MicOffRounded";
import VideocamIcon from "@mui/icons-material/VideocamRounded";
import VideocamOffIcon from "@mui/icons-material/VideocamOffRounded";
import CaretIcon from "@mui/icons-material/KeyboardArrowUpRounded";
import CheckIcon from "@mui/icons-material/CheckRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import SettingsIcon from "@mui/icons-material/AutoFixHighRounded";
import {canChooseSpeaker, getCallPrefs, saveCallPrefs} from "../utils/CallDevices";
import {mirrorSelfView} from "../utils/CallEffects";
import {createCamera, createMicrophone} from "../utils/CallMedia";
import {useCallEffects, useSettingsPanel} from "./CallSettingsPanel";
import "./css/call.css";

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
    const [videoReady, setVideoReady] = useState(false); // пошли кадры — убираем загрузку
    const [menu, setMenu] = useState(""); // открытый список устройств: "audio" | "video"
    const [leavingMenu, setLeavingMenu] = useState(""); // список, который ещё втягивается
    const menuRef = useRef("");
    menuRef.current = menu;
    // открыть другой список или закрыть ("") — прежний доигрывает уход
    const switchMenu = useCallback((next) => {
        setLeavingMenu(menuRef.current === next ? "" : menuRef.current);
        setMenu(next);
    }, []);
    const closeTimer = useRef(0);
    const videoRef = useRef(null);
    const levelRef = useRef(null);
    const callRef = useRef(null);
    const fx = useCallEffects();
    const settings = useSettingsPanel();
    const settingsRef = useRef(settings);
    settingsRef.current = settings;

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

    // микрофон и индикатор громкости (уже с шумоподавлением и громкостью из настроек)
    useEffect(() => {
        let alive = true;
        let microphone = null;
        let context = null;
        let source = null;
        let frame = 0;
        if (!navigator.mediaDevices?.getUserMedia) {
            setMicError("Calls need a secure (https) connection");
            return undefined;
        }
        let analyser = null;
        const listen = (track) => {
            if (!alive || !analyser) return;
            source?.disconnect();
            source = context.createMediaStreamSource(new MediaStream([track]));
            source.connect(analyser);
        };
        createMicrophone(listen, prefs.micId).then((got) => {
            if (!alive) {
                got.stop();
                return;
            }
            microphone = got;
            setMicError("");
            setPermitted((n) => n + 1);
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) return;
            context = new Context();
            analyser = context.createAnalyser();
            analyser.fftSize = 512;
            listen(got.track);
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
            microphone?.stop();
        };
    }, [prefs.micId]);

    // камера (превью с эффектами); выключена — освобождаем, чтобы индикатор камеры погас
    useEffect(() => {
        let alive = true;
        let camera = null;
        const show = (track) => alive && setCameraStream(track ? new MediaStream([track]) : null);
        setCameraError("");
        if (prefs.camera && navigator.mediaDevices?.getUserMedia) {
            createCamera(show, prefs.cameraId).then((got) => {
                if (!alive) {
                    got.stop();
                    return;
                }
                camera = got;
                show(got.track);
                setPermitted((n) => n + 1);
            }).catch((e) => alive && setCameraError(mediaError(e, "camera")));
        }
        return () => {
            alive = false;
            camera?.stop();
            setCameraStream(null);
            setVideoReady(false);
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
            if (menuRef.current) switchMenu("");
            else if (settingsRef.current.open) settingsRef.current.close();
            else close();
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [close, switchMenu]);

    // раздел выпадающего списка: устройства одного вида, выбранное отмечено
    const group = (kind, label, value, key) => {
        const options = devices.filter((d) => d.kind === kind && d.deviceId);
        if (!options.length) return null;
        const selected = options.some((d) => d.deviceId === value) ? value : options[0].deviceId;
        return (
            <div className="call-setup-group" role="group" aria-label={label}>
                <div className="call-setup-group-title">{label}</div>
                {options.map((d, i) => (
                    <button key={d.deviceId} type="button" role="menuitemradio" aria-checked={d.deviceId === selected}
                            onClick={() => {
                                update({[key]: d.deviceId});
                                switchMenu("");
                            }}>
                        <span className="call-setup-check">{d.deviceId === selected && <CheckIcon/>}</span>
                        <span className="call-setup-device">{d.label || `${label} ${i + 1}`}</span>
                    </button>
                ))}
            </div>
        );
    };

    // круглая кнопка поверх видео и «уголок» у неё, открывающий список устройств
    const control = (name, off, icon, text, onToggle, list) => (
        <div className="call-setup-control">
            <button type="button" className={`call-setup-toggle${off ? " is-off" : ""}`} onClick={onToggle}
                    aria-label={text} aria-pressed={off} title={text}>
                {icon}
                {name === "audio" && (
                    <span className={`call-setup-level${muted ? " is-muted" : ""}`} aria-hidden="true"><i ref={levelRef}/></span>
                )}
            </button>
            <button type="button" className="call-setup-caret" aria-haspopup="menu" aria-expanded={menu === name}
                    aria-label={name === "audio" ? "Choose microphone and speaker" : "Choose camera"}
                    onClick={(e) => {
                        e.stopPropagation();
                        switchMenu(menu === name ? "" : name);
                    }}>
                <CaretIcon/>
            </button>
            {(menu === name || leavingMenu === name) && (
                <div className={`call-setup-menu ${menu === name ? "is-in" : "is-out"}`} role="menu"
                     onClick={(e) => e.stopPropagation()}
                     onAnimationEnd={(e) => {
                         if (menu !== name && e.target === e.currentTarget) setLeavingMenu("");
                     }}>{list}</div>
            )}
        </div>
    );

    const starting = prefs.camera && !cameraError && !videoReady;

    return (
        <div className={`call-setup${closing ? " is-closing" : ""}${settings.open ? " has-panel" : ""}`} onClick={close}>
            {settings.panel}
            <div className="call-setup-card" role="dialog" aria-modal="true" aria-label={`Call ${peer.name}`}
                 onClick={(e) => {
                     e.stopPropagation();
                     switchMenu("");
                 }}>
                <div className="call-setup-head">
                    <h2>Call {peer.name}</h2>
                    <button type="button" className="call-setup-close" onClick={close} aria-label="Close"><CloseIcon/></button>
                </div>

                <div className="call-setup-stage">
                    <div className="call-setup-preview">
                        {prefs.camera && cameraStream && (
                            <video ref={videoRef}
                                   className={`${videoReady ? "is-ready" : ""}${mirrorSelfView(fx) ? "" : " is-unmirrored"}`}
                                   onPlaying={() => setVideoReady(true)} autoPlay playsInline muted/>
                        )}
                        {prefs.camera && !cameraError && (
                            <div className={`call-setup-loader${starting ? "" : " is-done"}`} aria-hidden={!starting}>
                                <span className="call-setup-spinner"/>
                                <p>Starting camera</p>
                            </div>
                        )}
                        {(!prefs.camera || cameraError) && (
                            <div className="call-setup-placeholder">
                                <VideocamOffIcon/>
                                <p>{!prefs.camera ? "Your camera is off" : cameraError}</p>
                            </div>
                        )}
                        <span className="call-setup-you">{muted && <MicOffIcon/>}You</span>
                    </div>
                    <div className="call-setup-controls">
                        {control("audio", muted, muted ? <MicOffIcon/> : <MicIcon/>, muted ? "Unmute" : "Mute",
                            () => setMuted(!muted),
                            <>
                                {group("audioinput", "Microphone", prefs.micId, "micId")}
                                {canChooseSpeaker() && group("audiooutput", "Speaker", prefs.speakerId, "speakerId")}
                            </>)}
                        {control("video", !prefs.camera, prefs.camera ? <VideocamIcon/> : <VideocamOffIcon/>,
                            prefs.camera ? "Stop video" : "Start video",
                            () => update({camera: !prefs.camera}),
                            group("videoinput", "Camera", prefs.cameraId, "cameraId"))}
                        <div className="call-setup-control">
                            <button type="button" className="call-setup-toggle" aria-label="Video and audio settings"
                                    title="Video and audio settings" aria-expanded={settings.open}
                                    onClick={() => {
                                        switchMenu("");
                                        settings.toggle();
                                    }}>
                                <SettingsIcon/>
                            </button>
                        </div>
                    </div>
                </div>

                {micError && <p className="call-setup-hint is-error" role="alert">{micError}</p>}

                <div className="call-setup-toolbar">
                    <div className="call-setup-actions">
                        <button type="button" className="call-setup-cancel" onClick={close}>Cancel</button>
                        <button ref={callRef} type="button" className="call-setup-go" disabled={Boolean(micError)}
                                onClick={() => {
                                    const options = {muted, camera: prefs.camera && Boolean(cameraStream)};
                                    leave(() => onCall(options));
                                }}>
                            Call
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
