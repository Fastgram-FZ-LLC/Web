// Видео из одной картинки с музыкой: распознаём его при отправке и по согласию превращаем в
// аудиофайл (M4A) с обложкой. Звук не перекодируется: из MP4 берётся только дорожка звука
// как есть, а первый кадр становится обложкой. Всё делается на устройстве, наружу ничего не уходит.

const MAX_BYTES = 300 * 1024 * 1024;
const MP4_NAME = /\.(mp4|m4v|mov)$/i;

const u32 = (b, at) => ((b[at] * 2 ** 24) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3]);
const fourcc = (b, at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

function boxes(bytes, start, end) {
    const list = [];
    let pos = start;
    while (pos + 8 <= end) {
        let size = u32(bytes, pos);
        const type = fourcc(bytes, pos + 4);
        let header = 8;
        if (size === 1) {
            size = u32(bytes, pos + 8) * 2 ** 32 + u32(bytes, pos + 12);
            header = 16;
        } else if (size === 0) {
            size = end - pos;
        }
        if (size < header || pos + size > end) break;
        list.push({type, start: pos, body: pos + header, end: pos + size});
        pos += size;
    }
    return list;
}

const child = (bytes, box, type) => boxes(bytes, box.body, box.end).find((b) => b.type === type);

function find(bytes, box, path) {
    let current = box;
    for (const name of path) {
        current = current && child(bytes, current, name);
    }
    return current;
}

// Раскладка файла: звуковая дорожка и куда в файле лежат её куски.
function readLayout(bytes) {
    const top = boxes(bytes, 0, bytes.length);
    if (top.some((b) => b.type === "moof")) return null; // фрагментированный MP4 не поддерживаем
    const moov = top.find((b) => b.type === "moov");
    if (!moov) return null;
    const audio = boxes(bytes, moov.body, moov.end).filter((b) => b.type === "trak").find((trak) => {
        const hdlr = find(bytes, trak, ["mdia", "hdlr"]);
        return hdlr && fourcc(bytes, hdlr.body + 8) === "soun";
    });
    if (!audio) return null;
    const stbl = find(bytes, audio, ["mdia", "minf", "stbl"]);
    const stsz = stbl && child(bytes, stbl, "stsz");
    const stsc = stbl && child(bytes, stbl, "stsc");
    const stco = stbl && (child(bytes, stbl, "stco") || child(bytes, stbl, "co64"));
    if (!stsz || !stsc || !stco) return null;

    const fixed = u32(bytes, stsz.body + 4);
    const count = u32(bytes, stsz.body + 8);
    const sizeOf = (i) => (fixed ? fixed : u32(bytes, stsz.body + 12 + i * 4));
    const runs = [];
    const runCount = u32(bytes, stsc.body + 4);
    for (let i = 0; i < runCount; i++) {
        runs.push({first: u32(bytes, stsc.body + 8 + i * 12), per: u32(bytes, stsc.body + 12 + i * 12)});
    }
    const wide = stco.type === "co64";
    const chunkCount = u32(bytes, stco.body + 4);
    const chunks = [];
    let sample = 0;
    for (let c = 0; c < chunkCount; c++) {
        const offset = wide
            ? u32(bytes, stco.body + 8 + c * 8) * 2 ** 32 + u32(bytes, stco.body + 12 + c * 8)
            : u32(bytes, stco.body + 8 + c * 4);
        let per = 0;
        for (const run of runs) if (run.first <= c + 1) per = run.per;
        let length = 0;
        for (let s = 0; s < per && sample < count; s++, sample++) length += sizeOf(sample);
        if (offset + length > bytes.length) return null;
        chunks.push({offset, length});
    }
    return {moov, audio, stco, chunks};
}

function concat(parts) {
    const total = parts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    parts.forEach((p) => {
        out.set(p, at);
        at += p.length;
    });
    return out;
}

const tag = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0));

function box(type, ...payload) {
    const body = concat(payload);
    const out = new Uint8Array(8 + body.length);
    new DataView(out.buffer).setUint32(0, out.length);
    out.set(tag(type), 4);
    out.set(body, 8);
    return out;
}

const word = (value) => {
    const out = new Uint8Array(4);
    new DataView(out.buffer).setUint32(0, value);
    return out;
};

// Дорожка звука с подменённой таблицей смещений кусков.
function rebuildAudioTrack(bytes, layout, offsets) {
    const newStco = box("stco", word(0), word(offsets.length), ...offsets.map(word));
    const rebuild = (parent) => concat(boxes(bytes, parent.body, parent.end).map((b) => {
        if (b === layout.stco || (b.start === layout.stco.start)) return newStco;
        if (["mdia", "minf", "stbl"].includes(b.type)) return box(b.type, rebuild(b));
        return bytes.subarray(b.start, b.end);
    }));
    return box("trak", rebuild(layout.audio));
}

