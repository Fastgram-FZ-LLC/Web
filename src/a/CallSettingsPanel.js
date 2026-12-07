import {useEffect, useRef, useState, useSyncExternalStore} from "react";
import CloseIcon from "@mui/icons-material/CloseRounded";
import AddIcon from "@mui/icons-material/AddPhotoAlternateRounded";
import BlockIcon from "@mui/icons-material/BlockRounded";
import BlurIcon from "@mui/icons-material/BlurOnRounded";
import {
    getEffects, getEffectsStatus, saveEffects, subscribeEffects, subscribeEffectsStatus,
} from "../utils/CallEffects";
import {addCustomBackground, listCustomBackgrounds, PRESETS, removeCustomBackground} from "../utils/Backgrounds";
import "./css/call.css";

const useCallEffects = () => useSyncExternalStore(subscribeEffects, getEffects);

function Switch({label, checked, onChange}) {
    return (
        <label className="call-fx-row">
            <span>{label}</span>
            <input type="checkbox" role="switch" className="call-fx-switch" checked={checked}
                   onChange={(e) => onChange(e.target.checked)}/>
        </label>
    );
}

function Slider({label, value, max = 100, suffix = "", onChange}) {
    return (
        <label className="call-fx-slider">
            <span>{label}</span>
            <output>{value}{suffix}</output>
            <input type="range" min="0" max={max} value={value}
                   style={{"--fill": `${(value / max) * 100}%`}}
                   onChange={(e) => onChange(Number(e.target.value))}/>
        </label>
    );
}

// свои фото фона (миниатюры — из того же файла)
function useCustomBackgrounds() {
    const [items, setItems] = useState([]);
    const [version, setVersion] = useState(0);
    useEffect(() => {
        let alive = true;
        let urls = [];
        listCustomBackgrounds().then((list) => {
            if (!alive) return;
            urls = list.map((item) => URL.createObjectURL(item.blob));
            setItems(list.map((item, i) => ({id: item.id, value: `custom:${item.id}`, thumb: urls[i]})));
        });
        return () => {
            alive = false;
            urls.forEach((url) => URL.revokeObjectURL(url));
        };
    }, [version]);
    return [items, () => setVersion((v) => v + 1)];
}

// Настройки картинки и микрофона. Всё применяется сразу и запоминается.
export default function CallSettingsPanel({onClose, closing = false, onClosed}) {
    const fx = useCallEffects();
    const status = useSyncExternalStore(subscribeEffectsStatus, getEffectsStatus);
    const [tab, setTab] = useState("video");
    const [custom, reloadCustom] = useCustomBackgrounds();
    const [uploadError, setUploadError] = useState("");
    const fileRef = useRef(null);

    const upload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setUploadError("");
        try {
            const value = await addCustomBackground(file);
            reloadCustom();
            saveEffects({background: value});
        } catch (err) {
            setUploadError("Could not add this image");
        }
    };

    const remove = async (item) => {
        await removeCustomBackground(item.id).catch(() => {});
        if (fx.background === item.value) saveEffects({background: "none"});
        reloadCustom();
    };

    const tile = (value, title, content) => (
        <button key={value} type="button" className="call-fx-tile" title={title} aria-label={title}
                aria-pressed={fx.background === value} onClick={() => saveEffects({background: value})}>
            {content}
        </button>
    );

    return (
        <div className={`call-fx ${closing ? "is-out" : "is-in"}`} role="dialog" aria-label="Call settings"
             onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}
             onAnimationEnd={(e) => {
                 if (closing && e.target === e.currentTarget) onClosed?.();
             }}>
            <div className="call-fx-head">
                <div className="call-fx-tabs" role="tablist">
                    {[["video", "Video"], ["audio", "Audio"]].map(([key, title]) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key}
                                onClick={() => setTab(key)}>{title}</button>
                    ))}
                </div>
                <button type="button" className="call-fx-close" onClick={onClose} aria-label="Close settings">
                    <CloseIcon/>
                </button>
            </div>

            {tab === "video" ? (
                <div className="call-fx-body">
                    <Switch label="Mirror camera" checked={fx.mirror}
                            onChange={(mirror) => saveEffects({mirror})}/>
                    <Slider label="Light" value={fx.light} onChange={(light) => saveEffects({light})}/>
                    <Slider label="Touch up" value={fx.touchUp} onChange={(touchUp) => saveEffects({touchUp})}/>

                    <h3>Background</h3>
                    <div className="call-fx-grid">
                        {tile("none", "No background effect", <><BlockIcon/><span>None</span></>)}
                        {tile("blur", "Blur", <><BlurIcon/><span>Blur</span></>)}
                        {PRESETS.map((p) => tile(p.value, p.title, <img src={p.thumb} alt=""/>))}
                        {custom.map((item) => (
                            <div key={item.id} className="call-fx-own">
                                {tile(item.value, "My photo", <img src={item.thumb} alt=""/>)}
                                <button type="button" className="call-fx-remove" aria-label="Remove photo"
                                        onClick={() => remove(item)}><CloseIcon/></button>
                            </div>
                        ))}
                        <button type="button" className="call-fx-tile" onClick={() => fileRef.current?.click()}>
                            <AddIcon/><span>Upload</span>
                        </button>
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload}/>
                    {uploadError && <p className="call-fx-note is-error">{uploadError}</p>}
                    {status === "loading" && <p className="call-fx-note">Preparing the background…</p>}
                    {status === "failed" && (
                        <p className="call-fx-note is-error">The background effect does not work on this device</p>
                    )}

                    <Switch label="I have a green screen" checked={fx.greenScreen}
                            onChange={(greenScreen) => saveEffects({greenScreen})}/>
                    {fx.greenScreen && (
                        <>
                            <label className="call-fx-row">
                                <span>Screen color</span>
                                <input type="color" value={fx.keyColor === "auto" ? "#00b140" : fx.keyColor}
                                       onChange={(e) => saveEffects({keyColor: e.target.value})}/>
                            </label>
                            {/* цвет берётся из верхних углов кадра с камеры */}
                            <button type="button" className="call-fx-pick"
                                    disabled={fx.background === "none" || fx.background === "blur"}
                                    onClick={() => saveEffects({keyColor: "auto"})}>
                                Take the color from the camera
                            </button>
                            <Slider label="Sensitivity" value={fx.keyTolerance}
                                    onChange={(keyTolerance) => saveEffects({keyTolerance})}/>
                        </>
                    )}
                </div>
            ) : (
                <div className="call-fx-body">
                    <Switch label="Noise suppression" checked={fx.noiseSuppression}
                            onChange={(noiseSuppression) => saveEffects({noiseSuppression})}/>
                    <Slider label="Microphone volume" value={fx.micVolume} max={200} suffix="%"
                            onChange={(micVolume) => saveEffects({micVolume})}/>
                </div>
            )}
        </div>
    );
}

// открытие и закрытие панели с доигрыванием ухода
export function useSettingsPanel() {
    const [phase, setPhase] = useState(""); // "" | "open" | "closing"
    return {
        open: phase === "open",
        toggle: () => setPhase((p) => (p === "open" ? "closing" : "open")),
        close: () => setPhase((p) => (p ? "closing" : "")),
        reset: () => setPhase(""),
        panel: phase && (
            <CallSettingsPanel closing={phase === "closing"} onClose={() => setPhase("closing")}
                               onClosed={() => setPhase("")}/>
        ),
    };
}
