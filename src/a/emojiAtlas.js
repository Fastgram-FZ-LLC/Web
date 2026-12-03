// Смайлики-картинки для панели смайликов.
//
// Цветные смайлики шрифта Segoe UI Emoji (Windows 11) состоят из множества
// векторных слоёв, и браузер заново рисует их каждый раз, когда в ленту
// въезжает новый кусок — отсюда подтормаживание при прокрутке. Поэтому один
// раз (в свободное время браузера) рисуем все смайлики тем же шрифтом на
// canvas — в «листы» по 256 штук, — а в панели показываем их картинками:
// готовую картинку браузер просто копирует, это почти бесплатно.

export const ATLAS_TILE = 36; // css px — клетка листа (смайлик 25.6px + запас)
const FONT_PX = 25.6; // = font-size: 1.6rem у .emoji-cell
const FONT_FAMILY = '"Segoe UI Emoji", "Segoe UI Symbol", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const SHEET_COLS = 16;
const PER_SHEET = SHEET_COLS * SHEET_COLS;
const SLICE = 24; // смайликов за один подход, чтобы не занимать кадр надолго

export const ATLAS_SHEET_CSS = SHEET_COLS * ATLAS_TILE; // размер листа в css px

const idle = () =>
    new Promise((resolve) => {
        if (window.requestIdleCallback) window.requestIdleCallback(resolve, {timeout: 300});
        else setTimeout(resolve, 16);
    });

const toBlobUrl = (canvas) =>
    new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error("toBlob failed"))), "image/png");
    });

let current = null; // {dpr, promise}

// emojis — строки смайликов. Возвращает {dpr, sheets: [url], index: Map(смайлик → {sheet, x, y})}.
// Повторный вызов с тем же масштабом экрана отдаёт готовый результат.
export function buildEmojiAtlas(emojis) {
    const dpr = window.devicePixelRatio || 1;
    if (current && current.dpr === dpr) return current.promise;
    const promise = (async () => {
        const unique = [...new Set(emojis)];
        const px = Math.round(ATLAS_TILE * dpr); // клетка в пикселях экрана
        const index = new Map();
        const sheets = [];
        for (let start = 0; start < unique.length; start += PER_SHEET) {
            const chunk = unique.slice(start, start + PER_SHEET);
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = SHEET_COLS * px;
            const ctx = canvas.getContext("2d");
            ctx.font = `${FONT_PX * dpr}px ${FONT_FAMILY}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            // базовая линия — как у текста в ячейке (line-height: 1, по центру):
            // центр + (ascent − descent) / 2 по метрикам шрифта
            const m = ctx.measureText("😀");
            const baseline = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
            const sheet = sheets.length;
            for (let i = 0; i < chunk.length; i++) {
                if (i % SLICE === 0) await idle();
                const col = i % SHEET_COLS;
                const row = Math.floor(i / SHEET_COLS);
                ctx.fillText(chunk[i], col * px + px / 2, row * px + px / 2 + baseline);
                index.set(chunk[i], {sheet, x: col * ATLAS_TILE, y: row * ATLAS_TILE});
            }
            const url = await toBlobUrl(canvas);
            // заранее раскодируем, чтобы первое появление не тормозило
            const img = new Image();
            img.src = url;
            await img.decode().catch(() => {});
            sheets.push(url);
        }
        return {dpr, sheets, index};
    })();
    const entry = {dpr, promise};
    const previous = current;
    current = entry;
    // старые листы (при смене масштаба) не отзываем: панель может ещё
    // показывать их, пока не перерисуется с новыми; смена масштаба редкая
    promise.catch(() => {
        if (current === entry) current = previous;
    });
    return promise;
}
