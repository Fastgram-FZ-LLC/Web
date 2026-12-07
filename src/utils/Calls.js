import {onWS, sendWS} from "./Websocket";
import {startRingtone, stopRingtone, playCallEndSound} from "./Sounds";
import {createCamera, createMicrophone} from "./CallMedia";
import {commitment, createKeys, deriveSecrets, fingerprintOf} from "./CallCrypto";
import {canSecureCalls, createShield, preferVP8} from "./CallShield";

// ===== Звонки (голос и видео) =====
// Звонок один: начинается голосом, камеру каждый включает и выключает сам по ходу
// разговора. Место под видео заложено в соединение сразу, поэтому повторно
// договариваться (offer/answer) не нужно; о состоянии камеры собеседники сообщают
// и микрофона друг другу по data-каналу того же соединения.
// Звук и видео идут по WebRTC, но только через наш relay-сервер (TURN): прямых
// соединений между участниками нет (iceTransportPolicy: "relay"), адреса
// собеседников друг другу не раскрываются. Через fastcore — сигнализация
// (call_signal): кто кому звонит, SDP, ICE. Адрес relay и временные ключи
// выдаёт fastcore (call_config); если relay не настроен, звонок не начинаем.
// Шифрование сквозное: поверх DTLS-SRTP каждый кадр ещё раз шифруется AES-256, а
// участники сверяют код из 8 цифр (см. CallCrypto). Незащищённых звонков нет.
//
// Порядок: звонящий шлёт invite → у собеседника звонит → accept → звонящий делает
// offer → собеседник отвечает answer → обмен ICE → связь (connected).

const RING_TIMEOUT_MS = 45000; // сколько звоним, пока не ответили
const INVITE_REPEAT_MS = 3000; // повтор вызова, пока звоним
const DISCONNECT_GRACE_MS = 8000; // обрыв связи: ждём, вдруг вернётся
const VIDEO_MAX_BITRATE = 3000000; // потолок своего видео, бит/с (идёт через relay)
const SECURE_TIMEOUT_MS = 15000; // соединились, а ключи так и не сошлись
const OLD_PEER = "The other side needs to reload Fastgram";
const UNSUPPORTED = "Calls are not supported in this browser. Please update it";

const IDLE = {phase: "idle"};
let state = IDLE; // см. setState
const listeners = new Set();
const logListeners = new Set(); // кому сообщить, чем закончился исходящий звонок
let pc = null;
let localStream = null;
let remoteStream = null; // звук собеседника
let remoteVideoStream = null; // его видео
let videoSender = null; // через него отправляем свою камеру
let audioSender = null;
let microphone = null; // {track, stop} — см. CallMedia
let camera = null;
let screen = null; // дорожка демонстрации экрана; пока она есть, камера не отправляется
let screenBusy = false;
let stateChannel = null; // data-канал: включены ли камера и микрофон
let cameraBusy = false;
let pendingIce = [];
let ringTimer = 0;
let inviteTimer = 0;
const closedCalls = new Set(); // законченные: опоздавший повтор вызова не зазвонит снова
let graceTimer = 0;
let secondTimer = 0;
let offSignalReply = null;
let iceConfig = null; // ответ call_config для текущего звонка
let relayCandidates = 0; // сколько кандидатов через relay нашлось (для подсказки об ошибке)
let shield = null; // второй слой шифрования (CallShield)
let secure = null; // обмен ключами текущего звонка
let remoteTaken = false; // SDP собеседника принимаем один раз: подменить его по ходу нельзя
let secureTimer = 0;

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

// fn({peerId, callId, status, duration_s}) — см. utils/CallRecord
export function onCallLog(fn) {
    logListeners.add(fn);
    return () => logListeners.delete(fn);
}

// Чем закончился наш звонок (до setState: смотрим на ещё живое состояние)
function callStatus(reason) {
    if (state.startedAt) return "completed";
    if (reason === "Declined") return "declined";
    if (reason === "Busy") return "busy";
    if (reason === "No answer") return "missed";
    // положили трубку сами или собеседник — до того как соединилось
    if (reason === "" || reason === "Missed") return "cancelled";
    return "failed";
}

