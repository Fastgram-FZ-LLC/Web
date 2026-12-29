import VerifiedBadge from "./components/VerifiedBadge";
import {APP_VERSION} from "../version";
import React, { useState, useEffect, useRef } from 'react';
import IconButton from '@mui/material/IconButton';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import ChevronRightIcon from '@mui/icons-material/ChevronRightRounded';
import "./css/profile-menu.css";
import { avatarSrc } from '../utils/Avatars';
import { menuItems } from './menuItems';
import DeveloperMenu from './DeveloperMenu';
import {EmojiText} from "./emoji/Emoji";
import {THEME_EVENT, getTheme} from "../utils/Themes";

// Подразделы (Devices) свёрстаны на MUI: его палитра следует выбранной теме сайта.
const muiThemeFor = (t) => createTheme({
    palette: {
        mode: t.mode,
        primary: { main: t.accent2 },
        background: { paper: t.surface, default: t.bg },
    },
});

export default function ProfileMenu({ greeting, account, openUserMenu, setOpenUserMenu, showTopHint, hideTopHint }) {
    const [selectedMenu, setSelectedMenu] = useState(null);
    const [devices, setDevices] = useState({});
    const [muiTheme, setMuiTheme] = useState(() => muiThemeFor(getTheme()));
    useEffect(() => {
        const onTheme = (e) => setMuiTheme(muiThemeFor(e.detail || getTheme()));
        window.addEventListener(THEME_EVENT, onTheme);
        return () => window.removeEventListener(THEME_EVENT, onTheme);
    }, []);

    useEffect(() => {
        if (!openUserMenu) {
            setSelectedMenu(null);
        }
    }, [openUserMenu]);

    // Экраны могут быть вложенными (Devices → устройство): назад — на родителя.
    const handleBack = () => setSelectedMenu(selectedMenu?.parent ?? null);

    // Анимация переходов между экранами настроек: вглубь (в подраздел) экран
    // въезжает справа, назад — слева. Класс храним в состоянии, чтобы он не
    // слетал посреди анимации при посторонних перерисовках.
    const viewKey = selectedMenu ? `menu:${selectedMenu.key ?? selectedMenu.title}` : "root";
    let viewDepth = 0;
    for (let item = selectedMenu; item; item = item.parent) viewDepth += 1;
    const [viewAnim, setViewAnim] = useState({key: viewKey, depth: viewDepth, cls: ""});
    if (viewAnim.key !== viewKey) {
        setViewAnim({key: viewKey, depth: viewDepth, cls: viewDepth >= viewAnim.depth ? "is-forward" : "is-back"});
    }
    const scrollRef = useRef(null);
    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
    }, [viewKey]);
    const close = () => setOpenUserMenu(false);
    // Обращаемся по имени: «Good afternoon, Nick».
    const callName = account?.first_name || account?.username || "";
    const username = account?.username ? `@${account.username}` : "";

    // Версия клиента (её же получает сервер как device_model) и тип веб-клиента (/a).
    const appVersion = localStorage.getItem("DEVICE_VERSION") || APP_VERSION;
    const appType = (localStorage.getItem("current_version") || "a").toUpperCase();

    const developerMenuItem = {
        title: "Developer options",
        component: () => <DeveloperMenu showTopHint={showTopHint}/>,
    };

    // Developer options открываются только тройным тапом/кликом по «Fastgram Web …».
    const tapRef = useRef({count: 0, last: 0});
    const handleFooterTap = () => {
        const now = Date.now();
        const tap = tapRef.current;
        tap.count = now - tap.last < 800 ? tap.count + 1 : 1;
        tap.last = now;
        if (tap.count >= 3) {
            tap.count = 0;
            hideTopHint?.();
            setSelectedMenu(developerMenuItem);
            return;
        }
        const left = 3 - tap.count;
        showTopHint?.(`${left} more ${left === 1 ? "tap" : "taps"}`, 1200);
    };

    const mainItems = menuItems.filter((item) => !item.danger);
    const dangerItems = menuItems.filter((item) => item.danger);

    const renderItem = (menuItem) => (
        <button
            type="button"
            key={menuItem.title}
            className={`profile-menu-item${menuItem.danger ? " is-danger" : ""}`}
            onClick={(event) => {
                if (menuItem.component) {
                    setSelectedMenu(menuItem);
                } else {
                    menuItem.handler(event, setOpenUserMenu, openUserMenu);
                }
            }}
        >
            <span className="profile-menu-item-icon">{menuItem.icon}</span>
            <span className="profile-menu-item-text">
                <span className="profile-menu-item-label">{menuItem.title}</span>
            </span>
            {menuItem.component && !menuItem.danger && <ChevronRightIcon className="profile-menu-item-chevron"/>}
        </button>
    );

    return (
        <>
            {/* Настройки выезжают панелью поверх всего сайдбара. */}
            <aside
                className={`settings-panel${openUserMenu ? " is-open" : ""}`}
                aria-hidden={!openUserMenu}
                aria-labelledby="SettingsPanelTitle"
                onKeyDown={(e) => {
                    if (e.key === "Escape") (selectedMenu ? handleBack() : close());
                }}
            >
                <div className="settings-bar">
                    <IconButton
                        aria-label="Back"
                        onClick={selectedMenu ? handleBack : close}
                        className="profile-menu-icon-btn"
                        tabIndex={openUserMenu ? 0 : -1}
                    >
                        <ArrowBackIcon/>
                    </IconButton>
                    <span
                        key={viewKey}
                        className={`settings-title ${viewAnim.cls}`}
                        id="SettingsPanelTitle"
                    >
                        {selectedMenu ? selectedMenu.title : "Settings"}
                    </span>
                </div>

                <div className="settings-scroll" ref={scrollRef}>
                    <div key={viewKey} className={`settings-view ${viewAnim.cls}`}>
                    {selectedMenu ? (
                        <div className="profile-menu-panel">
                            <ThemeProvider theme={muiTheme}>
                                {selectedMenu.component({
                                    setOpenUserMenu,
                                    selectedMenu,
                                    setSelectedMenu,
                                    devices,
                                    setDevices,
                                    showTopHint,
                                })}
                            </ThemeProvider>
                        </div>
                    ) : (
                        <>
                            <div className="settings-profile">
                                <span className="profile-menu-avatar-wrap">
                                    <img className="profile-menu-avatar" src={avatarSrc(account)} alt=""/>
                                    <span className="profile-menu-online" aria-hidden="true"/>
                                </span>
                                <span className="profile-menu-name settings-greeting">
                                    <EmojiText text={callName ? `${greeting}, ${callName}` : greeting}/>
                                    {account?.is_verified && <> <VerifiedBadge/></>}
                                </span>
                                {username && <span className="profile-menu-username">{username}</span>}
                            </div>
                            <nav className="profile-menu-body">
                                <div className="profile-menu-group">{mainItems.map(renderItem)}</div>
                                {dangerItems.length > 0 && (
                                    <div className="profile-menu-group">{dangerItems.map(renderItem)}</div>
                                )}
                                <button
                                    type="button"
                                    className="profile-menu-footer"
                                    onClick={handleFooterTap}
                                >
                                    <span>Fastgram Web</span>
                                    <span>{appVersion} {appType}</span>
                                </button>
                            </nav>
                        </>
                    )}
                    </div>
                </div>
            </aside>

        </>
    );
}
