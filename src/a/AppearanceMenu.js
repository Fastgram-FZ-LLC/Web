import {useState} from "react";
import CheckIcon from "@mui/icons-material/CheckRounded";
import ResetIcon from "@mui/icons-material/RestartAltRounded";
import {ACCENTS, ACCENT_THEMES, THEMES, getAccentId, getTheme, getThemeId, setAccent, setTheme} from "../utils/Themes";
import {PATTERNS, getPatternId, setPatternId} from "../utils/Patterns";
import {GeometricPattern} from "../components/PatternBackground";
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
        <div className="devices-menu appearance-menu">
            <div className="dev-section-title">Theme</div>
            <div className="profile-menu-group" role="radiogroup" aria-label="Theme">
                {THEMES.map((theme) => (
                    <button
                        key={theme.id}
                        type="button"
                        role="radio"
                        aria-checked={current === theme.id}
                        className="appearance-row"
                        onClick={(e) => splash(e, () => {
                            setCurrent(theme.id);
                            setTheme(theme.id);
                        })}
                    >
                        <span className="appearance-swatch" style={{background: theme.bgTop, "--sw": theme.accent}}/>
                        <span className="appearance-label">{theme.name}</span>
                        {current === theme.id && <CheckIcon className="appearance-check"/>}
                    </button>
                ))}
            </div>

            {ACCENT_THEMES.includes(current) && (
                <>
                    <div className="dev-section-title">Accent</div>
                    <div className="profile-menu-group accent-row" role="radiogroup" aria-label="Accent">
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
            <div className="profile-menu-group" role="radiogroup" aria-label="Chat background">
                {PATTERNS.map((p) => (
                    <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={pattern === p.id}
                        className="appearance-row"
                        onClick={(e) => splash(e, () => {
                            setPattern(p.id);
                            setPatternId(p.id);
                        })}
                    >
                        <span className="appearance-swatch is-pattern">
                            {p.id === "doodles" && <span className="pattern-doodle-hint">☺♡</span>}
                            {p.id !== "doodles" && p.id !== "plain" && (
                                <svg width="100%" height="100%" aria-hidden="true">
                                    <g opacity="0.7"><GeometricPattern kind={p.id} id={`fg-prev-${p.id}`} scale={0.45}/></g>
                                </svg>
                            )}
                        </span>
                        <span className="appearance-label">{p.name}</span>
                        {pattern === p.id && <CheckIcon className="appearance-check"/>}
                    </button>
                ))}
            </div>
        </div>
    );
}
