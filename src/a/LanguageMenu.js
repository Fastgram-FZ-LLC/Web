import CheckIcon from "@mui/icons-material/CheckRounded";
import {LANGUAGES, getLanguage, setLanguage} from "../utils/i18n";

// Настройки → Language: язык интерфейса (как в приложении Android).
export default function LanguageMenu() {
    const current = getLanguage();
    return (
        <div className="devices-menu">
            <div className="dev-section-title" data-i18n="">Language</div>
            <div className="profile-menu-group" role="radiogroup" aria-label="Language">
                {LANGUAGES.map((lang) => (
                    <button
                        key={lang.id}
                        type="button"
                        role="radio"
                        aria-checked={current === lang.id}
                        className="ringtone-row"
                        data-no-i18n=""
                        onClick={() => current !== lang.id && setLanguage(lang.id)}
                    >
                        <span className="ringtone-label">{lang.name}</span>
                        {current === lang.id && <CheckIcon style={{color: "var(--fg-accent)"}}/>}
                    </button>
                ))}
            </div>
            <p className="data-note">Some texts that come from people, such as messages and names, stay as they are.</p>
        </div>
    );
}
