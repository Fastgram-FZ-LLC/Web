import {onWS, sendWS} from "./Websocket";
import {startRingtone, stopRingtone, playCallEndSound} from "./Sounds";

// ===== Звонки (голос и видео) =====
// Звук и видео идут по WebRTC, но только через наш relay-сервер (TURN): прямых
// соединений между участниками нет (iceTransportPolicy: "relay"), адреса
// собеседников друг другу не раскрываются. Через fastcore — сигнализация
// (call_signal): кто кому звонит, SDP, ICE. Адрес relay и временные ключи
// выдаёт fastcore (call_config); если relay не настроен, звонок не начинаем.
//
// Порядок: звонящий шлёт invite → у собеседника звонит → accept → звонящий делает
// offer → собеседник отвечает answer → обмен ICE → связь (connected).

const RING_TIMEOUT_MS = 45000; // сколько звоним, пока не ответили
const DISCONNECT_GRACE_MS = 8000; // обрыв связи: ждём, вдруг вернётся

const IDLE = {phase: "idle"};
let state = IDLE; // см. setState
const listeners = new Set();
let pc = null;
let localStream = null;
let remoteStream = null;
let pendingIce = [];
let ringTimer = 0;
let graceTimer = 0;
let secondTimer = 0;
let offSignalReply = null;
let iceConfig = null; // ответ call_config для текущего звонка

export function getCall() {
    return state;
}

export function subscribeCall(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function setState(patch) {
    state = patch === IDLE ? IDLE : {...state, ...patch};
    listeners.forEach((fn) => fn(state));
}

export function getCallStreams() {
    return {localStream, remoteStream};
}

const token = () => localStorage.getItem("DC1-DEVICE-TOKEN");

function signal(kind, data = null) {
    if (!state.peerId || !state.callId) return;
    sendWS({
        type: "call_signal",
        token: token(),
        to_user_id: state.peerId,
        call_id: state.callId,
        kind,
        video: Boolean(state.video),
        data,
    });
}

function newCallId() {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

// → {servers, relay}: relay=false — на сервере не настроен TURN
function askIceServers() {
    return new Promise((resolve) => {
        const reqId = newCallId();
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            resolve({servers: [], relay: false, timeout: true});
        }, 5000);
        off = onWS("call_config", (payload) => {
            if (payload?.req_id !== reqId) return;
            clearTimeout(timer);
            off();
            resolve({
                servers: payload.is_ok && Array.isArray(payload.ice_servers) ? payload.ice_servers : [],
                relay: Boolean(payload.is_ok && payload.relay),
            });
        });
        sendWS({type: "call_config", token: token(), req_id: reqId});
    });
}

async function getMedia(video) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls need a secure (https) connection");
    try {
        return await navigator.mediaDevices.getUserMedia({
            audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true},
            video: video ? {width: {ideal: 1280}, height: {ideal: 720}, facingMode: "user"} : false,
        });
    } catch (e) {
        if (e?.name === "NotAllowedError") throw new Error(video ? "Allow camera and microphone to call" : "Allow microphone access to call");
        if (e?.name === "NotFoundError") throw new Error(video ? "Camera or microphone not found" : "Microphone not found");
        throw new Error("Could not start the microphone or camera");
    }
}

