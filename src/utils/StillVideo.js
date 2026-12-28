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

const u64 = (b, at) => u32(b, at) * 2 ** 32 + u32(b, at + 4);
const i32 = (b, at) => (u32(b, at) | 0);

function setU32(bytes, at, value) {
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(at, value);
}

function setU64(bytes, at, value) {
    setU32(bytes, at, Math.floor(value / 2 ** 32));
    setU32(bytes, at + 4, value % 2 ** 32);
}

// Раскладка файла: звуковая дорожка и все её сэмплы (где лежат, сколько весят, сколько длятся).
// Работает и с обычным MP4 (moov описывает всё), и с фрагментированным (куски в moof).
function readLayout(bytes) {
    const top = boxes(bytes, 0, bytes.length);
    const moov = top.find((b) => b.type === "moov");
    if (!moov) return null;
    const audio = boxes(bytes, moov.body, moov.end).filter((b) => b.type === "trak").find((trak) => {
        const hdlr = find(bytes, trak, ["mdia", "hdlr"]);
        return hdlr && fourcc(bytes, hdlr.body + 8) === "soun";
    });
    if (!audio) return null;
    const tkhd = child(bytes, audio, "tkhd");
    const mdhd = find(bytes, audio, ["mdia", "mdhd"]);
    const minf = find(bytes, audio, ["mdia", "minf"]);
    const stbl = minf && child(bytes, minf, "stbl");
    const stsd = stbl && child(bytes, stbl, "stsd");
    if (!tkhd || !mdhd || !minf || !stsd) return null;
    const trackId = u32(bytes, tkhd.body + (bytes[tkhd.body] === 1 ? 20 : 12));
    const samples = [];

    const stsz = child(bytes, stbl, "stsz");
    const stsc = child(bytes, stbl, "stsc");
    const stts = child(bytes, stbl, "stts");
    const stco = child(bytes, stbl, "stco") || child(bytes, stbl, "co64");
    const classic = stsz && stsc && stts && stco && u32(bytes, stco.body + 4) > 0 && u32(bytes, stsz.body + 8) > 0;
    if (classic) {
        const fixed = u32(bytes, stsz.body + 4);
        const count = u32(bytes, stsz.body + 8);
        const sizeOf = (i) => (fixed || u32(bytes, stsz.body + 12 + i * 4));
        const durations = [];
        for (let i = 0, n = u32(bytes, stts.body + 4); i < n; i++) {
            const reps = u32(bytes, stts.body + 8 + i * 8);
            const delta = u32(bytes, stts.body + 12 + i * 8);
            for (let r = 0; r < reps && durations.length < count; r++) durations.push(delta);
        }
        const runs = [];
        for (let i = 0, n = u32(bytes, stsc.body + 4); i < n; i++) {
            runs.push({first: u32(bytes, stsc.body + 8 + i * 12), per: u32(bytes, stsc.body + 12 + i * 12)});
        }
        const wide = stco.type === "co64";
        let sample = 0;
        for (let c = 0, n = u32(bytes, stco.body + 4); c < n; c++) {
            let at = wide ? u64(bytes, stco.body + 8 + c * 8) : u32(bytes, stco.body + 8 + c * 4);
            let per = 0;
            for (const run of runs) if (run.first <= c + 1) per = run.per;
            for (let s = 0; s < per && sample < count; s++, sample++) {
                const size = sizeOf(sample);
                if (at + size > bytes.length) return null;
                samples.push({offset: at, size, duration: durations[sample] || 0});
                at += size;
            }
        }
    } else {
        // фрагментированный MP4: сэмплы описаны в moof/traf/trun
        const trex = boxes(bytes, moov.body, moov.end).filter((b) => b.type === "mvex")
            .flatMap((mvex) => boxes(bytes, mvex.body, mvex.end)).filter((b) => b.type === "trex")
            .find((t) => u32(bytes, t.body + 4) === trackId);
        const defDuration = trex ? u32(bytes, trex.body + 12) : 0;
        const defSize = trex ? u32(bytes, trex.body + 16) : 0;
        for (const moof of top.filter((b) => b.type === "moof")) {
            for (const traf of boxes(bytes, moof.body, moof.end).filter((b) => b.type === "traf")) {
                const tfhd = child(bytes, traf, "tfhd");
                if (!tfhd || u32(bytes, tfhd.body + 4) !== trackId) continue;
                const flags = u32(bytes, tfhd.body) & 0xffffff;
                let at = tfhd.body + 8;
                let base = moof.start;
                if (flags & 0x1) {
                    base = u64(bytes, at);
                    at += 8;
                }
                if (flags & 0x2) at += 4;
                const dur = flags & 0x8 ? u32(bytes, at) : defDuration;
                if (flags & 0x8) at += 4;
                const size = flags & 0x10 ? u32(bytes, at) : defSize;
                for (const trun of boxes(bytes, traf.body, traf.end).filter((b) => b.type === "trun")) {
                    const tf = u32(bytes, trun.body) & 0xffffff;
                    const count = u32(bytes, trun.body + 4);
                    let p = trun.body + 8;
                    let cursor = base;
                    if (tf & 0x1) {
                        cursor = base + i32(bytes, p);
                        p += 4;
                    }
                    if (tf & 0x4) p += 4;
                    for (let i = 0; i < count; i++) {
                        const d = tf & 0x100 ? u32(bytes, p) : dur;
                        if (tf & 0x100) p += 4;
                        const sz = tf & 0x200 ? u32(bytes, p) : size;
                        if (tf & 0x200) p += 4;
                        if (tf & 0x400) p += 4;
                        if (tf & 0x800) p += 4;
                        if (cursor + sz > bytes.length) return null;
                        samples.push({offset: cursor, size: sz, duration: d});
                        cursor += sz;
                    }
                }
            }
        }
    }
    if (!samples.length) return null;
    return {moov, audio, tkhd, mdhd, minf, stsd, samples};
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
    setU32(out, 0, out.length);
    out.set(tag(type), 4);
    out.set(body, 8);
    return out;
}

