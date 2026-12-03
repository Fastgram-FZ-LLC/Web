import {useEffect, useRef, useState} from "react";
import AndroidIcon from '@mui/icons-material/AndroidRounded';
import CLIIcon from '@mui/icons-material/TerminalRounded';
import WebIcon from '@mui/icons-material/PublicRounded';
import WindowsIcon from '@mui/icons-material/DesktopWindowsRounded';
import LinuxIcon from '@mui/icons-material/LaptopRounded';
import IphoneIcon from '@mui/icons-material/PhoneIphoneRounded';
import MacbookIcon from '@mui/icons-material/LaptopMacRounded';
import UnkDeviceIcon from '@mui/icons-material/DevicesOtherRounded';
import ChevronRightIcon from '@mui/icons-material/ChevronRightRounded';
import ErrorIcon from '@mui/icons-material/ErrorOutlineRounded';
import CheckIcon from '@mui/icons-material/CheckRounded';
import {requestWS} from "./auth/workers";

const DAY = 24 * 60 * 60;
const CONFIRM_WINDOW_MS = 3000;

const getToken = () => localStorage.getItem("DC1-DEVICE-TOKEN");

// Сервер шлёт ошибки с тем же type, что и запрос, поэтому ответ всегда один.
async function request(type, payload = {}) {
    let response;
    try {
        response = await requestWS(type, {type, token: getToken(), ...payload});
    } catch {
        throw new Error("No connection to the server. Check your internet and try again.");
    }
    if (!response?.is_ok) {
        throw new Error(response?.error || "Something went wrong. Try again later.");
    }
    return response;
}