// Соединение с собеседником: добавляем свои дорожки, ловим его
async function createPeerConnection() {
    const config = iceConfig || await askIceServers();
    if (!config.relay) throw new Error("The call server is not available");
    // только через relay: никаких прямых (P2P) путей
    pc = new RTCPeerConnection({iceServers: config.servers, iceTransportPolicy: "relay"});
    remoteStream = new MediaStream();
    pendingIce = [];
    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
    pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((t) => {
            if (!remoteStream.getTracks().includes(t)) remoteStream.addTrack(t);
        });
        setState({remoteVersion: (state.remoteVersion || 0) + 1});
    };
    pc.onicecandidate = (event) => {
        if (event.candidate) signal("ice", event.candidate.toJSON());
    };
    pc.onconnectionstatechange = () => {
        const s = pc?.connectionState;
        if (s === "connected") {
            clearTimeout(graceTimer);
            if (state.phase !== "active") {
                stopRingtone();
                setState({phase: "active", startedAt: Date.now(), seconds: 0});
                clearInterval(secondTimer);
                secondTimer = setInterval(() => {
                    if (state.phase === "active") setState({seconds: Math.floor((Date.now() - state.startedAt) / 1000)});
                }, 1000);
            }
        } else if (s === "disconnected") {
            setState({reconnecting: true});
            clearTimeout(graceTimer);
            graceTimer = setTimeout(() => finish("Connection lost", true), DISCONNECT_GRACE_MS);
        } else if (s === "failed") {
            finish("Could not connect the call", true);
        }
        if (s === "connected") setState({reconnecting: false});
    };
}

async function flushIce() {
    const list = pendingIce;
    pendingIce = [];
    for (const c of list) {
        try {
            await pc.addIceCandidate(c);
        } catch (e) { /* лишний кандидат — не страшно */ }
    }
}

// Закончить: освободить камеру/микрофон и соединение, показать итог на секунду.
function finish(reason = "", notifyPeer = false) {
    if (state.phase === "idle" || state.phase === "ended") return;
    if (notifyPeer) signal("end");
    clearTimeout(ringTimer);
    clearTimeout(graceTimer);
    clearInterval(secondTimer);
    stopRingtone();
    try { pc?.close(); } catch (e) { /* уже закрыто */ }
    pc = null;
    iceConfig = null;
    localStream?.getTracks().forEach((t) => t.stop());
    localStream = null;
    remoteStream = null;
    pendingIce = [];
    const wasActive = state.phase === "active";
    if (wasActive || reason) playCallEndSound();
    setState({phase: "ended", reason, reconnecting: false});
    const id = state.callId;
    setTimeout(() => {
        if (state.callId === id && state.phase === "ended") setState(IDLE);
    }, reason ? 2500 : 900);
}

// ----- Действия пользователя -----

// peer: {id, name, avatar}
export async function startCall(peer, video = false) {
    if (state.phase !== "idle" && state.phase !== "ended") return {error: "You are already in a call"};
    if (typeof RTCPeerConnection !== "function") return {error: "Calls are not supported in this browser"};
    // без relay-сервера звонков нет (прямых соединений мы не делаем)
    const config = await askIceServers();
    if (!config.relay) {
        return {error: config.timeout ? "No connection to the server" : "Calls are not set up on the server yet"};
    }
    iceConfig = config;
    try {
        localStream = await getMedia(video);
    } catch (e) {
        iceConfig = null;
        return {error: e.message};
    }
    setState({
        ...IDLE,
        phase: "outgoing",
        callId: newCallId(),
        peerId: Number(peer.id),
        peerName: peer.name,
        peerAvatar: peer.avatar,
        video,
        muted: false,
        cameraOff: false,
        direction: "out",
        reason: "",
    });
    startRingtone("outgoing");
    signal("invite");
    ringTimer = setTimeout(() => finish("No answer", true), RING_TIMEOUT_MS);
    return {};
}

export async function acceptCall() {
    if (state.phase !== "incoming") return;
    stopRingtone();
    try {
        iceConfig = await askIceServers();
        if (!iceConfig.relay) throw new Error("The call server is not available");
        localStream = await getMedia(state.video);
    } catch (e) {
        signal("reject");
        finish(e.message);
        return;
    }
    setState({phase: "connecting", muted: false, cameraOff: false});
    try {
        await createPeerConnection();
    } catch (e) {
        signal("reject");
        finish(e.message);
        return;
    }
    signal("accept");
    // если собеседник так и не пришлёт offer — не висим бесконечно
    clearTimeout(ringTimer);
    ringTimer = setTimeout(() => {
        if (state.phase === "connecting") finish("Could not connect the call", true);
    }, 20000);
}

