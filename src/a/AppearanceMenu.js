import {useState} from "react";
import CheckIcon from "@mui/icons-material/CheckRounded";
import ResetIcon from "@mui/icons-material/RestartAltRounded";
import {ACCENTS, ACCENT_THEMES, THEMES, getAccentId, getTheme, getThemeId, setAccent, setTheme} from "../utils/Themes";
import {PATTERNS, getPatternId, setPatternId} from "../utils/Patterns";
import {DOODLE_SETS, DoodleSample, GeometricPattern} from "../components/PatternBackground";
import {splash} from "../utils/Splash";
import {TEXT_SIZE_MAX, TEXT_SIZE_MIN, getTextSize, setTextSize} from "../utils/TextSize";
import {getChatListGap, setChatListGap, getSpinningCovers, setSpinningCovers} from "../utils/ChatListGap";

// Настройки → Appearance: цветовая тема, оттенок и рисунок фона чата.
// Всё применяется сразу и запоминается на этом устройстве.
export default function AppearanceMenu() {
    const [current, setCurrent] = useState(getThemeId());
    const [accent, setAccentState] = useState(getAccentId());
    const [pattern, setPattern] = useState(getPatternId());
    const [gap, setGap] = useState(getChatListGap());
    const [vinyl, setVinyl] = useState(getSpinningCovers());
    const [textSize, setTextSizeState] = useState(getTextSize());

    // цвет «Default» — родной акцент выбранной темы (серебро у Black, бирюза у White)
    const nativeAccent = getTheme(current, "default").accent;

    return (
        <div className="devices-menu">
            <div className="dev-section-title">Color theme</div>
            <div className="theme-grid" role="radiogroup" aria-label="Color theme">
                {THEMES.map((theme) => (
                    <button
                        key={theme.id}
                        type="button"
                        role="radio"
                        aria-checked={current === theme.id}
                        className={`theme-card${current === theme.id ? " is-selected" : ""}`}
                        onClick={(e) => splash(e, () => {
                            setCurrent(theme.id);
                            setTheme(theme.id);
                        })}
                    >
                        <span className="theme-preview" style={{
                            "--tp-bg": theme.bg, "--tp-bg-top": theme.bgTop, "--tp-bubble": theme.accent2,
                            "--tp-glass": theme.mode === "light" ? "#ffffff" : theme.surfaceHi,
                        }}>
                            <i className="theme-preview-bubble is-in"/>
                            <i className="theme-preview-bubble is-out"/>
                            {current === theme.id && <span className="theme-check"><CheckIcon/></span>}
                        </span>
                        <span className="theme-name">{theme.name}</span>
                    </button>
                ))}
            </div>

            {ACCENT_THEMES.includes(current) && (
                <>
                    <div className="dev-section-title">Accent color</div>
                    <div className="accent-row" role="radiogroup" aria-label="Accent color">
                        {ACCENTS.map((a) => (
                            <button
                                key={a.id}
                                type="button"
                                role="radio"
                                aria-checked={accent === a.id}
                                aria-label={a.id === "default" ? "Theme default" : a.name}
                                title={a.id === "default" ? "Theme default" : a.name}
                                className={`accent-dot${accent === a.id ? " is-selected" : ""}`}
                                style={{"--dot": a.swatch || nativeAccent}}
                                onClick={(e) => splash(e, () => {
                                    setAccentState(a.id);
                                    setAccent(a.id);
                                })}
                            >
                                {a.id === "default" && <ResetIcon/>}
                            </button>
                        ))}
                    </div>
                </>
            )}

            <div className="dev-section-title">Text size</div>
            <div className="text-size-card">
                <div className="text-size-sample" aria-hidden="true">
                    <div className="message MessageFromCompanion"><span>Hi! How is the new design?</span></div>
                    <div className="message MessageFromMe"><span>Looks great, thanks</span></div>
                </div>
                <div className="text-size-row">
                    <span style={{fontSize: `${TEXT_SIZE_MIN}px`}}>A</span>
                    <input
                        type="range"
                        className="fg-range"
                        min={TEXT_SIZE_MIN}
                        max={TEXT_SIZE_MAX}
                        step={1}
                        value={textSize}
                        aria-label="Message text size"
                        style={{"--fill": `${((textSize - TEXT_SIZE_MIN) / (TEXT_SIZE_MAX - TEXT_SIZE_MIN)) * 100}%`}}
                        onChange={(e) => {
                            const n = Number(e.target.value);
                            setTextSizeState(n);
                            setTextSize(n);
                        }}
                    />
                    <span style={{fontSize: `${TEXT_SIZE_MAX}px`}}>A</span>
                </div>
            </div>

            <div className="dev-section-title">Chat list and music</div>
            <div className="profile-menu-group">
                <button
                    type="button"
                    role="switch"
                    aria-checked={gap}
                    className="appearance-switch"
                    onClick={() => {
                        setGap(!gap);
                        setChatListGap(!gap);
                    }}
                >
                    <span className="appearance-switch-text">
                        <b>Space between chats</b>
                        <small>Turn off to make the chat list more compact</small>
                    </span>
                    <span className={`appearance-switch-track${gap ? " is-on" : ""}`}><i/></span>
                </button>
                <button
                    type="button"
                    role="switch"
                    aria-checked={vinyl}
                    className="appearance-switch"
                    onClick={() => {
                        setVinyl(!vinyl);
                        setSpinningCovers(!vinyl);
                    }}
                >
                    <span className="appearance-switch-text">
                        <b>Spinning covers</b>
                        <small>Track covers turn like a record while playing and stop on pause</small>
                    </span>
                    <span className={`appearance-switch-track${vinyl ? " is-on" : ""}`}><i/></span>
                </button>
            </div>

            <div className="dev-section-title">Chat background</div>
            <div className="theme-grid" role="radiogroup" aria-label="Chat background">
                {PATTERNS.map((p) => (
                    <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={pattern === p.id}
                        className={`theme-card${pattern === p.id ? " is-selected" : ""}`}
                        onClick={(e) => splash(e, () => {
                            setPattern(p.id);
                            setPatternId(p.id);
                        })}
                    >
                        <span className="theme-preview pattern-preview">
                            {DOODLE_SETS[p.id] ? <DoodleSample set={p.id}/> : p.id !== "plain" && (
                                <svg width="100%" height="100%" aria-hidden="true">
                                    <g opacity="0.7"><GeometricPattern kind={p.id} id={`fg-prev-${p.id}`} scale={0.6}/></g>
                                </svg>
                            )}
                            {pattern === p.id && <span className="theme-check"><CheckIcon/></span>}
                        </span>
                        <span className="theme-name">{p.name}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}