export default function DevicesMenu({selectedMenu, setSelectedMenu, devices, setDevices, showTopHint}) {
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [timeouts, setTimeouts] = useState([]);
    const [currentTimeout, setCurrentTimeout] = useState(undefined);
    const [savingTimeout, setSavingTimeout] = useState(false);
    const [timeoutError, setTimeoutError] = useState(null);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        setLoadError(null);
        (async () => {
            try {
                // Один запрос: сервер сразу отдаёт и устройства, и варианты автозавершения.
                const res = await request("s-get-active-devices");
                if (!alive) return;
                setDevices(res.devices || {});
                setCurrentTimeout(res.current_timeout);
                if (Array.isArray(res.timeouts)) {
                    setTimeouts(res.timeouts);
                } else {
                    // Старый сервер: варианты приходят отдельным запросом.
                    const timeoutsRes = await request("s-upd-device-logout-timeout-list");
                    if (!alive) return;
                    setTimeouts(timeoutsRes.timeouts || []);
                    setCurrentTimeout(timeoutsRes.current_timeout);
                }
            } catch (e) {
                if (alive) setLoadError(e.message);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reloadKey]);

    const all = Object.values(devices || {});
    const current = all.find((d) => d.device_is_current);
    const others = all
        .filter((d) => !d.device_is_current)
        .sort((a, b) => (b.device_is_online - a.device_is_online) || ((b.device_last_seen || 0) - (a.device_last_seen || 0)));

    // Сервер не даёт завершать чужие сеансы первые 24 часа после входа на этом устройстве.
    const isRecentLogin = current && Date.now() / 1000 - (current.device_login_at || 0) < DAY;

    const openDevice = (device) => {
        setSelectedMenu({
            title: deviceName(device),
            key: `device:${device.device_hash}`,
            parent: selectedMenu,
            component: (props) => <DeviceDetails device={device} {...props}/>,
        });
    };

    const changeTimeout = async (value) => {
        if (value === currentTimeout || savingTimeout) return;
        const prev = currentTimeout;
        setCurrentTimeout(value);
        setSavingTimeout(true);
        setTimeoutError(null);
        try {
            await request("s-change-token-exp-time", {exp_time: value});
        } catch (e) {
            setCurrentTimeout(prev);
            setTimeoutError(e.message);
        } finally {
            setSavingTimeout(false);
        }
    };

    if (loadError && all.length === 0) {
        return (
            <div className="devices-menu">
                <InlineError message={loadError}/>
                <button type="button" className="logout-btn devices-wide-btn" onClick={() => setReloadKey((k) => k + 1)}>
                    Try again
                </button>
            </div>
        );
    }

    if (loading && all.length === 0) {
        return (
            <div className="devices-menu">
                <div className="dev-section-title">This device</div>
                <div className="profile-menu-group">
                    <div className="devices-skeleton"/>
                </div>
                <div className="dev-section-title">Active sessions</div>
                <div className="profile-menu-group">
                    <div className="devices-skeleton"/>
                    <div className="devices-skeleton"/>
                </div>
            </div>
        );
    }

    return (
        <div className="devices-menu">
            {loadError && <InlineError message={loadError} onClose={() => setLoadError(null)}/>}
            {current && (
                <>
                    <div className="dev-section-title">This device</div>
                    <div className="profile-menu-group">
                        <DeviceRow device={current} onClick={() => openDevice(current)}/>
                    </div>
                </>
            )}

            {others.length > 0 && (
                <TerminateOthers
                    count={others.length}
                    disabled={isRecentLogin}
                    showTopHint={showTopHint}
                    onDone={() => setDevices(current ? {[current.device_hash]: current} : {})}
                />
            )}
            {others.length > 0 && isRecentLogin && (
                <p className="devices-note">
                    You can end other sessions 24 hours after signing in on this device.
                </p>
            )}

            <div className="dev-section-title">Active sessions</div>
            {others.length > 0 ? (
                <div className="profile-menu-group">
                    {others.map((device) => (
                        <DeviceRow key={device.device_hash} device={device} onClick={() => openDevice(device)}/>
                    ))}
                </div>
            ) : (
                <div className="profile-menu-group devices-empty">
                    <UnkDeviceIcon/>
                    <span className="devices-empty-title">No other devices</span>
                    <span className="devices-empty-sub">You're signed in only here.</span>
                </div>
            )}

            {timeouts.length > 0 && (
                <>
                    <div className="dev-section-title">End sessions if inactive for</div>
                    <div className="profile-menu-group" role="radiogroup" aria-label="Inactive session timeout">
                        {timeouts.map((value) => {
                            const selected = value === currentTimeout;
                            return (
                                <button
                                    type="button"
                                    key={value}
                                    role="radio"
                                    aria-checked={selected}
                                    className={`devices-option${selected ? " is-selected" : ""}`}
                                    onClick={() => changeTimeout(value)}
                                >
                                    <span>{secondsToLabel(value)}</span>
                                    {selected && <CheckIcon className="devices-option-check"/>}
                                </button>
                            );
                        })}
                    </div>
                    {timeoutError && <InlineError message={timeoutError} onClose={() => setTimeoutError(null)}/>}
                    <p className="devices-note">
                        Devices that stay offline longer than this are signed out automatically.
                    </p>
                </>
            )}
        </div>
    );
}

function DeviceRow({device, onClick}) {
    const status = device.device_is_current
        ? "This device"
        : device.device_is_online ? "Online" : lastSeenLabel(device.device_last_seen);
    const location = locationLabel(device);
    const isActive = device.device_is_current || device.device_is_online;

    return (
        <button type="button" className="profile-menu-item" onClick={onClick}>
            <span className="profile-menu-item-icon">{platformIcon(device.device_platform)}</span>
            <span className="profile-menu-item-text">
                <span className="profile-menu-item-label devices-row-name">{deviceName(device)}</span>
                <span className="profile-menu-item-sub">
                    <span className={isActive ? "devices-online" : undefined}>{status}</span>
                    {location && ` · ${location}`}
                </span>
            </span>
            <ChevronRightIcon className="profile-menu-item-chevron"/>
        </button>
    );
}

// Опасное действие — по второму нажатию в течение нескольких секунд.
function useTwoStepConfirm() {
    const [armed, setArmed] = useState(false);
    const timerRef = useRef(null);
    useEffect(() => () => clearTimeout(timerRef.current), []);
    const arm = () => {
        setArmed(true);
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setArmed(false), CONFIRM_WINDOW_MS);
    };
    const reset = () => {
        clearTimeout(timerRef.current);
        setArmed(false);
    };
    return [armed, arm, reset];
}

