import {decrypt, encrypt} from "../a/FGProto";
import {addReceived, addSent, sizeOfFrame} from "./DataUsage";
import {handshake} from "../a/FGProto"

export let socket = null
let isConnected = false

// очередь отправки
const sendQueue = []

// очередь получения
const listeners = {};
const queues = {};
// постоянные подписчики (onWS): получают каждое сообщение своего типа
const handlers = {};

let keyPair = null;
const DEFAULT_WS_URL = "wss://gtx.fastgram.pp.ua/apiws"
const url = (typeof window !== "undefined" && window.__FG_WS_URL) || DEFAULT_WS_URL;
export let key = null;

// Состояние переподключения.
let statusSink = null
let reconnectTimer = null
let reconnectAttempt = 0
let handshakeTimer = null
let isClosedByPage = false

// ---------- проверка, что соединение живое ----------
// Связь может оборваться «молча» (сменилась сеть, ноутбук проснулся, прокси
// закрыл простаивающее соединение): браузер ещё минуты считает сокет открытым,
// и всё отправленное уходит в пустоту — сообщения висели с часиками по 3 минуты.
// Поэтому, если от сервера давно ничего не было, шлём ему echo; не ответил —
// переподключаемся сразу, не дожидаясь браузера.
const PING_TYPE = "echo"
const PING_MESSAGE = "fg-ping"
const HEARTBEAT_MS = 10000 // раз в столько проверяем, давно ли было что-то от сервера
const IDLE_PING_MS = 20000 // тишина дольше — спрашиваем сервер
const PROBE_TIMEOUT_MS = 8000 // на проверку не ответили за столько — соединение мёртвое
let lastReceivedAt = 0
let heartbeatTimer = null
let probeTimer = null

function sendPing() {
    if (!socket || !isConnected || key === null) return
    encrypt(JSON.stringify({type: PING_TYPE, message: PING_MESSAGE}), key)
        .then((data) => socket && socket.send(data))
        .catch(() => {})
}

// Соединение мёртвое — бросаем его и сразу подключаемся заново (close() у
// оборванного соединения может завершаться ещё долго).
function dropSocket(ws, reason) {
    if (socket !== ws) return
    console.warn(`WebSocket: ${reason}, reconnecting...`)
    sessionReady = false
    isConnected = false
    socket = null
    key = null
    clearTimeout(handshakeTimer)
    clearTimeout(probeTimer)
    probeTimer = null
    try { ws.close() } catch (e) {}
    reconnectAttempt = 0
    scheduleReconnect()
}

// Проверить связь прямо сейчас: сервер не ответил за PROBE_TIMEOUT_MS —
// переподключаемся. Зовётся после отправки сообщения без ответа, при
// возвращении сети и на вкладку.
export function probeConnection() {
    const ws = socket
    if (!ws || !isConnected || key === null) return
    if (probeTimer) return // проверка уже идёт
    const startedAt = Date.now()
    sendPing()
    // Пока уходит большой запрос (фото), ответ на проверку стоит в очереди за
    // ним: это не обрыв. Если отправка за это время продвинулась — ждём ещё.
    let buffered = ws.bufferedAmount
    const check = () => {
        probeTimer = null
        if (socket !== ws || lastReceivedAt >= startedAt) return
        const left = ws.bufferedAmount
        // браузер отдаёт данные системе быстро, а та досылает их по медленной
        // сети ещё долго (bufferedAmount уже 0) — после большой отправки ждём
        // ответа дольше: по времени, за которое она дойдёт даже на 3G
        if (left < buffered || uploadGraceMs() > 0) {
            buffered = left
            probeTimer = setTimeout(check, PROBE_TIMEOUT_MS)
            return
        }
        dropSocket(ws, "no answer from server")
    }
    probeTimer = setTimeout(check, PROBE_TIMEOUT_MS)
}

// Ещё отдаём серверу отправленное (большое фото на медленной сети).
export function isUploading() {
    return activeChunkUploads > 0 || Boolean(socket && socket.bufferedAmount > 0) || uploadGraceMs() > 0
}

function startHeartbeat(ws) {
    clearInterval(heartbeatTimer)
    lastReceivedAt = Date.now()
    heartbeatTimer = setInterval(() => {
        if (socket !== ws) {
            clearInterval(heartbeatTimer)
            return
        }
        if (Date.now() - lastReceivedAt > IDLE_PING_MS) probeConnection()
    }, HEARTBEAT_MS)
}