export function getCallStreams() {
    return {localStream, remoteStream, remoteVideoStream};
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
        video: false,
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

// настройки поменяли на ходу и дорожка стала другой: подменяем у себя и в соединении
function swapTrack(kind, track) {
    if (!localStream) return;
    const other = localStream.getTracks().filter((t) => t.kind !== kind);
    localStream = new MediaStream(track ? [...other, track] : other);
    if (kind === "audio") {
        if (track) track.enabled = !state.muted;
        audioSender?.replaceTrack(track).catch(() => {});
    } else {
        videoSender?.replaceTrack(track).catch(() => {});
    }
    setState({localVersion: (state.localVersion || 0) + 1});
}

async function openMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls need a secure (https) connection");
    try {
        microphone?.stop();
        microphone = await createMicrophone((track) => swapTrack("audio", track));
        return new MediaStream([microphone.track]);
    } catch (e) {
        if (e?.name === "NotAllowedError") throw new Error("Allow microphone access to call");
        if (e?.name === "NotFoundError") throw new Error("Microphone not found");
        throw new Error("Could not start the microphone");
    }
}

// камера с эффектами; возвращает дорожку для отправки
async function openCamera() {
    const opened = await createCamera((track) => {
        if (!screen) swapTrack("video", track);
    });
    camera?.stop();
    camera = opened;
    return opened.track;
}

function releaseMedia() {
    microphone?.stop();
    camera?.stop();
    if (screen) {
        screen.onended = null;
        screen.stop();
    }
    microphone = null;
    camera = null;
    screen = null;
}

function sendMediaState() {
    if (stateChannel?.readyState === "open") {
        // camera — «идёт видео» (так экран увидит и прежняя версия), screen — что это экран
        stateChannel.send(JSON.stringify({
            camera: Boolean(state.cameraOn || state.screenOn),
            screen: Boolean(state.screenOn),
            muted: Boolean(state.muted),
        }));
    }
}

// Шифрование обоих направлений дорожки. Подключать сразу, как она появилась в
// соединении: у получателя, подключённого позже, видео идёт мимо расшифровки.
function protectBoth(transceiver, kind) {
    shield.protect(transceiver.sender, "encrypt", kind);
    shield.protect(transceiver.receiver, "decrypt", kind);
}

// Соединение с собеседником: добавляем свои дорожки, ловим его
async function createPeerConnection() {
    const config = iceConfig || await askIceServers();
    if (!config.relay) throw new Error("The call server is not available");
    shield?.stop();
    shield = createShield();
    secure = null;
    remoteTaken = false;
    // только через relay: никаких прямых (P2P) путей
    pc = new RTCPeerConnection({...shield.config, iceServers: config.servers, iceTransportPolicy: "relay"});
    remoteStream = new MediaStream();
    remoteVideoStream = null;
    videoSender = null;
    pendingIce = [];
    relayCandidates = 0;
    localStream.getAudioTracks().forEach((track) => {
        audioSender = pc.addTrack(track, localStream);
        protectBoth(pc.getTransceivers().find((t) => t.sender === audioSender), "audio");
    });
    // канал с заранее согласованным номером: обе стороны создают его сами
    stateChannel = pc.createDataChannel("state", {negotiated: true, id: 0});
    stateChannel.onopen = () => {
        sendReveal();
        sendMediaState();
    };
    stateChannel.onmessage = (event) => {
        try {
            const peer = JSON.parse(event.data);
            if (peer.key !== undefined) {
                checkReveal(peer.key);
                return;
            }
            setState({
                peerCamera: Boolean(peer.camera),
                peerScreen: Boolean(peer.screen),
                peerMuted: Boolean(peer.muted),
            });
        } catch (e) { /* не наше сообщение */ }
    };
    // ошибки обращения к relay (401 — неверный секрет, 701 — сервер недоступен)
    pc.onicecandidateerror = (e) => {
        console.warn("[call] relay error", e.errorCode, e.errorText, e.url);
    };
    pc.ontrack = ({track}) => {
        if (track.kind === "video") remoteVideoStream = new MediaStream([track]);
        else remoteStream = new MediaStream([track]);
        setState({remoteVersion: (state.remoteVersion || 0) + 1});
    };
    pc.onicecandidate = (event) => {
        if (event.candidate) {
            if (event.candidate.type === "relay") relayCandidates += 1;
            signal("ice", event.candidate.toJSON());
        }
    };
    pc.onconnectionstatechange = () => {
        const s = pc?.connectionState;
        if (s === "connected") {
            tuneVideo();
            clearTimeout(graceTimer);
            if (!state.securityCode) {
                clearTimeout(secureTimer);
                secureTimer = setTimeout(() => {
                    if (!state.securityCode) finish("Could not secure the call", true);
                }, SECURE_TIMEOUT_MS);
            }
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
            finish(relayCandidates === 0
                ? "Relay server is unreachable"
                : "Could not connect the call", true);
        }
        if (s === "connected") setState({reconnecting: false});
    };
}

