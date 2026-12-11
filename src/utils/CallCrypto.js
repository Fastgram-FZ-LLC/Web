// ===== Сквозное шифрование звонка: обмен ключами и код сверки =====
// WebRTC уже шифрует звук и видео (DTLS-SRTP), и relay их прочитать не может.
// Но отпечатки сертификатов идут через сигнальный сервер: кто управляет им, мог бы
// подменить их и встать посередине. Поэтому, как в ZRTP:
//  1. звонящий присылает только ОБЯЗАТЕЛЬСТВО — хеш своего отпечатка и ключа;
//  2. собеседник отвечает своим ключом;
//  3. звонящий раскрывает свой ключ, собеседник сверяет его с обязательством.
// Из отпечатков и обоих ключей получается код из 8 цифр. Подменивший что угодно
// получит у двоих разные коды: подогнать их он не может, потому что выбирает свои
// значения, не зная чужих (шанс совпадения — один из ста миллионов).
// Из того же обмена — ключи AES-256 для второго слоя шифрования (CallFrames).

const CURVE = {name: "ECDH", namedCurve: "P-384"};
const encoder = new TextEncoder();

const toBase64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const sha256 = (text) => crypto.subtle.digest("SHA-256", encoder.encode(text));

// Отпечаток сертификата из SDP. Строго один и только sha-256: лишний отпечаток
// в чужом SDP позволил бы подключиться с сертификатом, которого нет в коде сверки.
export function fingerprintOf(sdp) {
    const lines = String(sdp || "").split(/\r?\n/).filter((line) => /^a=fingerprint:/i.test(line));
    const values = new Set(lines.map((line) => {
        const match = /^a=fingerprint:sha-256 +((?:[0-9a-f]{2}:){31}[0-9a-f]{2}) *$/i.exec(line);
        if (!match) throw new Error("Unexpected certificate fingerprint");
        return match[1].toUpperCase();
    }));
    if (values.size !== 1) throw new Error("Unexpected certificate fingerprint");
    return [...values][0];
}

// пара ключей на один звонок; закрытый ключ из браузера не вынуть
export async function createKeys() {
    const pair = await crypto.subtle.generateKey(CURVE, false, ["deriveBits"]);
    const publicKey = toBase64(await crypto.subtle.exportKey("raw", pair.publicKey));
    return {privateKey: pair.privateKey, publicKey};
}

export async function commitment(fingerprint, publicKey) {
    return toBase64(await sha256(`fg-call-commit-v2|${fingerprint}|${publicKey}`));
}

const FRAME_SALT = "fg-call-frame-v2";

export async function frameKeyOf(material) {
    const base = await crypto.subtle.importKey("raw", material, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
        {name: "HKDF", hash: "SHA-256", salt: encoder.encode(FRAME_SALT), info: new Uint8Array(128)},
        base, {name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]);
}

// → {code, send: {audio, video}, receive: {audio, video}}
export async function deriveSecrets({
    privateKey, isCaller, callId,
    callerFingerprint, calleeFingerprint, callerPublicKey, calleePublicKey,
}) {
    const peerKey = await crypto.subtle.importKey(
        "raw", fromBase64(isCaller ? calleePublicKey : callerPublicKey), CURVE, false, []);
    const shared = await crypto.subtle.deriveBits({name: "ECDH", public: peerKey}, privateKey, 384);
    const base = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveBits", "deriveKey"]);
    const salt = await sha256([
        "fg-call-v1", callId, callerFingerprint, calleeFingerprint, callerPublicKey, calleePublicKey,
    ].join("|"));
    const hkdf = (label) => ({name: "HKDF", hash: "SHA-256", salt, info: encoder.encode(label)});

    const digits = new DataView(await crypto.subtle.deriveBits(hkdf("code"), base, 64));
    const group = (offset) => String(digits.getUint32(offset) % 10000).padStart(4, "0");

    // У каждого направления и вида дорожки свой ключ. Выводим его в два шага, как
    // FrameCryptor в приложении для Android: сначала материал из общего секрета,
    // из материала — ключ кадров (HKDF, соль FRAME_SALT, info — 128 нулей).
    const frameKey = async (label) => frameKeyOf(await crypto.subtle.deriveBits(hkdf(label), base, 256));
    const keysOf = async (side) => ({audio: await frameKey(`${side} audio`), video: await frameKey(`${side} video`)});

    return {
        code: `${group(0)} ${group(4)}`,
        send: await keysOf(isCaller ? "caller" : "callee"),
        receive: await keysOf(isCaller ? "callee" : "caller"),
    };
}
