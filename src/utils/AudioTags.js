// Название, исполнитель и обложка из самого файла: ID3 (mp3), MP4/M4A и FLAC. Всё, что не
// удалось прочесть, остаётся пустым — тогда плеер берёт имя файла. Разбор только читает
// байты и ничего не исполняет; обложка принимается лишь как png/jpeg/webp/gif.

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_TAG_BYTES = 8 * 1024 * 1024;

function imageType(mime, bytes) {
    const m = String(mime || "").toLowerCase().replace("image/jpg", "image/jpeg");
    if (IMAGE_TYPES.has(m)) return m;
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
    return "";
}

function coverFrom(mime, bytes) {
    const type = imageType(mime, bytes);
    return type && bytes.length > 16 ? new Blob([bytes], {type}) : null;
}

function decode(bytes, encoding) {
    const labels = ["iso-8859-1", "utf-16", "utf-16be", "utf-8"];
    try {
        return new TextDecoder(labels[encoding] || "utf-8").decode(bytes).replace(/\0+$/g, "").trim();
    } catch {
        return "";
    }
}

function terminator(bytes, from, encoding) {
    const wide = encoding === 1 || encoding === 2;
    for (let i = from; i < bytes.length - (wide ? 1 : 0); i += wide ? 2 : 1) {
        if (bytes[i] === 0 && (!wide || bytes[i + 1] === 0)) return i;
    }
    return bytes.length;
}

async function readId3(blob) {
    const head = new Uint8Array(await blob.slice(0, 10).arrayBuffer());
    if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return null;
    const version = head[3];
    const size = ((head[6] & 0x7f) << 21) | ((head[7] & 0x7f) << 14) | ((head[8] & 0x7f) << 7) | (head[9] & 0x7f);
    const data = new Uint8Array(await blob.slice(10, 10 + Math.min(size, MAX_TAG_BYTES)).arrayBuffer());
    const old = version === 2;
    const idLen = old ? 3 : 4;
    const tags = {};
    let pos = 0;
    while (pos + idLen + (old ? 3 : 6) < data.length) {
        const id = String.fromCharCode(...data.slice(pos, pos + idLen));
        if (!/^[A-Z0-9]+$/.test(id)) break;
        let length;
        if (old) {
            length = (data[pos + 3] << 16) | (data[pos + 4] << 8) | data[pos + 5];
        } else if (version === 4) {
            length = ((data[pos + 4] & 0x7f) << 21) | ((data[pos + 5] & 0x7f) << 14) | ((data[pos + 6] & 0x7f) << 7) | (data[pos + 7] & 0x7f);
        } else {
            length = (data[pos + 4] * 2 ** 24) + (data[pos + 5] << 16) + (data[pos + 6] << 8) + data[pos + 7];
        }
        const start = pos + idLen + (old ? 3 : 6);
        const body = data.slice(start, start + length);
        pos = start + length;
        if (!body.length) continue;
        const encoding = body[0];
        if (id === "TIT2" || id === "TT2") tags.title = decode(body.slice(1), encoding);
        else if (id === "TPE1" || id === "TP1") tags.artist = decode(body.slice(1), encoding);
        else if (id === "TALB" || id === "TAL") tags.album = decode(body.slice(1), encoding);
        else if ((id === "APIC" || id === "PIC") && !tags.cover) {
            let at = 1;
            let mime;
            if (old) {
                mime = `image/${decode(body.slice(1, 4), 0).toLowerCase()}`;
                at = 4;
            } else {
                const end = terminator(body, 1, 0);
                mime = decode(body.slice(1, end), 0);
                at = end + 1;
            }
            at += 1; // тип картинки
            const descEnd = terminator(body, at, encoding);
            at = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
            tags.cover = coverFrom(mime, body.slice(at));
        }
    }
    return tags;
}

