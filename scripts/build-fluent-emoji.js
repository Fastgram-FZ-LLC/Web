// Собирает смайлики Windows 11 (Microsoft Fluent Emoji, стиль Color, лицензия MIT)
// в маленькие картинки WebP для сайта — чтобы на всех устройствах смайлики
// выглядели одинаково, как в Windows 11.
//
// Запуск (один раз, когда нужно обновить набор):
//   git clone --filter=blob:none --no-checkout --depth 1 https://github.com/microsoft/fluentui-emoji.git <папка>
//   (в ней: git sparse-checkout init --no-cone, шаблоны /assets/*/metadata.json,
//    /assets/*/Color/, /assets/*/*/Color/, затем git checkout)
//   node scripts/build-fluent-emoji.js <папка>/assets
//
// Результат:
//   public/emoji/<коды>.webp      — по картинке на смайлик (72×72), имя — коды
//                                   символов без U+FE0F через «-», напр. 1f44b-1f3fb
//   public/emoji/sheet-N.webp     — листы для панели смайликов (по листу на раздел)
//   public/emoji/pack-N.bin       — те же картинки, склеенные в несколько файлов:
//                                   браузер скачивает их (а не 3000 по одной) и хранит
//   public/emoji/manifest.json    — версия набора и где в pack-файлах какая картинка
//                                   (см. src/utils/EmojiCache.js)
//   src/a/emoji/fluentIndex.js    — список имеющихся смайликов (те же имена)

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const crypto = require("crypto");

const PACK_BYTES = 1.5e6; // размер одного pack-файла
const SIZE = 72; // px: хватает для экранов ×3 при размере смайлика в тексте ~20px
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "emoji");
const INDEX_FILE = path.join(ROOT, "src", "a", "emoji", "fluentIndex.js");

// порядок папок оттенков кожи = порядок unicodeSkintones в metadata.json
const SKIN_DIRS = ["Default", "Light", "Medium-Light", "Medium", "Medium-Dark", "Dark"];

const toKey = (unicode) =>
    unicode.split(/[\s-]+/)
        .filter(Boolean)
        .map((cp) => parseInt(cp, 16).toString(16)) // 0031 → 31, как в Emoji.js
        .filter((cp) => cp !== "fe0f")
        .join("-");

const firstSvg = (dir) => {
    if (!fs.existsSync(dir)) return null;
    const svg = fs.readdirSync(dir).find((f) => f.endsWith(".svg"));
    return svg ? path.join(dir, svg) : null;
};

function collect(assetsDir) {
    const jobs = new Map(); // key → svg
    const groups = new Map(); // группа → [key] — для листов панели (без оттенков кожи)
    for (const name of fs.readdirSync(assetsDir)) {
        const folder = path.join(assetsDir, name);
        const metaFile = path.join(folder, "metadata.json");
        if (!fs.existsSync(metaFile)) continue;
        const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
        let baseKey = null;
        if (meta.unicodeSkintones) {
            meta.unicodeSkintones.forEach((unicode, i) => {
                const svg = firstSvg(path.join(folder, SKIN_DIRS[i], "Color"));
                if (!svg) return;
                jobs.set(toKey(unicode), svg);
                if (i === 0) baseKey = toKey(unicode);
            });
        } else if (meta.unicode) {
            const svg = firstSvg(path.join(folder, "Color"));
            if (svg) {
                baseKey = toKey(meta.unicode);
                jobs.set(baseKey, svg);
            }
        }
        if (baseKey) {
            const group = meta.group || "Other";
            if (!groups.has(group)) groups.set(group, []);
            groups.get(group).push(baseKey);
        }
    }
    return {jobs, groups};
}

// Листы для панели смайликов: по листу на группу (одна загрузка вместо сотен,
// раздел появляется целиком). Клетка — SHEET_TILE px, SHEET_COLS в ряд.
const SHEET_TILE = SIZE; // = размер картинок, без пересжатия
const SHEET_COLS = 16;

