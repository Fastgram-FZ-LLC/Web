import React, {memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from "react";
import Popper from "@mui/material/Popper";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import SearchIcon from "@mui/icons-material/SearchRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import DropTransition from "./DropTransition";
import {ATLAS_SHEET_CSS, buildEmojiAtlas} from "./emojiAtlas";
import {
    hasCyrillic,
    loadEmojiData,
    loadLocalizedKeywords,
    readRecentEmojis,
    rememberRecentEmoji,
    searchEmojis,
} from "./emojiData";
import {EMOJI_SHEET_COLS, Emoji, emojiSheetSpot, emojiUrl, warmEmojiSheets} from "./emoji/Emoji";
import "./css/emoji-picker.css";

const RECENT_SLUG = "recent";

// Геометрия виртуального списка (совпадает с emoji-picker.css).
const HEADER_H = 32; // заголовок раздела
const ROW_H = 40; // строка смайликов
const MIN_CELL = 40; // ширина ячейки не меньше
const LIST_PAD_X = 16; // padding слева + справа у .emoji-picker-body
const LIST_PAD_TOP = 4;
// Набор видимых строк пересчитываем не каждый кадр, а когда прокрутка
// переходит в новый «блок» (BLOCK px). Запас OVERSCAN заранее рисует строки
// выше и ниже экрана — к моменту, когда они въедут, они уже растеризованы.
const BLOCK = 160;
const OVERSCAN = 480;

// Данные, загруженные один раз за сессию: повторное открытие — без «Loading…».
let cachedGroups = null;
let cachedAtlas = null; // смайлики-картинки (см. emojiAtlas.js)
let preloadRequested = false;
const preloadListeners = new Set();

// Заранее (пока пользователь ещё не нажал 😊) грузим данные и монтируем
// скрытую панель — первое открытие тогда мгновенное, без «Loading…».
export function preloadEmojiPicker() {
    if (preloadRequested) return;
    preloadRequested = true;
    warmEmojiSheets();
    loadEmojiData()
        .then((data) => {
            cachedGroups = data;
            preloadListeners.forEach((fn) => fn(data));
        })
        .catch(() => {
            preloadRequested = false; // попробуем ещё раз при открытии
        });
}
let localesLoaded = false; // русские/украинские слова уже добавлены в поиск

// Плоский список строк: заголовок раздела + строки по `cols` смайликов.
// У каждой — позиция top, чтобы рисовать только видимые.
function buildRows(sections, cols) {
    const rows = [];
    const headers = [];
    let top = LIST_PAD_TOP;
    for (const s of sections) {
        headers.push({slug: s.slug, label: s.label, top});
        rows.push({key: `h:${s.slug}`, type: "header", label: s.label, top});
        top += HEADER_H;
        for (let i = 0; i < s.emojis.length; i += cols) {
            rows.push({key: `r:${s.slug}:${i}`, type: "row", emojis: s.emojis.slice(i, i + cols), top});
            top += ROW_H;
        }
    }
    return {rows, headers, height: top + 8};
}

// первая строка, нижний край которой ниже `y` (бинарный поиск по top)
function firstRowBelow(rows, y) {
    let lo = 0;
    let hi = rows.length - 1;
    let ans = rows.length;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const r = rows[mid];
        const bottom = r.top + (r.type === "header" ? HEADER_H : ROW_H);
        if (bottom > y) {
            ans = mid;
            hi = mid - 1;
        } else {
            lo = mid + 1;
        }
    }
    return ans;
}

// Одна строка. memo: при прокрутке React не трогает уже нарисованные строки,
// только добавляет/убирает крайние.
// Смайлик картинкой из готового листа, если он там есть, иначе — текстом.
// Смайлики Windows 11 — с готовых листов (по листу на раздел, public/emoji,
// см. emoji/Emoji.js); атлас рисуется только для тех, которых в наборе нет.
const FLUENT_CELL = 28; // css px — размер смайлика в клетке (.emoji-img.is-fluent)
const hasFluent = (emoji) => Boolean(emojiSheetSpot(emoji) || emojiUrl(emoji));

