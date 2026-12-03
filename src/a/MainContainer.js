import "./css/main-container.css";
import {useState, useEffect, useRef, useMemo} from "react";
import MenuIcon from "@mui/icons-material/Menu";
import IconButton from "@mui/material/IconButton";
import SearchIcon from "@mui/icons-material/Search";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import ProfileMenu from "./ProfileMenu";
import QuickMenu from "./QuickMenu";
import {ACCOUNT_UPDATED_EVENT} from "./AccountMenu";
import useGlassSpotlight from "./useGlassSpotlight";
import {getTimeOfDay} from "../utils/TimeMgr";
import {debounce} from "lodash";
import {
    SearchHint,
    SearchLoading,
    SearchNotFound,
    SearchResults,
} from "./components/Search";
import {useNavigate} from "react-router-dom";
import Divider from '@mui/material/Divider';
import dbmgr from "../utils/IDB";
import ChatMenuIcon from '@mui/icons-material/MoreVert';
import CallIcon from '@mui/icons-material/Call';
import NotificationIcon from '@mui/icons-material/NotificationsNone';
import EmojiIcon from '@mui/icons-material/InsertEmoticon';
import SendIcon from '@mui/icons-material/Send';
import MicIcon from '@mui/icons-material/Mic';
import ChatBubbleIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import {Fade} from '@mui/material';
import {sendWS, subscribeWS, resetWSChannel} from "../utils/Websocket";
import {avatarSrc} from "../utils/Avatars";
import Swal from 'sweetalert2';

