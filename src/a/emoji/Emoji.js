// Смайлики Windows 11 на любом устройстве. У каждой системы свои смайлики (Apple,
// Google, Samsung…), а шрифт Windows (Segoe UI Emoji) другим системам недоступен.
// Поэтому смайлики в тексте показываем картинками из набора Microsoft Fluent
// Emoji (именно им рисует Windows 11; лицензия MIT) — public/emoji/*.webp,
// собраны scripts/build-fluent-emoji.js.
//
// Сам символ остаётся в тексте (прозрачным, под картинкой): выделение,
// копирование и поиск по странице работают как с обычным текстом.

import FLUENT_EMOJI, {FLUENT_SHEET, FLUENT_SHEETS} from "./fluentIndex";
import "./emoji.css";

const AVAILABLE = new Set(FLUENT_EMOJI.split(" "));
const BASE_URL = `${process.env.PUBLIC_URL || ""}/emoji/`;

// Листы для панели смайликов (по листу на раздел): смайлик → {url, col, row}
let sheetIndex = null;
const getSheetIndex = () => {
    if (!sheetIndex) {
        sheetIndex = new Map();
        FLUENT_SHEETS.forEach(({file, keys}) => {
            const url = `${BASE_URL}${file}`;
            keys.split(" ").forEach((key, i) => {
                sheetIndex.set(key, {url, col: i % FLUENT_SHEET.cols, row: Math.floor(i / FLUENT_SHEET.cols)});
            });
        });
    }
    return sheetIndex;
};

export const EMOJI_SHEET_COLS = FLUENT_SHEET.cols;
export const EMOJI_SHEET_URLS = FLUENT_SHEETS.map(({file}) => `${BASE_URL}${file}`);

// Место смайлика на листе панели или null.
export const emojiSheetSpot = (emoji) => getSheetIndex().get(emojiKey(emoji)) ?? null;

// Заранее раскодировать листы — панель открывается сразу с картинками.
let sheetsWarm = null;
export function warmEmojiSheets() {
    if (!sheetsWarm) {
        sheetsWarm = Promise.all(EMOJI_SHEET_URLS.map((url) => {
            const img = new Image();
            img.src = url;
            return img.decode().catch(() => {});
        }));
    }
    return sheetsWarm;
}