function EmojiGlyph({emoji, atlas}) {
    const sheet = emojiSheetSpot(emoji);
    if (sheet) {
        return (
            <span
                className="emoji-img is-fluent"
                style={{
                    backgroundImage: `url(${sheet.url})`,
                    backgroundSize: `${EMOJI_SHEET_COLS * FLUENT_CELL}px auto`,
                    backgroundPosition: `-${sheet.col * FLUENT_CELL}px -${sheet.row * FLUENT_CELL}px`,
                }}
            />
        );
    }
    const url = emojiUrl(emoji);
    if (url) return <span className="emoji-img is-fluent" style={{backgroundImage: `url(${url})`, backgroundSize: "contain"}}/>;
    const spot = atlas?.index.get(emoji);
    if (!spot) return emoji;
    return (
        <span
            className="emoji-img"
            style={{
                backgroundImage: `url(${atlas.sheets[spot.sheet]})`,
                backgroundPosition: `-${spot.x}px -${spot.y}px`,
                backgroundSize: `${ATLAS_SHEET_CSS}px ${ATLAS_SHEET_CSS}px`,
            }}
        />
    );
}

const EmojiRow = memo(function EmojiRow({row, cols, cellW, atlas}) {
    if (row.type === "header") {
        return (
            <div className="emoji-section-title" style={{transform: `translateY(${row.top}px)`}}>
                {row.label}
            </div>
        );
    }
    return (
        <div
            className="emoji-row"
            // ячейки целой чётной ширины — картинки встают ровно в пиксели, без размытия
            style={{transform: `translateY(${row.top}px)`, gridTemplateColumns: `repeat(${cols}, ${cellW}px)`}}
        >
            {row.emojis.map((item) => (
                <button
                    type="button"
                    key={item.emoji}
                    className="emoji-cell"
                    data-emoji={item.emoji}
                    title={item.name}
                    aria-label={item.name || item.emoji}
                >
                    <EmojiGlyph emoji={item.emoji} atlas={atlas}/>
                </button>
            ))}
        </div>
    );
});

// Подпись внизу: смайлик под курсором и его название. Своё состояние —
// при наведении перерисовывается только она.
function PreviewFooter({setterRef}) {
    const [item, setItem] = useState(null);
    useEffect(() => {
        setterRef.current = setItem;
        return () => {
            setterRef.current = null;
        };
    }, [setterRef]);
    return (
        <div className="emoji-picker-footer" aria-hidden="true">
            {item ? (
                <>
                    <span className="emoji-picker-preview"><Emoji emoji={item.emoji}/></span>
                    <span className="emoji-picker-preview-name">{item.name}</span>
                </>
            ) : (
                <span className="emoji-picker-preview-name is-hint">Pick an emoji</span>
            )}
        </div>
    );
}