const word = (value) => {
    const out = new Uint8Array(4);
    setU32(out, 0, value);
    return out;
};

// Копия заголовка с новой длительностью (версии 0 и 1 раскладываются по-разному).
function withDuration(bytes, source, kind, duration) {
    const copy = bytes.slice(source.start, source.end);
    const v1 = copy[8] === 1;
    const at = 8 + (kind === "tkhd" ? (v1 ? 32 : 20) : (v1 ? 24 : 16));
    if (v1) setU64(copy, at, duration);
    else setU32(copy, at, duration);
    return copy;
}

const timescaleOf = (bytes, source) => u32(bytes, source.body + (bytes[source.body] === 1 ? 20 : 12));

function buildMoov(bytes, layout, dataStart, title, cover) {
    const mvhd = child(bytes, layout.moov, "mvhd");
    const mediaScale = timescaleOf(bytes, layout.mdhd) || 1;
    const movieScale = timescaleOf(bytes, mvhd) || mediaScale;
    const mediaDuration = layout.samples.reduce((sum, s) => sum + s.duration, 0);
    const movieDuration = Math.round(mediaDuration * movieScale / mediaScale);

    const runs = [];
    for (const s of layout.samples) {
        const last = runs[runs.length - 1];
        if (last && last.delta === s.duration) last.count++;
        else runs.push({count: 1, delta: s.duration});
    }
    const stbl = box(
        "stbl",
        bytes.subarray(layout.stsd.start, layout.stsd.end),
        box("stts", word(0), word(runs.length), ...runs.flatMap((r) => [word(r.count), word(r.delta)])),
        box("stsc", word(0), word(1), word(1), word(layout.samples.length), word(1)),
        box("stsz", word(0), word(0), word(layout.samples.length), ...layout.samples.map((s) => word(s.size))),
        box("stco", word(0), word(1), word(dataStart))
    );
    const smhd = child(bytes, layout.minf, "smhd");
    const dinf = child(bytes, layout.minf, "dinf");
    const hdlr = find(bytes, layout.audio, ["mdia", "hdlr"]);
    const minf = box(
        "minf",
        smhd ? bytes.subarray(smhd.start, smhd.end) : box("smhd", word(0), word(0)),
        dinf ? bytes.subarray(dinf.start, dinf.end) : new Uint8Array(0),
        stbl
    );
    const trak = box(
        "trak",
        withDuration(bytes, layout.tkhd, "tkhd", movieDuration),
        box("mdia", withDuration(bytes, layout.mdhd, "mdhd", mediaDuration), bytes.subarray(hdlr.start, hdlr.end), minf)
    );

    const items = [textItem("\u00a9nam", title)];
    if (cover) items.push(box("covr", box("data", word(13), word(0), cover)));
    const mdir = box("hdlr", word(0), word(0), tag("mdir"), word(0), word(0), word(0), new Uint8Array(1));
    const meta = box("meta", word(0), mdir, box("ilst", ...items));
    return box("moov", withDuration(bytes, mvhd, "mvhd", movieDuration), trak, box("udta", meta));
}

function textItem(key, text) {
    const value = new TextEncoder().encode(text);
    return box(key, box("data", word(1), word(0), value));
}

export async function videoToMusic(file, cover, title) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const layout = readLayout(bytes);
    if (!layout) throw new Error("Unsupported video layout");
    const picture = cover ? new Uint8Array(await cover.arrayBuffer()) : null;
    const ftyp = box("ftyp", tag("M4A "), word(0), tag("M4A "), tag("mp42"), tag("isom"));
    const dataLength = layout.samples.reduce((sum, s) => sum + s.size, 0);
    const moovLength = buildMoov(bytes, layout, 0, title, picture).length;
    const moov = buildMoov(bytes, layout, ftyp.length + moovLength + 8, title, picture);
    const mdatHead = new Uint8Array(8);
    setU32(mdatHead, 0, dataLength + 8);
    mdatHead.set(tag("mdat"), 4);
    const body = layout.samples.map((s) => bytes.subarray(s.offset, s.offset + s.size));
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
        return {still: diff < 2.5, diff, cover};
    } catch (error) {
        console.info("[Fastgram] still-video: cannot read frames:", error?.message || error);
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
        const layout = readLayout(all);
        if (!layout) {
            console.info("[Fastgram] still-video: no readable audio track in", file.name);
            return null;
        }
        const sampled = await sampleFrames(file);
        if (!sampled) return null;
        console.info("[Fastgram] still-video:", file.name, "frame difference", sampled.diff?.toFixed(2), "(needs < 2.5 for a picture)");
        return sampled.still && sampled.cover ? {cover: sampled.cover} : null;
    } catch (error) {
        console.info("[Fastgram] still-video check failed:", error?.message || error);
        return null;
    }
}
