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
// Новый (ещё не нарисованный браузером) цветной смайлик рисуется ~2–3 мс,
// поэтому рисуем только в свободное время между кадрами и проверяем остаток
// перед каждым: раньше рисовали по 24 штуки (50–75 мс) и принудительно раз в
// 300 мс — при прокрутке сразу после открытия чата лента подёргивалась.
const IDLE_RESERVE_MS = 4; // столько свободного времени оставляем кадру
const FALLBACK_PER_TICK = 3; // без requestIdleCallback (Safari) — по 3 за раз

export const ATLAS_SHEET_CSS = SHEET_COLS * ATLAS_TILE; // размер листа в css px

// Ждём свободное время браузера (без принудительного срока). Возвращает
// функцию «можно ли нарисовать ещё один».
const idle = () =>
    new Promise((resolve) => {
        if (window.requestIdleCallback) {
            window.requestIdleCallback((deadline) => resolve(() => deadline.timeRemaining() > IDLE_RESERVE_MS));
        } else {
            setTimeout(() => {
                let left = FALLBACK_PER_TICK;
                resolve(() => left-- > 0);
            }, 16);
        }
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
            // Браузер не рисует fillText сразу, а копит и выполняет всё разом
            // при toBlob — так лист из 256 смайликов «замораживал» страницу на
            // 0,5–0,7 с. Канвас в памяти (willReadFrequently) и чтение одного
            // пикселя после каждого смайлика заставляют рисовать сразу, в
            // свободное время между кадрами.
            const ctx = canvas.getContext("2d", {willReadFrequently: true});
            ctx.font = `${FONT_PX * dpr}px ${FONT_FAMILY}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            // базовая линия — как у текста в ячейке (line-height: 1, по центру):
            // центр + (ascent − descent) / 2 по метрикам шрифта
            const m = ctx.measureText("😀");
            const baseline = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
            const sheet = sheets.length;
            let canDraw = () => false;
            for (let i = 0; i < chunk.length; i++) {
                while (!canDraw()) canDraw = await idle();
                const col = i % SHEET_COLS;
                const row = Math.floor(i / SHEET_COLS);
                ctx.fillText(chunk[i], col * px + px / 2, row * px + px / 2 + baseline);
                ctx.getImageData(col * px, row * px, 1, 1); // нарисовать сейчас, а не при toBlob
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
