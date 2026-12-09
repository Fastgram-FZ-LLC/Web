import {useState} from "react";
import CheckIcon from "@mui/icons-material/CheckRounded";
import {THEMES, getThemeId, setTheme} from "../utils/Themes";

// Настройки → Appearance: цветовая тема всего сайта. Применяется сразу и
// запоминается на этом устройстве.
export default function AppearanceMenu() {
    const [current, setCurrent] = useState(getThemeId());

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
        </div>
    );
}