async function buildSheets(groups) {
    const sheets = [];
    for (const [group, keys] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
        keys.sort();
        const rows = Math.ceil(keys.length / SHEET_COLS);
        const tiles = await Promise.all(keys.map((key) =>
            sharp(path.join(OUT_DIR, `${key}.webp`)).resize(SHEET_TILE, SHEET_TILE).png().toBuffer()));
        const file = `sheet-${sheets.length}.webp`;
        await sharp({
            create: {width: SHEET_COLS * SHEET_TILE, height: rows * SHEET_TILE, channels: 4, background: {r: 0, g: 0, b: 0, alpha: 0}},
        })
            .composite(tiles.map((input, i) => ({
                input,
                left: (i % SHEET_COLS) * SHEET_TILE,
                top: Math.floor(i / SHEET_COLS) * SHEET_TILE,
            })))
            .webp({quality: 90, alphaQuality: 100, effort: 6})
            .toFile(path.join(OUT_DIR, file));
        sheets.push({file, group, keys: keys.join(" ")});
    }
    return sheets;
}

async function render(svgFile, outFile) {
    const svg = fs.readFileSync(svgFile);
    const {width = 32} = await sharp(svg).metadata();
    // растеризуем сразу крупнее нужного и уменьшаем — края получаются гладкими
    const density = Math.ceil((72 * SIZE * 2) / width);
    await sharp(svg, {density})
        .resize(SIZE, SIZE, {fit: "contain", background: {r: 0, g: 0, b: 0, alpha: 0}})
        .webp({quality: 88, alphaQuality: 100, effort: 6})
        .toFile(outFile);
}

async function main() {
    const assetsDir = process.argv[2];
    if (!assetsDir || !fs.existsSync(assetsDir)) {
        console.error("Usage: node scripts/build-fluent-emoji.js <fluentui-emoji>/assets");
        process.exit(1);
    }
    const collected = collect(assetsDir);
    const jobs = [...collected.jobs];
    fs.rmSync(OUT_DIR, {recursive: true, force: true});
    fs.mkdirSync(OUT_DIR, {recursive: true});
    let done = 0;
    let next = 0;
    const worker = async () => {
        while (next < jobs.length) {
            const [key, svg] = jobs[next++];
            await render(svg, path.join(OUT_DIR, `${key}.webp`));
            if (++done % 250 === 0) console.log(`${done}/${jobs.length}`);
        }
    };
    await Promise.all(Array.from({length: 8}, worker));

    const keys = jobs.map(([key]) => key).sort();
    const sheets = await buildSheets(collected.groups);
    fs.mkdirSync(path.dirname(INDEX_FILE), {recursive: true});
    fs.writeFileSync(INDEX_FILE,
        "// Создано scripts/build-fluent-emoji.js — не редактировать вручную.\n" +
        "// Смайлики Windows 11 (Microsoft Fluent Emoji, MIT), для которых есть картинка\n" +
        "// в public/emoji: коды символов без U+FE0F через «-».\n" +
        `const FLUENT_EMOJI = ${JSON.stringify(keys.join(" "))};\n\n` +
        "// Листы для панели смайликов: файл, порядок смайликов (слева направо, сверху вниз).\n" +
        `export const FLUENT_SHEET = {tile: ${SHEET_TILE}, cols: ${SHEET_COLS}};\n` +
        `export const FLUENT_SHEETS = ${JSON.stringify(sheets.map(({file, keys: k}) => ({file, keys: k})), null, 1)};\n\n` +
        "export default FLUENT_EMOJI;\n");
    // список всех файлов + версия (хэш содержимого): сменится набор — браузер
    // скачает его заново, иначе берёт из своего хранилища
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
    console.log(`packs: ${packs.map((p) => `${p.file} ${(p.size / 1e6).toFixed(1)} MB`).join(", ")}`);
    console.log(`sheets: ${sheets.map((s) => `${s.group} (${s.keys.split(" ").length})`).join(", ")}`);
    console.log(`done: ${keys.length} emoji → ${path.relative(ROOT, OUT_DIR)}`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