// Один смайлик целиком: флаг из двух букв, клавиша (1️⃣), или картинка
// с оттенком кожи / вариантом и цепочкой через ZWJ (👩‍💻, ❤️‍🔥, 🏳️‍🌈).
// Символы, которые бывают и текстом, без U+FE0F тоже считаем смайликом (❤ ☺ ✌
// из чужих систем и сайтов часто приходят без него) — кроме тех, что обычно
// пишут как знаки: © ™ стрелки, ▶ ✔ ♠ и т.п. (TEXT_STYLE ниже).
const EMOJI_RE = /\p{Regional_Indicator}{2}|[#*0-9]️?⃣|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}️?)(?:️|\p{Emoji_Modifier})?(?:[\u{E0020}-\u{E007E}]+\u{E007F})?(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*/gu;
// быстрая проверка «в строке могут быть смайлики» — чтобы обычный текст не разбирать
const MAYBE_EMOJI_RE = /[©®‼-㊙\u{1F000}-\u{1FFFF}⃣]/u;

// Знаки, которые без U+FE0F остаются текстом (это обычная типографика).
const TEXT_STYLE = new Set(Array.from(
    "©®™‼⁉ℹ↔↕↖↗↘↙↩↪" +
    "Ⓜ▪▫▶◀◻◼☑♀♂♠♣♥♦" +
    "⚕✔✖✳✴❇➡⤴⤵⬅⬆⬇〰〽"
));
const EXT_PICT = /\p{Extended_Pictographic}/u;
const EMOJI_PRESENTATION = /\p{Emoji_Presentation}/u;
const EMOJI_MODIFIER = /\p{Emoji_Modifier}/u;

export const emojiKey = (emoji) =>
    Array.from(emoji)
        .map((ch) => ch.codePointAt(0))
        .filter((cp) => cp !== 0xfe0f)
        .map((cp) => cp.toString(16))
        .join("-");

// Адрес картинки смайлика или null, если такой в наборе нет (флаги стран,
// смешанные оттенки кожи…) — тогда остаётся системный.
export function emojiUrl(emoji) {
    const key = emojiKey(emoji);
    return AVAILABLE.has(key) ? `${BASE_URL}${key}.webp` : null;
}

// Делит текст на куски: строки и смайлики {emoji, url}.
export function splitEmoji(text) {
    if (typeof text !== "string" || !MAYBE_EMOJI_RE.test(text)) return [text];
    const parts = [];
    let last = 0;
    for (const match of text.matchAll(EMOJI_RE)) {
        if (TEXT_STYLE.has(match[0])) continue;
        // явный текстовый вариант (U+FE0E) — оставляем знаком
        if (text.charCodeAt(match.index + match[0].length) === 0xfe0e) continue;
        const url = emojiUrl(match[0]);
        if (!url) continue;
        if (match.index > last) parts.push(text.slice(last, match.index));
        parts.push({emoji: match[0], url});
        last = match.index + match[0].length;
    }
    if (last === 0) return [text];
    if (last < text.length) parts.push(text.slice(last));
    return parts;
}

// Не текст: пробелы и переносы, вариант-селекторы, склейки (ZWJ), невидимые
// служебные символы и «пустые» буквы вроде ㅤ.
const IGNORABLE_RE = /^[\s\u{FE0E}\u{FE0F}\u{200B}-\u{200D}\u{2060}\u{3164}\u{115F}\u{1160}\u{FFA0}\u{2800}\p{Cf}]*$/u;

// Сообщение — только смайлики, от 1 до max штук, и больше ничего (кроме
// пробелов и невидимых символов): тогда их показываем крупно и без пузыря.
// Считаем любые смайлики — и с нашей картинкой, и системные. Возвращает их
// число или 0.
export function emojiOnlyCount(text, max = 5) {
    if (typeof text !== "string" || !text.trim() || !MAYBE_EMOJI_RE.test(text)) return 0;
    let count = 0;
    let rest = "";
    let last = 0;
    for (const match of text.matchAll(EMOJI_RE)) {
        const after = text.charCodeAt(match.index + match[0].length);
        // знак-типографика (©, стрелка) или явно текстовый вариант — это текст
        if (TEXT_STYLE.has(match[0]) || after === 0xfe0e) continue;
        rest += text.slice(last, match.index);
        last = match.index + match[0].length;
        if (++count > max) return 0;
    }
    rest += text.slice(last);
    return count > 0 && IGNORABLE_RE.test(rest) ? count : 0;
}

// Дописывает U+FE0F к смайликам, пришедшим «текстом» (вставка из другой системы
// или сайта): тогда и в самом поле символ занимает ширину смайлика, и картинка
// в зеркале поля ложится ровно. caret — позиция курсора, сдвигается на число
// вставок перед ней. Возвращает {text, caret}; text === исходному, если
// менять нечего.
export function normalizeEmojiText(text, caret = text.length) {
    if (typeof text !== "string" || !MAYBE_EMOJI_RE.test(text)) return {text, caret};
    let out = "";
    let nextCaret = caret;
    let i = 0;
    while (i < text.length) {
        const cp = text.codePointAt(i);
        const ch = String.fromCodePoint(cp);
        out += ch;
        const end = i + ch.length;
        if (EXT_PICT.test(ch) && !EMOJI_PRESENTATION.test(ch) && !TEXT_STYLE.has(ch)
            && AVAILABLE.has(cp.toString(16))) {
            const nextCp = text.codePointAt(end);
            const nextCh = nextCp == null ? "" : String.fromCodePoint(nextCp);
            // уже с вариантом (FE0F — смайлик, FE0E — явно текст) или с оттенком кожи
            if (nextCp !== 0xfe0f && nextCp !== 0xfe0e && !EMOJI_MODIFIER.test(nextCh)) {
                out += "️";
                if (end <= caret) nextCaret += 1;
            }
        }
        i = end;
    }
    return out === text ? {text, caret} : {text: out, caret: nextCaret};
}

// Смайлик картинкой; сам символ внутри — прозрачный.
export function Emoji({emoji, url = emojiUrl(emoji), className = ""}) {
    if (!url) return emoji;
    return (
        <span className={`fg-emoji ${className}`.trim()} style={{backgroundImage: `url(${url})`}}>
            {emoji}
        </span>
    );
}

// Текст, в котором смайлики заменены картинками Windows 11.
export function EmojiText({text}) {
    const parts = splitEmoji(text);
    if (parts.length === 1 && typeof parts[0] === "string") return parts[0] ?? null;
    return parts.map((part, i) =>
        typeof part === "string" ? part : <Emoji key={i} emoji={part.emoji} url={part.url}/>
    );
}