function textItem(key, text) {
    const value = new TextEncoder().encode(text);
    return box(key, box("data", word(1), word(0), value));
}

async function coverBytes(cover) {
    return cover ? new Uint8Array(await cover.arrayBuffer()) : null;
}

function buildMoov(bytes, layout, offsets, title, cover) {
    const mvhd = child(bytes, layout.moov, "mvhd");
    const items = [textItem("\u00a9nam", title)];
    if (cover) items.push(box("covr", box("data", word(13), word(0), cover)));
    const hdlr = box("hdlr", word(0), word(0), tag("mdir"), word(0), word(0), word(0), new Uint8Array(1));
    const meta = box("meta", word(0), hdlr, box("ilst", ...items));
    return box("moov", bytes.subarray(mvhd.start, mvhd.end), rebuildAudioTrack(bytes, layout, offsets), box("udta", meta));
}

export async function videoToMusic(file, cover, title) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const layout = readLayout(bytes);
    if (!layout) throw new Error("Unsupported video layout");
    const picture = await coverBytes(cover);
    const ftyp = box("ftyp", tag("M4A "), word(0), tag("M4A "), tag("mp42"), tag("isom"));
    const dataLength = layout.chunks.reduce((sum, c) => sum + c.length, 0);
    const placeholder = buildMoov(bytes, layout, layout.chunks.map(() => 0), title, picture);
    const dataStart = ftyp.length + placeholder.length + 8;
    let running = dataStart;
    const offsets = layout.chunks.map((c) => {
        const at = running;
        running += c.length;
        return at;
    });
    const moov = buildMoov(bytes, layout, offsets, title, picture);
    const mdatHead = new Uint8Array(8);
    new DataView(mdatHead.buffer).setUint32(0, dataLength + 8);
    mdatHead.set(tag("mdat"), 4);
    const body = layout.chunks.map((c) => bytes.subarray(c.offset, c.offset + c.length));
    const name = `${String(title || "audio").replace(/[\\/:*?"<>|]+/g, " ").trim() || "audio"}.m4a`;
    return new File([ftyp, moov, mdatHead, ...body], name, {type: "audio/mp4"});
}

function whenEvent(target, name, ms) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout")), ms);
        target.addEventListener(name, () => {
            clearTimeout(timer);
            resolve();
        }, {once: true});
    });
}

// Несколько кадров из разных мест видео: если они одинаковые, это одна картинка.
async function sampleFrames(file) {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.src = url;
    try {
        await whenEvent(video, "loadeddata", 8000);
        const duration = Number.isFinite(video.duration) ? video.duration : 0;
        if (!(duration > 0.2) || !video.videoWidth) return null;
        const small = document.createElement("canvas");
        small.width = 24;
        small.height = 24;
        const sctx = small.getContext("2d", {willReadFrequently: true});
        const frames = [];
        let cover = null;
        const points = [0.02, duration * 0.3, duration * 0.6, Math.max(0.05, duration - 0.3)];
        for (const at of points) {
            video.currentTime = Math.min(at, duration);
            await whenEvent(video, "seeked", 6000);
            sctx.drawImage(video, 0, 0, 24, 24);
            frames.push(sctx.getImageData(0, 0, 24, 24).data);
            if (!cover) {
                const scale = Math.min(1, 1000 / Math.max(video.videoWidth, video.videoHeight));
                const big = document.createElement("canvas");
                big.width = Math.round(video.videoWidth * scale);
                big.height = Math.round(video.videoHeight * scale);
                big.getContext("2d").drawImage(video, 0, 0, big.width, big.height);
                cover = await new Promise((resolve) => big.toBlob(resolve, "image/jpeg", 0.9));
            }
        }
        let diff = 0;
        for (let f = 1; f < frames.length; f++) {
            let sum = 0;
            for (let i = 0; i < frames[0].length; i++) sum += Math.abs(frames[f][i] - frames[0][i]);
            diff = Math.max(diff, sum / frames[0].length);
        }
        return {still: diff < 2.5, cover};
    } catch {
        return null;
    } finally {
        URL.revokeObjectURL(url);
        video.removeAttribute("src");
    }
}

// null — обычное видео (или не получилось разобрать); иначе {cover} — это картинка с музыкой.
export async function inspectStillVideo(file) {
    if (!file || file.size > MAX_BYTES) return null;
    if (!MP4_NAME.test(file.name || "") && !/mp4|quicktime/i.test(file.type || "")) return null;
    try {
        const head = new Uint8Array(await file.slice(0, 16 * 1024 * 1024).arrayBuffer());
        // звуковая дорожка есть? (читаем только когда moov в начале файла; иначе проверка ниже на полном файле)
        const all = head.length >= file.size ? head : new Uint8Array(await file.arrayBuffer());
        if (!readLayout(all)) return null;
        const sampled = await sampleFrames(file);
        return sampled?.still && sampled.cover ? {cover: sampled.cover} : null;
    } catch {
        return null;
    }
}
