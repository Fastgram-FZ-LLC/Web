import {useState} from "react";
import CheckIcon from "@mui/icons-material/CheckRounded";
import ResetIcon from "@mui/icons-material/RestartAltRounded";
import {ACCENTS, ACCENT_THEMES, THEMES, getAccentId, getTheme, getThemeId, setAccent, setTheme} from "../utils/Themes";
import {PATTERNS, getPatternId, setPatternId} from "../utils/Patterns";
import {DOODLE_SETS, DoodleSample, GeometricPattern} from "../components/PatternBackground";
import {splash} from "../utils/Splash";

// Настройки → Appearance: цветовая тема, оттенок и рисунок фона чата.
// Всё применяется сразу и запоминается на этом устройстве.
export default function AppearanceMenu() {
    const [current, setCurrent] = useState(getThemeId());
    const [accent, setAccentState] = useState(getAccentId());
    const [pattern, setPattern] = useState(getPatternId());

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
