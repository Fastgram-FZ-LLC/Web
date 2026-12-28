// Copyright (c) 2025 Pavel Postolnyi
// Licensed under AGPLv3 - see LICENSE file for details

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import reportWebVitals from './utils/reportWebVitals';
import {consoleWarn} from "./utils/DevToolsMgr";
import {startEmojiCache} from "./utils/EmojiCache";
import "./a/css/themes.css";
import {applyStoredTheme} from "./utils/Themes";
import {captureDeepLink} from "./utils/DeepLink";
import {APP_VERSION} from "./version";
import {startTranslator} from "./utils/i18n";


// localStorage.clear();
localStorage.setItem("DEVICE_DESC", "Fastgram Official Web client");
localStorage.setItem("DEVICE_VERSION", APP_VERSION);

captureDeepLink(); // fast.pp.ua/username → /?to=username
applyStoredTheme(); // цвета выбранной темы — до первого кадра
consoleWarn();
// Правая кнопка и долгое нажатие открывают только меню самого сайта: свои
// обработчики (React) отрабатывают раньше, браузерное меню не показываем нигде.
document.addEventListener('contextmenu', (event) => event.preventDefault());
startTranslator(); // язык интерфейса (Настройки → Language)
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
    <BrowserRouter>
        <App />
    </BrowserRouter>
);

// Смайлики Windows 11: в фоне скачиваем все и храним в браузере (даже после выхода)
startEmojiCache();

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
// reportWebVitals();