// Панель смайликов над кнопкой 😊 в поле ввода. Ведёт себя как меню ☰:
// появляется и исчезает «каплей», закрывается кликом мимо, по Esc, повторным
// нажатием на кнопку и если увести мышь из панели. Клик по смайлику вставляет
// его в сообщение и панель не закрывает; фокус остаётся в поле ввода.
//
// Список виртуальный: в DOM только видимые строки (~100 смайликов вместо
// ~1600) — цветные смайлики дорого рисовать, и при прокрутке браузер
// растеризует лишь новые строки, а не всю ленту.
export default function EmojiPicker({anchorEl, open, onClose, onSelect}) {
    const [groups, setGroups] = useState(cachedGroups);
    const [loadError, setLoadError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [query, setQuery] = useState("");
    const [localesReady, setLocalesReady] = useState(localesLoaded);
    // «Недавние» берём на момент открытия: пока панель открыта, раздел не
    // меняется, чтобы сетка не прыгала под курсором после каждого клика
    const [recent, setRecent] = useState(readRecentEmojis);
    const [active, setActive] = useState(null);
    const [cols, setCols] = useState(8);
    const [cellW, setCellW] = useState(MIN_CELL);
    const [atlas, setAtlas] = useState(cachedAtlas);
    // top — начало текущего блока прокрутки (кратно BLOCK), не точный scrollTop
    const [viewport, setViewport] = useState({top: 0, height: 360});
    // раздел, заголовок которого «прикреплён» к верху ленты (null — ещё у начала)
    const [pinnedSlug, setPinnedSlug] = useState(null);
    // после первого открытия (или предзагрузки) держим панель смонтированной
    const [hasOpened, setHasOpened] = useState(Boolean(cachedGroups));

    const bodyRef = useRef(null);
    const previewSetter = useRef(null);
    const leaveTimer = useRef(null);
    const scrollFrame = useRef(0);

    useEffect(() => {
        if (open) setHasOpened(true);
    }, [open]);

    // данные пришли из предзагрузки — монтируем скрытую панель заранее
    useEffect(() => {
        if (groups) return undefined;
        const onData = (data) => {
            setGroups(data);
            setHasOpened(true);
        };
        preloadListeners.add(onData);
        return () => preloadListeners.delete(onData);
    }, [groups]);

    useEffect(() => {
        if (!open || groups) return undefined;
        let alive = true;
        setLoadError(false);
        loadEmojiData()
            .then((data) => {
                cachedGroups = data;
                if (alive) setGroups(data);
            })
            .catch(() => alive && setLoadError(true));
        return () => {
            alive = false;
        };
    }, [open, groups, attempt]);

    // Смайлики-картинки: рисуем, как только есть данные (обычно ещё при
    // предзагрузке), и перерисовываем, если сменился масштаб экрана.
    useEffect(() => {
        if (!groups) return undefined;
        if (atlas && atlas.dpr === (window.devicePixelRatio || 1)) return undefined;
        let alive = true;
        buildEmojiAtlas(groups.flatMap((g) => g.emojis.map((e) => e.emoji)).filter((e) => !hasFluent(e)))
            .then((next) => {
                cachedAtlas = next;
                if (alive) setAtlas(next);
            })
            .catch(() => {}); // не вышло — остаёмся на тексте
        return () => {
            alive = false;
        };
    }, [groups, atlas, open]);

    // каждое открытие — с начала, без старого запроса, со свежими «Недавними»
    useEffect(() => {
        if (!open) return;
        setQuery("");
        setActive(null);
        setRecent(readRecentEmojis());
        previewSetter.current?.(null);
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
        setViewport((v) => (v.top === 0 ? v : {...v, top: 0}));
        setPinnedSlug(null);
    }, [open]);

    // число колонок и высота видимой области — от реального размера ленты
    useLayoutEffect(() => {
        const body = bodyRef.current;
        if (!open || !body) return undefined;
        const measure = () => {
            const width = body.clientWidth - LIST_PAD_X;
            if (width <= 0) return;
            const nextCols = Math.max(1, Math.floor(width / MIN_CELL));
            setCols(nextCols);
            setCellW(Math.max(MIN_CELL, Math.floor(width / nextCols / 2) * 2));
            setViewport((v) => (v.height === body.clientHeight ? v : {...v, height: body.clientHeight}));
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(body);
        return () => ro.disconnect();
    }, [open, groups]);

    useEffect(() => {
        if (!open) clearTimeout(leaveTimer.current);
        return () => clearTimeout(leaveTimer.current);
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    useEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);

    const sections = useMemo(() => {
        if (!groups) return [];
        const byEmoji = new Map();
        groups.forEach((g) => g.emojis.forEach((e) => byEmoji.set(e.emoji, e)));
        const recentItems = recent.map((emoji) => byEmoji.get(emoji) ?? {emoji, name: ""});
        return [
            ...(recentItems.length ? [{slug: RECENT_SLUG, label: "Recently used", icon: "🕘", emojis: recentItems}] : []),
            ...groups,
        ];
    }, [groups, recent]);

    // кириллица в запросе — подгружаем русские и украинские названия
    const needsLocales = hasCyrillic(query) && !localesReady;
    useEffect(() => {
        if (!needsLocales || !groups) return undefined;
        let alive = true;
        loadLocalizedKeywords(groups)
            .then(() => {
                localesLoaded = true;
                if (alive) setLocalesReady(true);
            })
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, [needsLocales, groups]);

    const results = useMemo(
        () => (groups && query.trim() ? searchEmojis(groups, query) : null),
        // localesReady: после загрузки слов ищем заново
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [groups, query, localesReady],
    );

    // что показываем сейчас: все разделы или результаты поиска
    const layout = useMemo(() => {
        if (results) {
            return results.length
                ? buildRows([{slug: "search", label: "Search results", emojis: results}], cols)
                : {rows: [], headers: [], height: 0};
        }
        return buildRows(sections, cols);
    }, [results, sections, cols]);

    // при смене запроса — к началу результатов
    useLayoutEffect(() => {
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
        setViewport((v) => (v.top === 0 ? v : {...v, top: 0}));
        setPinnedSlug(null);
    }, [query]);

    // видимые строки (+ запас), только их и рисуем
    const visibleRows = useMemo(() => {
        const {rows} = layout;
        const from = firstRowBelow(rows, viewport.top - OVERSCAN);
        // + BLOCK: внутри блока реальная прокрутка бывает до BLOCK ниже его начала
        const limit = viewport.top + BLOCK + viewport.height + OVERSCAN;
        const out = [];
        for (let i = from; i < rows.length && rows[i].top < limit; i++) out.push(rows[i]);
        return out;
    }, [layout, viewport]);

    // раздел, заголовок которого уже уехал наверх, — он и «прикреплён»
    const sectionAt = useCallback((y) => {
        const {headers} = layout;
        let current = headers[0];
        for (const h of headers) {
            if (h.top - 12 <= y) current = h;
        }
        return current;
    }, [layout]);

    const currentTab = active ?? sections[0]?.slug;
    const pinned = pinnedSlug ? layout.headers.find((h) => h.slug === pinnedSlug) : null;

    const jumpTo = (slug) => {
        setActive(slug);
        // мгновенно, как в панели Windows
        const scroll = () => {
            const body = bodyRef.current;
            const header = buildRows(sections, cols).headers.find((h) => h.slug === slug);
            if (body && header) body.scrollTop = header.top;
        };
        if (!results) {
            scroll();
            return;
        }
        // был поиск — ждём, пока вместо результатов снова появятся разделы
        setQuery("");
        requestAnimationFrame(scroll);
    };

    // При прокрутке React перерисовывает панель только когда что-то видимо
    // меняется: прокрутка перешла в новый блок, сменился прикреплённый
    // заголовок или активная вкладка. Остальные кадры — чистый скролл браузера.
    const onScroll = () => {
        if (scrollFrame.current) return;
        scrollFrame.current = requestAnimationFrame(() => {
            scrollFrame.current = 0;
            const body = bodyRef.current;
            if (!body) return;
            const top = body.scrollTop;
            const block = Math.floor(top / BLOCK) * BLOCK;
            setViewport((v) => (v.top === block ? v : {...v, top: block}));
            const section = sectionAt(top);
            const nextPinned = section && top > section.top ? section.slug : null;
            setPinnedSlug((prev) => (prev === nextPinned ? prev : nextPinned));
            if (results) return;
            let current = section?.slug;
            // докрутили до конца — последний (короткий) раздел наверх не доедет,
            // но смотрят именно на него
            if (top >= body.scrollHeight - body.clientHeight - 2) {
                current = layout.headers[layout.headers.length - 1]?.slug ?? current;
            }
            setActive((prev) => (prev === current ? prev : current));
        });
    };

    // Один обработчик на всю ленту вместо обработчиков на каждой кнопке.
    const cellFromEvent = (e) => e.target.closest?.(".emoji-cell");

    const onBodyMouseDown = (e) => {
        if (cellFromEvent(e)) e.preventDefault(); // курсор остаётся в поле ввода
    };

    const onBodyClick = (e) => {
        const cell = cellFromEvent(e);
        if (!cell) return;
        const emoji = cell.dataset.emoji;
        onSelect(emoji);
        rememberRecentEmoji(emoji);
    };

    const onBodyOver = (e) => {
        const cell = cellFromEvent(e);
        if (cell) previewSetter.current?.({emoji: cell.dataset.emoji, name: cell.title});
    };

    const handleClickAway = (event) => {
        if (!open) return;
        // клик по самой кнопке 😊 обрабатывает её onClick (переключение)
        if (anchorEl && anchorEl.contains(event.target)) return;
        onClose();
    };

    return (
        <Popper
            open={open}
            anchorEl={anchorEl}
            placement="top-start"
            className="emoji-picker-popper"
            keepMounted={hasOpened}
            transition
            modifiers={[
                {name: "offset", options: {offset: [-8, 14]}},
                {name: "preventOverflow", options: {padding: 8}},
            ]}
        >
            {({TransitionProps}) => (
                <DropTransition {...TransitionProps} className="emoji-picker-drop" exitAnimationName="fg-drop-up-clip-out">
                    <div className="emoji-picker-glass" aria-hidden="true"/>
                    <ClickAwayListener onClickAway={handleClickAway}>
                        <div
                            className="emoji-picker"
                            role="dialog"
                            aria-label="Emoji"
                            // Как у меню ☰: курсор побывал в панели и ушёл — закрываем
                            // (с небольшой задержкой, чтобы случайный выход за край не захлопывал).
                            onMouseEnter={() => clearTimeout(leaveTimer.current)}
                            onMouseLeave={() => {
                                if (!open) return;
                                clearTimeout(leaveTimer.current);
                                leaveTimer.current = setTimeout(onClose, 600);
                            }}
                        >
                            <div className="emoji-picker-search">
                                <SearchIcon className="emoji-picker-search-icon"/>
                                <input
                                    type="text"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Search emoji"
                                    aria-label="Search emoji"
                                    autoComplete="off"
                                    spellCheck={false}
                                />
                                {query && (
                                    <button
                                        type="button"
                                        className="emoji-picker-clear"
                                        aria-label="Clear search"
                                        onClick={() => setQuery("")}
                                    >
                                        <CloseIcon/>
                                    </button>
                                )}
                            </div>

                            <div className="emoji-picker-tabs" role="tablist" aria-label="Emoji categories">
                                {sections.map((s) => {
                                    const isActive = !results && currentTab === s.slug;
                                    return (
                                        <button
                                            type="button"
                                            role="tab"
                                            key={s.slug}
                                            aria-selected={isActive}
                                            className={`emoji-tab${isActive ? " is-active" : ""}`}
                                            title={s.label}
                                            aria-label={s.label}
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => jumpTo(s.slug)}
                                        >
                                            <Emoji emoji={s.icon}/>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="emoji-picker-list">
                                {/* заголовок текущего раздела, «прикреплённый» к верху ленты */}
                                {pinned && (
                                    <div className="emoji-section-title is-pinned" aria-hidden="true">{pinned.label}</div>
                                )}
                                <div
                                    className="emoji-picker-body"
                                    ref={bodyRef}
                                    onScroll={onScroll}
                                    onMouseDown={onBodyMouseDown}
                                    onClick={onBodyClick}
                                    onMouseOver={onBodyOver}
                                >
                                    {loadError ? (
                                        <div className="emoji-picker-state">
                                            Couldn't load emoji.
                                            <button type="button" className="emoji-picker-retry" onClick={() => setAttempt((n) => n + 1)}>
                                                Try again
                                            </button>
                                        </div>
                                    ) : !groups || (needsLocales && !results?.length) ? (
                                        <div className="emoji-picker-state">Loading…</div>
                                    ) : results && !results.length ? (
                                        <div className="emoji-picker-state">
                                            <span className="emoji-picker-state-icon"><Emoji emoji="🔍"/></span>
                                            Nothing found for “{query.trim()}”
                                        </div>
                                    ) : (
                                        <div className="emoji-virtual" style={{height: layout.height}}>
                                            {visibleRows.map((row) => (
                                                <EmojiRow key={row.key} row={row} cols={cols} cellW={cellW} atlas={atlas}/>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <PreviewFooter setterRef={previewSetter}/>
                        </div>
                    </ClickAwayListener>
                </DropTransition>
            )}
        </Popper>
    );
}