if (typeof window !== "undefined") {
    window.addEventListener("online", () => probeConnection())
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") probeConnection()
    })
}

if (typeof window !== "undefined") {
    window.addEventListener("pagehide", () => { isClosedByPage = true })
    window.addEventListener("pageshow", () => { isClosedByPage = false })
}

export function pushMessage(msg) {
    const { type } = msg;

    if (!queues[type]) {
        queues[type] = [];
    }

    // постоянные подписчики получают всё; одноразовый слушатель (subscribeWS)
    // тогда не нужен, а в очередь сообщение не кладём
    const persistent = handlers[type];
    if (persistent && persistent.size > 0) {
        persistent.forEach((fn) => {
            try {
                fn(msg);
            } catch (e) {
                console.error(e);
            }
        });
        if (listeners[type] && listeners[type].length > 0) listeners[type].shift()(msg);
        return;
    }

    if (!listeners[type] || listeners[type].length === 0) {
        queues[type].push(msg);
        return;
    }

    const listener = listeners[type].shift();
    listener(msg);
}

// Только в разработке: подставить «ответ сервера» из консоли для проверки
// интерфейса без настоящего сервера — window.__fgPushWS({type, ...}).
if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
    window.__fgPushWS = (msg) => pushMessage(msg)
}

function setStatus(status) {
    if (statusSink) {
        try {
            statusSink(status)
        } catch (e) {
            console.error(e)
        }
    }
}

// Большой запрос (фото) — кусками: один кадр в несколько мегабайт по дороге
// может оборвать соединение, и сообщение висит с часиками. Сервер склеит
// куски ({type: "chunk", id, i, n, data}) и обработает как обычный запрос.
const CHUNK_CHARS = 256 * 1024

async function encryptFrames(data, k) {
    const json = JSON.stringify(data)
    if (json.length <= CHUNK_CHARS) return [await encrypt(json, k)]
    const id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
    const n = Math.ceil(json.length / CHUNK_CHARS)
    const frames = []
    for (let i = 0; i < n; i++) {
        const part = json.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS)
        frames.push(await encrypt(JSON.stringify({type: "chunk", id, i, n, data: part}), k))
    }
    frames.chunkId = id
    return frames
}

// Отдать кадры в сокет и, если нужно, следить, сколько из них уже ушло в сеть
// (bufferedAmount — сколько ещё ждёт отправки). Всё, что стояло в сокете до
// нас, уходит первым, поэтому считаем от этого места.
const progressFor = new WeakMap() // запрос → onProgress (и в очереди тоже)

// Недавняя большая отправка (фото): сколько байт и когда.
const BIG_SEND_BYTES = 64 * 1024
const SLOW_UPLINK_BYTES_PER_S = 24 * 1024
const UPLOAD_GRACE_MAX_MS = 180000
let recentUpload = {at: 0, bytes: 0}

// Сколько ещё может идти отправленное (по медленной сети), мс от сейчас.
export function uploadGraceMs() {
    const since = Date.now() - recentUpload.at
    const need = Math.min(UPLOAD_GRACE_MAX_MS, (recentUpload.bytes / SLOW_UPLINK_BYTES_PER_S) * 1000)
    return Math.max(0, need - since)
}

function sendFrames(ws, frames, onProgress) {
    const before = ws.bufferedAmount
    let total = 0
    frames.forEach((frame) => {
        total += frame.byteLength || frame.length || 0
        ws.send(frame)
    })
    if (total >= BIG_SEND_BYTES) {
        const now = Date.now()
        const carry = uploadGraceMs() > 0 ? recentUpload.bytes : 0
        recentUpload = {at: now, bytes: carry + total}
    }
    if (!onProgress) return
    const all = before + total
    const report = () => {
        const left = Math.max(0, ws.bufferedAmount)
        const done = all > 0 ? Math.min(total, Math.max(0, all - left - before)) / (total || 1) : 1
        onProgress(done)
        return left === 0 || done >= 1
    }
    if (report()) return
    const timer = setInterval(() => {
        // соединение сменилось — отправка начнётся заново, со своим отсчётом
        if (socket !== ws || ws.readyState !== WebSocket.OPEN || report()) clearInterval(timer)
    }, 80)
}


