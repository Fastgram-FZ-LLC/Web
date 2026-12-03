import "./css/main-container.css";
import EmojiPicker, {preloadEmojiPicker} from "./EmojiPicker";
import {Fragment, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback} from "react";
import MenuIcon from "@mui/icons-material/Menu";
import IconButton from "@mui/material/IconButton";
import SearchIcon from "@mui/icons-material/Search";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import ProfileMenu from "./ProfileMenu";
import QuickMenu from "./QuickMenu";
import {ACCOUNT_UPDATED_EVENT} from "./AccountMenu";
import useGlassSpotlight from "./useGlassSpotlight";
import useSwipeBack from "./useSwipeBack";
import {getTimeOfDay} from "../utils/TimeMgr";
import {debounce} from "lodash";
import {
    SearchHint,
    SearchLoading,
    SearchNotFound,
    SearchResults,
} from "./components/Search";
import {useNavigate} from "react-router-dom";
import dbmgr from "../utils/IDB";
import ChatMenuIcon from '@mui/icons-material/MoreVert';
import CallIcon from '@mui/icons-material/CallOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import NotificationIcon from '@mui/icons-material/NotificationsNone';
import EmojiIcon from '@mui/icons-material/SentimentSatisfiedAltRounded';
import SendIcon from '@mui/icons-material/SendRounded';
import MicIcon from '@mui/icons-material/MicRounded';
import ScrollDownIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import ChatBubbleIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import {sendWS, subscribeWS, onWS, isSessionReady} from "../utils/Websocket";
import {takeChatCache, writeChatCache} from "../utils/ChatCache";
import {avatarSrc} from "../utils/Avatars";
import Swal from 'sweetalert2';

export const current_chat_super_id  = { id: null };
let unreadChats = [];
const NO_MESSAGES = [];
// после ответа сервера на отправку ждём событие о сообщении столько, потом перезапрашиваем
const SENT_SYNC_MS = 1500;
// сколько сообщений рисовать при открытии чата и добавлять при прокрутке вверх
const RENDER_STEP = 50;
const GROW_THRESHOLD_PX = 400;
// Просим сервер отдавать по частям: чаты — без аватарок (они следом пачками),
// сообщения — по чату и без содержимого фото/голосовых (веб показывает текст).
const CHATS_REQUEST = {stream: true};
const MESSAGES_REQUEST = {stream: true, without_media: true};
const DATA_RETRY_MS = 6000; // нет ответа на запрос чатов/сообщений — переспрашиваем
const DATA_RETRY_LIMIT = 3;

// Ключ сообщения — чтобы одно и то же сообщение (например, пришедшее и
// событием, и в общем списке) не показывалось дважды.
function messageKey(m) {
    const id = m?.id ?? m?.message_id ?? m?.info?.id;
    if (id != null) return `id:${id}`;
    return `${m?.chat?.id}|${m?.user_data?.from_user?.id}|${m?.info?.sent_at}|${m?.contents?.text ?? ""}`;
}

function scrollChatToEnd() {
    setTimeout(() => {
        const chatContent = document.getElementById("ChatContent");
        if (chatContent) chatContent.scrollTop = chatContent.scrollHeight;
    }, 100);
}

export function ChatsNotFound() {
    return (
        <div className="search-info-block" style={{marginTop: "20px"}}>
            <div style={{fontSize: "40px", marginBottom: "10px"}}>✍️</div>
            <h2 style={{color: "#ffffff"}}>No chats</h2>
            <p style={{color: "#aaaaaa"}}>
                Try finding the first chat in the search and send a message.
            </p>
        </div>
    );
}

// Ширина сайдбара: тянется мышью за правую границу, запоминается между запусками.
const SIDEBAR_WIDTH_KEY = "fg-sidebar-width";

// Компактный режим: если сузить сайдбар ниже порога, он схлопывается
// до колонки аватарок (без имён и сообщений), как в Telegram.
const SIDEBAR_COMPACT_WIDTH = 84;
const SIDEBAR_COMPACT_THRESHOLD = 200;
const COMPACT_SEARCH_HINT = "Widen the sidebar to use search";

// Телефонная раскладка (одна панель на весь экран) — та же граница, что в CSS.
const MOBILE_QUERY = "(max-width: 768px)";
const isMobileViewport = () => window.matchMedia(MOBILE_QUERY).matches;
// длительность перехода между списком и чатом на телефоне (= CSS --fg-slide-ms)
const MOBILE_SLIDE_MS = 380;

function getSidebarMinWidth() {
    return Math.min(Math.max(260, window.innerWidth * 0.2), window.innerWidth * 0.5);
}

function getSidebarMaxWidth() {
    return window.innerWidth * 0.5;
}

function isCompactSidebarWidth(width) {
    return width < SIDEBAR_COMPACT_THRESHOLD;
}

// Узкая ширина «прилипает» к компактной, обычная — в пределах min…max.
function clampSidebarWidth(width) {
    if (isCompactSidebarWidth(width)) return SIDEBAR_COMPACT_WIDTH;
    return Math.min(Math.max(width, getSidebarMinWidth()), getSidebarMaxWidth());
}

// Ширина по умолчанию (её же восстанавливает двойной клик по полосе ресайза).
function getDefaultSidebarWidth() {
    return clampSidebarWidth(window.innerWidth * 0.25);
}