async function readFlac(blob) {
    const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    if (String.fromCharCode(...head) !== "fLaC") return null;
    const tags = {};
    let pos = 4;
    for (let i = 0; i < 64; i++) {
        const h = new Uint8Array(await blob.slice(pos, pos + 4).arrayBuffer());
        if (h.length < 4) break;
        const last = (h[0] & 0x80) !== 0;
        const type = h[0] & 0x7f;
        const length = (h[1] << 16) | (h[2] << 8) | h[3];
        if ((type === 4 || type === 6) && length <= MAX_TAG_BYTES) {
            const body = new Uint8Array(await blob.slice(pos + 4, pos + 4 + length).arrayBuffer());
            const view = new DataView(body.buffer);
            if (type === 4) {
                let at = 4 + view.getUint32(0, true);
                const count = view.getUint32(at, true);
                at += 4;
                for (let c = 0; c < count && at + 4 <= body.length; c++) {
                    const len = view.getUint32(at, true);
                    const text = decode(body.slice(at + 4, at + 4 + len), 3);
                    at += 4 + len;
                    const eq = text.indexOf("=");
                    if (eq < 1) continue;
                    const name = text.slice(0, eq).toUpperCase();
                    const value = text.slice(eq + 1);
                    if (name === "TITLE") tags.title = value;
                    else if (name === "ARTIST") tags.artist = value;
                    else if (name === "ALBUM") tags.album = value;
                }
            } else if (!tags.cover) {
                const mimeLen = view.getUint32(4);
                const mime = decode(body.slice(8, 8 + mimeLen), 0);
                let at = 8 + mimeLen;
                at += 4 + view.getUint32(at) + 16;
                const picLen = view.getUint32(at);
                tags.cover = coverFrom(mime, body.slice(at + 4, at + 4 + picLen));
            }
        }
        pos += 4 + length;
        if (last) break;
    }
    return tags;
}

async function findAtom(blob, from, to, wanted) {
    let pos = from;
    while (pos + 8 <= to) {
        const h = new DataView(await blob.slice(pos, pos + 16).arrayBuffer());
        let size = h.getUint32(0);
        const name = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
        let header = 8;
        if (size === 1 && h.byteLength >= 16) {
            size = h.getUint32(8) * 2 ** 32 + h.getUint32(12);
            header = 16;
        } else if (size === 0) {
            size = to - pos;
        }
        if (size < header) return null;
        if (name === wanted) return {start: pos + header, end: Math.min(to, pos + size)};
        pos += size;
    }
    return null;
}

async function readMp4(blob) {
    const ftyp = new Uint8Array(await blob.slice(4, 8).arrayBuffer());
    if (String.fromCharCode(...ftyp) !== "ftyp") return null;
    let range = {start: 0, end: blob.size};
    for (const name of ["moov", "udta", "meta"]) {
        range = await findAtom(blob, range.start, range.end, name);
        if (!range) return {};
        if (name === "meta") range = {start: range.start + 4, end: range.end};
    }
    range = await findAtom(blob, range.start, range.end, "ilst");
    if (!range || range.end - range.start > MAX_TAG_BYTES) return {};
    const data = new Uint8Array(await blob.slice(range.start, range.end).arrayBuffer());
    const view = new DataView(data.buffer);
    const tags = {};
    let pos = 0;
    while (pos + 16 <= data.length) {
        const size = view.getUint32(pos);
        if (size < 16) break;
        const key = String.fromCharCode(...data.slice(pos + 4, pos + 8));
        const item = data.slice(pos + 8, pos + size);
        pos += size;
        if (item.length < 16 || String.fromCharCode(...item.slice(4, 8)) !== "data") continue;
        const kind = new DataView(item.buffer).getUint32(8) & 0xffffff;
        const payload = item.slice(16);
        if (key === "\u00a9nam") tags.title = decode(payload, 3);
        else if (key === "\u00a9ART" || (key === "aART" && !tags.artist)) tags.artist = decode(payload, 3);
        else if (key === "\u00a9alb") tags.album = decode(payload, 3);
        else if (key === "covr") tags.cover = coverFrom(kind === 14 ? "image/png" : "image/jpeg", payload);
    }
    return tags;
}

// «Исполнитель - Название.mp3» → {artist, title}; иначе только название без расширения.
export function tagsFromName(name) {
    const base = String(name || "").replace(/\.[^./\\]{1,5}$/, "").replace(/[_]+/g, " ").trim();
    const parts = base.split(/\s+[-–—]\s+/);
    if (parts.length >= 2 && parts[0] && parts[1]) return {artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim()};
    return {artist: "", title: base};
}

// Прочитанное из файла + недостающее из имени файла.
export async function readAudioTags(blob, fileName) {
    let found = {};
    for (const reader of [readId3, readMp4, readFlac]) {
        try {
            const tags = await reader(blob);
            if (tags) {
                found = tags;
                break;
            }
        } catch {
            // повреждённые теги не мешают играть
        }
    }
    const named = tagsFromName(fileName);
    return {
        title: found.title || named.title,
        artist: found.artist || named.artist,
        album: found.album || "",
        cover: found.cover ? URL.createObjectURL(found.cover) : "",
        coverType: found.cover?.type || "",
    };
}