export const current_chat_super_id  = { id: null };
let unreadChats = [];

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
    const [isMessageSent, setIsMessageSent] = useState(false);
    const [currChatMessages, setCurrChatMessages] = useState([]);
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
    const isSidebarCompact = window.innerWidth > 768 && isCompactSidebarWidth(size.width);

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
    const searchRequestId = useRef(0);
    let lastMessageDate = null;


    // Resize sidebar
    useEffect(() => {
        const onResize = () => {
            // Сохраняем ширину, выбранную пользователем, только подгоняем под новые границы окна.
            setSize((prev) => ({
                width: clampSidebarWidth(prev.width),
                height: window.innerHeight,
            }));
            if (window.innerWidth > 768) {
                setShowSidebar(true);
            }
        };
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    // Select chat
    function handleChatSelect(chat) {
        setSelectedChat(chat);
        if (window.innerWidth <= 768) {
            setShowSidebar(false);
        }
    }

    // Show sidebar on mobile
    function handleShowSidebar() {
        setShowSidebar(true);
        setSelectedChat(null);
    }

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


    // Send message
    function sendMessage() {
        if (message.trim().length > 0 && selectedChat) {
            sendWS({
                type: "send-message",
                message: {
                    text: message,
                    from_user: {id: parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id || 0)},
                    chat: {id: parseInt(selectedChat)},
                    is_deleted: false,
                    datetime: Math.floor(Date.now() / 1000)
                },
                token: localStorage.getItem("DC1-DEVICE-TOKEN")
            });

            setMessage("");
        }
    }

    // WebSocket subscriptions
    useEffect(() => {
        // const unsubSend = subscribeWS("send-message", (payload) => {
        //     if (payload.is_ok && payload.is_message_sent) {
        //         setIsMessageSent(true);
        //         setCurrChatMessages(prev => [...prev, payload.message]);
        //         sendWS({"type": "get_messages", "token": localStorage.getItem("DC1-DEVICE-TOKEN")})
        //
        //     }
        // });

        let unsubChats = null;

        const requestChats = () => {
            if (unsubChats) unsubChats();
            // ответ на предыдущий (возможно, потерянный при обрыве) запрос не нужен
            resetWSChannel("get_chats");
            unsubChats = subscribeWS("get_chats", (payload) => {
                if (payload.is_ok) {
                    setUserChats(payload['chats']);
                }
            });

            sendWS({
                type: "get_chats",
                token: localStorage.getItem("DC1-DEVICE-TOKEN")
            });
        };

        requestChats();
        // после автопереподключения WebSocket список чатов нужно запросить заново
        window.addEventListener("fg:session-resumed", requestChats);

        return () => {
            // unsubSend();
            window.removeEventListener("fg:session-resumed", requestChats);
            if (unsubChats) unsubChats();
        };
    }, []);

    subscribeWS("send-message", (payload) => {
        if (payload.is_ok && payload.is_message_sent) {
            const msg = payload.message;


            // setCurrChatMessages(prev => [...prev, msg]);

            // Можно также обновить userMessages глобально
            // setUserMessages(prev => [...prev, msg]);
            setTimeout(() => {
                const chatContent = document.getElementById("ChatContent");
                chatContent.scrollTop = chatContent.scrollHeight;
            }, 100);

        }
    })

    useEffect(() => {
        subscribeWS("get_messages", (payload) => {
            if (payload.is_ok) {
                setUserMessages(payload['messages']);
            } else {
            }
        });
    })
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
        if (!userMessages || userMessages === []) {
        return null
        }
        const filtered = userMessages.filter(msg => msg.chat?.id === chatId);
        if (filtered.length === 0) return null;

        return filtered.reduce((latest, msg) => {
            const ts = msg.info?.sent_at ?? 0;
            const latestTs = latest.info?.sent_at ?? 0;
            return ts > latestTs ? msg : latest;
        });
    }

    useEffect(() => {
        sendWS({
            "type": "get_messages",
            "token": localStorage.getItem("DC1-DEVICE-TOKEN")
        })


    }, []);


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

    function getChatMessages(chatId) {
        let messages = [];
        if (!userMessages || userMessages === []) {
            return messages;
        }
        if (!chatId) {
            return messages;
        }
        for (let i = 0; i < userMessages.length; i++) {
            if (userMessages[i]['chat']['id'] === chatId) {
                messages.push(userMessages[i]);
            }
        }
        return messages;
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

    useEffect(() => {
        setTimeout(() => {
            sendWS({
                type: "events_pool",
                token: localStorage.getItem("DC1-DEVICE-TOKEN"),
                recent_count: 5
            })

        }, 1000)


    }, [])

    subscribeWS("event", (payload) => {
        if (payload['event_data']) {
            if (payload['event_data']['type']) {
                if (payload['event_data']['type'] === 'send_message') {
                    setCurrChatMessages(prev => [...prev, payload['event_data']['message']]);
                    setUserMessages(prev => [...prev, payload['event_data']['message']]);
                    setTimeout(() => {
                        const chatContent = document.getElementById("ChatContent");
                        chatContent.scrollTop = chatContent.scrollHeight;
                    }, 100);

                } else if (payload['event_data']['type'] === 'receive_message') {
                    if (current_chat_super_id.id === payload['event_data']['message']['chat']['id']) {
                        setCurrChatMessages(prev => [...prev, payload['event_data']['message']]);
                    } else {
                        unreadChats.push(payload['event_data']['message']['chat']['id']);
                    }
                    setUserMessages(prev => [...prev, payload['event_data']['message']]);
                    setTimeout(() => {
                        const chatContent = document.getElementById("ChatContent");
                        chatContent.scrollTop = chatContent.scrollHeight;
                    }, 100);
                }
            }
        }
    });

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
            {(showSidebar || window.innerWidth > 768) && (
                <div
                    className="sidebar-wrapper"
                    style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: size.width,
                        height: "100vh",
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
                                            setSelectedChat={setSelectedChat}
                                            selectedChat={selectedChat}
                                            navigate={navigate}
                                            setCurrChatProfile={setCurrChatProfile}
                                            removeFromArray={removeFromUnread}
                                            isChatInUnread={isChatInUnread}
                                            processMessageToChatList={processMessageToChatList}
                                            getLastMessage={getLastMessage}
                                            setCurrChatMessages={setCurrChatMessages}
                                            getChatMessages={getChatMessages}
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
                                                                 current_chat_super_id.id = chat.chat_id;
                                                                 setSelectedChat(chatId);
                                                                 setCurrChatProfile(chat)
                                                                 setCurrChatMessages(getChatMessages(chat.chat_id));
                                                                 removeFromUnread(current_chat_super_id.id);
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
                    {window.innerWidth > 768 && (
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
            )}

            <div
                id="ChatContainer"
                className={showSidebar ? "chat-hidden-mobile" : ""}
                style={{
                    marginLeft: window.innerWidth > 768 && showSidebar ? size.width : 0,
                    width: window.innerWidth > 768 ? `calc(100vw - ${size.width}px)` : "100vw",
                    transition: isSidebarSnapping ? "margin-left 0.2s ease, width 0.2s ease" : "none",
                }}
            >
                {selectedChat && window.location.hash === "#" + selectedChat && (
                    <>
                        <div id="ChatHead">
                            {window.innerWidth <= 768 && !showSidebar && (
                                <IconButton onClick={handleShowSidebar}>← Back</IconButton>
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
                                <span id="ChatStatus">{currChatProfile?.status ?? 'Offline'}</span>
                            </div>
                            <div id='RightChatMenu'>
                                <NotificationIcon id='ChatHeadIcon' fontSize="large"/>
                                <CallIcon id='ChatHeadIcon' fontSize="large"/>
                                <SearchIcon id='ChatHeadIcon' fontSize="large"/>
                                <ChatMenuIcon id='ChatHeadIcon' fontSize="large"/>
                            </div>
                        </div>
                        <Divider component="div" sx={{backgroundColor: "white"}}/>
                    </>
                )}
                <div id="ChatContent">
                    {selectedChat && window.location.hash === "#" + selectedChat ? (
                        currChatMessages.length > 0
                            ? currChatMessages.map((item, idx) => {
                                let messageAuthor =
                                    item['user_data']['from_user']['id'] === selectedChat
                                        ? "MessageFromCompanion"
                                        : "MessageFromMe";
                                let DateSpan = <></>;
                                if (lastMessageDate !== formatDate(item['info']['sent_at'])) {
                                    DateSpan = <span id="DateSpan">{formatDate(item['info']['sent_at'])}</span>;
                                    lastMessageDate = formatDate(item['info']['sent_at']);
                                }
                                return (
                                    <>
                                        {DateSpan}
                                        <div key={idx} className={`message ${messageAuthor}`}>
                                            <div id={`${messageAuthor}Nickname`}>
                                                {currChatProfile.name} {currChatProfile['is_verified'] &&
                                                <img src="/verified.png" alt="Verified" id="VerifiedIcon"/>}
                                            </div>

                                            {item['contents']['text']}
                                            <small id={`Time${messageAuthor}`}>
                                                {new Date(item['info']['sent_at'] * 1000)
                                                    .toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                                            </small>
                                            {messageAuthor === "MessageFromMe" && <div id='AvatarWrapper' style={{
                                                marginLeft: "15rem",
                                                marginTop: "0rem",
                                                cursor: "pointer"
                                            }}><img id='Avatar' src={avatarSrc(myAccount)} style={{objectFit: "cover"}} alt=""/>
                                            </div>}

                                            {messageAuthor === "MessageFromCompanion" && <div id='AvatarWrapper' style={{
                                                marginLeft: "-4rem",
                                                marginTop: "3rem",
                                                cursor: "pointer"
                                            }}><img id='Avatar' src={avatarSrc(currChatProfile)} style={{objectFit: "cover"}} alt=""/>
                                            </div>}
                                        </div>
                                    </>
                                );
                            })
                            : null
                    ) : (
                        <StartNewChatSign/>
                    )}
                </div>
                <div id="ChatFooter" style={!selectedChat ? {display: "none"} : {}}>
                    <EmojiIcon id="EmojiIcon"/>
                    <TextField
                        id="MessageContainer"
                        variant="outlined"
                        placeholder="Message"
                        multiline
                        maxRows={6}
                        autoComplete="off"
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        sx={{
                            flex: 1,
                            '& .MuiOutlinedInput-root': {
                                padding: '8px 12px',
                                borderRadius: '20px',
                                backgroundColor: 'transparent',
                                color: 'rgba(255,255,255,0.92)',
                                '& fieldset': {border: 'none'},
                                '&:hover fieldset': {border: 'none'},
                                '&.Mui-focused fieldset': {border: 'none'},
                            },
                            '& .MuiInputBase-input': {fontSize: '1rem'},
                        }}
                    />
                    <div style={{position: 'relative', width: '2.5rem', height: '2.5rem'}}>
                        <Fade in={message.trim().length > 0} timeout={200} unmountOnExit>
                            <div style={{position: 'absolute', top: 0, left: 0}}>
                                <SendIcon id="SendIcon" onClick={sendMessage}/>
                            </div>
                        </Fade>
                        <Fade in={message.trim().length === 0} timeout={200} unmountOnExit>
                            <div style={{position: 'absolute', top: 0, left: 0}}>
                                <MicIcon id="SendIcon"/>
                            </div>
                        </Fade>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function StartNewChatSign() {
    return (
        <span id="StartNewChatSign">
            <ChatBubbleIcon className="start-chat-icon"/>
            Select a chat to start a conversation
        </span>
    );
}

