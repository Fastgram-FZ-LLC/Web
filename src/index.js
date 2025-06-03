// Copyright (c) 2025 Pavel Postolnyi
// Licensed under AGPLv3 - see LICENSE file for details

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import reportWebVitals from './utils/reportWebVitals';
import {consoleWarn} from "./utils/DevToolsMgr";


// localStorage.clear();
document.body.style.background = "#002743";
localStorage.setItem("DEVICE_DESC", "Fastgram Official Web client");
localStorage.setItem("DEVICE_VERSION", "1.0");

consoleWarn();
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
    <BrowserRouter>
        <App />
    </BrowserRouter>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
// reportWebVitals();
