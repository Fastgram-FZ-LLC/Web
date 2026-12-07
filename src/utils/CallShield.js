// Подключает второй слой шифрования (callFrames.worker.js) к дорожкам соединения.

const hasScriptTransform = () => typeof window.RTCRtpScriptTransform === "function";
const hasEncodedStreams = () => typeof window.RTCRtpSender?.prototype?.createEncodedStreams === "function";

export function canSecureCalls() {
    return Boolean(window.crypto?.subtle && window.Worker && (hasScriptTransform() || hasEncodedStreams()));
}

// → {config, protect(senderOrReceiver, op, kind), setKeys(secrets), stop()}
export function createShield() {
    const worker = new Worker(new URL("./callFrames.worker.js", import.meta.url));
    const script = hasScriptTransform();
    return {
        config: script ? {} : {encodedInsertableStreams: true},
        // звать сразу, как появился отправитель или получатель, до начала передачи
        protect(end, op, kind) {
            if (script) {
                end.transform = new window.RTCRtpScriptTransform(worker, {op, kind});
                return;
            }
            const {readable, writable} = end.createEncodedStreams();
            worker.postMessage({type: "pipe", op, kind, readable, writable}, [readable, writable]);
        },
        setKeys({send, receive}) {
            worker.postMessage({type: "keys", keys: {send, receive}});
        },
        stop() {
            worker.terminate();
        },
    };
}

// шифрование кадров рассчитано на VP8 (его умеют все браузеры)
export function preferVP8(transceiver) {
    const codecs = window.RTCRtpReceiver?.getCapabilities?.("video")?.codecs || [];
    const wanted = codecs.filter((c) => /^video\/(vp8|rtx)$/i.test(c.mimeType));
    if (wanted.length) transceiver.setCodecPreferences?.(wanted);
}