function TerminateOthers({count, disabled, showTopHint, onDone}) {
    const [armed, arm, reset] = useTwoStepConfirm();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const handleClick = async () => {
        if (!armed) {
            arm();
            return;
        }
        reset();
        setBusy(true);
        setError(null);
        try {
            const res = await request("s-kill-other-devices");
            const n = res.killed_count ?? count;
            onDone();
            showTopHint?.(`${n} ${n === 1 ? "session" : "sessions"} ended`, 2500);
        } catch (e) {
            setError(e.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
        <button
            type="button"
            className={`logout-btn is-danger devices-wide-btn${armed ? " is-armed" : ""}`}
            disabled={disabled || busy}
            onClick={handleClick}
        >
            {busy ? "Ending sessions…" : armed ? "Tap again to confirm" : "End all other sessions"}
        </button>
        {error && <InlineError message={error} onClose={() => setError(null)}/>}
        </>
    );
}

function DeviceDetails({device, selectedMenu, setSelectedMenu, devices, setDevices, showTopHint}) {
    const [armed, arm, reset] = useTwoStepConfirm();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    // Пока экран открыт, берём свежие данные, если список успел обновиться.
    const data = devices?.[device.device_hash] || device;

    const handleTerminate = async () => {
        if (!armed) {
            arm();
            return;
        }
        reset();
        setBusy(true);
        setError(null);
        try {
            await request("s-kill-device", {device_hash: data.device_hash});
            const {[data.device_hash]: _removed, ...rest} = devices || {};
            setDevices(rest);
            showTopHint?.("Session ended", 2000);
            setSelectedMenu(selectedMenu?.parent ?? null);
        } catch (e) {
            setError(e.message);
            setBusy(false);
        }
    };

    const isActive = data.device_is_current || data.device_is_online;
    const rows = [
        ["Status", data.device_is_current ? "This device" : data.device_is_online ? "Online" : lastSeenLabel(data.device_last_seen)],
        ["Location", locationLabel(data) || "Unknown"],
        ["IP address", data.device_ip || "Unknown"],
        ["Signed in", formatDate(data.device_login_at)],
        ["Version", data.device_model || "—"],
    ];
    const isNew = Date.now() / 1000 - (data.device_login_at || 0) < DAY;

    return (
        <div className="devices-menu">
            <div className="devices-hero">
                <span className="devices-hero-icon">{platformIcon(data.device_platform)}</span>
                <span className="devices-hero-name">{data.device_desc || "Unknown device"}</span>
                <span className={`devices-hero-sub${isActive ? " devices-online" : ""}`}>
                    {rows[0][1]}
                </span>
            </div>

            <div className="profile-menu-group dev-group">
                {rows.slice(1).map(([label, value]) => (
                    <div className="dev-row" key={label}>
                        <span className="dev-row-label">{label}</span>
                        <span className="dev-row-value" title={value}>{value}</span>
                    </div>
                ))}
            </div>

            {isNew && !data.device_is_current && (
                <p className="devices-note is-warning">Signed in less than 24 hours ago. If it wasn't you, end this session.</p>
            )}

            {data.device_is_current ? (
                <p className="devices-note">To end this session, use Log out in Settings.</p>
            ) : (
                <button
                    type="button"
                    className={`logout-btn is-danger devices-wide-btn${armed ? " is-armed" : ""}`}
                    disabled={busy}
                    onClick={handleTerminate}
                >
                    {busy ? "Ending session…" : armed ? "Tap again to confirm" : "End session"}
                </button>
            )}
            {error && <InlineError message={error} onClose={() => setError(null)}/>}
        </div>
    );
}

// Ошибка прямо под действием, которое её вызвало: в верхней подсказке
// длинный текст сервера не помещался и обрезался.
function InlineError({message, onClose}) {
    return (
        <div className="devices-error" role="alert">
            <ErrorIcon className="devices-error-icon"/>
            <span className="devices-error-text">{message}</span>
            {onClose && (
                <button type="button" className="devices-error-close" aria-label="Dismiss" onClick={onClose}>×</button>
            )}
        </div>
    );
}

function deviceName(device) {
    return device.device_desc || "Unknown device";
}

function locationLabel(device) {
    return [device.device_city, device.device_country]
        .filter((part) => part && part !== "Unknown")
        .join(", ");
}

function formatDate(seconds) {
    if (!seconds) return "—";
    return new Date(seconds * 1000).toLocaleString(undefined, {
        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
}

function lastSeenLabel(seconds) {
    if (!seconds) return "Offline";
    const diff = Math.max(0, Date.now() / 1000 - seconds);
    if (diff < 60) return "Last seen just now";
    if (diff < 3600) return `Last seen ${Math.floor(diff / 60)} min ago`;
    if (diff < DAY) return `Last seen ${Math.floor(diff / 3600)} h ago`;
    if (diff < 7 * DAY) {
        const days = Math.floor(diff / DAY);
        return `Last seen ${days} ${days === 1 ? "day" : "days"} ago`;
    }
    return `Last seen ${new Date(seconds * 1000).toLocaleDateString(undefined, {day: "numeric", month: "short"})}`;
}

function platformIcon(platform) {
    // Сервер шлёт "Web", "Windows", "IOS", "MacOS"… — регистр не важен.
    switch (String(platform || "").toLowerCase()) {
        case "cli":
            return <CLIIcon/>;
        case "web":
            return <WebIcon/>;
        case "windows":
            return <WindowsIcon/>;
        case "android":
            return <AndroidIcon/>;
        case "linux":
            return <LinuxIcon/>;
        case "ios":
            return <IphoneIcon/>;
        case "macos":
            return <MacbookIcon/>;
        default:
            return <UnkDeviceIcon/>;
    }
}

function secondsToLabel(seconds) {
    const WEEK = 7 * DAY;
    const MONTH = 30 * DAY;
    const HALF_YEAR = 180 * DAY;
    const YEAR = 360 * DAY;

    if (seconds < MONTH) {
        const weeks = Math.floor(seconds / WEEK);
        return weeks === 1 ? "1 week" : `${weeks} weeks`;
    }
    if (seconds < HALF_YEAR) {
        const months = Math.floor(seconds / MONTH);
        return months === 1 ? "1 month" : `${months} months`;
    }
    if (seconds === HALF_YEAR) return "6 months";
    if (seconds === YEAR) return "1 year";
    return `${Math.floor(seconds / YEAR)} years`;
}
