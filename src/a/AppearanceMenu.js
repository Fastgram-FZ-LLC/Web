import {useState} from "react";
import CheckIcon from "@mui/icons-material/CheckRounded";
import {ACCENTS, ACCENT_THEMES, THEMES, getAccentId, getThemeId, setAccent, setTheme} from "../utils/Themes";
import {PATTERNS, getPatternId, setPatternId} from "../utils/Patterns";
import {GeometricPattern} from "../components/PatternBackground";

// Настройки → Appearance: цветовая тема всего сайта. Применяется сразу и
// запоминается на этом устройстве.
export default function AppearanceMenu() {
    const [current, setCurrent] = useState(getThemeId());
    const [accent, setAccentState] = useState(getAccentId());
    const [pattern, setPattern] = useState(getPatternId());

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
                        onClick={() => {
                            setCurrent(theme.id);
                            setTheme(theme.id);
                        }}
                    >
                        <span className="theme-preview" style={{
                            "--tp-bg": theme.bg, "--tp-bg-top": theme.bgTop, "--tp-bubble": theme.accent2,
                            "--tp-glass": theme.mode === "light" ? "#ffffff" : theme.surfaceHi, "--tp-ink": theme.ink,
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
                                aria-label={a.name}
                                title={a.name}
                                className={`accent-dot${accent === a.id ? " is-selected" : ""}${a.swatch ? "" : " is-default"}`}
                                style={a.swatch ? {"--dot": a.swatch} : undefined}
                                onClick={() => {
                                    setAccentState(a.id);
                                    setAccent(a.id);
                                }}
                            />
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
                        onClick={() => {
                            setPattern(p.id);
                            setPatternId(p.id);
                        }}
                    >
                        <span className="theme-preview pattern-preview">
                            {p.id === "doodles" ? <span className="pattern-doodle-hint">☺ ♡ ☆ ☾</span> : (
                                <svg width="100%" height="100%" aria-hidden="true">
                                    <g opacity="0.5"><GeometricPattern kind={p.id} id={`fg-prev-${p.id}`} scale={0.6}/></g>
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