// ----- Большой запрос по кускам, с подтверждением каждого -----
// Сервер отвечает chunk_ack на каждый принятый кусок. Так прогресс — это
// настоящее «дошло до сервера», а не «ушло из браузера», а потерявшийся кусок
// досылается через CHUNK_RESEND_MS, не дожидаясь повтора всего сообщения.
// Старый сервер подтверждений не шлёт — тогда после CHUNK_LEGACY_MS без единого
// ack отдаём всё разом, как раньше.
const CHUNK_WINDOW = 6 // сколько кусков в пути одновременно
const CHUNK_RESEND_MS = 3500
const CHUNK_MAX_RESENDS = 6
const CHUNK_LEGACY_MS = 2000
let serverAcksChunks = null // null — ещё не знаем, true/false — уже выяснили за это подключение
const chunkAcks = new Map() // "id:i" → () => void
let activeChunkUploads = 0

function onChunkAck(ack) {
    serverAcksChunks = true
    const resolve = chunkAcks.get(`${ack?.id}:${ack?.i}`)
    if (resolve) resolve()
}

async function uploadChunks(ws, frames, onProgress) {
    const id = frames.chunkId
    const n = frames.length
    const acked = new Set()
    const wake = []
    const notify = () => { while (wake.length) wake.shift()() }
    const waitChange = () => new Promise((r) => wake.push(r))
    let legacy = serverAcksChunks === false // старый сервер — сразу всё разом, без ожидания
    let failed = false
    const timers = []
    activeChunkUploads += 1
    recentUpload = {at: 0, bytes: 0} // ждём подтверждений, а не гадаем по скорости сети
    const alive = () => socket === ws && ws.readyState === WebSocket.OPEN
    const report = () => onProgress && onProgress(acked.size / n)
    try {
        const sendOne = (i, attempt) => {
            if (!alive()) return
            ws.send(frames[i])
            const timer = setTimeout(() => {
                if (acked.has(i) || !alive() || legacy) return
                if (attempt >= CHUNK_MAX_RESENDS) { failed = true; notify(); return }
                sendOne(i, attempt + 1)
            }, CHUNK_RESEND_MS * (1 + attempt * 0.5))
            timers.push(timer)
            chunkAcks.set(`${id}:${i}`, () => {
                clearTimeout(timer)
                chunkAcks.delete(`${id}:${i}`)
                acked.add(i)
                report()
                notify()
            })
        }
        const legacyTimer = setTimeout(() => {
            if (acked.size === 0 && serverAcksChunks !== true) { legacy = true; serverAcksChunks = false; notify() }
        }, CHUNK_LEGACY_MS)
        let next = 0
        while (alive() && acked.size < n && !legacy && !failed) {
            // окно: кусков в пути (отправлено, но не подтверждено) не больше CHUNK_WINDOW
            while (next < n && next - acked.size < CHUNK_WINDOW) { sendOne(next, 0); next += 1 }
            await waitChange()
        }
        clearTimeout(legacyTimer)
        if (legacy && alive()) {
            // сервер без подтверждений: всё, что ещё не отправлено, — разом
            for (let i = next; i < n; i += 1) ws.send(frames[i])
            frames.forEach((_, i) => chunkAcks.delete(`${id}:${i}`))
            if (onProgress) {
                const timer = setInterval(() => {
                    if (!alive()) { clearInterval(timer); return }
                    const left = ws.bufferedAmount
                    onProgress(left === 0 ? 1 : Math.max(0, 1 - left / (n * CHUNK_CHARS)))
                    if (left === 0) clearInterval(timer)
                }, 80)
            }
        } else if (acked.size === n) {
            report()
        }
    } finally {
        activeChunkUploads -= 1
        timers.forEach(clearTimeout)
        frames.forEach((_, i) => chunkAcks.delete(`${id}:${i}`))
    }
}

// Зашифрованное и нарезанное — в сокет: большое по кускам с подтверждениями,
// маленькое одним кадром.
function transmit(ws, frames, onProgress) {
    if (frames.chunkId && frames.length > 1) {
        uploadChunks(ws, frames, onProgress).catch((e) => console.error("chunk upload failed", e))
        return
    }
    sendFrames(ws, frames, onProgress)
}