export function rejectCall() {
    if (state.phase !== "incoming") return;
    signal("reject");
    finish("");
}

export function endCall() {
    if (state.phase === "idle" || state.phase === "ended") return;
    finish("", true);
}

export function toggleMute() {
    const next = !state.muted;
    localStream?.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setState({muted: next});
}

export function toggleCamera() {
    const tracks = localStream?.getVideoTracks() || [];
    if (!tracks.length) return;
    const next = !state.cameraOff;
    tracks.forEach((t) => { t.enabled = !next; });
    setState({cameraOff: next});
}

// ----- Сигналы от собеседника (событие call_signal) -----

// resolvePeer(userId) → {name, avatar} из списка чатов
export async function handleCallSignal(ev, resolvePeer) {
    const {kind, call_id: callId, from_user_id: from} = ev || {};
    if (!callId || !kind) return;

    if (kind === "invite") {
        if (state.phase !== "idle" && state.phase !== "ended") {
            // уже говорим — собеседнику «занято» (без изменения нашего звонка)
            sendWS({type: "call_signal", token: token(), to_user_id: Number(from), call_id: callId, kind: "busy"});
            return;
        }
        const peer = resolvePeer?.(Number(from)) || {};
        setState({
            ...IDLE,
            phase: "incoming",
            callId,
            peerId: Number(from),
            peerName: peer.name || "Unknown",
            peerAvatar: peer.avatar,
            video: Boolean(ev.video),
            direction: "in",
            reason: "",
        });
        startRingtone("incoming");
        clearTimeout(ringTimer);
        ringTimer = setTimeout(() => finish(""), RING_TIMEOUT_MS + 5000);
        return;
    }

    if (callId !== state.callId) return; // чужой или уже закончившийся звонок
    if (kind === "handled_elsewhere") {
        // ответили на другом нашем устройстве
        if (state.phase === "incoming") finish("");
        return;
    }
    if (Number(from) !== state.peerId) return;

    switch (kind) {
        case "accept":
            if (state.phase !== "outgoing") return;
            clearTimeout(ringTimer);
            stopRingtone();
            setState({phase: "connecting"});
            try {
                await createPeerConnection();
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                signal("offer", {type: offer.type, sdp: offer.sdp});
            } catch (e) {
                finish("Could not connect the call", true);
            }
            break;
        case "offer":
            if (!pc) return;
            try {
                await pc.setRemoteDescription(ev.data);
                await flushIce();
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                signal("answer", {type: answer.type, sdp: answer.sdp});
            } catch (e) {
                finish("Could not connect the call", true);
            }
            break;
        case "answer":
            if (!pc) return;
            try {
                await pc.setRemoteDescription(ev.data);
                await flushIce();
            } catch (e) {
                finish("Could not connect the call", true);
            }
            break;
        case "ice":
            if (!ev.data) return;
            if (pc && pc.remoteDescription) {
                try { await pc.addIceCandidate(ev.data); } catch (e) { /* пропускаем */ }
            } else {
                pendingIce.push(ev.data);
            }
            break;
        case "reject":
            finish("Declined");
            break;
        case "busy":
            finish("Busy");
            break;
        case "end":
            finish(state.phase === "incoming" || state.phase === "outgoing" ? "Missed" : "");
            break;
        default:
    }
}

// Ответы сервера на наши сигналы (ошибки: собеседник не в сети, заблокирован…)
export function initCalls() {
    if (offSignalReply) return offSignalReply;
    const off = onWS("call_signal", (payload) => {
        if (payload?.is_ok !== false || payload?.call_id !== state.callId) return;
        if (payload.kind !== "invite") return;
        finish(payload.error === "offline" ? "User is offline" : (payload.error || "Could not call"));
    });
    offSignalReply = () => {
        off();
        offSignalReply = null;
    };
    return offSignalReply;
}

export function formatCallTime(seconds) {
    const s = Math.max(0, Number(seconds) || 0);
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    const pad = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${pad(m % 60)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}