function getInitialSidebarWidth() {
    let saved = NaN;
    try {
        saved = parseFloat(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    } catch (e) {
        // нет доступа к localStorage — берём ширину по умолчанию
    }
    return Number.isFinite(saved) ? clampSidebarWidth(saved) : getDefaultSidebarWidth();
}

function readStoredAccount() {
    try {
        return JSON.parse(localStorage.getItem("DC1-USR-ACC")) || {};
    } catch (e) {
        return {};
    }
}

export default function MainContainer({setPage}) {
    const [openUserMenu, setOpenUserMenu] = useState(false);
    const [myAccount, setMyAccount] = useState(readStoredAccount);
    // Профиль поменяли в настройках (Account) — обновляем аватарку и имя везде.
    useEffect(() => {
        const onAccountUpdated = () => setMyAccount(readStoredAccount());
        window.addEventListener(ACCOUNT_UPDATED_EVENT, onAccountUpdated);
        return () => window.removeEventListener(ACCOUNT_UPDATED_EVENT, onAccountUpdated);
    }, []);
    const [search, setSearch] = useState("");
    const [searchData, setSearchData] = useState(null);
    const [searchIsLoading, setSearchIsLoading] = useState(false);
    const [selectedChat, setSelectedChat] = useState(null);
    const isChatOpen = Boolean(selectedChat && window.location.hash === "#" + selectedChat);

    // Узор-«обои» показываем только внутри открытого чата (см. pattern-background.css).
    useEffect(() => {
        document.documentElement.classList.toggle("fg-chat-open", isChatOpen);
    }, [isChatOpen]);
    useEffect(() => () => document.documentElement.classList.remove("fg-chat-open"), []);
    const [showSidebar, setShowSidebar] = useState(true);
    const navigate = useNavigate();
    const [currChatProfile, setCurrChatProfile] = useState(null);
    const [message, setMessage] = useState("");
    // Панель смайликов и место курсора в поле ввода — туда вставляем смайлик.
    const [emojiAnchor, setEmojiAnchor] = useState(null);
    const messageInputRef = useRef(null);
    const messageSelectionRef = useRef(null);
    const pendingCaretRef = useRef(null);
    const latestMessageRef = useRef("");
    // высота поля ввода → --fg-composer-h: лента оставляет под ним место,
    // а размытая полоса снизу его закрывает (поле растёт с многострочным текстом)
    const chatViewportRef = useRef(null);
    const composerRef = useRef(null);
    useLayoutEffect(() => {
        const viewport = chatViewportRef.current;
        const composer = composerRef.current;
        if (!viewport || !composer) return undefined;
        const content = document.getElementById("ChatContent");
        let prev = 0;
        const update = () => {
            const h = composer.offsetHeight;
            if (h === prev) return;
            // лента была прокручена до низа — после роста поля остаёмся внизу
            const atBottom = content && content.scrollHeight - content.scrollTop - content.clientHeight < 8;
            prev = h;
            viewport.style.setProperty("--fg-composer-h", h + "px");
            if (atBottom) content.scrollTop = content.scrollHeight;
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(composer);
        return () => observer.disconnect();
    }, [selectedChat]);
    const [isMessageSent, setIsMessageSent] = useState(false);
    // id переписки (chat_id) открытого чата; сами сообщения берутся из общего
    // списка — поэтому они появляются, как только он загрузился
    const [currentChatId, setCurrentChatId] = useState(null);
    const [userChats, setUserChats] = useState([]);
    const [GeneralChatId, setGeneralChatId] = useState(null);
    const [size, setSize] = useState(() => ({
        width: getInitialSidebarWidth(),
        height: window.innerHeight,
    }));
    const [isSidebarResizing, setIsSidebarResizing] = useState(false);
    const [isSidebarSnapping, setIsSidebarSnapping] = useState(false);
    // Подсказка сверху по центру (сжатый сайдбар, «ссылка скопирована» и т.п.).
    const [topHint, setTopHint] = useState({text: "", visible: false});
    const snapTimerRef = useRef(null);
    const hintTimerRef = useRef(null);
    // Телефон или компьютер — состояние, а не window.innerWidth в разметке:
    // при повороте экрана и изменении окна раскладка перестраивается сразу.
    const [isMobile, setIsMobile] = useState(isMobileViewport);
    const selectedChatRef = useRef(selectedChat);
    selectedChatRef.current = selectedChat;
    const isSidebarCompact = !isMobile && isCompactSidebarWidth(size.width);

    // Переход между обычным и компактным режимом — короткая анимация ширины.
    const snapSidebarTo = (width) => {
        setIsSidebarSnapping(true);
        clearTimeout(snapTimerRef.current);
        snapTimerRef.current = setTimeout(() => setIsSidebarSnapping(false), 220);
        setSize({width, height: window.innerHeight});
    };

    // Тянем правую границу сайдбара. Как только ширина перешла порог,
    // сайдбар сам «защёлкивается»: в компактный режим (колонка аватарок)
    // или обратно в обычный — не дожидаясь, пока отпустят мышь.
    const handleSidebarResizeStart = (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const handle = event.currentTarget;
        handle.setPointerCapture?.(event.pointerId);
        setIsSidebarResizing(true);
        document.body.classList.add("is-resizing-sidebar");

        let currentWidth = size.width;
        // С открытыми настройками схлопывать сайдбар нельзя: панель настроек
        // в колонку аватарок не помещается, поэтому упираемся в минимальную ширину.
        const allowCompact = !openUserMenu;

        const onMove = (e) => {
            const pointerX = e.clientX;
            const wasCompact = isCompactSidebarWidth(currentWidth);
            const willBeCompact = allowCompact && pointerX < SIDEBAR_COMPACT_THRESHOLD;
            const next = willBeCompact
                ? SIDEBAR_COMPACT_WIDTH
                : Math.min(Math.max(pointerX, getSidebarMinWidth()), getSidebarMaxWidth());
            if (next === currentWidth) return;
            currentWidth = next;
            if (wasCompact !== willBeCompact) {
                snapSidebarTo(next);
            } else {
                setSize({width: next, height: window.innerHeight});
            }
        };

        const onUp = () => {
            handle.removeEventListener("pointermove", onMove);
            handle.removeEventListener("pointerup", onUp);
            handle.removeEventListener("pointercancel", onUp);
            setIsSidebarResizing(false);
            document.body.classList.remove("is-resizing-sidebar");
            try {
                localStorage.setItem(SIDEBAR_WIDTH_KEY, String(currentWidth));
            } catch (err) {
                // без localStorage просто не запоминаем ширину
            }
        };

        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", onUp);
        handle.addEventListener("pointercancel", onUp);
    };

    // Двойной клик по полосе — вернуть ширину по умолчанию и забыть сохранённую.
    // Стеклянные блоки подсвечиваются вокруг курсора.
    useGlassSpotlight();

    // Быстрое меню (☰): новый чат, приглашение, настройки.
    const [quickMenuOpen, setQuickMenuOpen] = useState(false);
    const menuButtonRef = useRef(null);

    // Чат начинается с поиска собеседника — ставим курсор в поиск
    // (из компактного режима сначала разворачиваем сайдбар).
    const handleCreateChat = () => {
        const focusSearch = () => document.getElementById("ChatSearch")?.focus();
        if (isSidebarCompact) {
            snapSidebarTo(getDefaultSidebarWidth());
            setTimeout(focusSearch, 250);
        } else {
            focusSearch();
        }
    };

    const handleInviteFriend = async () => {
        const link = window.location.origin;
        try {
            await navigator.clipboard.writeText(link);
            showTopHint("Invite link copied");
        } catch (e) {
            showTopHint(`Invite link: ${link}`, 5000);
        }
    };

    // Настройки занимают весь сайдбар — из компактного режима сначала разворачиваем его.
    const handleOpenSettings = () => {
        if (isSidebarCompact) snapSidebarTo(getDefaultSidebarWidth());
        setOpenUserMenu(true);
    };

    // Если настройки всё же открылись при схлопнутом сайдбаре — разворачиваем его.
    useEffect(() => {
        if (openUserMenu && isSidebarCompact) snapSidebarTo(getDefaultSidebarWidth());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openUserMenu, isSidebarCompact]);

    const handleSidebarResizeReset = () => {
        snapSidebarTo(getDefaultSidebarWidth());
        try {
            localStorage.removeItem(SIDEBAR_WIDTH_KEY);
        } catch (err) {
            // без localStorage просто нечего забывать
        }
    };

    // В компактном режиме поиска нет совсем (даже лупы). При переходе в него
    // сверху по центру экрана на пару секунд всплывает подсказка, как вернуть поиск.
    const showTopHint = (text, ms = 2500) => {
        setTopHint({text, visible: true});
        clearTimeout(hintTimerRef.current);
        hintTimerRef.current = setTimeout(() => setTopHint((h) => ({...h, visible: false})), ms);
    };

    const hideTopHint = () => {
        clearTimeout(hintTimerRef.current);
        setTopHint((h) => ({...h, visible: false}));
    };

    const wasCompactRef = useRef(isSidebarCompact);
    useEffect(() => {
        if (isSidebarCompact && !wasCompactRef.current) {
            showTopHint(COMPACT_SEARCH_HINT, 3500);
        }
        if (!isSidebarCompact) {
            setTopHint((h) => (h.text === COMPACT_SEARCH_HINT ? {...h, visible: false} : h));
        }
        wasCompactRef.current = isSidebarCompact;
    }, [isSidebarCompact]);

    useEffect(() => () => {
        clearTimeout(snapTimerRef.current);
        clearTimeout(hintTimerRef.current);
    }, []);
    const [userMessages, setUserMessages] = useState([]);
    // Отправленные, но ещё не подтверждённые сервером сообщения: показываются
    // сразу, пока сервер не пришлёт их обратно (событие или get_messages).
    const [pendingMessages, setPendingMessages] = useState([]);
    const searchRequestId = useRef(0);


    // Resize sidebar
    useEffect(() => {
        const onResize = () => {
            // Ширину, выбранную пользователем (сохранённую), каждый раз заново
            // подгоняем под новые границы окна — не от уже ужатой: иначе после
            // сужения окна до телефона сайдбар так и остался бы колонкой аватарок.
            // На телефоне сайдбар во весь экран — ширину не трогаем.
            setSize((prev) => ({
                width: isMobileViewport() ? prev.width : getInitialSidebarWidth(),
                height: window.innerHeight,
            }));
        };
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    // Переход между раскладками: на компьютере сайдбар виден всегда, а на
    // телефоне открытый чат остаётся на экране (сайдбар прячется).
    useEffect(() => {
        const query = window.matchMedia(MOBILE_QUERY);
        const onChange = () => {
            const mobile = query.matches;
            setIsMobile(mobile);
            if (!mobile) setShowSidebar(true);
            else if (selectedChatRef.current) setShowSidebar(false);
        };
        query.addEventListener("change", onChange);
        return () => query.removeEventListener("change", onChange);
    }, []);

    // Открыть чат (из списка и из поиска). На телефоне экран чата въезжает
    // справа поверх списка; назад к списку — стрелкой в шапке чата.
    const closeChatTimer = useRef(0);
    const openChat = useCallback((chatId, conversationId) => {
        clearTimeout(closeChatTimer.current);
        setSelectedChat(chatId);
        if (conversationId !== undefined) {
            current_chat_super_id.id = conversationId;
            setCurrentChatId(conversationId);
        }
        if (isMobileViewport()) setShowSidebar(false);
    }, []);
    useEffect(() => () => clearTimeout(closeChatTimer.current), []);

    // Show sidebar on mobile
    function handleShowSidebar() {
        setShowSidebar(true);
        clearTimeout(closeChatTimer.current);
        if (isMobileViewport()) {
            // чат уезжает вправо — закрываем его, когда он уже скрылся,
            // чтобы во время перехода не мелькал пустой экран
            closeChatTimer.current = setTimeout(() => setSelectedChat(null), MOBILE_SLIDE_MS);
        } else {
            setSelectedChat(null);
        }
    }

    // Телефон: свайп вправо по открытому чату — назад к списку
    useSwipeBack(isMobile && !showSidebar, handleShowSidebar);

    // Debounced search
    const debouncedSearch = useMemo(
        () =>
            debounce((value) => {
                const trimmed = value.trim();

                if (trimmed.length < 3) {
                    setSearchData(null);
                    setSearchIsLoading(false);
                    return;
                }

                setSearchIsLoading(true);
                searchRequestId.current += 1;
                const currentRequestId = searchRequestId.current;

                sendWS({
                    type: "search",
                    query: trimmed,
                    request_id: currentRequestId,
                    token: localStorage.getItem("DC1-DEVICE-TOKEN")
                });
            }, 700),
        []
    );

    // Cancel debounce on unmount
    useEffect(() => {
        return () => {
            debouncedSearch.cancel();
        };
    }, [debouncedSearch]);

    // Fetch chat profile
    useEffect(() => {
        async function fetchProfile() {
            if (selectedChat && !currChatProfile) {
                const profile = await dbmgr("acc1", "users", "get", {key: selectedChat});
                setCurrChatProfile(profile);
            }
        }

        fetchProfile();
    }, [selectedChat, currChatProfile]);


    const closeEmojiPicker = useCallback(() => setEmojiAnchor(null), []);

    // Кнопка «вниз» над кнопкой отправки: появляется, когда начали листать
    // вверх, и прячется, когда снова оказались у последних сообщений.
    const [showScrollDown, setShowScrollDown] = useState(false);
    useEffect(() => {
        setShowScrollDown(false);
        const content = document.getElementById("ChatContent");
        if (!selectedChat || !content) return undefined;
        let lastTop = content.scrollTop;
        let frame = 0;
        const onScroll = () => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                const top = content.scrollTop;
                const fromBottom = content.scrollHeight - top - content.clientHeight;
                if (fromBottom < 80) setShowScrollDown(false);
                else if (top < lastTop - 2) setShowScrollDown(true);
                lastTop = top;
            });
        };
        content.addEventListener("scroll", onScroll, {passive: true});
        return () => {
            cancelAnimationFrame(frame);
            content.removeEventListener("scroll", onScroll);
        };
    }, [selectedChat]);

    const scrollChatToBottom = () => {
        const content = document.getElementById("ChatContent");
        content?.scrollTo({top: content.scrollHeight, behavior: "smooth"});
    };

    // Открыт чат — когда браузер освободится, заранее готовим панель смайликов,
    // чтобы она открывалась сразу (наведение на 😊 тоже запускает подготовку).
    useEffect(() => {
        if (!selectedChat) return undefined;
        if (window.requestIdleCallback) {
            const id = window.requestIdleCallback(preloadEmojiPicker, {timeout: 4000});
            return () => window.cancelIdleCallback(id);
        }
        const timer = setTimeout(preloadEmojiPicker, 1500);
        return () => clearTimeout(timer);
    }, [selectedChat]);

    // другой чат — панель смайликов закрываем (её кнопка монтируется заново)
    useEffect(() => {
        setEmojiAnchor(null);
        messageSelectionRef.current = null;
    }, [selectedChat]);

    // Вставляет смайлик туда, где стоит курсор (или заменяет выделение).
    // Если фокус сейчас не в поле (ищут смайлик в поиске) — в последнее
    // запомненное место; фокус при этом не перехватываем.
    const insertEmoji = useCallback((emoji) => {
        const input = messageInputRef.current;
        const isFocused = input && document.activeElement === input;
        // текст и курсор берём из ref-ов, а не из отрисованного поля: если два
        // клика пришли раньше, чем React обновил поле, второй продолжит от первого
        const text = latestMessageRef.current;
        const pending = pendingCaretRef.current;
        const saved = messageSelectionRef.current;
        const start = Math.min(pending ?? (isFocused ? input.selectionStart : saved?.start ?? text.length), text.length);
        const end = Math.max(start, Math.min(pending ?? (isFocused ? input.selectionEnd : saved?.end ?? text.length), text.length));
        const next = text.slice(0, start) + emoji + text.slice(end);
        const caret = start + emoji.length;
        latestMessageRef.current = next;
        messageSelectionRef.current = {start: caret, end: caret};
        // курсор — сразу после смайлика (ставит layout-эффект ниже)
        pendingCaretRef.current = isFocused ? caret : null;
        setMessage(next);
    }, []);

    // React, подменяя значение поля, уводит курсор в конец — возвращаем его
    // сразу после обновления, до следующего клика (иначе быстрые клики по
    // смайликам вставляли бы их в конец).
    useLayoutEffect(() => {
        latestMessageRef.current = message;
        const caret = pendingCaretRef.current;
        if (caret == null) return;
        pendingCaretRef.current = null;
        messageInputRef.current?.setSelectionRange(caret, caret);
    }, [message]);

    const hasMessageText = message.trim().length > 0;

    // Send message
    function sendMessage() {
        if (message.trim().length > 0 && selectedChat) {
            const fromId = parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id || 0);
            const chatId = parseInt(selectedChat);
            const sentAt = Math.floor(Date.now() / 1000);
            // сразу показываем сообщение в ленте (с часиками), не дожидаясь сервера
            const clientMessageId = `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
            setPendingMessages((prev) => [...prev, {
                local_id: clientMessageId,
                client_message_id: clientMessageId,
                pending: true,
                // в ленте сообщения разложены по id переписки (не собеседника)
                chat: {id: currentChatId},
                user_data: {from_user: {id: fromId}},
                info: {sent_at: sentAt},
                contents: {text: message},
            }]);
            scrollChatToEnd();
            const text = message;
            // токен берём в момент отправки: пока сессия подтверждается, он может смениться
            const send = () => sendWS({
                type: "send-message",
                message: {
                    text,
                    client_message_id: clientMessageId,
                    from_user: {id: fromId},
                    chat: {id: chatId},
                    is_deleted: false,
                    datetime: sentAt
                },
                token: localStorage.getItem("DC1-DEVICE-TOKEN")
            });
            if (isSessionReady()) send();
            else window.addEventListener("fg:session-ready", send, {once: true});

            setMessage("");
        }
    }

    // ===== Чаты и сообщения =====
    // Сначала показываем сохранённые (кэш — мгновенно), затем свежие с
    // сервера. Чаты, сообщения и подписка на события запрашиваются разом, как
    // только сессия готова, и заново после каждого переподключения. Ответ
    // потерялся — через DATA_RETRY_MS переспрашиваем.
    const currentChatIdRef = useRef(currentChatId);
    currentChatIdRef.current = currentChatId;
    const pendingRef = useRef(pendingMessages);
    pendingRef.current = pendingMessages;

    // Как только сообщение пришло с сервера — убираем его временную копию.
    useEffect(() => {
        if (pendingMessages.length === 0) return;
        const left = userMessages.slice();
        const remaining = pendingMessages.filter((p) => {
            if (p.failed) return true;
            let i = left.findIndex((m) => m?.client_message_id && m.client_message_id === p.client_message_id);
            if (i === -1) i = left.findIndex((m) =>
                m?.chat?.id === p.chat.id
                && m?.user_data?.from_user?.id === p.user_data.from_user.id
                && (m?.contents?.text ?? "") === p.contents.text
                && Math.abs((m?.info?.sent_at ?? 0) - p.info.sent_at) < 300);
            if (i === -1) return true;
            left.splice(i, 1);
            return false;
        });
        if (remaining.length !== pendingMessages.length) setPendingMessages(remaining);
    }, [userMessages, pendingMessages]);
    const serverDataRef = useRef({chats: false, messages: false});

    useEffect(() => {
        let alive = true;
        const waiting = {chats: false, messages: false};
        let attempts = 0;
        let retryTimer = 0;
        const request = (type, extra) =>
            sendWS({type, token: localStorage.getItem("DC1-DEVICE-TOKEN"), ...extra});

        takeChatCache().then((cache) => {
            if (!alive || !cache) return;
            if (!serverDataRef.current.chats && Array.isArray(cache.chats)) setUserChats(cache.chats);
            if (!serverDataRef.current.messages && Array.isArray(cache.messages)) setUserMessages(cache.messages);
        });

        // Список чатов приходит сразу без аватарок (has_avatar), сами аватарки —
        // следом пачками chat_avatars. Пока их нет — оставляем прежние (из кэша).
        const offChats = onWS("get_chats", (payload) => {
            if (!payload.is_ok) return;
            waiting.chats = false;
            serverDataRef.current.chats = true;
            const chats = payload['chats'] ?? [];
            setUserChats((prev) => {
                const oldAvatars = new Map(prev.map((c) => [c.chat_id, c.avatar_base64]));
                return chats.map((c) => (c.has_avatar && !c.avatar_base64 && oldAvatars.get(c.chat_id)
                    ? {...c, avatar_base64: oldAvatars.get(c.chat_id)}
                    : c));
            });
        });
        const offAvatars = onWS("chat_avatars", (payload) => {
            const avatars = payload['avatars'] || {};
            const pick = (c) => (c && avatars[c.chat_id] ? {...c, avatar_base64: avatars[c.chat_id]} : c);
            setUserChats((prev) => prev.map(pick));
            setCurrChatProfile(pick);
        });
        // Сообщения приходят по чату (get_messages_chunk) по мере готовности;
        // завершающий get_messages с streamed: true — без сообщений. Старый
        // сервер присылает всё одним get_messages.
        const offChunk = onWS("get_messages_chunk", (payload) => {
            if (!payload.is_ok) return;
            const chatId = payload['chat_id'];
            const chunk = payload['messages'] ?? [];
            const maxId = chunk.reduce((max, m) => Math.max(max, m.id ?? 0), 0);
            serverDataRef.current.messages = true;
            setUserMessages((prev) => [
                // этот чат заменяем свежими, кроме пришедших позже (новые события)
                ...prev.filter((m) => m?.chat?.id !== chatId || (m.id ?? 0) > maxId),
                ...chunk,
            ]);
        });
        const offMessages = onWS("get_messages", (payload) => {
            if (!payload.is_ok) return;
            waiting.messages = false;
            serverDataRef.current.messages = true;
            if (!payload['streamed']) setUserMessages(payload['messages'] ?? []);
        });
        // Ответ на отправку. Если сервер вернул само сообщение — сразу кладём
        // его в ленту; если нет и событие о нём не пришло быстро — перезапрашиваем
        // сообщения, чтобы отправленное не висело с часиками.
        let sentSyncTimer = 0;
        const offSent = onWS("send-message", (payload) => {
            if (!payload.is_ok) {
                // сервер отказал — помечаем самое старое неподтверждённое как ошибку
                setPendingMessages((prev) => {
                    const i = prev.findIndex((m) => m.pending && !m.failed);
                    if (i === -1) return prev;
                    const next = prev.slice();
                    next[i] = {...next[i], failed: true};
                    return next;
                });
                return;
            }
            const msg = payload['message'];
            if (msg && msg.chat && msg.contents) {
                const key = messageKey(msg);
                setUserMessages((prev) => (prev.some((m) => messageKey(m) === key) ? prev : [...prev, msg]));
            } else {
                clearTimeout(sentSyncTimer);
                sentSyncTimer = setTimeout(() => {
                    if (alive && pendingRef.current.some((m) => !m.failed)) request("get_messages", MESSAGES_REQUEST);
                }, SENT_SYNC_MS);
            }
            scrollChatToEnd();
        });
        // новые сообщения в реальном времени (свои с других устройств и чужие)
        const offEvents = onWS("event", (payload) => {
            const data = payload['event_data'];
            const type = data?.['type'];
            const msg = data?.['message'];
            if (!msg || (type !== "send_message" && type !== "receive_message")) return;
            const key = messageKey(msg);
            setUserMessages((prev) => (prev.some((m) => messageKey(m) === key) ? prev : [...prev, msg]));
            const isOpenChat = msg['chat']?.['id'] === currentChatIdRef.current;
            if (type === "receive_message" && !isOpenChat) unreadChats.push(msg['chat']?.['id']);
            if (isOpenChat || type === "send_message") scrollChatToEnd();
        });

        const retry = () => {
            if (!alive || !isSessionReady() || attempts >= DATA_RETRY_LIMIT) return;
            if (!waiting.chats && !waiting.messages) return;
            attempts += 1;
            if (waiting.chats) request("get_chats", CHATS_REQUEST);
            if (waiting.messages) request("get_messages", MESSAGES_REQUEST);
            retryTimer = setTimeout(retry, DATA_RETRY_MS);
        };

        const loadAll = () => {
            if (!alive || !isSessionReady()) return;
            clearTimeout(retryTimer);
            attempts = 0;
            waiting.chats = true;
            waiting.messages = true;
            request("get_chats", CHATS_REQUEST);
            request("get_messages", MESSAGES_REQUEST);
            request("events_pool", {recent_count: 5});
            retryTimer = setTimeout(retry, DATA_RETRY_MS);
        };

        loadAll();
        // сессия (вновь) готова — после переподключения WebSocket
        window.addEventListener("fg:session-ready", loadAll);

        return () => {
            alive = false;
            clearTimeout(retryTimer);
            clearTimeout(sentSyncTimer);
            window.removeEventListener("fg:session-ready", loadAll);
            offChats();
            offAvatars();
            offChunk();
            offMessages();
            offSent();
            offEvents();
        };
    }, []);

    // свежие данные с сервера (и новые сообщения) — в кэш для следующего запуска
    useEffect(() => {
        if (serverDataRef.current.chats) writeChatCache({chats: userChats});
    }, [userChats]);
    useEffect(() => {
        if (serverDataRef.current.messages) writeChatCache({messages: userMessages});
    }, [userMessages]);

    // Сообщения по перепискам и последнее сообщение каждой — считаем один раз
    // на изменение списка, а не для каждого чата при каждой перерисовке.
    const {messagesByChat, lastMessageByChat} = useMemo(() => {
        const byChat = new Map();
        const last = new Map();
        for (const m of userMessages) {
            const id = m?.chat?.id;
            if (id == null) continue;
            if (!byChat.has(id)) byChat.set(id, []);
            byChat.get(id).push(m);
            const prev = last.get(id);
            if (!prev || (m.info?.sent_at ?? 0) >= (prev.info?.sent_at ?? 0)) last.set(id, m);
        }
        return {messagesByChat: byChat, lastMessageByChat: last};
    }, [userMessages]);
    const currChatMessages = useMemo(() => {
        const server = messagesByChat.get(currentChatId) ?? NO_MESSAGES;
        const mine = pendingMessages.filter((m) => m.chat.id === currentChatId);
        return mine.length ? [...server, ...mine] : server;
    }, [messagesByChat, pendingMessages, currentChatId]);

    // В ленте рисуем только последние сообщения, а более ранние добавляем
    // пачками, когда долистали почти до верха. У каждого пузыря размытие фона
    // (backdrop-filter): сотни таких слоёв разом видеокарта собирает секундами —
    // отсюда было подвисание при открытии длинной переписки.
    const [renderWindow, setRenderWindow] = useState({chatId: null, count: RENDER_STEP});
    const renderCount = renderWindow.chatId === currentChatId ? renderWindow.count : RENDER_STEP;
    const visibleMessages = useMemo(
        () => (currChatMessages.length > renderCount ? currChatMessages.slice(-renderCount) : currChatMessages),
        [currChatMessages, renderCount]
    );
    const hasHiddenMessages = currChatMessages.length > renderCount;
    const growAnchorRef = useRef(null); // {height, top} — чтобы после добавления остаться на месте

    useEffect(() => {
        const content = document.getElementById("ChatContent");
        if (!content || !hasHiddenMessages) return undefined;
        const onScroll = () => {
            if (content.scrollTop > GROW_THRESHOLD_PX || growAnchorRef.current) return;
            growAnchorRef.current = {height: content.scrollHeight, top: content.scrollTop};
            setRenderWindow({chatId: currentChatId, count: renderCount + RENDER_STEP});
        };
        content.addEventListener("scroll", onScroll, {passive: true});
        return () => content.removeEventListener("scroll", onScroll);
    }, [hasHiddenMessages, currentChatId, renderCount]);

    // ранние сообщения добавились сверху — сдвигаем прокрутку на их высоту
    useLayoutEffect(() => {
        const anchor = growAnchorRef.current;
        if (!anchor) return;
        growAnchorRef.current = null;
        const content = document.getElementById("ChatContent");
        if (content) content.scrollTop = anchor.top + (content.scrollHeight - anchor.height);
    }, [renderCount]);
    // Search subscription
    useEffect(() => {
        const unsub = subscribeWS("search", (payload) => {
            // Игнорируем старые запросы

            setSearchIsLoading(false);

            if (payload.is_ok) {
                const dataArray = Object.values(payload.items || {}); // превращаем объект в массив
                setSearchData({is_ok: true, data: dataArray});
            } else {
                setSearchData({is_ok: false, data: payload.error});
            }
        });

        return () => unsub();
    }, [search]);

    function sendSearchQuery(query) {
        searchRequestId.current++;
        sendWS({
            type: "search",
            query: query.trim(),
            request_id: searchRequestId.current,
            token: localStorage.getItem("DC1-DEVICE-TOKEN")
        });
    }

    //
    // function getLastMessage(messages, chatId) {
    //     const filtered = messages.filter(msg => msg.chat?.id === chatId);
    //
    //     if (filtered.length === 0) return null;
    //
    //     return filtered.reduce((latest, msg) => {
    //         const ts = msg.info?.send_timestamp ?? msg.info?.sent_at ?? 0;
    //         const latestTs = latest.info?.send_timestamp ?? latest.info?.sent_at ?? 0;
    //         return ts > latestTs ? msg : latest;
    //     });
    // }

    function getLastMessage(chatId) {
        return lastMessageByChat.get(chatId) ?? null;
    }



    useEffect(() => {
        const unsubUnkErrors = subscribeWS("null", (payload) => {
            if (!payload.is_ok) {

                Swal.fire({
                    title: 'Fastgram',
                    text: payload['error'],
                    icon: 'error',
                    showCancelButton: false,
                    confirmButtonText: 'OK',
                    allowOutsideClick: false,
                    allowEscapeKey: false,
                    allowEnterKey: true,
                    backdrop: true,
                }).then((result) => {
                });


            }
        });
        return unsubUnkErrors;
    }, []);

    function processMessageToChatList(message, other_name) {
        if (!message) return "No messages";

        let sender = "You";
        let msg = "Message";

        if (message.user_data?.from_user) {
            const fromId = message.user_data.from_user.id;
            if (parseInt(fromId) === parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id) || 0) {
                sender = "You";
            } else if (other_name) {
                sender = "";
            } else {
                sender = "Unknown";
            }

            // Определяем текст
            if (message.contents?.text) {
                msg = message.contents.text;
            } else if (message.contents?.photo) {
                msg = "Photo";
            } else if (message.contents?.video) {
                msg = "Video";
            } else if (message.contents?.audio) {
                msg = "Audio";
            } else if (message.contents?.document) {
                msg = "Document";
            }
        } else {
            return "Unknown message";
        }
        if (sender === "") {
            return `${msg}`;
        }
        return `${sender}: ${msg}`;
    }

    function formatDate(timestamp) {
        const now = new Date();
        const currentYear = new Date().getFullYear();
        const currentDay = now.getDate();        // день (1–31)
        const currentMonth = now.getMonth() + 1; // месяц (0–11 → +1)


        const date = new Date(timestamp * 1000); // UTC → локальное время
        const day = String(date.getDate()).padStart(2, '0');
        let month = String(date.getMonth() + 1).padStart(2, '0');
        let year = date.getFullYear();

        if (parseInt(currentDay) === parseInt(day) && parseInt(currentMonth) === parseInt(month) && parseInt(year) === parseInt(currentYear)) {
            return "Today";
        }
        switch (month) {
            case '01':
                month = 'January';
                break;
            case '02':
                month = 'February';
                break;
            case '03':
                month = 'March';
                break;
            case '04':
                month = 'April';
                break;
            case '05':
                month = 'May';
                break;
            case '06':
                month = 'June';
                break;
            case '07':
                month = 'July';
                break;
            case '08':
                month = 'August';
                break;
            case '09':
                month = 'September';
                break;
            case '10':
                month = 'October';
                break;
            case '11':
                month = 'November';
                break;
            case '12':
                month = 'December';
                break;
            default:
                break;
        }


        if (parseInt(year) !== parseInt(currentYear)) {
            year = `, ${year}`;
        } else {
            year = '';
        }


        return `${month} ${day}${year}`;

    }


    function removeFromUnread(num) {
        const index = unreadChats.indexOf(num); // ищем индекс числа
        if (index !== -1) {
            unreadChats.splice(index, 1); // удаляем элемент по индексу
        } else {
        }
    }

    function isChatInUnread(num) {
        if (unreadChats.indexOf(num) === -1) {
            return false;
        }
        return true;
    }

    return (
        <div id="main-container">
            <div
                className={`compact-search-hint${topHint.visible ? " is-visible" : ""}`}
                role="status"
                aria-live="polite"
            >
                {topHint.text}
            </div>
            {/* на телефоне сайдбар не убираем: он лишь уезжает под открытый чат,
                поэтому переход плавный, а поиск и прокрутка списка сохраняются */}
            <div
                    className={`sidebar-wrapper${isMobile && !showSidebar ? " is-mobile-behind" : ""}`}
                    style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: size.width,
                        height: "100%",
                        // Плавно только при «защёлкивании» в компактный режим и обратно;
                        // обычное перетаскивание идёт за мышью без задержки.
                        transition: isSidebarSnapping ? "width 0.2s ease" : "none",
                    }}
                >
                    <div
                        id="LeftSideBar"
                        className={isSidebarCompact ? "is-compact" : undefined}
                    >
                        <div id="LeftSideBarHead">
                            <IconButton
                                id="MenuButton"
                                ref={menuButtonRef}
                                aria-haspopup="menu"
                                aria-expanded={quickMenuOpen}
                                onClick={() => setQuickMenuOpen((v) => !v)}
                            >
                                <MenuIcon id="MenuIcon"/>
                            </IconButton>
                            <QuickMenu
                                anchorEl={menuButtonRef.current}
                                open={quickMenuOpen}
                                onClose={() => setQuickMenuOpen(false)}
                                onCreateChat={handleCreateChat}
                                onInviteFriend={handleInviteFriend}
                                onOpenSettings={handleOpenSettings}
                            />
                            <TextField
                                placeholder="Search chats or users"
                                variant="standard"
                                id="ChatSearch"
                                // id уходит на сам <input>; обёртке поля даём класс,
                                // чтобы она растягивалась вместе с сайдбаром.
                                className="chat-search"
                                value={search}
                                autoComplete="off"
                                sx={{
                                    input: {color: "white"},
                                    "& .MuiInput-underline:before": {borderBottomColor: "white"},
                                    "&:hover .MuiInput-underline:before": {borderBottomColor: "white !important"},
                                    "& .MuiInput-underline:after": {borderBottomColor: "white"},
                                    "& .MuiSvgIcon-root": {color: "white"},
                                    alignSelf: "center",
                                }}
                                onChange={(e) => {
                                    const value = e.target.value;
                                    setSearch(value);
                                    debouncedSearch(value);
                                    if (value.trim().length === 0) setSearchData(null);
                                }}
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchIcon/>
                                        </InputAdornment>
                                    ),
                                }}
                            />
                        </div>
                        <div id="ChatList">
                            {search ? (
                                <>
                                    {search.trim().length < 3 ? (
                                        <SearchHint/>
                                    ) : searchIsLoading ? (
                                        <SearchLoading/>
                                    ) : searchData?.is_ok && Object.keys(searchData.data).length > 0 ? (
                                        <SearchResults
                                            data={searchData.data}
                                            setSelectedChat={openChat}
                                            selectedChat={selectedChat}
                                            navigate={navigate}
                                            setCurrChatProfile={setCurrChatProfile}
                                            removeFromArray={removeFromUnread}
                                            isChatInUnread={isChatInUnread}
                                            processMessageToChatList={processMessageToChatList}
                                            getLastMessage={getLastMessage}
                                            setSearch={setSearch}
                                        />
                                    ) : (
                                        <SearchNotFound/>
                                    )}
                                </>
                            ) : (
                                userChats.length > 0 ? (
                                        userChats.map((chat) => (
                                            <div id="parent-chatlist-item-container" key={chat.user_id}>
                                                <div className={`search-result-item${selectedChat === chat.user_id ? " is-selected" : ""}`} style={{cursor: "pointer", width: "100%"}}
                                                     onClick={
                                                         async (event) => {
                                                             // setSelectedChat(Object.keys(data).find(key => data[key] === item));
                                                             // window.history.replaceState(null, "", `/a/#${Object.keys(data).find(key => data[key] === item)}`);
                                                             const chatId = chat.user_id; // вместо поиска ключа
                                                             if (chatId !== undefined) {
                                                                 openChat(chatId, chat.chat_id);
                                                                 setCurrChatProfile(chat)
                                                                 removeFromUnread(chat.chat_id);
                                                                 window.history.replaceState(null, "", `/a/#${chatId}`);
                                                                 setSearch("");
                                                                try {
                                                                    setTimeout(() => {
                                                                        const chatContent = document.getElementById("ChatContent");
                                                                        chatContent.scrollTop = chatContent?.scrollHeight;
                                                                    }, 100);
                                                                } catch (err) {}

                                                             } else {
                                                                 return
                                                             }

                                                             // setCurrChatProfile(item);
                                                             // await dbmgr('acc1', 'users', 'set', { key: Object.keys(data).find(key => data[key] === item), value: item });
                                                             await dbmgr('acc1', 'users', 'set', {
                                                                 key: chat.user_id,
                                                                 value: chat
                                                             });
                                                         }}>
                                                    <div className="chat-item-row" title={chat.name} style={{
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: "15px",
                                                        width: "100%",
                                                        flexDirection: "row"
                                                    }}>
                                                        <div className="chat-item-avatar">
                                                            <img
                                                                src={avatarSrc(chat)}
                                                                alt="UserPhoto"
                                                                className="user-avatar"
                                                            />
                                                            {/* В компактном режиме текста нет — непрочитанное
                                                                показываем точкой на аватарке. */}
                                                            {isChatInUnread(chat.chat_id) && <span className="chat-item-unread-dot"/>}
                                                        </div>
                                                        <div className="chat-item-text" style={{width: "100%", minWidth: 0}}>
                                                            <h2 style={{margin: 0, fontSize: "1.2rem", color: "#ffffff"}}>
                                                                {chat.name} {chat['is_verified'] &&
                                                                <img src="/verified.png" alt="Verified" id="VerifiedIcon"/>}

                                                            </h2>


                                                            <p style={{
                                                                color: "#aaa",
                                                                width: "100%"
                                                            }}>{processMessageToChatList(getLastMessage(chat.chat_id), chat.name)}
                                                                {isChatInUnread(chat.chat_id) && <span className="unread-badge"></span>}</p>
                                                        </div>
                                                    </div>

                                                </div>
                                            </div>
                                        ))
                                    ) :
                                    <ChatsNotFound/>
                            )}
                        </div>
                    </div>
                    <ProfileMenu
                        greeting={`Good ${getTimeOfDay()}`}
                        account={myAccount}
                        openUserMenu={openUserMenu}
                        setOpenUserMenu={setOpenUserMenu}
                        showTopHint={showTopHint}
                        hideTopHint={hideTopHint}
                    />
                    {!isMobile && (
                        <div
                            className={`sidebar-resize-handle${isSidebarResizing ? " is-active" : ""}`}
                            onPointerDown={handleSidebarResizeStart}
                            onDoubleClick={handleSidebarResizeReset}
                            title="Drag to resize, double-click to reset"
                            role="separator"
                            aria-orientation="vertical"
                            aria-label="Resize sidebar"
                        />
                    )}
                </div>

            <div
                id="ChatContainer"
                className={isMobile && showSidebar ? "is-mobile-hidden" : undefined}
                style={{
                    marginLeft: !isMobile && showSidebar ? size.width : 0,
                    width: isMobile ? undefined : `calc(100% - ${size.width}px)`,
                    // на телефоне переход задаёт CSS (въезд справа), здесь — только сайдбар компьютера
                    transition: isMobile ? undefined : isSidebarSnapping ? "margin-left 0.2s ease, width 0.2s ease" : "none",
                }}
            >
                {selectedChat && window.location.hash === "#" + selectedChat && (
                    <>
                        <div id="ChatHead">
                            {isMobile && !showSidebar && (
                                <IconButton className="chat-head-btn" onClick={handleShowSidebar} aria-label="Back">
                                    <ArrowBackIcon/>
                                </IconButton>
                            )}
                            <div id="AvatarContainer">
                                <img
                                    src={avatarSrc(currChatProfile)}
                                    alt="UserPhoto"
                                    className="user-avatar"
                                />
                            </div>
                            <div id="ChatInfoContainer">
                                <h1 id="ChatTitle">
                                    {currChatProfile
                                        ? currChatProfile.name ? currChatProfile.name : `${currChatProfile.first_name}${currChatProfile.last_name ? ' ' + currChatProfile.last_name : ''}`
                                        : 'Unknown User'} {currChatProfile['is_verified'] &&
                                    <img src="/verified.png" alt="Verified" id="VerifiedIcon"/>}
                                </h1>
                                <span
                                    id="ChatStatus"
                                    className={String(currChatProfile?.status ?? '').toLowerCase() === 'online' ? 'is-online' : undefined}
                                >
                                    {currChatProfile?.status ?? 'Offline'}
                                </span>
                            </div>
                            <div id='RightChatMenu'>
                                <IconButton className="chat-head-btn" aria-label="Notifications"><NotificationIcon/></IconButton>
                                <IconButton className="chat-head-btn" aria-label="Call"><CallIcon/></IconButton>
                                <IconButton className="chat-head-btn" aria-label="Search in chat"><SearchIcon/></IconButton>
                                <IconButton className="chat-head-btn" aria-label="More"><ChatMenuIcon/></IconButton>
                            </div>
                        </div>
                    </>
                )}
                {/* Лента и поле ввода в одной обёртке: сообщения уезжают под поле, а
                    у поля — размытая полоса (см. .chat-edge-blur). */}
                <div id="ChatViewport" ref={chatViewportRef}>
                <div id="ChatContent">
                    {selectedChat && window.location.hash === "#" + selectedChat ? (
                        currChatMessages.length > 0
                            // Сообщения сгруппированы по дням: дата дня закреплена (sticky) вверху
                            // своей группы и уезжает вместе с ней, когда при прокрутке начинается
                            // другой день, — так наверху всегда дата видимых сообщений.
                            ? groupMessagesByDay(visibleMessages, formatDate).map(({day, entries}) => (
                                <section className="chat-day" key={day}>
                                    <span id="DateSpan" className="chat-day-date">{day}</span>
                                    {entries.map(({item, idx}) => {
                                        let messageAuthor =
                                            item['user_data']['from_user']['id'] === selectedChat
                                                ? "MessageFromCompanion"
                                                : "MessageFromMe";
                                        // Аватарка — только у последнего сообщения в серии от одного
                                        // отправителя: серия прерывается другим отправителем или новым днём.
                                        const nextItem = visibleMessages[idx + 1];
                                        const isSeriesEnd = !nextItem
                                            || nextItem['user_data']?.['from_user']?.['id'] !== item['user_data']?.['from_user']?.['id']
                                            || formatDate(nextItem['info']['sent_at']) !== formatDate(item['info']['sent_at']);
                                        return (
                                            <Fragment key={idx}>
                                                <div className={`message ${messageAuthor}${isSeriesEnd ? " has-tail" : ""}${item.pending ? " is-pending" : ""}${item.failed ? " is-failed" : ""}`}>
                                                    <div id={`${messageAuthor}Nickname`}>
                                                        {currChatProfile.name} {currChatProfile['is_verified'] &&
                                                        <img src="/verified.png" alt="Verified" id="VerifiedIcon"/>}
                                                    </div>

                                                    {item['contents']['text']}
                                                    <small id={`Time${messageAuthor}`}>
                                                        {new Date(item['info']['sent_at'] * 1000)
                                                            .toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                                                        {item.failed
                                                            ? <span className="message-status" title="Not sent">!</span>
                                                            : item.pending && <span className="message-status is-clock" aria-label="Sending"/>}
                                                    </small>
                                                </div>
                                                {/* «Хвостик» и аватарка у последнего сообщения серии. Отдельный
                                                    элемент рядом с пузырём (не внутри): маска пузыря, убирающая
                                                    рамку в месте стыка, иначе может срезать их в Chrome. */}
                                                {isSeriesEnd && (
                                                    <span
                                                        className={`message-tail ${messageAuthor === "MessageFromMe" ? "is-mine" : "is-theirs"}`}
                                                        aria-hidden="true"
                                                    >
                                                        <span className="message-tail-shape">
                                                            <svg viewBox="0 0 11 20" width="11" height="20" focusable="false">
                                                                <path d="M0 0C0.6 10 5 16.5 10.5 19.1Q11.6 19.5 10.4 20H0"/>
                                                            </svg>
                                                        </span>
                                                        <span id="AvatarWrapper">
                                                            <img
                                                                id="Avatar"
                                                                src={avatarSrc(messageAuthor === "MessageFromMe" ? myAccount : currChatProfile)}
                                                                alt=""
                                                            />
                                                        </span>
                                                    </span>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </section>
                            ))
                            : null
                    ) : (
                        <StartNewChatSign/>
                    )}
                </div>
                {selectedChat && <div className="chat-edge-blur is-bottom" aria-hidden="true"/>}
                {/* Поле ввода — отдельный стеклянный блок, а справа от него, с небольшим
                    отступом, — круглая кнопка: микрофон, пока поле пустое, и «отправить»,
                    как только появился текст. */}
                {/* Рендерим только при открытом чате: если поле монтируется скрытым
                    (display: none), оно меряет высоту как 0 и текст съезжает вниз. */}
                {selectedChat && (
                <div id="ChatComposer" ref={composerRef}>
                    <div id="ChatFooter">
                        <IconButton
                            className={`composer-emoji${emojiAnchor ? " is-open" : ""}`}
                            aria-label="Emoji"
                            aria-haspopup="dialog"
                            aria-expanded={Boolean(emojiAnchor)}
                            tabIndex={-1}
                            onPointerEnter={preloadEmojiPicker}
                            onMouseDown={(event) => event.preventDefault() /* фокус остаётся в поле */}
                            onClick={(event) => {
                                const button = event.currentTarget;
                                setEmojiAnchor((prev) => (prev ? null : button));
                            }}
                        >
                            <EmojiIcon/>
                        </IconButton>
                        <EmojiPicker
                            anchorEl={emojiAnchor}
                            open={Boolean(emojiAnchor)}
                            onClose={closeEmojiPicker}
                            onSelect={insertEmoji}
                        />
                        <TextField
                            id="MessageContainer"
                            variant="outlined"
                            placeholder="Message"
                            multiline
                            maxRows={6}
                            autoComplete="off"
                            value={message}
                            inputRef={messageInputRef}
                            onChange={(event) => setMessage(event.target.value)}
                            // запоминаем курсор, когда фокус уходит (например, в поиск смайликов)
                            onBlur={(event) => {
                                messageSelectionRef.current = {
                                    start: event.target.selectionStart,
                                    end: event.target.selectionEnd,
                                };
                            }}
                            onKeyDown={(event) => {
                                // Enter — отправить, Shift+Enter — новая строка
                                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                                    event.preventDefault();
                                    sendMessage();
                                }
                            }}
                            sx={{
                                flex: 1,
                                '& .MuiOutlinedInput-root': {
                                    // строка 24px + 13px сверху и снизу + рамка 1px = 52px — ровно
                                    // высота блока и круглой кнопки, текст стоит точно по центру
                                    padding: '13px 4px',
                                    borderRadius: '20px',
                                    backgroundColor: 'transparent',
                                    color: 'rgba(255,255,255,0.92)',
                                    '& fieldset': {border: 'none'},
                                    '&:hover fieldset': {border: 'none'},
                                    '&.Mui-focused fieldset': {border: 'none'},
                                },
                                '& .MuiInputBase-input': {fontSize: '1rem', lineHeight: '24px', padding: 0},
                                '& .MuiInputBase-input::placeholder': {color: '#ffffff', opacity: 1},
                            }}
                        />
                    </div>
                    <button
                        type="button"
                        className={`composer-action ${hasMessageText ? "is-send" : "is-mic"}`}
                        aria-label={hasMessageText ? "Send message" : "Voice message"}
                        title={hasMessageText ? "Send (Enter)" : "Voice message"}
                        onMouseDown={(event) => event.preventDefault() /* фокус остаётся в поле */}
                        onClick={hasMessageText ? sendMessage : () => showTopHint("Voice messages are coming soon")}
                    >
                        <MicIcon className="composer-icon composer-icon-mic"/>
                        <SendIcon className="composer-icon composer-icon-send"/>
                    </button>
                    <button
                        type="button"
                        className={`chat-scroll-down${showScrollDown ? " is-visible" : ""}`}
                        aria-label="Scroll to latest messages"
                        title="Scroll to latest messages"
                        aria-hidden={!showScrollDown}
                        tabIndex={showScrollDown ? 0 : -1}
                        onMouseDown={(event) => event.preventDefault() /* фокус остаётся в поле */}
                        onClick={scrollChatToBottom}
                    >
                        <ScrollDownIcon/>
                    </button>
                </div>
                )}
                </div>
            </div>
        </div>
    );
}

// Делит сообщения на дни (по formatDate) с сохранением порядка; idx — индекс в общем списке.
function groupMessagesByDay(messages, formatDate) {
    const groups = [];
    messages.forEach((item, idx) => {
        const day = formatDate(item['info']['sent_at']);
        const last = groups[groups.length - 1];
        if (last && last.day === day) last.entries.push({item, idx});
        else groups.push({day, entries: [{item, idx}]});
    });
    return groups;
}

export function StartNewChatSign() {
    return (
        <span id="StartNewChatSign">
            <ChatBubbleIcon className="start-chat-icon"/>
            Select a chat to start a conversation
        </span>
    );
}