// ----- Обмен ключами (порядок — в CallCrypto) -----

// Ключи сошлись: включаем шифрование кадров и показываем код сверки
async function applySecrets(exchange) {
    const secrets = await deriveSecrets(exchange);
    if (secure !== exchange.owner || !shield) return; // звонок уже другой
    shield.setKeys(secrets);
    clearTimeout(secureTimer);
    setState({securityCode: secrets.code});
}

// звонящий раскрывает свой ключ — только получив ключ собеседника
function sendReveal() {
    if (secure?.reveal && stateChannel?.readyState === "open") {
        stateChannel.send(JSON.stringify({key: secure.reveal}));
    }
}

// собеседник звонящего: ключ должен совпасть с обещанным в начале
async function checkReveal(callerPublicKey) {
    const current = secure;
    if (!current?.promise || current.revealed || typeof callerPublicKey !== "string") return;
    current.revealed = true;
    try {
        if (await commitment(current.callerFingerprint, callerPublicKey) !== current.promise) {
            throw new Error("commitment mismatch");
        }
        await applySecrets({...current, callerPublicKey, owner: current});
    } catch (e) {
        if (secure === current) finish("Security check failed", true);
    }
}

// Свою камеру (если уже включена) подключаем к месту под видео
async function attachCamera() {
    const track = localStream?.getVideoTracks()[0] || null;
    if (videoSender) await videoSender.replaceTrack(track);
}

// Качество своего видео. По умолчанию при слабой сети браузер уменьшает
// разрешение, и у собеседника «пиксели»: лучше пусть реже кадры, но чётко.
async function tuneVideo() {
    try {
        const params = videoSender?.getParameters?.();
        if (!params?.encodings?.length) return;
        params.degradationPreference = "maintain-resolution";
        params.encodings[0].maxBitrate = VIDEO_MAX_BITRATE;
        await videoSender.setParameters(params);
    } catch (e) { /* браузер не умеет — остаётся как есть */ }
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
function finish(reason = "", notifyPeer = false, log = true) {
    if (state.phase === "idle" || state.phase === "ended") return;
    // запись в переписку делает только звонящий — иначе их было бы две
    if (log && state.direction === "out") {
        const record = {
            peerId: state.peerId,
            callId: state.callId,
            status: callStatus(reason),
            duration_s: state.startedAt ? Math.floor((Date.now() - state.startedAt) / 1000) : 0,
        };
        logListeners.forEach((fn) => fn(record));
    }
    if (notifyPeer) signal("end");
    closedCalls.add(state.callId);
    clearInterval(inviteTimer);
    clearTimeout(ringTimer);
    clearTimeout(graceTimer);
    clearInterval(secondTimer);
    clearTimeout(secureTimer);
    stopRingtone();
    try { pc?.close(); } catch (e) { /* уже закрыто */ }
    pc = null;
    shield?.stop();
    shield = null;
    secure = null;
    videoSender = null;
    audioSender = null;
    stateChannel = null;
    iceConfig = null;
    releaseMedia();
    localStream?.getTracks().forEach((t) => t.stop());
    localStream = null;
    remoteStream = null;
    remoteVideoStream = null;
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

// "" — звонить можно; иначе почему нет (показываем это человеку)
export function callSupportError() {
    if (typeof RTCPeerConnection !== "function" || !canSecureCalls()) return UNSUPPORTED;
    if (!navigator.mediaDevices?.getUserMedia) return "Calls need a secure (https) connection";
    return "";
}

// peer: {id, name, avatar}
// options из окна перед звонком: микрофон выключен / камера включена
export async function startCall(peer, {muted = false, camera: withCamera = false} = {}) {
    if (state.phase !== "idle" && state.phase !== "ended") return {error: "You are already in a call"};
    const unsupported = callSupportError();
    if (unsupported) return {error: unsupported};
    // без relay-сервера звонков нет (прямых соединений мы не делаем)
    const config = await askIceServers();
    if (!config.relay) {
        return {error: config.timeout ? "No connection to the server" : "Calls are not set up on the server yet"};
    }
    iceConfig = config;
    try {
        localStream = await openMicrophone();
    } catch (e) {
        iceConfig = null;
        return {error: e.message};
    }
    localStream.getAudioTracks().forEach((t) => { t.enabled = !muted; });
    let cameraOn = false;
    if (withCamera) {
        // камера не завелась — звоним голосом, это не повод отменять звонок
        try {
            const video = await openCamera();
            localStream = new MediaStream([...localStream.getAudioTracks(), video]);
            cameraOn = true;
        } catch (e) { /* без видео */ }
    }
    setState({
        ...IDLE,
        phase: "outgoing",
        callId: newCallId(),
        peerId: Number(peer.id),
        peerName: peer.name,
        peerAvatar: peer.avatar,
        muted,
        cameraOn,
        peerCamera: false,
        peerScreen: false,
        screenOn: false,
        peerMuted: false,
        cameraError: "",
        direction: "out",
        reason: "",
        securityCode: "",
        startedAt: 0, // от прошлого звонка не должно остаться
        seconds: 0,
    });
    startRingtone("outgoing");
    signal("invite");
    // Собеседник мог быть как раз без связи (переподключался, только открывает
    // приложение) — повторяем вызов, пока не ответят или не выйдет время.
    clearInterval(inviteTimer);
    inviteTimer = setInterval(() => {
        if (state.phase === "outgoing") signal("invite");
        else clearInterval(inviteTimer);
    }, INVITE_REPEAT_MS);
    ringTimer = setTimeout(() => finish("No answer", true), RING_TIMEOUT_MS);
    return {};
}

export async function acceptCall() {
    if (state.phase !== "incoming" || state.unsupported) return;
    stopRingtone();
    try {
        iceConfig = await askIceServers();
        if (!iceConfig.relay) throw new Error("The call server is not available");
        localStream = await openMicrophone();
    } catch (e) {
        signal("reject");
        finish(e.message);
        return;
    }
    setState({phase: "connecting", muted: false, cameraOn: false, peerCamera: false, peerScreen: false, screenOn: false, peerMuted: false, cameraError: ""});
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
        if (state.phase === "connecting") {
            finish(relayCandidates === 0 ? "Relay server is unreachable" : "Could not connect the call", true);
        }
    }, 20000);
}

