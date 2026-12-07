// Второй слой шифрования звонка: каждый закодированный кадр — AES-256-GCM.
// Кадр: [начало как есть][зашифрованное + метка][IV, 12 байт][длина начала, 1 байт].
// Начало кодека нужно браузеру, чтобы разложить кадр по пакетам; оно не секретно,
// но подменить его нельзя (входит в проверку подлинности).

const IV_BYTES = 12;
const TAG_BYTES = 16;

// opus — первый байт; VP8 — 10 байт у ключевого кадра, 3 у обычного
export const headerBytes = (kind, frameType) => (kind === "audio" ? 1 : frameType === "key" ? 10 : 3);

export async function encryptFrame(data, key, keep) {
    const bytes = new Uint8Array(data);
    const start = bytes.subarray(0, Math.min(keep, bytes.length));
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const sealed = new Uint8Array(await crypto.subtle.encrypt(
        {name: "AES-GCM", iv, additionalData: start}, key, bytes.subarray(start.length)));
    const out = new Uint8Array(start.length + sealed.length + IV_BYTES + 1);
    out.set(start, 0);
    out.set(sealed, start.length);
    out.set(iv, start.length + sealed.length);
    out[out.length - 1] = start.length;
    return out.buffer;
}

// → ArrayBuffer или null: чужой, повреждённый или незашифрованный кадр
export async function decryptFrame(data, key) {
    const bytes = new Uint8Array(data);
    const keep = bytes[bytes.length - 1];
    const end = bytes.length - 1 - IV_BYTES;
    if (!(end - keep >= TAG_BYTES)) return null;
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
