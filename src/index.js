// Copyright (c) 2025 Pavel Postolnyi
// Licensed under AGPLv3 - see LICENSE file for details

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import reportWebVitals from './utils/reportWebVitals';
import {consoleWarn} from "./utils/DevToolsMgr";
import {startEmojiCache} from "./utils/EmojiCache";


// localStorage.clear();
localStorage.setItem("DEVICE_DESC", "Fastgram Official Web client");
localStorage.setItem("DEVICE_VERSION", "1.0");

consoleWarn();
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

// ZZ-TEMP (удалить)
if (window.location.search.includes("zz")) {
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = 720;
    const g = canvas.getContext("2d");
    // «комната»: слева зелёный экран, посередине «лицо», подпись для проверки отражения
    const paint = () => {
        g.fillStyle = "#554a40"; g.fillRect(0, 0, 1280, 720);
        g.fillStyle = "#00b140"; g.fillRect(0, 0, 640, 720);
        g.fillStyle = "#c98d72"; g.beginPath(); g.arc(640, 360, 190, 0, 7); g.fill();
        g.fillStyle = "#fff"; g.font = "80px sans-serif"; g.fillText("ABC →", 880, 120); if (window.zzImg) { g.fillStyle = "#554a40"; g.fillRect(0, 0, 1280, 720); const k = Math.min(1280 / window.zzImg.width, 720 / window.zzImg.height); g.drawImage(window.zzImg, (1280 - window.zzImg.width * k) / 2, 720 - window.zzImg.height * k, window.zzImg.width * k, window.zzImg.height * k); }
    };
    paint(); setInterval(paint, 100);
    const audio = new AudioContext();
    Object.defineProperty(navigator, "mediaDevices", {configurable: true, value: {
        getUserMedia: async (c) => {
            window.zzAsked = [...(window.zzAsked || []), c];
            return c.video ? canvas.captureStream(15) : audio.createMediaStreamDestination().stream;
        },
        enumerateDevices: async () => [],
    }});
    require("./a/css/main-container.css");
    const host = document.createElement("div");
    document.body.appendChild(host);
    const R = require("react-dom/client");
    if (window.location.search.includes("zzover")) {
        const Overlay = require("./a/CallOverlay").default;
        R.createRoot(host).render(<Overlay/>);
        setTimeout(() => require("./utils/Calls").zzSet({phase: "active", callId: "z", peerName: "Test Account", seconds: 75, direction: "out"}), 500);
    } else {
        const Setup = require("./a/CallSetup").default;
        R.createRoot(host).render(<Setup peer={{name: "Test Account"}} onCall={() => {}} onClose={() => {}}/>);
    }
}