export function rejectCall() {
    if (state.phase !== "incoming") return;
    // звонящему — настоящая причина, а не просто «отклонил»
    signal("reject", state.unsupported ? {reason: "unsupported"} : null);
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
    sendMediaState();
}

// Включить или выключить камеру прямо во время звонка
export async function toggleCamera() {
    if (cameraBusy || !localStream) return;
    cameraBusy = true;
    const callId = state.callId;
    try {
        if (state.cameraOn) {
            // дорожку останавливаем совсем, чтобы камера погасла
            camera?.stop();
            camera = null;
            if (!screen) {
                localStream = new MediaStream(localStream.getAudioTracks());
                await attachCamera();
            }
            setState({cameraOn: false});
        } else {
            const video = await openCamera();
            // пока спрашивали разрешение, звонок мог закончиться
            if (state.callId !== callId || !localStream) {
                camera?.stop();
                camera = null;
                return;
            }
            if (!screen) {
                localStream = new MediaStream([...localStream.getAudioTracks(), video]);
                await attachCamera();
            }
            setState({cameraOn: true, cameraError: ""});
        }
        sendMediaState();
    } catch (e) {
        if (state.callId !== callId) return;
        const text = e?.name === "NotAllowedError" ? "Allow camera access to turn video on"
            : e?.name === "NotFoundError" ? "Camera not found" : "Could not start the camera";
        setState({cameraError: text});
        setTimeout(() => {
            if (state.callId === callId && state.cameraError === text) setState({cameraError: ""});
        }, 3500);
    } finally {
        cameraBusy = false;
    }
}

// на телефонах браузеры экран не отдают
export function canShareScreen() {
    return Boolean(navigator.mediaDevices?.getDisplayMedia) && !window.matchMedia?.("(pointer: coarse)").matches;
}

function stopScreenShare() {
    if (!screen) return;
    screen.onended = null;
    screen.stop();
    screen = null;
    setState({screenOn: false});
    swapTrack("video", camera?.track || null); // обратно камера, если она включена
    sendMediaState();
}

// Показать собеседнику свой экран или окно вместо камеры (и перестать)
export async function toggleScreenShare() {
    if (screen) {
        stopScreenShare();
        return;
    }
    if (screenBusy || state.phase !== "active" || !videoSender) return;
    screenBusy = true;
    const callId = state.callId;
    try {
        const stream = await navigator.mediaDevices.getDisplayMedia({video: {frameRate: {ideal: 30, max: 30}}});
        const track = stream.getVideoTracks()[0];
        // пока выбирали окно, звонок мог закончиться
        if (state.callId !== callId || state.phase !== "active" || !localStream) {
            track.stop();
            return;
        }
        screen = track;
        screen.contentHint = "detail"; // текст на экране важнее плавности
        screen.onended = stopScreenShare; // «Закрыть доступ» в панели браузера
        setState({screenOn: true});
        swapTrack("video", screen);
        sendMediaState();
    } catch (e) {
        // NotAllowedError — просто передумали в окне выбора
        if (e?.name !== "NotAllowedError" && state.callId === callId) {
            const text = "Could not share the screen";
            setState({cameraError: text});
            setTimeout(() => {
                if (state.callId === callId && state.cameraError === text) setState({cameraError: ""});
            }, 3500);
        }
    } finally {
        screenBusy = false;
    }
}

