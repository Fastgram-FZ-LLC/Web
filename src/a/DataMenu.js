import {useCallback, useEffect, useState} from "react";
import {getMediaStats, clearAllStoredMedia} from "../utils/MediaStore";
import {getPhotoStats, clearAllStoredPhotos} from "../utils/PhotoStore";
import {getDataUsage, resetDataUsage} from "../utils/DataUsage";

function formatBytes(n) {
    const bytes = Number(n) || 0;
    if (bytes < 1024) return `${bytes} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let value = bytes / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i += 1;
    }
    return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

function Row({title, hint, value, action, onAction, busy}) {
    return (
        <div className="data-row">
            <span className="data-row-text">
                <b>{title}</b>
                {hint && <small>{hint}</small>}
            </span>
            <span className="data-row-value">{value}</span>
            {action && (
                <button type="button" className="data-row-btn" onClick={onAction} disabled={busy}>
                    {action}
                </button>
            )}
        </div>
    );
}

// Настройки → Data and storage: что лежит на устройстве и сколько данных ушло по сети.
export default function DataMenu() {
    const [media, setMedia] = useState({count: 0, bytes: 0});
    const [photos, setPhotos] = useState({count: 0, bytes: 0});
    const [quota, setQuota] = useState(null);
    const [usage, setUsage] = useState(getDataUsage());
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState("");

    const refresh = useCallback(async () => {
        const [m, p] = await Promise.all([getMediaStats(), getPhotoStats()]);
        setMedia(m);
        setPhotos(p);
        try {
            if (navigator.storage?.estimate) setQuota(await navigator.storage.estimate());
        } catch {
            setQuota(null);
        }
        setUsage(getDataUsage());
    }, []);

    useEffect(() => {
        refresh();
        const timer = setInterval(() => setUsage(getDataUsage()), 2000);
        return () => clearInterval(timer);
    }, [refresh]);

    const clear = async (what) => {
        setBusy(true);
        setDone("");
        try {
            if (what === "media") await clearAllStoredMedia();
            else await clearAllStoredPhotos();
            await refresh();
            setDone(what === "media" ? "Files cleared" : "Photos cleared");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="devices-menu">
            <div className="dev-section-title">Storage</div>
            <div className="profile-menu-group data-group">
                <Row
                    title="Files"
                    hint={`${media.count} saved: music, video, voice, documents`}
                    value={formatBytes(media.bytes)}
                    action="Clear"
                    onAction={() => clear("media")}
                    busy={busy || !media.count}
                />
                <Row
                    title="Photos"
                    hint={`${photos.count} saved on this device`}
                    value={formatBytes(photos.bytes)}
                    action="Clear"
                    onAction={() => clear("photos")}
                    busy={busy || !photos.count}
                />
                {quota?.usage != null && (
                    <Row
                        title="Used by Fastgram"
                        hint={quota.quota ? `of ${formatBytes(quota.quota)} the browser allows` : undefined}
                        value={formatBytes(quota.usage)}
                    />
                )}
            </div>
            <p className="data-note">
                Downloaded files and photos are kept on this device until the message is deleted, so they open
                without downloading again. Clearing them frees space; they load again when needed.
            </p>
            {done && <p className="data-note data-done" role="status">{done}</p>}

            <div className="dev-section-title">Data usage</div>
            <div className="profile-menu-group data-group">
                <Row title="Sent" value={formatBytes(usage.sent)}/>
                <Row title="Received" value={formatBytes(usage.received)}/>
                <Row
                    title="Reset statistics"
                    hint={`Counting since ${new Date(usage.since).toLocaleDateString()}`}
                    action="Reset"
                    onAction={() => {
                        resetDataUsage();
                        setUsage(getDataUsage());
                    }}
                />
            </div>
        </div>
    );
}
