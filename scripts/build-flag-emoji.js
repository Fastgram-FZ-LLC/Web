// Добавляет в набор смайликов флаги стран (и Англии, Шотландии, Уэльса).
// В Microsoft Fluent Emoji их нет (Windows флаги стран не рисует), поэтому
// берём точные рисунки флагов из flag-icons (лицензия MIT) и делаем их в духе
// Fluent: скруглённые углы, лёгкая волна с объёмной светотенью и тонкая
// кромка — чтобы белые флаги (Япония и т. п.) не терялись на светлом фоне.
//
// Запуск (после scripts/build-fluent-emoji.js; можно запускать повторно):
//   npm pack flag-icons  →  распаковать  →
//   node scripts/build-flag-emoji.js <flag-icons>/package/flags/4x3
//
// Что делает:
//   public/emoji/<коды>.webp   — по картинке на флаг (72×72), имя — коды символов
//                                через «-» (🇺🇦 → 1f1fa-1f1e6)
//   public/emoji/sheet-flags.webp — лист флагов для панели смайликов
//   src/a/emoji/fluentIndex.js — дописывает флаги в список и лист
//   public/emoji/pack-N.bin, manifest.json — пересобирает (как build-fluent-emoji.js)

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const crypto = require("crypto");

const SIZE = 72;
const SS = 4; // рисуем крупнее и уменьшаем — гладкие края
const PACK_BYTES = 1.5e6;
const SHEET_COLS = 16;
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "emoji");
const INDEX_FILE = path.join(ROOT, "src", "a", "emoji", "fluentIndex.js");
const SHEET_FILE = "sheet-flags.webp";
const MAX_EMOJI_VERSION = 15.0; // как в src/a/emojiData.js

// Флаги Unicode, которых в flag-icons нет под своим кодом
const ALIASES = {ac: "sh-ac", ta: "sh-ta", ea: "es", dg: "io", cp: "fr", gbeng: "gb-eng", gbsct: "gb-sct", gbwls: "gb-wls"};

const FLAG_RE = /[\u{1F1E6}-\u{1F1FF}\u{E0020}-\u{E007F}]/u;

const keyOf = (emoji) => Array.from(emoji)
    .map((ch) => ch.codePointAt(0))
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join("-");

function flagCode(emoji) {
    const cps = Array.from(emoji).map((ch) => ch.codePointAt(0));
    if (cps[0] >= 0x1f1e6 && cps[0] <= 0x1f1ff) return cps.map((cp) => String.fromCharCode(cp - 0x1f1e6 + 97)).join("");
    // 🏴 + теги (буквы) + конец тега: 🏴󠁧󠁢󠁥󠁮󠁧󠁿 → gbeng
    return cps.slice(1, -1).map((cp) => String.fromCharCode(cp - 0xe0000)).join("");
}

// Флаг: прямоугольник 4:3 со скруглёнными углами, слегка развевается.
async function renderFlag(svgFile, outFile) {
    const W = Math.round(SIZE * 0.92) * SS; // ширина флага
    const H = Math.round(W * 0.75 / SS) * SS; // 4:3
    const A = H * 0.045; // амплитуда волны
    const R = W * 0.11; // радиус углов
    const PAD = Math.ceil(A) + SS;
    const flat = await sharp(fs.readFileSync(svgFile), {density: 72 * 8})
        .resize(W, H, {fit: "fill"})
        .ensureAlpha()
        .raw()
        .toBuffer();

    const CW = SIZE * SS;
    const CH = SIZE * SS;
    const out = Buffer.alloc(CW * CH * 4);
    const ox = Math.round((CW - W) / 2);
    const oy = Math.round((CH - H) / 2);
    const edge = 1.6 * SS; // ширина тёмной кромки

    for (let x = 0; x < W; x += 1) {
        const t = x / W;
        const phase = t * Math.PI * 2 * 1.1 + 0.6;
        const dy = A * Math.sin(phase);
        // свет: склон волны к нам — светлее, от нас — темнее
        const shade = 1 + 0.16 * Math.cos(phase);
        for (let y = -PAD; y < H + PAD; y += 1) {
            const sy = y - dy; // откуда в плоском флаге берём точку
            if (sy < 0 || sy > H - 1) continue;
            const y0 = Math.floor(sy);
            const fy = sy - y0;
            const y1 = Math.min(H - 1, y0 + 1);
            // маска скруглённых углов (в координатах плоского флага)
            const cx = Math.min(x, W - 1 - x);
            const cy = Math.min(sy, H - 1 - sy);
            let alpha = 1;
            if (cx < R && cy < R) {
                const d = Math.hypot(R - cx, R - cy) - R;
                alpha = Math.max(0, Math.min(1, 0.5 - d / 1.5));
            }
            if (alpha <= 0) continue;
            const i0 = (y0 * W + x) * 4;
            const i1 = (y1 * W + x) * 4;
            let r = flat[i0] * (1 - fy) + flat[i1] * fy;
            let g = flat[i0 + 1] * (1 - fy) + flat[i1 + 1] * fy;
            let b = flat[i0 + 2] * (1 - fy) + flat[i1 + 2] * fy;
            // объём: светотень волны + блик сверху + лёгкое затемнение к низу
            const v = sy / H;
            const gloss = 1 + 0.14 * Math.max(0, 1 - v / 0.45) ** 2;
            const k = shade * gloss * (1 - 0.08 * v);
            r = Math.min(255, r * k);
            g = Math.min(255, g * k);
            b = Math.min(255, b * k);
            // тонкая тёмная кромка по краю
            const distEdge = Math.min(cx, cy, cx < R && cy < R ? R - Math.hypot(R - cx, R - cy) : Infinity);
            if (distEdge < edge) {
                const m = 1 - 0.28 * (1 - distEdge / edge);
                r *= m;
                g *= m;
                b *= m;
            }
            const px = ox + x;
            const py = oy + y;
            if (px < 0 || py < 0 || px >= CW || py >= CH) continue;
            const o = (py * CW + px) * 4;
            out[o] = r;
            out[o + 1] = g;
            out[o + 2] = b;
            out[o + 3] = 255 * alpha * (flat[i0 + 3] / 255);
        }
    }
    await sharp(out, {raw: {width: CW, height: CH, channels: 4}})
        .resize(SIZE, SIZE, {kernel: "lanczos3"})
        .webp({quality: 88, alphaQuality: 100, effort: 6})
        .toFile(outFile);
}

