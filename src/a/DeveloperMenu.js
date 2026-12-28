import {APP_VERSION} from "../version";
import React, {useEffect, useState} from 'react';
import {getWSInfo} from '../utils/Websocket';

const IMG_CACHE_PREFIX = "fg-img-cache:";
const SIDEBAR_WIDTH_KEY = "fg-sidebar-width";

function collectInfo() {
    return {
        client: {
            version: localStorage.getItem("DEVICE_VERSION") || APP_VERSION,
            type: (localStorage.getItem("current_version") || "a").toUpperCase(),
            build: process.env.NODE_ENV,
            userAgent: navigator.userAgent,
            screen: `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`,
        },
        connection: getWSInfo(),
    };
}

function Row({label, value, mono}) {
    return (
        <div className="dev-row">
            <span className="dev-row-label">{label}</span>
            <span className={`dev-row-value${mono ? " is-mono" : ""}`} title={String(value)}>{String(value)}</span>
        </div>
    );
}

export default function DeveloperMenu({showTopHint}) {
    const [info, setInfo] = useState(collectInfo);

    // Живое обновление: статус соединения меняется на глазах.
    useEffect(() => {
        const t = setInterval(() => setInfo(collectInfo()), 1000);
        return () => clearInterval(t);
    }, []);

    const notify = (text) => (showTopHint ? showTopHint(text) : console.info(text));

    const clearImageCache = () => {
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(IMG_CACHE_PREFIX)) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
        notify(`Image cache cleared (${toRemove.length})`);
    };

    const resetSidebarWidth = () => {
        localStorage.removeItem(SIDEBAR_WIDTH_KEY);
        notify("Sidebar width will reset after reload");
    };

    const {client, connection} = info;
    const statusText = connection.ready ? "Connected" : connection.socketState === "connecting" ? "Connecting…" : "Disconnected";

    return (
        <div className="dev-menu">
            <div className="dev-section-title">Client</div>
            <div className="profile-menu-group dev-group">
                <Row label="Version" value={`${client.version} ${client.type}`}/>
                <Row label="Build" value={client.build}/>
                <Row label="Screen" value={client.screen}/>
                <Row label="User agent" value={client.userAgent} mono/>
            </div>

            <div className="dev-section-title">Connection</div>
            <div className="profile-menu-group dev-group">
                <div className="dev-row">
                    <span className="dev-row-label">Status</span>
                    <span className={`dev-status${connection.ready ? " is-ok" : ""}`}>{statusText}</span>
                </div>
                <Row label="Socket" value={connection.socketState}/>
            </div>

            <div className="dev-section-title">Actions</div>
            <div className="dev-actions">
                <button type="button" className="dev-btn" onClick={clearImageCache}>Clear image cache</button>
                <button type="button" className="dev-btn" onClick={resetSidebarWidth}>Reset sidebar width</button>
                <button type="button" className="dev-btn" onClick={() => window.location.reload()}>Reload app</button>
            </div>
        </div>
    );
}