// ----- Сигналы от собеседника (событие call_signal) -----

// resolvePeer(userId) → {name, avatar} из списка чатов
export async function handleCallSignal(ev, resolvePeer) {
    const {kind, call_id: callId, from_user_id: from} = ev || {};
    if (!callId || !kind) return;

    if (kind === "invite") {
        // повтор того же вызова: уже звонит, идёт разговор или он закончен
        if (callId === state.callId && state.phase !== "idle") return;
        if (closedCalls.has(callId)) return;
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
            direction: "in",
            reason: "",
            securityCode: "",
            // здесь ответить нельзя; сами не сбрасываем — ответят на другом устройстве
            unsupported: callSupportError(),
            startedAt: 0,
            seconds: 0,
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
                // звонящий сразу закладывает место под видео, даже с выключенной камерой
                const slot = pc.addTransceiver("video", {direction: "sendrecv"});
                videoSender = slot.sender;
                protectBoth(slot, "video");
                preferVP8(slot);
                await attachCamera();
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                const keys = await createKeys();
                const callerFingerprint = fingerprintOf(pc.localDescription.sdp);
                secure = {keys, callerFingerprint};
                signal("offer", {
                    type: offer.type,
                    sdp: offer.sdp,
                    e2e: await commitment(callerFingerprint, keys.publicKey),
                });
            } catch (e) {
                finish("Could not connect the call", true);
            }
            break;
        case "offer":
            if (!pc || state.direction !== "in" || remoteTaken) return;
            remoteTaken = true;
            if (typeof ev.data?.e2e !== "string") {
                finish(OLD_PEER, true);
                return;
            }
            try {
                const callerFingerprint = fingerprintOf(ev.data.sdp);
                await pc.setRemoteDescription({type: "offer", sdp: ev.data.sdp});
                // место под видео пришло в offer — разрешаем себе тоже слать
                const slot = pc.getTransceivers().find((t) => t.receiver.track.kind === "video");
                if (slot) {
                    slot.direction = "sendrecv";
                    videoSender = slot.sender;
                    protectBoth(slot, "video");
                    preferVP8(slot);
                    await attachCamera();
                }
                await flushIce();
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                const keys = await createKeys();
                secure = {
                    promise: ev.data.e2e,
                    privateKey: keys.privateKey,
                    isCaller: false,
                    callId,
                    callerFingerprint,
                    calleeFingerprint: fingerprintOf(pc.localDescription.sdp),
                    calleePublicKey: keys.publicKey,
                };
                signal("answer", {type: answer.type, sdp: answer.sdp, e2e: keys.publicKey});
            } catch (e) {
                finish("Could not connect the call", true);
            }
            break;
        case "answer":
            if (!pc || state.direction !== "out" || !secure || remoteTaken) return;
            remoteTaken = true;
            if (typeof ev.data?.e2e !== "string") {
                finish(OLD_PEER, true);
                return;
            }
            try {
                const current = secure;
                const calleeFingerprint = fingerprintOf(ev.data.sdp);
                await pc.setRemoteDescription({type: "answer", sdp: ev.data.sdp});
                await flushIce();
                await applySecrets({
                    owner: current,
                    privateKey: current.keys.privateKey,
                    isCaller: true,
                    callId,
                    callerFingerprint: current.callerFingerprint,
                    calleeFingerprint,
                    callerPublicKey: current.keys.publicKey,
                    calleePublicKey: ev.data.e2e,
                });
                current.reveal = current.keys.publicKey;
                sendReveal();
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
            finish(ev.data?.reason === "unsupported"
                ? `Calls are not supported in ${state.peerName}'s browser`
                : "Declined");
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
        // «не в сети» и «слишком часто» — не конец: вызов повторится
        if (payload.error === "offline" || payload.error === "Too many calls") return;
        // отказ сервера (нельзя звонить и т.п.) — звонка не было, записывать нечего
        finish(payload.error || "Could not call", false, false);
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
