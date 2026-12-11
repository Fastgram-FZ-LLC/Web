// Второй слой шифрования звонка: каждый закодированный кадр — AES-256-GCM.
// Кадр: [начало как есть][зашифрованное + метка][IV, 12 байт][12][номер ключа, 0].
// Это формат FrameCryptor из WebRTC, которым шифрует приложение для Android.
// Начало кодека нужно браузеру, чтобы разложить кадр по пакетам; оно не секретно,
// но подменить его нельзя (входит в проверку подлинности).

const IV_BYTES = 12;
const TAG_BYTES = 16;
const TRAILER_BYTES = 2; // длина IV и номер ключа

// opus — первый байт; VP8 — 10 байт у ключевого кадра, 3 у обычного
export const headerBytes = (kind, frameType) => (kind === "audio" ? 1 : frameType === "key" ? 10 : 3);

export async function encryptFrame(data, key, keep) {
    const bytes = new Uint8Array(data);
    const start = bytes.subarray(0, Math.min(keep, bytes.length));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const sealed = new Uint8Array(await crypto.subtle.encrypt(
        {name: "AES-GCM", iv, additionalData: start}, key, bytes.subarray(start.length)));
    const out = new Uint8Array(start.length + sealed.length + IV_BYTES + TRAILER_BYTES);
    out.set(start, 0);
    out.set(sealed, start.length);
    out.set(iv, start.length + sealed.length);
    out[out.length - 2] = IV_BYTES;
    out[out.length - 1] = 0;
    return out.buffer;
}

// → ArrayBuffer или null: чужой, повреждённый или незашифрованный кадр
export async function decryptFrame(data, key, keep) {
    const bytes = new Uint8Array(data);
    const end = bytes.length - TRAILER_BYTES - IV_BYTES;
    if (!(end - keep >= TAG_BYTES) || bytes[bytes.length - 2] !== IV_BYTES) return null;
    try {
        const start = bytes.subarray(0, keep);
        const plain = new Uint8Array(await crypto.subtle.decrypt(
            {name: "AES-GCM", iv: bytes.subarray(end, end + IV_BYTES), additionalData: start},
            key, bytes.subarray(keep, end)));
        const out = new Uint8Array(keep + plain.length);
        out.set(start, 0);
        out.set(plain, keep);
        return out.buffer;
    } catch (e) {
        return null;
    }
}
