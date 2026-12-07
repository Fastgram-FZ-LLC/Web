import {useState} from "react";
import {isSoundEnabled, setSoundEnabled} from "../utils/Sounds";

// Настройки звуков: включить/выключить звуки сообщений и звонков.
export default function NotificationsMenu() {
    const [soundOn, setSoundOn] = useState(isSoundEnabled());

    return (
        <div className="devices-menu">
            <div className="dev-section-title">Sounds</div>
            <div className="profile-menu-group">
                <button
                    type="button"
                    className="ringtone-row"
                    role="switch"
                    aria-checked={soundOn}
                    onClick={() => {
                        const next = !soundOn;
                        setSoundOn(next);
                        setSoundEnabled(next);
                    }}
                >
                    <span className="ringtone-label">Message and call sounds</span>
                    <span className={`ringtone-switch${soundOn ? " is-on" : ""}`}><i/></span>
                </button>
            </div>
        </div>
    );
}