async function flushSendQueue() {
    if (!socket || !isConnected || key === null) return

    while (sendQueue.length > 0) {
        const msg = sendQueue[0]
        if (!msg) {
            sendQueue.shift()
            continue
        }

        try {
            const ws = socket
            const frames = await encryptFrames(msg, key)
            if (socket !== ws || ws.readyState !== WebSocket.OPEN) break
            transmit(ws, frames, progressFor.get(msg))
            sendQueue.shift()
        } catch (e) {
            // соединение оборвалось — оставляем сообщение в очереди,
            // оно уйдёт после переподключения
            console.error("Не удалось отправить сообщение из очереди:", e)
            break
        }
    }
}

// Полностью сбрасывает канал перед новым запросом:
// старые ожидающие ответы и «зависшие» обработчики не должны
// перехватывать ответ на текущий запрос.
export function resetWSChannel(type) {
    if (queues[type]) {
        queues[type].length = 0
    }
    if (listeners[type]) {
        listeners[type].length = 0
    }
}

async function handleOpen(ws) {
    if (socket !== ws) return

    isConnected = true
    serverAcksChunks = null
    // ключ ECDH живёт только в рамках одного соединения,
    // поэтому всегда делаем свежий handshake
    key = null
    localStorage.removeItem("DC1_SRV_KEY")
    reconnectAttempt = 0

    // Если сервер не ответил на handshake, не висим вечно на «Just a moment».
    clearTimeout(handshakeTimer)
    handshakeTimer = setTimeout(() => {
        if (socket === ws && key === null) {
            console.warn("WebSocket handshake timed out, reconnecting...")
            try { ws.close() } catch (e) {}
        }
    }, 10000)

    try {
        keyPair = await handshake(socket)
    } catch (e) {
        console.error("Handshake error:", e)
        try { ws.close() } catch (err) {}
    }
}

async function handleMessage(ws, event) {
    if (socket !== ws) return

    // если ключ ещё не получен
    if (!key) {
        if (!keyPair) return

        let text;
        if (event.data instanceof Blob) {
            text = await event.data.text();
        } else if (event.data instanceof ArrayBuffer) {
            text = new TextDecoder().decode(event.data);
        } else {
            text = event.data;
        }
        const serverKeyBuffer = pemToArrayBuffer(text);
        const serverPublicKey = await crypto.subtle.importKey(
            "spki",
            serverKeyBuffer,
            { name: "ECDH", namedCurve: "P-256" },
            true,
            []
        );

        const sharedSecret = await crypto.subtle.deriveBits(
            { name: "ECDH", public: serverPublicKey },
            keyPair.privateKey,
            256
        );

        key = new Uint8Array(sharedSecret);
        socket.binaryType = "arraybuffer";
        clearTimeout(handshakeTimer)
        startHeartbeat(ws)
        setStatus("connected");
        // отправляем то, что накопилось до завершения handshake
        await flushSendQueue();
        return;
    }

    // дешифруем все остальные сообщения
    let data = event.data;
    if (data instanceof Blob) data = await data.arrayBuffer();
    try {
        let msg = await decrypt(data, key.buffer);
        lastReceivedAt = Date.now();
        const parsed = JSON.parse(msg);
        // ответ на проверку связи — только для нас
        if (parsed?.type === PING_TYPE && parsed?.message === PING_MESSAGE) return;
        // сервер принял кусок большого запроса
        if (parsed?.type === "chunk_ack") {
            onChunkAck(parsed)
            return
        }
        pushMessage(parsed);
    } catch (e) {
        console.error("Ошибка при расшифровке/парсинге сообщения:", e, data);
    }
}

function scheduleReconnect() {
    if (isClosedByPage) return
    if (reconnectTimer) return

    const delay = Math.min(500 * Math.pow(2, reconnectAttempt), 5000)
    reconnectAttempt += 1

    setStatus("connecting")
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null
        connectWebSocket(statusSink)
    }, delay)
}