async function buildSheet(keys) {
    const rows = Math.ceil(keys.length / SHEET_COLS);
    const tiles = await Promise.all(keys.map((key) =>
        sharp(path.join(OUT_DIR, `${key}.webp`)).png().toBuffer()));
    await sharp({
        create: {width: SHEET_COLS * SIZE, height: rows * SIZE, channels: 4, background: {r: 0, g: 0, b: 0, alpha: 0}},
    })
        .composite(tiles.map((input, i) => ({input, left: (i % SHEET_COLS) * SIZE, top: Math.floor(i / SHEET_COLS) * SIZE})))
        .webp({quality: 90, alphaQuality: 100, effort: 6})
        .toFile(path.join(OUT_DIR, SHEET_FILE));
}

// fluentIndex.js: дописываем флаги в общий список и лист флагов (прежние
// записи о флагах — от прошлого запуска — убираем)
function updateIndex(flagKeys) {
    const src = fs.readFileSync(INDEX_FILE, "utf8");
    const listMatch = src.match(/const FLUENT_EMOJI = (".*?");/s);
    const sheetsMatch = src.match(/export const FLUENT_SHEETS = (\[[\s\S]*?\]);/);
    if (!listMatch || !sheetsMatch) throw new Error("fluentIndex.js: unexpected format");
    const isFlag = (k) => /^1f1(e[6-9a-f]|f[0-9a-f])-/.test(k) || k.includes("-e007f");
    const keys = JSON.parse(listMatch[1]).split(" ").filter((k) => k && !isFlag(k));
    const all = [...new Set([...keys, ...flagKeys])].sort();
    const sheets = JSON.parse(sheetsMatch[1]).filter((s) => s.file !== SHEET_FILE);
    sheets.push({file: SHEET_FILE, keys: flagKeys.join(" ")});
    const next = src
        .replace(listMatch[0], `const FLUENT_EMOJI = ${JSON.stringify(all.join(" "))};`)
        .replace(sheetsMatch[0], `export const FLUENT_SHEETS = ${JSON.stringify(sheets, null, 1)};`);
    fs.writeFileSync(INDEX_FILE, next);
}

// те же pack-файлы и manifest.json, что у build-fluent-emoji.js
function rebuildPacks() {
    fs.readdirSync(OUT_DIR).filter((f) => /^pack-\d+\.bin$/.test(f)).forEach((f) => fs.rmSync(path.join(OUT_DIR, f)));
    const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith(".webp")).sort();
    const hash = crypto.createHash("sha1");
    const packs = [];
    let current = null;
    for (const f of files) {
        const data = fs.readFileSync(path.join(OUT_DIR, f));
        hash.update(f).update(data);
        if (!current || current.size + data.length > PACK_BYTES) {
            current = {file: `pack-${packs.length}.bin`, size: 0, chunks: [], entries: []};
            packs.push(current);
        }
        current.entries.push([f, current.size, data.length]);
        current.chunks.push(data);
        current.size += data.length;
    }
    packs.forEach((pack) => fs.writeFileSync(path.join(OUT_DIR, pack.file), Buffer.concat(pack.chunks)));
    fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify({
        version: hash.digest("hex").slice(0, 12),
        packs: packs.map(({file, size, entries}) => ({file, size, entries})),
    }));
    return packs;
}

async function main() {
    const flagsDir = process.argv[2];
    if (!flagsDir || !fs.existsSync(flagsDir)) {
        console.error("Usage: node scripts/build-flag-emoji.js <flag-icons>/package/flags/4x3");
        process.exit(1);
    }
    // порядок — как в Unicode (по названию страны)
    const group = require("unicode-emoji-json/data-by-group.json").find((g) => g.slug === "flags");
    const jobs = [];
    const skipped = [];
    for (const e of group.emojis) {
        if (!FLAG_RE.test(e.emoji) || parseFloat(e.emoji_version) > MAX_EMOJI_VERSION) continue;
        const code = flagCode(e.emoji);
        const svg = path.join(flagsDir, `${ALIASES[code] ?? code}.svg`);
        if (!fs.existsSync(svg)) {
            skipped.push(`${code} (${e.name})`);
            continue;
        }
        jobs.push({key: keyOf(e.emoji), svg});
    }
    let next = 0;
    const worker = async () => {
        while (next < jobs.length) {
            const {key, svg} = jobs[next++];
            await renderFlag(svg, path.join(OUT_DIR, `${key}.webp`));
        }
    };
    await Promise.all(Array.from({length: 8}, worker));
    const keys = jobs.map((j) => j.key);
    await buildSheet(keys);
    updateIndex(keys);
    const packs = rebuildPacks();
    console.log(`flags: ${keys.length}${skipped.length ? `, skipped: ${skipped.join(", ")}` : ""}`);
    console.log(`packs: ${packs.map((p) => `${p.file} ${(p.size / 1e6).toFixed(1)} MB`).join(", ")}`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
