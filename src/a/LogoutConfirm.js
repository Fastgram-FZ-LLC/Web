import React, {useState} from 'react';
import LogoutIcon from '@mui/icons-material/LogoutRounded';
import {requestWS} from './auth/workers';
import dbmgr from '../utils/IDB';
import {clearChatCache} from '../utils/ChatCache';
import {cancelHistoryWrites} from '../utils/HistoryCache';

// Данные аккаунта, которые стираются при выходе. Настройки устройства
// (версия клиента, ширина сайдбара и т.п.) остаются.
const ACCOUNT_KEYS = ["DC1-USR-ACC", "DC1-DEVICE-TOKEN", "DC1-AUTH-MODE"];
const LOGOUT_TIMEOUT_MS = 1500;

async function logOut() {
    const token = localStorage.getItem("DC1-DEVICE-TOKEN");

    // Просим сервер аннулировать токен этого устройства, но долго не ждём:
    // обычно ответ приходит за доли секунды, а если сервер недоступен,
    // старый или сессия уже истекла — всё равно выходим локально.
    if (token) {
        try {
            await requestWS("logout", {type: "logout", token}, LOGOUT_TIMEOUT_MS);
        } catch (e) {
            console.warn("Server logout failed, logging out locally:", e);
        }
    }

    // кэш чатов и сообщений (и отложенную запись в него) — пока аккаунт ещё известен
    clearChatCache();
    cancelHistoryWrites(); // сохранённую историю чатов стирает clear хранилища ниже
    ACCOUNT_KEYS.forEach((k) => localStorage.removeItem(k));
    try {
        await dbmgr("acc1", "users", "clear");
    } catch (e) {
        // кеш пользователей не критичен
    }

    // Плавно гасим интерфейс и начинаем с чистого листа: после перезагрузки
    // в памяти не остаётся подписок и состояния прошлого аккаунта.
    document.documentElement.classList.add("fg-logging-out");
    // открытый чат не переносим в следующий вход: адрес — без #id, отметку
    // «чат был открыт» (по ней чат восстанавливается после обновления) — стираем
    sessionStorage.removeItem("fg:open-chat"); // OPEN_CHAT_KEY из MainContainer
    window.history.replaceState(null, "", "/a/");
    setTimeout(() => window.location.reload(), 300);
}

export default function LogoutConfirm({setSelectedMenu}) {
    const [busy, setBusy] = useState(false);

    const handleLogout = async () => {
        if (busy) return;
        setBusy(true);
        await logOut();
    };

    return (
        <div className="logout-confirm logout-card">
            <span className="logout-confirm-icon"><LogoutIcon/></span>
            <h2 className="logout-confirm-title">Log out of Fastgram?</h2>
            <p className="logout-confirm-text">
                You will need to sign in again with your phone number to use Fastgram on this device.
            </p>
            <div className="logout-confirm-actions">
                <button
                    type="button"
                    className="logout-btn"
                    onClick={() => setSelectedMenu(null)}
                    disabled={busy}
                >
                    Cancel
                </button>
                <button
                    type="button"
                    className="logout-btn is-danger"
                    onClick={handleLogout}
                    disabled={busy}
                    autoFocus
                >
                    {busy ? "Logging out…" : "Log out"}
                </button>
            </div>
        </div>
    );
}