export async function connectWebSocket(setStatusFn) {
    if (setStatusFn) statusSink = setStatusFn

    if (socket && (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN)) {
        return
    }

    clearTimeout(reconnectTimer)
    reconnectTimer = null

    // Сокет мог быть открыт ещё в index.html — до загрузки React-бандла.
    // Это экономит 1–3 секунды на установку TCP/TLS/WebSocket.
    let ws = null
    if (typeof window !== "undefined" && window.__fgEarlySocket) {
        const early = window.__fgEarlySocket
        window.__fgEarlySocket = null
        if (early && (early.readyState === WebSocket.CONNECTING || early.readyState === WebSocket.OPEN)) {
            ws = early
        }
    }
    if (!ws) {
        ws = new WebSocket(url)
    }

    socket = ws
    ws.binaryType = "arraybuffer"

    // учёт трафика для Настройки → Data and storage
    if (!ws.__fgCounted) {
        ws.__fgCounted = true
        const rawSend = ws.send.bind(ws)
        ws.send = (data) => {
            addSent(sizeOfFrame(data))
            return rawSend(data)
        }
    }

    ws.onopen = () => { handleOpen(ws) }
    ws.onmessage = (event) => {
        addReceived(sizeOfFrame(event.data))
        handleMessage(ws, event)
    }

    ws.onclose = () => {
        if (socket !== ws) return
        sessionReady = false
        isConnected = false
        socket = null
        key = null
        clearTimeout(handshakeTimer)
        clearTimeout(probeTimer)
        probeTimer = null
        scheduleReconnect()
    }

    ws.onerror = () => {
        if (socket !== ws) return
        // onclose придёт следом и запустит переподключение
        isConnected = false
    }

    // Если ранний сокет успел открыться до того, как мы повесили onopen.
    if (ws.readyState === WebSocket.OPEN) {
        handleOpen(ws)
    }
}


// onProgress(0…1) — сколько запроса уже ушло в сеть (для фото).
export async function sendWS(data, {onProgress} = {}) {
    if (onProgress) progressFor.set(data, onProgress)
    if (!socket || !isConnected || key === null) {
        sendQueue.push(data)
        return
    }

    // соединение и его ключ — на момент вызова: пока шифруем, связь могла
    // переподключиться с другим ключом, и сервер такое сообщение не прочтёт
    const ws = socket
    const k = key
    try {
        const frames = await encryptFrames(data, k)
        if (socket !== ws || ws.readyState !== WebSocket.OPEN) {
            sendQueue.push(data)
            return
        }
        transmit(ws, frames, onProgress)
    } catch (e) {
        console.error("WebSocket send failed, queued for retry:", e)
        sendQueue.push(data)
    }
}

// Снимок состояния соединения — для «Developer options».
export function getWSInfo() {
    const states = ["connecting", "open", "closing", "closed"];
    return {
        socketState: socket ? states[socket.readyState] : "none",
        ready: Boolean(socket && isConnected && key !== null),
    };
}

// Есть ли сейчас кто-то, кто ждёт сообщение этого типа.
export function hasWSListener(type) {
    return Boolean(listeners[type] && listeners[type].length > 0);
}

// Постоянная подписка: callback получает каждое сообщение типа `type`, пока
// не вызвана возвращённая функция отписки. Накопившиеся в очереди сообщения
// этого типа отдаются сразу.
export function onWS(type, callback) {
    if (!handlers[type]) handlers[type] = new Set();
    handlers[type].add(callback);
    const queued = queues[type];
    if (queued && queued.length > 0) {
        queued.splice(0).forEach((msg) => callback(msg));
    }
    return () => handlers[type].delete(callback);
}

// ---------- сессия ----------
// Сессия «готова», когда сервер принял токен устройства (resume-session или
// вход). До этого запросы с токеном слать нельзя; после обрыва связи флаг
// сбрасывается до следующего resume-session.
let sessionReady = false

export function isSessionReady() {
    return sessionReady
}

export function markSessionReady() {
    sessionReady = true
    if (typeof window !== "undefined") window.dispatchEvent(new Event("fg:session-ready"))
}

export function subscribeWS(type, callback) {
    if (!listeners[type]) {
        listeners[type] = [];
    }

    if (!queues[type]) {
        queues[type] = [];
    }

    // если сообщение уже есть — отдаём сразу
    if (queues[type].length > 0) {
        const msg = queues[type].shift();
        callback(msg);
        return () => {};
    }

    listeners[type].push(callback);

    return () => {
        listeners[type] = listeners[type].filter(cb => cb !== callback);
    };
}

function pemToArrayBuffer(pem) {

    const base64 = pem
        .replace("-----BEGIN PUBLIC KEY-----", "")
        .replace("-----END PUBLIC KEY-----", "")
        .replace(/\n/g, "")
        .trim();

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return bytes.buffer;
}

















