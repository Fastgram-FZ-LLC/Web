import {hasAnyTextSelection, hasTextSelectionIn} from "../utils/Selection";
import "./css/main-container.css";
import "./css/message-context-menu.css";
import "./css/photos.css";
import EmojiPicker, {preloadEmojiPicker} from "./EmojiPicker";
import StickerPicker from "./StickerPicker";
import StickerView from "./StickerView";
import StickyNote2Icon from "@mui/icons-material/StickyNote2Rounded";
import {messageSticker} from "../utils/Stickers";
import {Fragment, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback} from "react";
import MenuIcon from "@mui/icons-material/Menu";
import IconButton from "@mui/material/IconButton";
import CircularProgress from "@mui/material/CircularProgress";
import Popover from "@mui/material/Popover";
import Modal from "@mui/material/Modal";
import Dialog from "@mui/material/Dialog";
import CloseIcon from "@mui/icons-material/CloseRounded";
import SearchIcon from "@mui/icons-material/Search";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import ProfileMenu from "./ProfileMenu";
import QuickMenu from "./QuickMenu";
import ChatCalendar, {localDayKey} from "./ChatCalendar";
import ProfileCard from "./ProfileCard";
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
    SEARCH_MIN_CHARS,
} from "./components/Search";
import {useNavigate} from "react-router-dom";
import dbmgr from "../utils/IDB";
import ChatMenuIcon from '@mui/icons-material/MoreVert';
import CallIcon from '@mui/icons-material/CallOutlined';
import CallOverlay from "./CallOverlay";
import AudioBar from "./AudioBar";
import CallSetup from "./CallSetup";
import {startCall, callSupportError, handleCallSignal, initCalls, onCallLog, subscribeCall, getCall} from "../utils/Calls";
import {callRecord, callTitle, callMessageText, isCallSeenByCallee} from "../utils/CallRecord";
import CallRecordRow, {ChatListCallIcon} from "./CallRecordRow";
import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import CloseChatIcon from '@mui/icons-material/CloseRounded';
import NotificationIcon from '@mui/icons-material/NotificationsNone';
import NotificationOffIcon from '@mui/icons-material/NotificationsOffRounded';
import EmojiIcon from '@mui/icons-material/SentimentSatisfiedAltRounded';
import SendIcon from '@mui/icons-material/SendRounded';
import MicIcon from '@mui/icons-material/MicRounded';
import AttachIcon from '@mui/icons-material/AttachFileRounded';
import MessagePhotos from "./MessagePhotos";
import {messagePhotos, preparePhoto, photoForUpload, isImageFile, PHOTO_MAX_COUNT, rememberPhotoSrc, dedupePhotos, unmarkPhotoOnServer, markPhotoOnServer} from "../utils/Photos";
import ScrollDownIcon from '@mui/icons-material/KeyboardArrowDownRounded';
import ArrowUpIcon from '@mui/icons-material/KeyboardArrowUpRounded';
import ChatBubbleIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import MarkReadIcon from '@mui/icons-material/MarkChatReadOutlined';
import MenuCopyIcon from "@mui/icons-material/ContentCopyOutlined";
import MenuReplyIcon from "@mui/icons-material/ReplyOutlined";
import MenuEditIcon from "@mui/icons-material/EditOutlined";
import MenuFileIcon from "@mui/icons-material/InsertDriveFileOutlined";
import ScreenshotIcon from "@mui/icons-material/ScreenshotMonitorOutlined";
import MenuForwardIcon from "@mui/icons-material/ForwardOutlined";
import MenuSelectIcon from "@mui/icons-material/CheckCircleOutline";
import CheckRoundIcon from "@mui/icons-material/CheckRounded";
import MenuInfoIcon from "@mui/icons-material/InfoOutlined";
import MenuDeleteMineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import MenuDeleteIcon from "@mui/icons-material/DeleteForeverOutlined";
import MenuCloseIcon from "@mui/icons-material/CloseOutlined";
import MenuPinIcon from "@mui/icons-material/PushPinOutlined";
import PinIcon from "@mui/icons-material/PushPinRounded";
import OnlyYouIcon from "@mui/icons-material/LockOutlined";
import BothIcon from "@mui/icons-material/GroupOutlined";
import MenuSearchIcon from "@mui/icons-material/SearchOutlined";
import MenuBlockIcon from "@mui/icons-material/BlockOutlined";
import MenuPersonIcon from "@mui/icons-material/PersonOutlineOutlined";
import MenuBellIcon from "@mui/icons-material/NotificationsNoneOutlined";
import MenuBellOffIcon from "@mui/icons-material/NotificationsOffOutlined";
import MenuChatIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import {sendWS, subscribeWS, onWS, isSessionReady, probeConnection, isUploading} from "../utils/Websocket";
import {useChannelList, useChannelSearch, mergeChannelRows, ChannelListRow, ChannelOverlay} from "./Channels";
import "../utils/ChatListGap";
import "../utils/TextSize";
import {loadArchived, saveArchived} from "../utils/ChatArchive";
import ArchiveIcon from "@mui/icons-material/ArchiveOutlined";
import UnarchiveIcon from "@mui/icons-material/UnarchiveOutlined";
import BackIcon from "@mui/icons-material/ArrowBackRounded";
import BookmarkAddIcon from "@mui/icons-material/BookmarkAddOutlined";
import {forgetMessageMedia, forgetChatMedia} from "../utils/MediaStore";
import {setUploadProgress, hasUploadProgress, isRevealed, markInstantUpload} from "../utils/UploadProgress";
import {FILE_MAX_BYTES, FILE_MAX_COUNT, fileSizeLabel, messageFile, messageVoice, newUploadId, fetchUploadQuota, uploadFileParts} from "../utils/Files";
import FileAttachment from "./FileAttachment";
import {setMusicQueue} from "./MediaPlayers";
import {inspectStillVideo, videoToMusic} from "../utils/StillVideo";
import {askSendAsMusic} from "./SendMusicDialog";
import {playSendSound, playReceiveSound} from "../utils/Sounds";
import {takeChatCache, writeChatCache} from "../utils/ChatCache";
import {dropHistoryChat, loadHistory, saveHistoryChat, setHistorySyncedAt} from "../utils/HistoryCache";
import {avatarSrc, isDeletedChat} from "../utils/Avatars";
import {ensureWebPushSubscription, notificationPermission, requestWebPush} from "../utils/WebPush";
import {clearDeepLink, pendingDeepLink, clearInvite, pendingInvite} from "../utils/DeepLink";
import {request as askServer} from "./settingsCommon";
import VerifiedBadge from "./components/VerifiedBadge";
import {EmojiText, splitEmoji, normalizeEmojiText, emojiOnlyCount} from "./emoji/Emoji";
import MessageText, {PreviewText} from "./MessageText";
import Swal from 'sweetalert2';

export const current_chat_super_id  = { id: null };
let unreadChats = [];
// Сколько непрочитанных сервер насчитал к моменту загрузки списка (по чатам).
const serverUnread = new Map();
function unreadCountOf(chatId) {
    let n = serverUnread.get(chatId) || 0;
    for (const id of unreadChats) if (id === chatId) n += 1;
    return n;
}
const NO_MESSAGES = [];
// после ответа сервера на отправку ждём событие о сообщении столько, потом перезапрашиваем
const SENT_SYNC_MS = 1500;
// Сервер не подтвердил отправку — через столько отправляем снова (повтор
// сервер узнаёт по client_message_id и не сохраняет второй раз), потом реже.
const SEND_RETRY_MS = [2500, 5000, 9000, 15000];
const MEDIA_RETRY_MS = [60000, 90000, 120000];

// Отправить сообщение на сервер. Токен берём в момент отправки: при
// переподключении он меняется. client_message_id тот же — повторную отправку
// сервер узнаёт и второй раз не сохраняет.
// Какой чат открыт в этой вкладке — чтобы после обновления страницы открыть его
// снова. Только sessionStorage (живёт, пока жива вкладка) и стирается при выходе:
// иначе после выхода и входа открывался чат прошлого сеанса.
export const OPEN_CHAT_KEY = "fg:open-chat";

// Время отправки по client_message_id для ещё не подтверждённых сервером
// сообщений: есть запись — значит, отправляем повторно (is_resend).
const sendStartedAt = new Map();
// client_message_id сообщений, отправленных с этого устройства (в этой вкладке):
// свои с других устройств отличаем по их отсутствию здесь
const sentHere = new Set();

// Время последнего сообщения для списка чатов: сегодня — часы:минуты, вчера —
// «Yesterday», на этой неделе — день недели, раньше — дата.
function chatListTime(message) {
    const ts = Number(message?.info?.sent_at ?? message?.info?.send_timestamp ?? 0);
    if (!ts) return "";
    const d = new Date(ts * 1000);
    const now = new Date();
    const startOfDay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
    if (days <= 0) return d.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});
    if (days === 1) return "Yesterday";
    if (days < 7) return d.toLocaleDateString([], {weekday: "short"});
    return d.toLocaleDateString([], {day: "2-digit", month: "2-digit", year: "2-digit"});
}

// Уведомления чата: сервер хранит is_muted/muted_until (0 — насовсем). Своя копия
// на устройстве — запасная: если сервер ещё не знает о таком (старая версия) или
// ответ не дошёл, настройка не должна пропадать.
const LOCAL_MUTES_KEY = "fg:chat-mutes";

function readLocalMutes() {
    try {
        return JSON.parse(localStorage.getItem(LOCAL_MUTES_KEY) || "{}") || {};
    } catch (e) {
        return {};
    }
}

function writeLocalMute(chatId, mutedUntil) { // mutedUntil: секунды; 0 — насовсем; null — убрать
    const all = readLocalMutes();
    if (mutedUntil == null) delete all[chatId];
    else all[chatId] = mutedUntil;
    try {
        localStorage.setItem(LOCAL_MUTES_KEY, JSON.stringify(all));
    } catch (e) { /* хранилище недоступно — не страшно */ }
}

function mutedUntilOf(chat) {
    if (chat == null) return null;
    // сервер знает про отключение (поле есть) — верим ему
    if ("muted_until" in chat) return chat.is_muted ? (Number(chat.muted_until) || 0) : null;
    const local = readLocalMutes()[chat.chat_id];
    if (local != null) return local;
    return chat.is_muted ? 0 : null;
}

function isChatMuted(chat) {
    const until = mutedUntilOf(chat);
    if (until == null) return false;
    return until === 0 || until * 1000 > Date.now();
}

// На сколько можно выключить уведомления (секунды; 0 — навсегда)
const MUTE_OPTIONS = [
    {label: "1 hour", seconds: 3600},
    {label: "8 hours", seconds: 8 * 3600},
    {label: "1 day", seconds: 24 * 3600},
    {label: "1 week", seconds: 7 * 24 * 3600},
    {label: "Forever", seconds: 0},
];

function muteStatusText(chat) {
    const until = Number(mutedUntilOf(chat)) || 0;
    if (!until) return "Notifications are off";
    const d = new Date(until * 1000);
    const sameDay = d.toDateString() === new Date().toDateString();
    return `Muted until ${sameDay
        ? d.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"})
        : d.toLocaleString([], {day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"})}`;
}

// клиенты, которым сервер ответил «Photo missing»: их фото шлём целиком
const sendFullPhotos = new Set();

// Ответ на сообщение: что показать в цитате, пока сервер не вернул своё (он хранит
// кусочек самого сообщения, поэтому цитата остаётся, даже если оригинал удалят).
const REPLY_PREVIEW_CHARS = 240;
function replySnapshotOf(item) {
    return {
        id: Number(item?.id),
        from_user_id: Number(item?.user_data?.from_user?.id) || null,
        text: String(item?.contents?.text ?? "").trim().slice(0, REPLY_PREVIEW_CHARS),
        content_type: messagePhotos(item).length ? "photo" : String(item?.contents?.type || "text"),
    };
}

// Видео из одной картинки с музыкой при отправке можно превратить в аудио с обложкой.
// Возвращает файлы к отправке или null, если отправку отменили.
async function offerMusicConversion(files, showHint) {
    const result = [];
    for (const file of files) {
        const still = await inspectStillVideo(file);
        if (!still) {
            result.push(file);
            continue;
        }
        const title = String(file.name || "audio").replace(/\.[^./\\]{1,5}$/, "");
        const answer = await askSendAsMusic({file, cover: still.cover, title, audioBytes: still.audioBytes, seconds: still.seconds});
        if (answer === null) return null;
        if (answer === "video") {
            result.push(file);
            continue;
        }
        Swal.fire({title: 'Converting...', allowOutsideClick: false, allowEscapeKey: false, showConfirmButton: false, didOpen: () => Swal.showLoading()});
        try {
            result.push(await videoToMusic(file, still.cover, title));
        } catch (e) {
            console.error(e);
            showHint?.("Couldn't convert the video, sending it as is", 4000);
            result.push(file);
        } finally {
            Swal.close();
        }
    }
    return result;
}

// Что эта версия умеет показать. Сообщение другого вида (от более новой) —
// вместо текста пишем, что оно не поддерживается.
const SUPPORTED_TYPES = new Set(["text", "photo", "voice", "file", "call", "sticker"]);

function isUnsupported(item) {
    const type = String(item?.contents?.type || "text");
    if (!SUPPORTED_TYPES.has(type)) return true;
    if (item?.pending || item?.failed) return false;
    return (type === "voice" && !messageVoice(item)?.file) || (type === "file" && !messageFile(item)) || (type === "sticker" && !messageSticker(item));
}

function replyPreviewText(reply) {
    if (reply?.content_type && !SUPPORTED_TYPES.has(reply.content_type)) return "Unsupported message";
    const text = String(reply?.text ?? "").trim().replace(/\s+/g, " ");
    if (text) return text;
    if (reply?.content_type === "photo") return "Photo";
    if (reply?.content_type === "voice") return "Voice message";
    if (reply?.content_type === "file") return "File";
    if (reply?.content_type === "call") return "Call";
    if (reply?.content_type === "sticker") return "Sticker";
    return "Message";
}

async function sendPendingMessage(p) {
    // повтор (после переподключения): сервер тогда проверит, не сохранено ли уже
    const isResend = sendStartedAt.has(p.client_message_id);
    sentHere.add(p.client_message_id);
    if (!isResend) sendStartedAt.set(p.client_message_id, performance.now());
    // фото, которое сервер уже хранит (по хешу), второй раз не грузим
    const isCall = Boolean(p.contents.media?.call);
    const fileInfo = p.contents.media?.file;
    const voiceInfo = p.contents.media?.voice;
    const stickerInfo = p.contents.media?.sticker;
    const media = p.contents.media && !isCall && !fileInfo && !voiceInfo && !stickerInfo
        ? await dedupePhotos(p.contents.media, sendFullPhotos.has(p.client_message_id))
        : null;
    // всё это уже есть на сервере — ничего не грузим, показываем быструю волну
    if (media && !isResend) {
        const items = Array.isArray(media.photos) ? media.photos : [];
        if (items.length && items.every((ph) => ph && !ph.data)) {
            markInstantUpload(p.client_message_id);
            setUploadProgress(p.client_message_id, 0.9);
        }
    }
    sendWS({
        type: "send-message",
        message: {
            text: p.contents.text,
            // фото: сервер берёт их из contents.media.photos
            ...(media ? {
                content_type: "photo",
                contents: {type: "photo", text: p.contents.text, media},
            } : {}),
            // запись о звонке
            ...(isCall ? {content_type: "call", contents: {type: "call", text: p.contents.text, media: p.contents.media}} : {}),
            // стикер: только ссылка на него, файл берут по ней у сервера
            ...(stickerInfo ? {content_type: "sticker", contents: {type: "sticker", text: "", media: {sticker: {
                pack_id: stickerInfo.pack_id, sticker_id: stickerInfo.sticker_id,
            }}}} : {}),
            // файл: куски уже на сервере (file-upload-part), здесь только его описание
            ...(fileInfo ? {content_type: "file", contents: {type: "file", text: p.contents.text, media: {file: {
                id: fileInfo.id, name: fileInfo.name, mime: fileInfo.mime, size: fileInfo.size, parts: fileInfo.parts,
            }}}} : {}),
            // голосовое: звук так же загружен кусками, здесь — длительность и описание файла
            ...(voiceInfo ? {content_type: "voice", contents: {type: "voice", text: "", media: {voice: {
                duration_ms: voiceInfo.duration_ms,
                file: {
                    id: voiceInfo.file.id, name: voiceInfo.file.name, mime: voiceInfo.file.mime,
                    size: voiceInfo.file.size, parts: voiceInfo.file.parts,
                },
            }}}} : {}),
            client_message_id: p.client_message_id,
            ...(p.reply_to?.id ? {reply_to: {id: p.reply_to.id}} : {}),
            ...(isResend ? {is_resend: true} : {}),
            from_user: {id: p.user_data.from_user.id},
            chat: {id: p.target_id},
            is_deleted: false,
            datetime: p.info.sent_at,
        },
        token: localStorage.getItem("DC1-DEVICE-TOKEN"),
    }, media ? {
        // фото: пузырь показывает, сколько уже ушло (проявление волной и %)
        // ушло из браузера — ещё не значит, что дошло: последние проценты —
        // когда сервер подтвердит (см. «send-message»)
        onProgress: (done) => setUploadProgress(p.client_message_id, done * 0.95),
    } : undefined);
}
// Анти-флуд: в один чат — до SEND_BURST сообщений подряд, дальше по одному
// раз в SEND_REFILL_MS. Лишние сразу видны в ленте с часиками и уходят по
// очереди, в том же порядке.
const SEND_BURST = 10;
const SEND_REFILL_MS = 250;
const sendBuckets = new Map(); // id собеседника -> {tokens, at}
const sendQueue = []; // ждут своей очереди (по всем чатам, по порядку)
let sendQueueTimer = null;

let sendSeq = 0; // порядок отправки — чтобы вернувшиеся в очередь встали на своё место

function takeSendToken(target, now = Date.now()) {
    const b = sendBuckets.get(target) ?? {tokens: SEND_BURST, at: now};
    if (b.pausedUntil && now < b.pausedUntil) return false;
    b.tokens = Math.min(SEND_BURST, b.tokens + (now - b.at) / SEND_REFILL_MS);
    b.at = now;
    sendBuckets.set(target, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
}

function isSendQueued(p) {
    return sendQueue.includes(p.client_message_id);
}

// Можно отправить сразу — true; иначе встаёт в очередь (уйдёт сам) — false.
function sendOrQueue(p, getPending) {
    const target = p.target_id;
    const busy = sendQueue.some((id) => getPending(id)?.target_id === target);
    if (!busy && takeSendToken(target)) {
        if (isSessionReady()) sendPendingMessage(p);
        return true;
    }
    sendQueue.push(p.client_message_id);
    pumpSendQueue(getPending);
    return false;
}

// Сервер ответил «слишком часто» — сообщение снова ждёт (с часиками) на своём
// месте в очереди, а этот чат молчит, сколько сервер попросил.
function deferSend(p, retryMs, getPending, keepResend = false) {
    const now = Date.now();
    const b = sendBuckets.get(p.target_id) ?? {tokens: 0, at: now};
    b.tokens = 0;
    b.at = now;
    b.pausedUntil = Math.max(b.pausedUntil || 0, now + Math.max(100, Number(retryMs) || 1000));
    sendBuckets.set(p.target_id, b);
    // не отправлено — значит, и не повтор: сервер не будет искать его в базе
    // (сбой на сервере — повтор: сообщение могло успеть сохраниться)
    if (!keepResend) sendStartedAt.delete(p.client_message_id);
    if (!sendQueue.includes(p.client_message_id)) {
        const at = sendQueue.findIndex((id) => (getPending(id)?.seq ?? Infinity) > (p.seq ?? 0));
        sendQueue.splice(at === -1 ? sendQueue.length : at, 0, p.client_message_id);
    }
    pumpSendQueue(getPending);
}

function pumpSendQueue(getPending) {
    if (sendQueueTimer) return;
    const tick = () => {
        sendQueueTimer = null;
        const blocked = new Set();
        for (let i = 0; i < sendQueue.length;) {
            const p = getPending(sendQueue[i]);
            // удалено, не отправилось или уже подтверждено — из очереди вон
            if (!p || p.failed) { sendQueue.splice(i, 1); continue; }
            // в каждый чат строго по порядку: за ждущим не обгоняем
            if (blocked.has(p.target_id) || !takeSendToken(p.target_id)) {
                blocked.add(p.target_id);
                i += 1;
                continue;
            }
            sendQueue.splice(i, 1);
            // сессии нет — уйдёт при её появлении (см. «fg:session-ready»)
            if (isSessionReady()) sendPendingMessage(p);
        }
        if (sendQueue.length) sendQueueTimer = setTimeout(tick, SEND_REFILL_MS / 2);
    };
    sendQueueTimer = setTimeout(tick, SEND_REFILL_MS / 2);
}

// сколько сообщений рисовать при открытии чата и добавлять при прокрутке вверх
const RENDER_STEP = 50;
const RENDER_INITIAL = 100; // при открытии чата — последние 100
// фоновая подгрузка истории (по странице в 100 сообщений)
const HISTORY_OPEN_CHAT_PAUSE_MS = 120; // между страницами открытого чата
const HISTORY_PAUSE_MS = 400;           // между страницами остальных чатов
const HISTORY_RETRY_MS = 3000;          // после ошибки
const HISTORY_IDLE_MS = 5000;           // всё загружено — проверяем, не появились ли новые чаты
const HISTORY_MAX_FAILURES = 3;         // столько ошибок подряд — чат в этот раз пропускаем
const HISTORY_SYNC_MARGIN_S = 120;      // запас при сверке удалённого (часы, задержки)
const HISTORY_AFTER_SEND_MS = 1500;     // после отправки сообщения фон ещё ждёт
const HISTORY_SEND_POLL_MS = 200;       // как часто фон проверяет, не пора ли продолжить
const HISTORY_SAVE_DELAY_MS = 800;      // сохранение истории в браузер — не в момент отправки
const GROW_THRESHOLD_PX = 400;
// поиск по сообщениям чата
const EMPTY_CHAT_SEARCH = {query: "", results: [], hasMore: false, loading: false, error: false};
const CHAT_SEARCH_DEBOUNCE_MS = 300;
const CHAT_SEARCH_PAGE = 50;
const SEARCH_HIT_MS = 1800; // сколько подсвечено сообщение, к которому перешли
// Просим сервер отдавать по частям: чаты — без аватарок (они следом пачками),
// сообщения — по чату и без содержимого фото/голосовых (веб показывает текст).
// chunked — список частями, самые свежие чаты первыми (старый сервер шлёт целиком)
const CHATS_REQUEST = {stream: true, chunked: true};
const MESSAGES_REQUEST = {stream: true, without_media: true};
const DATA_RETRY_MS = 6000; // нет ответа на запрос чатов/сообщений — переспрашиваем
const DATA_RETRY_LIMIT = 3;

// Ключ сообщения — чтобы одно и то же сообщение (например, пришедшее и
// событием, и в общем списке) не показывалось дважды.
// Номера сообщений идут внутри каждого чата заново (1, 2, 3…), поэтому ключ —
// чат и номер: иначе сообщение №7 одного чата считалось «уже полученным», если
// №7 был в другом, — и подтверждённое сообщение висело с часиками.
function messageKey(m) {
    const id = m?.id ?? m?.message_id ?? m?.info?.id;
    if (id != null) return `${m?.chat?.id}:id:${id}`;
    return `${m?.chat?.id}|${m?.user_data?.from_user?.id}|${m?.info?.sent_at}|${m?.contents?.text ?? ""}`;
}

// Статус собеседника под именем: в сети / был(а) N минут, часов, дней назад.
// last_seen — секунды (время последней активности), nowMs — «сейчас» в мс.
function presenceLabel(profile, nowMs) {
    if (!profile) return "";
    if (profile.is_service_account) return "Service";
    if (isDeletedChat(profile)) return "last seen a long time ago";
    if (profile.is_blocked_by_peer) return ""; // меня заблокировали — статуса не видно
    if (profile.is_online) return "online";
    const at = Number(profile.last_seen) || 0;
    if (!at) return "last seen recently";
    const sec = Math.max(0, Math.floor(nowMs / 1000) - at);
    if (sec < 60) return "last seen just now";
    const ago = (n, unit) => `last seen ${n} ${unit}${n === 1 ? "" : "s"} ago`;
    const min = Math.floor(sec / 60);
    if (min < 60) return ago(min, "minute");
    const hours = Math.floor(min / 60);
    if (hours < 24) return ago(hours, "hour");
    return ago(Math.floor(hours / 24), "day");
}

const PRESENCE_PING_MS = 10000; // сервер считает «в сети» 25 с после последнего действия
const TYPING_SEND_EVERY_MS = 3000; // «печатаю» — не чаще раза в столько
const TYPING_IDLE_MS = 4000; // перестал набирать — через столько «больше не печатаю»
const TYPING_SHOW_MS = 6000; // «печатает» у собеседника гаснет сам, если не продлили

// Имя пользователя для меню/карточек: сначала display name, потом имя и фамилия.
function userDisplayName(user) {
    if (!user) return "";
    const full = `${user.first_name || ""} ${user.last_name || ""}`.trim();
    return user.name || full || user.username || "";
}

// К новому сообщению лента доезжает плавно (раньше — рывком через 100 мс).
// Ждём кадр, чтобы сообщение уже было в ленте и высота посчитана.
function scrollChatToEnd() {
    requestAnimationFrame(() => {
        const chatContent = document.getElementById("ChatContent");
        if (!chatContent) return;
        const top = chatContent.scrollHeight;
        // далеко (листали историю) — сразу к концу, без долгой прокрутки
        const far = top - chatContent.scrollTop - chatContent.clientHeight > chatContent.clientHeight * 2;
        chatContent.scrollTo({top, behavior: far ? "auto" : "smooth"});
    });
}

// Запрос с ответом: ждём ответ нужного типа, подходящий под match.
function askWS(type, extra, match, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        let off = () => {};
        const timer = setTimeout(() => {
            off();
            reject(new Error(`${type}: no reply`));
        }, timeoutMs);
        off = onWS(type, (payload) => {
            if (!match(payload)) return;
            clearTimeout(timer);
            off();
            resolve(payload);
        });
        sendWS({type, token: localStorage.getItem("DC1-DEVICE-TOKEN"), ...extra});
    });
}

// Переход в чат по @username: шапка и переписка мягко въезжают справа.
function animateChatSwitch() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    requestAnimationFrame(() => {
        document.querySelectorAll("#ChatHead, #ChatContent").forEach((element, index) => {
            element.animate(
                [{opacity: 0, transform: "translateX(36px) scale(0.98)"}, {opacity: 1, transform: "none"}],
                {duration: 420, delay: index * 50, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards"},
            );
        });
    });
}

// Порядок сообщений в чате: номер на сервере, затем время отправки.
function compareMessages(a, b) {
    const ai = Number(a?.id) || 0;
    const bi = Number(b?.id) || 0;
    if (ai && bi && ai !== bi) return ai - bi;
    return (a?.info?.sent_at ?? 0) - (b?.info?.sent_at ?? 0);
}

// Лента сейчас у последних сообщений (или почти) — тогда новое сообщение
// докручиваем; если же листают историю далеко вверху, не дёргаем.
function isChatNearEnd() {
    const c = document.getElementById("ChatContent");
    return !c || c.scrollHeight - c.scrollTop - c.clientHeight < 160;
}

// Постоянный ключ сообщения в ленте: у отправленного — client_message_id, он
// же у подтверждённого сервером, — элемент не пересоздаётся, ничего не мигает.
const rowKey = (m) => m?.client_message_id || messageKey(m);
const NEW_MESSAGE_ANIM_MS = 500; // столько у нового сообщения держится класс is-new

export function ChatsNotFound() {
    return (
        <div className="search-info-block" style={{marginTop: "20px"}}>
            <div style={{fontSize: "40px", marginBottom: "10px"}}>✍️</div>
            <h2 style={{color: "var(--fg-ink)"}}>No chats</h2>
            <p style={{color: "rgba(var(--fg-ink-rgb), 0.6)"}}>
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
// поиск: пауза после ввода перед запросом и сколько помним ответы
const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_CACHE_MS = 30000;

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
    const {channels: channelList, reload: reloadChannels} = useChannelList();
    const [openChannelId, setOpenChannelId] = useState(null);
    // пришли по пригласительной ссылке: вступаем, когда есть сеанс
    useEffect(() => {
        const join = async () => {
            const code = pendingInvite();
            if (!code) return;
            try {
                const res = await askServer("channel-join-link", {code});
                clearInvite();
                setOpenChannelId(res.channel.channel_id);
            } catch {
                // нет сеанса ещё: повторим, когда он появится
            }
        };
        join();
        window.addEventListener("fg:session-ready", join);
        return () => window.removeEventListener("fg:session-ready", join);
    }, []);
    const [openUserMenu, setOpenUserMenu] = useState(false);
    const [myAccount, setMyAccount] = useState(readStoredAccount);
    // Профиль поменяли в настройках (Account) — обновляем аватарку и имя везде.
    useEffect(() => {
        const onAccountUpdated = () => setMyAccount(readStoredAccount());
        window.addEventListener(ACCOUNT_UPDATED_EVENT, onAccountUpdated);
        return () => window.removeEventListener(ACCOUNT_UPDATED_EVENT, onAccountUpdated);
    }, []);
    const [search, setSearch] = useState("");
    const channelsFound = useChannelSearch(search);
    const [searchData, setSearchData] = useState(null);
    const [searchIsLoading, setSearchIsLoading] = useState(false);
    const [selectedChat, setSelectedChat] = useState(null);
    // чат закрывается на телефоне (уезжает вправо): адрес уже без #id, но
    // содержимое показываем до конца анимации
    const closingChatRef = useRef(false);
    const chatInUrl = Boolean(selectedChat && (window.location.hash === "#" + selectedChat || closingChatRef.current));
    const isChatOpen = chatInUrl;

    // Узор-«обои» показываем только внутри открытого чата (см. pattern-background.css).
    useEffect(() => {
        document.documentElement.classList.toggle("fg-chat-open", isChatOpen);
    }, [isChatOpen]);
    useEffect(() => () => document.documentElement.classList.remove("fg-chat-open"), []);

    // Плавное открытие чата на компьютере: шапка и лента проявляются с лёгким
    // подъёмом. На телефоне чат и так въезжает справа (см. CSS), там не трогаем.
    // useLayoutEffect — чтобы первый кадр нового чата уже был прозрачным, без мигания.
    // Лента сразу стоит внизу, ещё до первого кадра: раньше чат рисовался
    // прокрученным в начало и через 100 мс резко перескакивал к последним сообщениям.
    const openedChatKey = isChatOpen ? selectedChat : null;
    const stickToEndRef = useRef(false);

    // Чат только что открыт (или приложение вернулось на экран): пока человек сам не прокрутил, лента
    // остаётся у последних сообщений, даже если высота растёт — догружаются сообщения, картинки,
    // шрифты. Раньше она застывала где-то посередине.
    useEffect(() => {
        if (openedChatKey == null) return undefined;
        const content = document.getElementById("ChatContent");
        if (!content) return undefined;
        let touched = false;
        const touch = () => { touched = true; };
        const events = ["wheel", "touchstart", "pointerdown", "keydown"];
        events.forEach((name) => content.addEventListener(name, touch, {passive: true}));
        const follow = () => {
            if (!touched) content.scrollTop = content.scrollHeight;
        };
        const watcher = typeof ResizeObserver === "function" ? new ResizeObserver(follow) : null;
        if (watcher) Array.from(content.children).forEach((child) => watcher.observe(child));
        const stop = setTimeout(() => { touched = true; }, 2500);
        return () => {
            clearTimeout(stop);
            watcher?.disconnect();
            events.forEach((name) => content.removeEventListener(name, touch));
        };
    }, [openedChatKey]);
    useLayoutEffect(() => {
        if (openedChatKey == null) return undefined;
        const content = document.getElementById("ChatContent");
        if (content) content.scrollTop = content.scrollHeight;
        // сообщения могут прийти чуть позже открытия — тогда прокрутим, когда появятся
        stickToEndRef.current = !content || content.scrollHeight <= content.clientHeight;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
        // поле ввода и кнопка «вытекают» каплей, как меню (CSS: .is-dropping) —
        // на любом устройстве и при каждом открытии чата
        const composer = composerRef.current;
        let dropTimer = 0;
        if (composer) {
            composer.classList.remove("is-dropping");
            void composer.offsetWidth; // перезапуск анимации при переходе из чата в чат
            composer.classList.add("is-dropping");
            dropTimer = setTimeout(() => composer.classList.remove("is-dropping"), 1300);
        }
        if (isMobileViewport()) return () => clearTimeout(dropTimer);
        // шапка чуть приподнимается, лента только проявляется — без движения сообщений
        const head = document.getElementById("ChatHead")?.animate(
            [{opacity: 0, transform: "translateY(6px)"}, {opacity: 1, transform: "none"}],
            {duration: 200, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards"},
        );
        const feed = content?.animate(
            [{opacity: 0}, {opacity: 1}],
            {duration: 240, easing: "ease-out", fill: "backwards"},
        );
        return () => {
            clearTimeout(dropTimer);
            head?.cancel();
            feed?.cancel();
        };
    }, [openedChatKey]);
    const [showSidebar, setShowSidebar] = useState(true);
    const navigate = useNavigate();
    const [currChatProfile, setCurrChatProfile] = useState(null);
    const [message, setMessage] = useState("");
    // Панель смайликов и место курсора в поле ввода — туда вставляем смайлик.
    const [emojiAnchor, setEmojiAnchor] = useState(null);
    const [stickerAnchor, setStickerAnchor] = useState(null);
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
    // до какого сообщения собеседник прочитал переписку (события messages_read)
    const [peerReadByChat, setPeerReadByChat] = useState(() => new Map());
    // то же из списка чатов (сервер присылает peer_last_read_message_id)
    const peerReadFromChats = useMemo(
        () => new Map(userChats.map((c) => [c.chat_id, Number(c.peer_last_read_message_id) || 0])),
        [userChats],
    );
    // Уведомления в браузер: нет разрешения — над списком чатов плашка «Allow»
    const [notifPermission, setNotifPermission] = useState(notificationPermission);
    const [GeneralChatId, setGeneralChatId] = useState(null);
    const [size, setSize] = useState(() => ({
        width: getInitialSidebarWidth(),
        height: window.innerHeight,
    }));
    const [isSidebarResizing, setIsSidebarResizing] = useState(false);
    const [isSidebarSnapping, setIsSidebarSnapping] = useState(false);
    // Подсказка сверху по центру (сжатый сайдбар, «ссылка скопирована» и т.п.).
    const [topHint, setTopHint] = useState({text: "", visible: false});
    // Контекстное меню сообщения (правый клик): где открыть и о каком сообщении.
    const [messageMenu, setMessageMenu] = useState(null);
    // закреплённые сообщения: чат → сообщения (закреплённые позже — первыми)
    const [pinnedByChat, setPinnedByChat] = useState(() => new Map());
    const [pinnedIdx, setPinnedIdx] = useState(0); // какое из закреплённых показано в плашке
    const pinnedJumpBusy = useRef(false);
    const [pinDialog, setPinDialog] = useState(null); // окно выбора при закреплении: {item, both}
    const menuHoverRef = useRef({}); // меню → {entered, timer}: см. hoverMenu
    const [chatMenuAnchor, setChatMenuAnchor] = useState(null); // кнопка «три точки» в шапке чата
    const [chatListMenu, setChatListMenu] = useState(null); // меню чата в списке
    const chatListPopoverRef = useRef(null);
    useLayoutEffect(() => {
        chatListPopoverRef.current?.updatePosition();
    }, [chatListMenu?.view]);
    const longPressRef = useRef({timer: 0, fired: false, x: 0, y: 0});
    const pendingProfileRef = useRef(null);
    const [, setUnreadTick] = useState(0); // непрочитанные лежат вне состояния — перерисовать
    useEffect(() => initCalls(), []);
    const [muteMenuAnchor, setMuteMenuAnchor] = useState(null); // колокольчик: выбор, на сколько выключить
    const [, setMuteTick] = useState(0); // срок «без звука» истекает сам — перерисовываем список раз в полминуты
    useEffect(() => {
        const timer = setInterval(() => setMuteTick((n) => n + 1), 30000);
        return () => clearInterval(timer);
    }, []);
    // Диалог пересылки и окно «информация о сообщении».
    const [forwarding, setForwarding] = useState(null); // {messages: [...]}
    const [fwdPicked, setFwdPicked] = useState(() => new Set()); // user_id выбранных чатов
    const [fwdQuery, setFwdQuery] = useState("");
    const [fwdComment, setFwdComment] = useState("");
    const [fwdBusy, setFwdBusy] = useState(false);
    const [archived, setArchived] = useState(loadArchived); // chat_id спрятанных чатов
    const [showArchive, setShowArchive] = useState(false);
    const [fwdShowName, setFwdShowName] = useState(true); // подпись «Forwarded from»
    // Режим выбора сообщений: набор их id (null — не выбираем).
    const [selection, setSelection] = useState(null);
    // Сообщение, на которое отвечаем (следующее отправленное станет ответом на него).
    const [replyTo, setReplyTo] = useState(null);
    // Сообщение, которое исправляем: текст уже в поле, «отправить» сохранит исправление.
    const [editing, setEditing] = useState(null);
    const applyEditedRef = useRef(null);
    const [messageInfo, setMessageInfo] = useState(null);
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
        // Пока в сайдбаре не список чатов (настройки, результаты поиска), схлопывать
        // его нельзя: в колонку аватарок они не помещаются — упираемся в минимальную ширину.
        const allowCompact = !openUserMenu && !search.trim();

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
    // Календарь у даты в чате и подгруженная ради него история: более ранние
    // сообщения, чем те, что сервер прислал в общем списке (там — последние).
    const [calendar, setCalendar] = useState(null); // {anchorEl, day}
    // карточка собеседника (нажатие на аватарку или имя в шапке чата)
    const [profileCardOpen, setProfileCardOpen] = useState(false);
    // чья карточка открыта: собеседника (шапка, его аватарка и ник) или моя (моя аватарка)
    const [profileCardWho, setProfileCardWho] = useState("peer");
    // кто сейчас печатает: id переписки → true (гаснет сам через TYPING_SHOW_MS)
    const [typingChats, setTypingChats] = useState(() => new Map());
    const typingTimersRef = useRef(new Map());
    // где я печатаю с другого своего устройства: id переписки → true
    const [ownTypingChats, setOwnTypingChats] = useState(() => new Map());
    const ownTypingTimersRef = useRef(new Map());
    // подписи «был в сети N минут назад» перерисовываются раз в 30 с (и по событиям)
    const [, setPresenceNow] = useState(() => Date.now());
    const chatHeadAvatarRef = useRef(null);
    const [chatDays, setChatDays] = useState(() => new Map()); // чат -> Map(день -> {first_id, count})
    const [loadingDay, setLoadingDay] = useState(null);
    const [olderByChat, setOlderByChat] = useState(() => new Map()); // чат -> [сообщения]
    const [jumpTarget, setJumpTarget] = useState(null); // {chatId, day} или {chatId, messageId}
    // Поиск по сообщениям открытого чата (лупа в шапке)
    const [chatSearchOpen, setChatSearchOpen] = useState(false);
    const [chatSearchQuery, setChatSearchQuery] = useState("");
    const [chatSearchRes, setChatSearchRes] = useState(EMPTY_CHAT_SEARCH);
    const [chatSearchIdx, setChatSearchIdx] = useState(-1); // текущий результат (0 — самый новый)
    const [chatSearchListOpen, setChatSearchListOpen] = useState(false);
    const [chatSearchJumping, setChatSearchJumping] = useState(false);
    const [searchHit, setSearchHit] = useState(null); // {chatId, id} — подсветка найденного сообщения
    const chatSearchSeq = useRef(0);
    const chatSearchInputRef = useRef(null);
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
        if ((openUserMenu || search.trim()) && isSidebarCompact) snapSidebarTo(getDefaultSidebarWidth());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openUserMenu, search, isSidebarCompact]);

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
    const [callSetupPeer, setCallSetupPeer] = useState(null); // окно перед звонком
    const searchRequestId = useRef(0);
    // request_id -> запрос, на который ждём ответ; и недавние ответы по запросу
    // (повторный ввод того же — без сервера и мгновенно)
    const searchPendingRef = useRef(new Map());
    const searchCacheRef = useRef(new Map());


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
        closingChatRef.current = false;
        // Открытый чат — отдельный шаг в истории браузера: «назад» его закрывает.
        // Переход из чата в чат шаг не добавляет — «назад» сразу к списку.
        const url = `/a/#${chatId}`;
        if (window.history.state?.fgChat != null) window.history.replaceState({fgChat: chatId}, "", url);
        else window.history.pushState({fgChat: chatId}, "", url);
        sessionStorage.setItem(OPEN_CHAT_KEY, String(chatId));
        setSelectedChat(chatId);
        if (conversationId !== undefined) {
            current_chat_super_id.id = conversationId;
            setCurrentChatId(conversationId);
        }
        if (isMobileViewport()) setShowSidebar(false);
    }, []);
    useEffect(() => () => clearTimeout(closeChatTimer.current), []);

    // Закрыть чат на экране (адрес уже без #id).
    const closeChatView = useCallback(() => {
        sessionStorage.removeItem(OPEN_CHAT_KEY);
        setShowSidebar(true);
        clearTimeout(closeChatTimer.current);
        if (isMobileViewport()) {
            // чат уезжает вправо — закрываем его, когда он уже скрылся,
            // чтобы во время перехода не мелькал пустой экран
            closingChatRef.current = true;
            closeChatTimer.current = setTimeout(() => {
                closingChatRef.current = false;
                setSelectedChat(null);
            }, MOBILE_SLIDE_MS);
        } else {
            closingChatRef.current = false;
            setSelectedChat(null);
        }
    }, []);

    // Стрелка «назад» в шапке чата и свайп: как кнопка «назад» браузера —
    // убираем шаг чата из истории, закроет его обработчик popstate ниже.
    function handleShowSidebar() {
        if (window.history.state?.fgChat != null) {
            window.history.back();
        } else {
            window.history.replaceState(null, "", "/a/");
            closeChatView();
        }
    }

    // Кнопка «назад» браузера: в адресе больше нет открытого чата — закрываем
    // его. «Вперёд» чат не открывает: адрес с #id закрытого чата сразу
    // возвращаем к /a/.
    useEffect(() => {
        const onPopState = () => {
            const open = selectedChatRef.current;
            const hash = window.location.hash;
            if (open != null && !closingChatRef.current && hash === "#" + open) return;
            if (hash) window.history.replaceState(null, "", "/a/");
            if (open != null && !closingChatRef.current) closeChatView();
        };
        window.addEventListener("popstate", onPopState);
        return () => window.removeEventListener("popstate", onPopState);
    }, [closeChatView]);

    // Страница загрузилась с #id. Если это обновление страницы с открытым чатом —
    // у шага истории остаётся наша отметка {fgChat}, и чат открываем снова
    // (как только загрузится список чатов). Если же по ссылке с #id пришли
    // извне (адрес вставили, перешли с другого сайта) — отметки нет: никакой
    // чат не открываем, #id из адреса убираем.
    const restoreChatRef = useRef(undefined);
    if (restoreChatRef.current === undefined) {
        // восстанавливаем, только если страницу именно обновили, а чат в этой
        // вкладке был открыт и после этого не закрыт и не было выхода
        const marked = window.history.state?.fgChat;
        const reloaded = performance.getEntriesByType?.("navigation")?.[0]?.type === "reload";
        restoreChatRef.current = reloaded && marked != null
            && window.location.hash === "#" + marked
            && sessionStorage.getItem(OPEN_CHAT_KEY) === String(marked) ? marked : null;
    }
    useEffect(() => {
        if (window.location.hash && restoreChatRef.current == null && selectedChatRef.current == null) {
            window.history.replaceState(null, "", "/a/");
        }
    }, []);
    useEffect(() => {
        const chatId = restoreChatRef.current;
        if (chatId == null) return;
        if (window.location.hash !== "#" + chatId || selectedChatRef.current != null) {
            restoreChatRef.current = null; // уже ушли со страницы чата или открыли другой
            return;
        }
        if (userChats.length === 0) return; // список ещё грузится
        restoreChatRef.current = null;
        const chat = userChats.find((c) => String(c.user_id) === String(chatId));
        if (!chat) {
            window.history.replaceState(null, "", "/a/"); // такого чата больше нет
            return;
        }
        openChat(chat.user_id, chat.chat_id);
        setCurrChatProfile(chat);
        removeFromUnread(chat.chat_id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userChats, openChat]);

    // Телефон: свайп вправо по открытому чату — назад к списку
    useSwipeBack(isMobile && !showSidebar, handleShowSidebar);

    // Debounced search
    const debouncedSearch = useMemo(
        () =>
            debounce((value) => {
                const trimmed = value.trim();

                if (trimmed.length < SEARCH_MIN_CHARS) {
                    searchRequestId.current += 1; // ответы на прежние запросы больше не нужны
                    setSearchData(null);
                    setSearchIsLoading(false);
                    return;
                }

                const key = trimmed.toLowerCase();
                const cached = searchCacheRef.current.get(key);
                if (cached && Date.now() - cached.at < SEARCH_CACHE_MS) {
                    searchRequestId.current += 1;
                    setSearchData(cached.data);
                    setSearchIsLoading(false);
                    return;
                }

                setSearchIsLoading(true);
                searchRequestId.current += 1;
                const currentRequestId = searchRequestId.current;
                searchPendingRef.current.set(currentRequestId, key);

                sendWS({
                    type: "search",
                    query: trimmed,
                    request_id: currentRequestId,
                    token: localStorage.getItem("DC1-DEVICE-TOKEN")
                });
            }, SEARCH_DEBOUNCE_MS),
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
                if (profile) setCurrChatProfile(profile);
            }
        }

        fetchProfile();
    }, [selectedChat, currChatProfile]);


    const closeEmojiPicker = useCallback(() => setEmojiAnchor(null), []);

    // Кнопка «вниз» над кнопкой отправки: появляется, когда начали листать
    // вверх, и прячется, когда снова оказались у последних сообщений.
    const [showScrollDown, setShowScrollDown] = useState(false);
    // сколько новых сообщений пришло ниже, пока листали историю (число у стрелки)
    const [newBelowCount, setNewBelowCount] = useState(0);
    useEffect(() => {
        setShowScrollDown(false);
        setNewBelowCount(0);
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
                if (fromBottom < 80) {
                    setShowScrollDown(false);
                    setNewBelowCount(0); // дошли до новых — прочитаны
                }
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
            const id = window.requestIdleCallback(preloadEmojiPicker); // только когда браузер свободен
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

    // Чат открыт, а фокус не в поле ввода — начатый с клавиатуры набор (и Ctrl+V)
    // сразу идёт в поле сообщения: фокусируем его до того, как браузер обработает
    // клавишу, и символ попадает туда сам.
    useEffect(() => {
        if (!isChatOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.defaultPrevented || event.isComposing) return;
            const input = messageInputRef.current;
            if (!input || input.disabled) return;
            const isPaste = (event.ctrlKey || event.metaKey) && !event.altKey && event.code === "KeyV";
            const isPrintable = event.key.length === 1 || /^\p{Extended_Pictographic}/u.test(event.key);
            if (!isPaste && (event.ctrlKey || event.metaKey || event.altKey || !isPrintable)) return;
            const active = document.activeElement;
            if (active === input) return;
            if (active && active !== document.body && (
                active.isContentEditable
                || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)
                || active.closest("[role=dialog], [role=menu], [role=listbox], .swal2-container")
            )) return;
            if (document.querySelector(".swal2-container, .MuiModal-root:not(.MuiModal-hidden)")) return;
            // пробел на кнопке нажимает её — не перехватываем
            if (event.key === " " && active?.closest("button, [role=button], a")) return;
            input.focus({preventScroll: true});
            const end = input.value.length;
            input.setSelectionRange(end, end);
        };
        document.addEventListener("keydown", onKeyDown, true);
        return () => document.removeEventListener("keydown", onKeyDown, true);
    }, [isChatOpen]);

    // фото к сообщению (см. «Фото к сообщению» ниже)
    const [attachments, setAttachments] = useState([]); // {id, url, promise, ready}
    const [stagedFiles, setStagedFiles] = useState([]); // обычные файлы к отправке: {id, file}
    // запись голосового: null или {startedAt}; сам рекордер — в ref
    const [voiceRec, setVoiceRec] = useState(null);
    const [voiceSeconds, setVoiceSeconds] = useState(0);
    const recorderRef = useRef(null);
    const voiceWaveRef = useRef(null);
    const [uploadQuota, setUploadQuota] = useState(null); // сколько загружено за сегодня (с сервера)
    const refreshQuota = useCallback(() => {
        fetchUploadQuota().then((q) => q && setUploadQuota(q), () => {});
    }, []);
    const refreshQuotaRef = useRef(null);
    refreshQuotaRef.current = refreshQuota;
    // Плашки «сделал скриншот» по чатам (chat_id → [{key, at, name, mine}]); они живут,
    // пока открыта страница.
    const [screenshotChips, setScreenshotChips] = useState(() => new Map());
    const addScreenshotChip = useCallback((chatId, chip) => {
        setScreenshotChips((prev) => {
            const list = prev.get(chatId) ?? [];
            if (list.some((c) => c.key === chip.key)) return prev;
            return new Map(prev).set(chatId, [...list, chip].sort((a, b) => a.at - b.at).slice(-30));
        });
    }, []);
    const addScreenshotChipRef = useRef(null);
    addScreenshotChipRef.current = addScreenshotChip;
    const screenshotNowRef = useRef(null);
    const lastShotAtRef = useRef(0);
    // Сделали скриншот в открытом чате: плашка у нас и у собеседника.
    screenshotNowRef.current = () => {
        const chatId = currentChatId;
        if (!chatId || !selectedChat || currChatProfile?.is_saved_messages || document.visibilityState !== "visible") return;
        if (Date.now() - lastShotAtRef.current < 3000) return;
        lastShotAtRef.current = Date.now();
        const at = Math.floor(Date.now() / 1000);
        const mineId = Number(myAccount?.id) || 0;
        addScreenshotChip(chatId, {key: `${chatId}:${mineId}:${at}`, at, name: "", mine: true});
        sendWS({type: "screenshot-taken", token: localStorage.getItem("DC1-DEVICE-TOKEN"), chat_id: Number(chatId)});
    };
    useEffect(() => {
        // PrintScreen (отпускание), Win+Shift+S, Cmd+Shift+3/4/5
        const onKey = (event) => {
            const shot = event.type === "keyup"
                ? event.key === "PrintScreen"
                : event.metaKey && event.shiftKey && (event.code === "KeyS" || ["Digit3", "Digit4", "Digit5"].includes(event.code));
            if (shot) screenshotNowRef.current?.();
        };
        window.addEventListener("keyup", onKey);
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keyup", onKey);
            window.removeEventListener("keydown", onKey);
        };
    }, []);
    // высота полос над полем ввода (фото — 88px, файлы — 84px)
    const stripsHeight = (attachments.length > 0 ? 88 : 0) + (stagedFiles.length > 0 ? 84 : 0);
    const attachmentsRef = useRef(attachments);
    const stagedFilesRef = useRef(stagedFiles);
    stagedFilesRef.current = stagedFiles;
    // Панель ответа/исправления лежит над полем ввода: лента оставляет под ней место,
    // чтобы последнее сообщение не пряталось за ней (--fg-composer-extra).
    useLayoutEffect(() => {
        const viewport = chatViewportRef.current;
        const composer = composerRef.current;
        if (!viewport || !composer) return undefined;
        const content = document.getElementById("ChatContent");
        const bar = composer.querySelector(".composer-reply");
        const apply = () => {
            const extra = (bar ? bar.offsetHeight + 8 : 0) + (stripsHeight > 0 ? stripsHeight + 8 : 0);
            if (viewport.style.getPropertyValue("--fg-composer-extra") === `${extra}px`) return;
            // лента была прокручена до низа — остаёмся внизу, последнее сообщение не прячется
            const atBottom = content && content.scrollHeight - content.scrollTop - content.clientHeight < 8;
            viewport.style.setProperty("--fg-composer-extra", `${extra}px`);
            if (atBottom) content.scrollTop = content.scrollHeight;
        };
        apply();
        if (!bar) return undefined;
        const observer = new ResizeObserver(apply);
        observer.observe(bar);
        return () => observer.disconnect();
    }, [selectedChat, replyTo, editing, stripsHeight]);
    attachmentsRef.current = attachments;
    const sendingPhotosRef = useRef(false);
    const photoInputRef = useRef(null);
    const [dropActive, setDropActive] = useState(false);
    const hasMessageText = message.trim().length > 0 || attachments.length > 0 || stagedFiles.length > 0;

    // Смайлики в поле ввода — тоже картинками Windows 11. В textarea картинку не
    // вставить, поэтому поверх неё лежит «зеркало» с тем же текстом: обычные
    // буквы — как есть, смайлики — картинками, а текст самого поля становится
    // прозрачным (курсор и выделение остаются его). Шрифт и размеры зеркало берёт
    // у поля, а смайлик в зеркале — тот же символ, просто прозрачный, с картинкой
    // фоном: ширина у него та же, что в поле, и курсор не съезжает.
    const messageParts = useMemo(() => splitEmoji(message), [message]);
    const messageHasEmoji = messageParts.some((part) => typeof part !== "string");
    const mirrorRef = useRef(null);
    const syncMirror = useCallback(() => {
        const mirror = mirrorRef.current;
        const input = messageInputRef.current;
        if (!mirror || !input) return;
        const box = mirror.parentElement.getBoundingClientRect();
        const rect = input.getBoundingClientRect();
        const cs = getComputedStyle(input);
        Object.assign(mirror.style, {
            left: `${rect.left - box.left}px`,
            top: `${rect.top - box.top}px`,
            width: `${input.clientWidth}px`,
            height: `${input.clientHeight}px`,
            font: cs.font,
            letterSpacing: cs.letterSpacing,
            wordSpacing: cs.wordSpacing,
            tabSize: cs.tabSize,
        });
        mirror.scrollTop = input.scrollTop;
    }, []);
    useLayoutEffect(() => {
        if (!messageHasEmoji) return undefined;
        syncMirror();
        const input = messageInputRef.current;
        if (!input) return undefined;
        const observer = new ResizeObserver(syncMirror);
        observer.observe(input);
        return () => observer.disconnect();
    }, [messageHasEmoji, message, syncMirror]);

    // Send message
    async function sendMessage() {
        if (editing) {
            await submitEdit();
            return;
        }
        // выбраны файлы — каждый уходит своим сообщением (кусками, с полосой загрузки)
        if (stagedFiles.length) {
            const files = await offerMusicConversion(stagedFiles.map((s) => s.file), showTopHint);
            if (!files) return;
            const caption = attachments.length ? "" : message.trim();
            const quota = await fetchUploadQuota().catch(() => null);
            if (quota) setUploadQuota(quota);
            const total = files.reduce((sum, f) => sum + f.size, 0);
            if (quota && total > quota.remaining_bytes) {
                showTopHint(`Daily upload limit: ${fileSizeLabel(quota.remaining_bytes)} left of ${fileSizeLabel(quota.limit_bytes)} today`, 4500);
                return;
            }
            files.forEach((f, i) => sendFileMessage(f, i === 0 ? caption : ""));
            setStagedFiles([]);
            if (!attachments.length) {
                setMessage("");
                stopMyTyping();
                return;
            }
            if (caption) setMessage("");
        }
        // выбраны фото — ждём, пока все сожмутся, и отправляем одним сообщением,
        // текст из поля — подписью
        if (attachments.length) {
            if (sendingPhotosRef.current) return;
            sendingPhotosRef.current = true;
            const list = attachments;
            const text = message;
            try {
                const photos = (await Promise.all(list.map((a) => a.promise.catch(() => null))))
                    .filter(Boolean)
                    .map(photoForUpload);
                if (!photos.length) {
                    showTopHint("Couldn't read these photos", 3500);
                    return;
                }
                if (sendText(text, photos)) {
                    setMessage("");
                    clearAttachments();
                    stopMyTyping();
                }
            } finally {
                sendingPhotosRef.current = false;
            }
            return;
        }
        if (sendText(message)) {
            setMessage("");
            stopMyTyping();
        }
    }

    // ===== Фото к сообщению =====
    // Выбранные (кнопкой, вставкой, перетаскиванием) лежат полосой над полем
    // ввода и сразу сжимаются; «отправить» шлёт их одним сообщением.

    function addPhotoFiles(fileList) {
        const files = Array.from(fileList || []).filter(isImageFile);
        if (!files.length) return false;
        const room = PHOTO_MAX_COUNT - attachmentsRef.current.length;
        if (room <= 0) {
            showTopHint(`Up to ${PHOTO_MAX_COUNT} photos in one message`, 3000);
            return true;
        }
        if (files.length > room) showTopHint(`Up to ${PHOTO_MAX_COUNT} photos in one message`, 3000);
        const added = files.slice(0, room).map((file) => {
            const id = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const promise = preparePhoto(file);
            promise.then(
                (photo) => setAttachments((prev) => prev.map((a) => (a.id === id ? {...a, ready: true, preview: photo.preview} : a))),
                () => setAttachments((prev) => prev.map((a) => (a.id === id ? {...a, failed: true} : a))),
            );
            return {id, url: URL.createObjectURL(file), promise, ready: false};
        });
        setAttachments((prev) => [...prev, ...added]);
        messageInputRef.current?.focus();
        return true;
    }

    // Выбрали, перетащили или вставили файлы: картинки идут фото, остальное — файлами.
    function addPickedFiles(fileList) {
        const all = Array.from(fileList || []);
        if (!all.length) return false;
        const photos = all.filter(isImageFile);
        const others = all.filter((f) => !isImageFile(f));
        if (photos.length) addPhotoFiles(photos);
        if (others.length) stageFiles(others);
        return true;
    }

    function stageFiles(files) {
        const accepted = [];
        let total = stagedFilesRef.current.reduce((sum, s) => sum + s.file.size, 0);
        for (const file of files) {
            if (!file.size) {
                showTopHint(`“${file.name}” is empty`, 3000);
            } else if (file.size > FILE_MAX_BYTES) {
                showTopHint(`“${file.name}” is larger than ${fileSizeLabel(FILE_MAX_BYTES)}`, 4000);
            } else if (stagedFilesRef.current.length + accepted.length >= FILE_MAX_COUNT) {
                showTopHint(`Up to ${FILE_MAX_COUNT} files in one go`, 3000);
                break;
            } else if (uploadQuota && total + file.size > uploadQuota.remaining_bytes) {
                showTopHint(`Daily upload limit: ${fileSizeLabel(uploadQuota.remaining_bytes)} left of ${fileSizeLabel(uploadQuota.limit_bytes)} today`, 4500);
            } else {
                total += file.size;
                accepted.push({id: `fl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, file});
            }
        }
        refreshQuota();
        if (accepted.length) {
            setStagedFiles((prev) => [...prev, ...accepted]);
            messageInputRef.current?.focus();
        }
    }

    // Файл уходит кусками; сообщение показываем сразу, с полосой загрузки, а
    // «send-message» — когда все куски у сервера.
    function sendFileMessage(file, caption, voice = null) {
        if (!selectedChat) return;
        const fromId = parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id || 0);
        const chatId = parseInt(selectedChat);
        const uploadId = newUploadId();
        const clientMessageId = `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        lastSendAtRef.current = Date.now();
        const pending = {
            local_id: clientMessageId,
            client_message_id: clientMessageId,
            seq: ++sendSeq,
            pending: true,
            uploading: true,
            chat: {id: currentChatId},
            target_id: chatId,
            user_data: {from_user: {id: fromId}},
            info: {sent_at: Math.floor(Date.now() / 1000)},
            contents: (() => {
                const info = {
                    id: uploadId,
                    name: file.name,
                    mime: file.type || "application/octet-stream",
                    size: file.size,
                    parts: Math.max(1, Math.ceil(file.size / (512 * 1024))),
                };
                return voice
                    ? {type: "voice", text: "", media: {voice: {duration_ms: voice.durationMs, mime_type: info.mime, file: info}}}
                    : {type: "file", text: caption, media: {file: info}};
            })(),
            after_id: Number(lastMessageByChat.get(currentChatId)?.id) || 0,
            ...(replyTo && Number(replyTo.id) > 0 ? {reply_to: replySnapshotOf(replyTo)} : {}),
        };
        pendingRef.current = [...pendingRef.current, pending];
        setPendingMessages((prev) => [...prev, pending]);
        setUploadProgress(clientMessageId, 0);
        setReplyTo(null);
        scrollChatToEnd();
        uploadFileParts(file, uploadId, (done) => setUploadProgress(clientMessageId, done * 0.95)).then(() => {
            pending.uploading = false;
            if (!sendOrQueue(pending, findPending)) pending.throttled = true;
            playSendSound();
            refreshQuota();
        }, (error) => {
            pending.uploading = false;
            setPendingMessages((prev) => prev.map((m) => (m.client_message_id === clientMessageId ? {...m, failed: true} : m)));
            showTopHint(error?.code ? error.message : (voice ? "Couldn't send the voice message" : "Couldn't upload the file"), 4500);
            refreshQuota();
        });
    }

    // Голосовое: MediaRecorder пишет звук, по нажатию «отправить» он уходит как файл
    // (те же куски и лимиты), только сообщением типа «voice».
    async function toggleVoiceRecording() {
        if (recorderRef.current) {
            stopVoiceRecording(true);
            return;
        }
        if (!selectedChat) return;
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
            showTopHint("Voice messages aren't supported in this browser", 4000);
            return;
        }
        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({audio: true});
        } catch (e) {
            showTopHint("Allow microphone access to record voice messages", 4500);
            return;
        }
        const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
            .find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
        let recorder;
        try {
            recorder = new MediaRecorder(stream, mime ? {mimeType: mime} : undefined);
        } catch (e) {
            stream.getTracks().forEach((t) => t.stop());
            showTopHint("Couldn't start recording", 4000);
            return;
        }
        const state = {recorder, stream, chunks: [], startedAt: Date.now(), send: false, timer: null};
        recorder.ondataavailable = (e) => {
            if (e.data && e.data.size) state.chunks.push(e.data);
        };
        recorder.onstop = () => {
            clearInterval(state.timer);
            clearInterval(state.meter);
            state.audio?.close().catch(() => {});
            stream.getTracks().forEach((t) => t.stop());
            if (recorderRef.current === state) recorderRef.current = null;
            setVoiceRec(null);
            setVoiceSeconds(0);
            const durationMs = Date.now() - state.startedAt;
            if (!state.send || durationMs < 700 || !state.chunks.length) return;
            const type = (recorder.mimeType || mime || "audio/webm").split(";")[0];
            const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
            const blob = new Blob(state.chunks, {type: recorder.mimeType || mime || "audio/webm"});
            if (blob.size > FILE_MAX_BYTES) {
                showTopHint("The voice message is too long", 4000);
                return;
            }
            const file = new File([blob], `voice-${Date.now()}.${ext}`, {type: blob.type});
            sendFileMessage(file, "", {durationMs});
        };
        // Дорожка во время записи: громкость микрофона несколько раз в секунду.
        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            const audio = new AudioContextClass();
            const analyser = audio.createAnalyser();
            analyser.fftSize = 512;
            audio.createMediaStreamSource(stream).connect(analyser);
            const data = new Uint8Array(analyser.fftSize);
            state.meter = setInterval(() => {
                const wave = voiceWaveRef.current;
                if (!wave) return;
                analyser.getByteTimeDomainData(data);
                const rms = Math.sqrt(data.reduce((sum, v) => sum + (v - 128) * (v - 128), 0) / data.length) / 128;
                const bar = document.createElement("i");
                bar.style.setProperty("--h", Math.min(1, Math.sqrt(rms) * 1.6).toFixed(2));
                wave.appendChild(bar);
                while (wave.childElementCount > 120) wave.firstElementChild.remove();
            }, 80);
            state.audio = audio;
        } catch (e) { /* без дорожки запись всё равно идёт */ }
        recorderRef.current = state;
        setVoiceRec({startedAt: state.startedAt});
        setVoiceSeconds(0);
        state.timer = setInterval(() => {
            const s = Math.floor((Date.now() - state.startedAt) / 1000);
            setVoiceSeconds(s);
            if (s >= 30 * 60) stopVoiceRecording(true); // потолок — полчаса
        }, 250);
        recorder.start(1000);
    }

    function stopVoiceRecording(send) {
        const state = recorderRef.current;
        if (!state) return;
        state.send = Boolean(send);
        if (state.recorder.state !== "inactive") state.recorder.stop();
    }

    // сменили чат или закрыли страницу — запись не должна остаться включённой
    useEffect(() => () => {
        const state = recorderRef.current;
        if (state) {
            state.send = false;
            try {
                if (state.recorder.state !== "inactive") state.recorder.stop();
            } catch (e) { /* уже остановлен */ }
        }
    }, [selectedChat]);

    function removeAttachment(id) {
        setAttachments((prev) => {
            const gone = prev.find((a) => a.id === id);
            if (gone) URL.revokeObjectURL(gone.url);
            return prev.filter((a) => a.id !== id);
        });
    }

    function clearAttachments() {
        attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.url));
        setAttachments([]);
        setStagedFiles([]);
    }

    // Отправить текст (и фото) в открытый чат (поле ввода, кнопка приветствия в пустом чате).
    function sendText(message, photos = []) {
        if ((message.trim().length > 0 || photos.length > 0) && selectedChat) {
            const fromId = parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id || 0);
            const chatId = parseInt(selectedChat);
            const sentAt = Math.floor(Date.now() / 1000);
            lastSendAtRef.current = Date.now(); // фоновая догрузка истории уступит место
            // сразу показываем сообщение в ленте (с часиками), не дожидаясь сервера
            const clientMessageId = `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
            const pending = {
                local_id: clientMessageId,
                client_message_id: clientMessageId,
                seq: ++sendSeq,
                pending: true,
                // в ленте сообщения разложены по id переписки (не собеседника)
                chat: {id: currentChatId},
                target_id: chatId, // кому — сервер ждёт id собеседника
                user_data: {from_user: {id: fromId}},
                info: {sent_at: sentAt},
                contents: photos.length
                    ? {type: "photo", text: message.trim(), media: {photos}}
                    : {text: message},
                // после какого сообщения с сервера отправлено — там и стоит в ленте,
                // даже если не отправилось, а после него уже пришли новые
                after_id: Number(lastMessageByChat.get(currentChatId)?.id) || 0,
                ...(replyTo && Number(replyTo.id) > 0 ? {reply_to: replySnapshotOf(replyTo)} : {}),
            };
            // слишком часто в этот чат — встаёт в очередь, часики видны сразу.
            // Сессии ещё нет (вход, переподключение) — уйдёт, как только она
            // будет (см. «fg:session-ready» ниже).
            pendingRef.current = [...pendingRef.current, pending];
            if (!sendOrQueue(pending, findPending)) pending.throttled = true;
            setPendingMessages((prev) => [...prev, pending]);
            setReplyTo(null);
            playSendSound();
            scrollChatToEnd();
            return true;
        }
        return false;
    }

    // Стикер в открытый чат: в ленте сразу, как и текст.
    function sendSticker(sticker) {
        if (!selectedChat || !sticker?.pack_id || !(Number(sticker.sticker_id) > 0)) return false;
        const fromId = parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id || 0);
        const chatId = parseInt(selectedChat);
        lastSendAtRef.current = Date.now();
        const clientMessageId = `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const pending = {
            local_id: clientMessageId,
            client_message_id: clientMessageId,
            seq: ++sendSeq,
            pending: true,
            chat: {id: currentChatId},
            target_id: chatId,
            user_data: {from_user: {id: fromId}},
            info: {sent_at: Math.floor(Date.now() / 1000)},
            contents: {type: "sticker", text: "", media: {sticker}},
            after_id: Number(lastMessageByChat.get(currentChatId)?.id) || 0,
            ...(replyTo && Number(replyTo.id) > 0 ? {reply_to: replySnapshotOf(replyTo)} : {}),
        };
        pendingRef.current = [...pendingRef.current, pending];
        if (!sendOrQueue(pending, findPending)) pending.throttled = true;
        setPendingMessages((prev) => [...prev, pending]);
        setReplyTo(null);
        playSendSound();
        scrollChatToEnd();
        return true;
    }

    // ===== Запись о звонке =====
    // Закончился наш исходящий — кладём в переписку обычное сообщение (с повторами,
    // если связи сейчас нет). Чат при этом может быть и не открыт.
    const sendCallRecordRef = useRef(null);
    sendCallRecordRef.current = ({peerId, callId, status, duration_s}) => {
        const fromId = parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id || 0);
        const chatId = userChatsRef.current.find((c) => c?.user_id === peerId)?.chat_id
            ?? (Number(selectedChat) === peerId ? currentChatId : null);
        const call = {status, duration_s};
        const clientMessageId = `web-call-${callId}`;
        const pending = {
            local_id: clientMessageId,
            client_message_id: clientMessageId,
            seq: ++sendSeq,
            pending: true,
            chat: {id: chatId},
            target_id: peerId,
            user_data: {from_user: {id: fromId}},
            info: {sent_at: Math.floor(Date.now() / 1000)},
            contents: {type: "call", text: callMessageText(call), media: {call}},
            after_id: Number(lastMessageByChat.get(chatId)?.id) || 0,
        };
        pendingRef.current = [...pendingRef.current, pending];
        if (!sendOrQueue(pending, findPending)) pending.throttled = true;
        setPendingMessages((prev) => [...prev, pending]);
        if (chatId === currentChatId && isChatNearEnd()) scrollChatToEnd();
    };
    useEffect(() => onCallLog((record) => sendCallRecordRef.current(record)), []);

    // ===== Чаты и сообщения =====
    // Сначала показываем сохранённые (кэш — мгновенно), затем свежие с
    // сервера. Чаты, сообщения и подписка на события запрашиваются разом, как
    // только сессия готова, и заново после каждого переподключения. Ответ
    // потерялся — через DATA_RETRY_MS переспрашиваем.
    const currentChatIdRef = useRef(currentChatId);
    currentChatIdRef.current = currentChatId;
    const pendingRef = useRef(pendingMessages);
    const lastSendAtRef = useRef(0);
    pendingRef.current = pendingMessages;
    const findPending = useCallback(
        (id) => pendingRef.current.find((m) => m.client_message_id === id),
        []
    );

    // Сессия (пере)установлена — всё, что ещё не подтверждено, отправляем
    // (заново). Дубликатов не будет: сервер узнаёт сообщение по client_message_id.
    useEffect(() => {
        const resend = () => pendingRef.current.forEach((p) => {
            if (!p.failed && !p.uploading && p.target_id != null && !isSendQueued(p)) sendPendingMessage(p);
        });
        window.addEventListener("fg:session-ready", resend);
        return () => window.removeEventListener("fg:session-ready", resend);
    }, []);

    // Уведомления: разрешение уже дано — при каждом входе (и переподключении)
    // сообщаем серверу подписку этого браузера. Разрешение могли поменять в
    // настройках браузера — сверяемся, когда пользователь возвращается на вкладку.
    useEffect(() => {
        const sync = () => {
            const permission = notificationPermission();
            setNotifPermission(permission);
            if (permission === "granted" && isSessionReady()) ensureWebPushSubscription();
        };
        sync();
        window.addEventListener("fg:session-ready", sync);
        document.addEventListener("visibilitychange", sync);
        let status = null;
        navigator.permissions?.query({name: "notifications"}).then((s) => {
            status = s;
            status.onchange = sync;
        }).catch(() => {});
        return () => {
            window.removeEventListener("fg:session-ready", sync);
            document.removeEventListener("visibilitychange", sync);
            if (status) status.onchange = null;
        };
    }, []);

    async function enableNotifications() {
        if (notificationPermission() === "denied") {
            showTopHint("Notifications are blocked. Allow them in your browser's site settings", 4500);
            return;
        }
        const permission = await requestWebPush();
        setNotifPermission(permission);
        if (permission === "denied") showTopHint("Notifications are blocked. Allow them in your browser's site settings", 4500);
    }

    // Подтверждения нет — не ждём бесконечно: проверяем связь и отправляем
    // снова через SEND_RETRY_MS (ответ или его запрос мог потеряться). Сервер
    // узнаёт повтор по client_message_id и просто подтверждает уже сохранённое.
    useEffect(() => {
        const retries = new Map(); // client_message_id → {n, at}
        const timer = setInterval(() => {
            const now = Date.now();
            const alive = new Set();
            for (const p of pendingRef.current) {
                const id = p.client_message_id;
                if (p.failed || p.target_id == null) continue;
                alive.add(id);
                // ещё в очереди анти-флуда или сессии нет — ждать нечего
                if (isSendQueued(p) || !sendStartedAt.has(id) || !isSessionReady()) {
                    retries.delete(id);
                    continue;
                }
                const r = retries.get(id) ?? {n: 0, at: now};
                retries.set(id, r);
                // фото ещё уходит на сервер — ждать ответа рано, а повтор
                // отправил бы те же мегабайты заново (и так без конца)
                if (isUploading()) {
                    r.at = now;
                    continue;
                }
                // фото: повтор — это снова все мегабайты, поэтому ждём дольше;
                // при обрыве связи оно и так уйдёт заново после переподключения
                const schedule = p.contents?.media ? MEDIA_RETRY_MS : SEND_RETRY_MS;
                const wait = schedule[Math.min(r.n, schedule.length - 1)];
                if (now - r.at < wait) continue;
                if (r.n === 0 && !p.contents?.media) probeConnection(); // связь могла молча оборваться
                r.n += 1;
                r.at = now;
                sendPendingMessage(p);
            }
            for (const id of retries.keys()) if (!alive.has(id)) retries.delete(id);
        }, 500);
        return () => clearInterval(timer);
    }, []);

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

        // Список сообщений с сервера — главный: что удалено на сервере, должно
        // пропасть и здесь. Но пока ответ идёт, могут прийти новые сообщения или
        // удаления в реальном времени — их ответ на более ранний запрос не
        // должен ни затереть, ни вернуть. Поэтому каждый запрос помнит, с какого
        // «живого» события он начался (since), а живые события — свой номер.
        let reqSeq = 0;
        let liveSeq = 0;
        const liveAt = new Map();    // сообщение → номер, когда пришло вживую
        const deletedAt = new Map(); // сообщение → номер, когда удалено вживую
        const streams = new Map();   // req_id → {since, chats}
        const newChatAskedAt = new Map(); // чат, которого нет в списке → когда спрашивали
        const idKey = (m) => `${m?.chat?.id}:${m?.id}`;
        const cameAfter = (m, since) => (liveAt.get(idKey(m)) ?? 0) > since;
        const goneAfter = (m, since) => (deletedAt.get(idKey(m)) ?? 0) > since;
        const addLive = (msg) => {
            // своё фото сервер возвращает без содержимого — берём его из
            // временной копии, чтобы не скачивать то, что только что отправили
            const mine = msg?.client_message_id != null ? findPending(msg.client_message_id) : null;
            const local = mine?.contents?.media?.photos;
            if (local?.length && Number(msg?.id) > 0) {
                local.forEach((ph, i) => {
                    if (ph?.data) rememberPhotoSrc(msg?.chat?.id, Number(msg.id), i, `data:${ph.mime || "image/jpeg"};base64,${ph.data}`, "full", ph.hash);
                    if (ph?.small) rememberPhotoSrc(msg?.chat?.id, Number(msg.id), i, `data:image/jpeg;base64,${ph.small}`, "small", ph.hash);
                });
            }
            liveAt.set(idKey(msg), ++liveSeq);
            const key = messageKey(msg);
            setUserMessages((prev) => (prev.some((m) => messageKey(m) === key) ? prev : [...prev, msg]));
        };
        const requestMessages = () => {
            const reqId = `msgs-${++reqSeq}`;
            streams.set(reqId, {since: liveSeq, chats: new Set()});
            if (streams.size > 8) streams.delete(streams.keys().next().value);
            request("get_messages", {...MESSAGES_REQUEST, req_id: reqId});
        };

        takeChatCache().then((cache) => {
            if (!alive || !cache) return;
            if (!serverDataRef.current.chats && Array.isArray(cache.chats)) setUserChats(cache.chats);
            if (!serverDataRef.current.messages && Array.isArray(cache.messages)) setUserMessages(cache.messages);
        });

        // Список чатов приходит сразу без аватарок (has_avatar), сами аватарки —
        // следом пачками chat_avatars. Пока их нет — оставляем прежние (из кэша).
        const withOldAvatars = (chats, prev) => {
            const oldAvatars = new Map(prev.map((c) => [c.chat_id, c.avatar_base64]));
            return chats.map((c) => (c.has_avatar && !c.avatar_base64 && oldAvatars.get(c.chat_id)
                ? {...c, avatar_base64: oldAvatars.get(c.chat_id)}
                : c));
        };
        // Частями (partial): каждая часть сразу заменяет свои чаты в списке, ещё не
        // пришедшие остаются из кэша; последний ответ (done) говорит, какие чаты
        // есть вообще, — лишние убираем. Старый сервер присылает список целиком.
        const offChats = onWS("get_chats", (payload) => {
            if (!payload.is_ok) return;
            waiting.chats = false;
            serverDataRef.current.chats = true;
            const chats = payload['chats'] ?? [];
            for (const c of chats) {
                if (c && c.chat_id != null && Number.isFinite(Number(c.unread_count))) {
                    // сервер считает всё сам — свои пометки по этому чату сбрасываем
                    unreadChats = unreadChats.filter((id) => id !== c.chat_id);
                    if (Number(c.unread_count) > 0) serverUnread.set(c.chat_id, Number(c.unread_count));
                    else serverUnread.delete(c.chat_id);
                }
            }
            if (payload['partial']) {
                const ids = new Set(chats.map((c) => c.chat_id));
                setUserChats((prev) => [
                    ...withOldAvatars(chats, prev),
                    ...prev.filter((c) => !ids.has(c.chat_id)),
                ]);
                return;
            }
            if (payload['done']) {
                const ids = new Set(payload['chat_ids'] ?? []);
                setUserChats((prev) => prev.filter((c) => ids.has(c.chat_id)));
                return;
            }
            setUserChats((prev) => withOldAvatars(chats, prev));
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
            const stream = streams.get(payload['req_id']);
            const since = stream ? stream.since : 0;
            stream?.chats.add(chatId);
            // удалённые вживую уже после запроса — не возвращаем
            const fresh = (payload['messages'] ?? []).filter((m) => !goneAfter(m, since));
            const freshKeys = new Set(fresh.map(idKey));
            serverDataRef.current.messages = true;
            setUserMessages((prev) => [
                ...prev.filter((m) => m?.chat?.id !== chatId),
                // этот чат — ровно как на сервере, плюс пришедшие вживую после запроса
                ...fresh,
                ...prev.filter((m) => m?.chat?.id === chatId && cameAfter(m, since) && !freshKeys.has(idKey(m))),
            ]);
        });
        const offMessages = onWS("get_messages", (payload) => {
            if (!payload.is_ok) return;
            waiting.messages = false;
            serverDataRef.current.messages = true;
            setServerMessagesReady(true);
            const stream = streams.get(payload['req_id']);
            streams.delete(payload['req_id']);
            if (!payload['streamed']) {
                setUserMessages(payload['messages'] ?? []);
            } else if (stream) {
                // чатов, по которым сервер ничего не прислал, у нас больше нет
                setUserMessages((prev) => prev.filter((m) => stream.chats.has(m?.chat?.id) || cameAfter(m, stream.since)));
            }
        });
        // Ответ на отправку. Если сервер вернул само сообщение — сразу кладём
        // его в ленту; если нет и событие о нём не пришло быстро — перезапрашиваем
        // сообщения, чтобы отправленное не висело с часиками.
        let sentSyncTimer = 0;
        const offSent = onWS("send-message", (payload) => {
            if (!payload.is_ok) {
                // сервер отказал (например, «пустое» сообщение из ㅤ) — помечаем «!»
                // именно это сообщение; старый ответ без client_message_id — самое
                // старое неподтверждённое
                const failedId = payload['client_message_id'];
                // слишком часто или сбой на сервере — не ошибка: ждём с часиками
                // и отправляем снова
                const retryLater = payload.error === "Too many messages" || payload.error === "Try again";
                if (retryLater && failedId) {
                    const p = findPending(failedId);
                    if (p && !p.failed) {
                        deferSend(p, payload.retry_after_ms, findPending, payload.error === "Try again");
                        if (!p.throttled) {
                            setPendingMessages((prev) => prev.map((m) => (
                                m.client_message_id === failedId ? {...m, throttled: true} : m
                            )));
                        }
                        return;
                    }
                }
                if (payload.error === "Photo missing" && failedId) {
                    // сервер потерял фото, на которое мы сослались по хешу — шлём целиком
                    const p = findPending(failedId);
                    if (p && !p.failed) {
                        (payload.missing || []).forEach((h) => unmarkPhotoOnServer(h));
                        sendFullPhotos.add(failedId);
                        sendPendingMessage(p);
                        return;
                    }
                }
                if (payload.error === "Messaging restricted") {
                    showTopHint("You can't message this user", 3500);
                } else if (["quota_exceeded", "file_too_large", "upload_incomplete"].includes(payload.code)) {
                    showTopHint(payload.error, 4500);
                    refreshQuotaRef.current?.();
                }
                setPendingMessages((prev) => {
                    const i = failedId
                        ? prev.findIndex((m) => m.client_message_id === failedId && !m.failed)
                        : prev.findIndex((m) => m.pending && !m.failed);
                    if (i === -1) return prev;
                    const next = prev.slice();
                    next[i] = {...next[i], failed: true};
                    return next;
                });
                return;
            }
            const msg = payload['message'];
            if (msg?.client_message_id != null) {
                sendStartedAt.delete(msg.client_message_id);
                sendFullPhotos.delete(msg.client_message_id);
                setUploadProgress(msg.client_message_id, 1);
                // сервер сохранил эти фото — в следующий раз грузить их не нужно
                messagePhotos(msg).forEach((ph) => markPhotoOnServer(ph?.hash));
            }
            // Первое сообщение в новый чат (в том числе в «Saved Messages»): сервер
            // только что создал переписку. Открытый чат и ещё не подтверждённые
            // сообщения переходят на её id, а список чатов освежаем — она в нём появится.
            const sentFrom = msg?.client_message_id != null ? findPending(msg.client_message_id) : null;
            const newChatId = Number(msg?.chat?.id);
            if (sentFrom && sentFrom.chat?.id == null && Number.isFinite(newChatId)) {
                const target = sentFrom.target_id;
                const moveToChat = (list) => list.map((m) => (
                    m.chat?.id == null && m.target_id === target ? {...m, chat: {id: newChatId}} : m
                ));
                pendingRef.current = moveToChat(pendingRef.current);
                setPendingMessages(moveToChat);
                if (String(selectedChatRef.current) === String(target) && currentChatIdRef.current == null) {
                    current_chat_super_id.id = newChatId;
                    currentChatIdRef.current = newChatId;
                    setCurrentChatId(newChatId);
                    setCurrChatProfile((p) => (p && p.chat_id == null ? {...p, chat_id: newChatId} : p));
                }
                request("get_chats", CHATS_REQUEST);
            }
            if (msg && msg.chat && msg.contents) {
                addLive(msg);
            } else {
                clearTimeout(sentSyncTimer);
                sentSyncTimer = setTimeout(() => {
                    if (alive && pendingRef.current.some((m) => !m.failed)) requestMessages();
                }, SENT_SYNC_MS);
            }
            scrollChatToEnd();
        });
        // новые сообщения в реальном времени (свои с других устройств и чужие)
        const offEvents = onWS("event", (payload) => {
            const data = payload['event_data'];
            const type = data?.['type'];
            const msg = data?.['message'];
            // сообщение удалили (здесь, на другом устройстве или собеседник у всех)
            // звонок: сигнал от собеседника (приглашение, ответ, SDP, ICE, конец)
            if (type === "call_signal") {
                handleCallSignal(data, (userId) => {
                    const chat = userChatsRef.current.find((c) => c?.user_id === userId);
                    return chat ? {name: userDisplayName(chat) || chat.name, avatar: avatarSrc(chat)} : null;
                });
                return;
            }
            // сервер ответил «отправлено», но записать сообщение не смог
            if (type === "send_message_failed") {
                const gone = {chat: {id: data['chat_id']}, id: data['message_id']};
                const goneKey = idKey(gone);
                deletedAt.set(goneKey, ++liveSeq);
                setUserMessages((prev) => prev.filter((m) => idKey(m) !== goneKey));
                showTopHint("Message was not sent. Please try again", 4000);
                return;
            }
            // чат удалён (мной здесь или на другом устройстве, или собеседником)
            if (type === "chat_deleted") {
                forgetChatMedia(Number(data['chat_id']));
                removeChatRef.current(Number(data['chat_id']));
                return;
            }
            // изменилась запись чата (например, собеседник заблокировал или разблокировал)
            if (type === "db_user_chat_changed" && data['user_chat']) {
                const chatId = Number(data['chat_id'] ?? data['user_chat'].chat_id);
                const uc = data['user_chat'];
                const fields = {};
                // «в сети» отсюда не берём (в записи чата это заглушки) — только
                // presence_status; если собеседник заблокировал, статус скрываем
                for (const key of ["is_blocked", "is_blocked_by_peer", "is_muted", "muted_until"]) {
                    if (key in uc) fields[key] = uc[key];
                }
                // имя, номер и фото — как их теперь показывает собеседник (приватность)
                for (const key of ["name", "username", "phone_number", "avatar_base64", "is_verified"]) {
                    if (key in uc) fields[key] = uc[key];
                }
                // без этого прежнее фото вернулось бы из кэша
                if ("avatar_base64" in uc) fields.has_avatar = Boolean(uc.avatar_base64);
                if (uc.is_blocked_by_peer) Object.assign(fields, {is_online: false, last_seen: null});
                setUserChats((prev) => prev.map((c) => (c.chat_id === chatId ? {...c, ...fields} : c)));
                setCurrChatProfile((p) => (p && p.chat_id === chatId ? {...p, ...fields} : p));
                return;
            }
            // собеседник в сети / вышел (с временем последней активности)
            if (type === "presence_status") {
                const userId = Number(data['user_id']);
                const isOnline = Boolean(data['is_online']);
                const lastSeen = data['last_seen'] != null ? Number(data['last_seen']) : null;
                const apply = (c) => {
                    if (!c || Number(c.user_id) !== userId || c.is_saved_messages) return c;
                    // не в сети и без времени — время скрыто: «last seen recently»
                    return {...c, is_online: isOnline, last_seen: isOnline ? c.last_seen : lastSeen};
                };
                setUserChats((prev) => prev.map(apply));
                setCurrChatProfile(apply);
                setPresenceNow(Date.now());
                return;
            }
            // я сам печатаю с другого устройства
            if (type === "own_typing_status") {
                setOwnTyping(Number(data['chat_id']), Boolean(data['is_typing']));
                return;
            }
            // собеседник печатает (или перестал)
            if (type === "typing_status") {
                setPeerTyping(Number(data['chat_id']), Boolean(data['is_typing']));
                return;
            }
            // собеседник прочитал — у моих сообщений до этого номера две галочки
            if (type === "messages_read") {
                const chatId = Number(data['chat_id']);
                const upTo = Number(data['last_read_message_id']) || 0;
                setPeerReadByChat((prev) => {
                    if ((prev.get(chatId) ?? 0) >= upTo) return prev;
                    const next = new Map(prev);
                    next.set(chatId, upTo);
                    return next;
                });
                return;
            }
            // сообщение закрепили или открепили (кто-то из двоих, на любом устройстве)
            if (type === "message_pinned") {
                const chatId = Number(data['chat_id']);
                const pinnedId = Number(data['message_id']);
                setPinnedByChat((prev) => {
                    const rest = (prev.get(chatId) ?? []).filter((m) => Number(m?.id) !== pinnedId);
                    return new Map(prev).set(chatId, data['is_pinned'] && data['message'] ? [data['message'], ...rest] : rest);
                });
                if (data['is_pinned']) setPinnedIdx(0);
                return;
            }
            // собеседник сделал скриншот чата
            if (type === "screenshot_taken") {
                const chatKey = Number(data['chat_id']);
                const at = Number(data['at']) || Math.floor(Date.now() / 1000);
                if (chatKey) {
                    addScreenshotChipRef.current?.(chatKey, {
                        key: `${chatKey}:${data['user_id']}:${at}`, at, name: String(data['name'] || "Someone"), mine: false,
                    });
                }
                return;
            }
            // сообщение исправили (я с другого устройства или собеседник)
            if (type === "message_edited" && msg) {
                applyEditedRef.current?.(msg);
                return;
            }
            if (type === "message_deleted" && msg) {
                forgetMessageMedia(Number(msg.chat?.id ?? data['chat_id']), Number(msg.id));
                // удалённое сообщение больше не закреплено
                setPinnedByChat((prev) => {
                    const chatKey = Number(msg.chat?.id ?? data['chat_id']);
                    const list = prev.get(chatKey);
                    if (!list?.some((m) => Number(m?.id) === Number(msg.id))) return prev;
                    return new Map(prev).set(chatKey, list.filter((m) => Number(m?.id) !== Number(msg.id)));
                });
                const gone = {chat: {id: msg.chat?.id ?? data['chat_id']}, id: msg.id};
                const goneKey = idKey(gone);
                deletedAt.set(goneKey, ++liveSeq);
                setUserMessages((prev) => prev.filter((m) => idKey(m) !== goneKey));
                setOlderByChat((prev) => {
                    const list = prev.get(gone.chat.id);
                    if (!list || !list.some((m) => idKey(m) === goneKey)) return prev;
                    const next = new Map(prev);
                    next.set(gone.chat.id, list.filter((m) => idKey(m) !== goneKey));
                    return next;
                });
                // и из сохранённой в браузере истории, ещё не показанной
                const parked = parkedRef.current.get(gone.chat.id);
                if (parked?.messages.some((m) => idKey(m) === goneKey)) {
                    parked.messages = parked.messages.filter((m) => idKey(m) !== goneKey);
                    saveHistoryChat(gone.chat.id, parked.messages, parked.complete);
                }
                return;
            }
            if (!msg || (type !== "send_message" && type !== "receive_message")) return;
            // одно и то же событие приходит дважды (напрямую и из журнала событий) —
            // второй раз ни прокрутки, ни счёта
            const seenBefore = liveAt.has(idKey(msg));
            if (type === "receive_message") setPeerTyping(msg['chat']?.['id'], false);
            addLive(msg);
            // написал новый человек (или я новому с другого устройства): такого чата
            // в списке ещё нет — перезапрашиваем список, не чаще раза в несколько секунд
            const chatOfEvent = msg['chat']?.['id'];
            if (chatOfEvent != null && !userChatsRef.current.some((c) => c?.chat_id === chatOfEvent)
                && Date.now() - (newChatAskedAt.get(chatOfEvent) ?? 0) > DATA_RETRY_MS) {
                newChatAskedAt.set(chatOfEvent, Date.now());
                request("get_chats", CHATS_REQUEST);
            }
            if (seenBefore) return;
            // разговор, в котором участвовал сам, — не новость: без звука и счётчика
            const ownCall = callRecord(msg) && isCallSeenByCallee(callRecord(msg));
            if (type === "receive_message" && !ownCall) {
                const chatOfMsg = userChatsRef.current.find((c) => c?.chat_id === msg['chat']?.['id']);
                if (!isChatMuted(chatOfMsg)) playReceiveSound();
            }
            const isOpenChat = msg['chat']?.['id'] === currentChatIdRef.current;
            if (type === "receive_message" && !isOpenChat && !ownCall) unreadChats.push(msg['chat']?.['id']);
            if (!isOpenChat) return;
            if (isChatNearEnd()) {
                scrollChatToEnd();
            } else if (type === "receive_message" || !sentHere.has(msg.client_message_id)) {
                // листают историю далеко вверху — не прокручиваем, а считаем у стрелки
                // (чужие и свои, отправленные с других устройств)
                setNewBelowCount((n) => n + 1);
                setShowScrollDown(true);
            }
        });

        const retry = () => {
            if (!alive || !isSessionReady() || attempts >= DATA_RETRY_LIMIT) return;
            if (!waiting.chats && !waiting.messages) return;
            attempts += 1;
            if (waiting.chats) request("get_chats", CHATS_REQUEST);
            if (waiting.messages) requestMessages();
            retryTimer = setTimeout(retry, DATA_RETRY_MS);
        };

        const loadAll = () => {
            if (!alive || !isSessionReady()) return;
            clearTimeout(retryTimer);
            attempts = 0;
            waiting.chats = true;
            waiting.messages = true;
            request("get_chats", CHATS_REQUEST);
            requestMessages();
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
        }
        // Порядок — как на сервере: по номеру сообщения в чате (при равенстве — по
        // времени). Порядок прихода в браузер не годится: ответ сервера частями,
        // события в реальном времени и повторы приходят вперемешку.
        for (const [id, list] of byChat) {
            let sorted = true;
            for (let i = 1; i < list.length; i += 1) {
                if (compareMessages(list[i - 1], list[i]) > 0) { sorted = false; break; }
            }
            if (!sorted) list.sort(compareMessages);
            last.set(id, list[list.length - 1]);
        }
        return {messagesByChat: byChat, lastMessageByChat: last};
    }, [userMessages]);
    // Список чатов — сверху те, где писали последними (в том числе только что
    // отправленное с часиками). Время — из последнего известного сообщения или
    // из списка чатов, что новее.
    const sortedChats = useMemo(() => {
        const pendingAt = new Map();
        for (const p of pendingMessages) {
            const id = p?.chat?.id;
            if (id != null && !p.failed) pendingAt.set(id, Math.max(pendingAt.get(id) ?? 0, Number(p.info?.sent_at) || 0));
        }
        const timeOf = (chat) => Math.max(
            Number(chat.last_message_time) || 0,
            Number(lastMessageByChat.get(chat.chat_id)?.info?.sent_at) || 0,
            pendingAt.get(chat.chat_id) ?? 0,
        );
        return userChats
            .map((chat, i) => ({chat, i, t: timeOf(chat)}))
            .sort((a, b) => (b.t - a.t) || (a.i - b.i))
            .map((x) => x.chat);
    }, [userChats, lastMessageByChat, pendingMessages]);
    const currChatMessages = useMemo(() => {
        const recent = messagesByChat.get(currentChatId) ?? NO_MESSAGES;
        // подгруженная календарём история — перед последними сообщениями
        const older = olderByChat.get(currentChatId);
        let server = recent;
        if (older?.length) {
            const firstRecent = recent.reduce((min, m) => Math.min(min, Number(m?.id) || Infinity), Infinity);
            const before = older.filter((m) => (Number(m?.id) || 0) < firstRecent);
            if (before.length) server = [...before, ...recent];
        }
        let mine = pendingMessages.filter((m) => m.chat.id === currentChatId);
        // сервер уже вернул это сообщение (тот же client_message_id) — временную
        // копию не показываем, даже на один кадр до её удаления: иначе два пузыря
        // с одним ключом, и React пересоздаёт элемент (мигание, повторный «вылет»)
        if (mine.length && server.length) {
            const confirmed = new Set(server.slice(-50).map((m) => m?.client_message_id).filter(Boolean));
            if (confirmed.size) mine = mine.filter((m) => !confirmed.has(m.client_message_id));
        }
        if (!mine.length) return server;
        // Неподтверждённые (и неотправленные) стоят сразу после сообщения, за
        // которым их отправили: новые сообщения встают ниже, а не над ними.
        const queue = mine
            .map((m, i) => ({m, i, after: Number(m.after_id) || 0}))
            .sort((a, b) => a.after - b.after || a.i - b.i);
        const out = [];
        let q = 0;
        for (const msg of server) {
            const id = Number(msg?.id) || 0;
            while (id && q < queue.length && queue[q].after < id) out.push(queue[q++].m);
            out.push(msg);
        }
        while (q < queue.length) out.push(queue[q++].m);
        return out;
    }, [messagesByChat, olderByChat, pendingMessages, currentChatId]);

    // В ленте рисуем только последние сообщения, а более ранние добавляем
    // пачками, когда долистали почти до верха. У каждого пузыря размытие фона
    // (backdrop-filter): сотни таких слоёв разом видеокарта собирает секундами —
    // отсюда было подвисание при открытии длинной переписки.
    const [renderWindow, setRenderWindow] = useState({chatId: null, count: RENDER_INITIAL});
    const renderCount = renderWindow.chatId === currentChatId ? renderWindow.count : RENDER_INITIAL;
    const visibleMessages = useMemo(
        () => (currChatMessages.length > renderCount ? currChatMessages.slice(-renderCount) : currChatMessages),
        [currChatMessages, renderCount]
    );
    const hasHiddenMessages = currChatMessages.length > renderCount;
    // Сообщение уже на сервере, а «95%» висит: ответ на отправку не дошёл или пришёл
    // раньше события о сообщении. Раз сообщение в ленте подтверждено — догружено всё.
    useEffect(() => {
        for (const m of visibleMessages) {
            const id = m?.client_message_id;
            if (id != null && !m.pending && !m.failed && hasUploadProgress(id) && !isRevealed(id)) setUploadProgress(id, 1);
        }
    }, [visibleMessages]);
    // Музыка чата по порядку: после песни включается предыдущая в ленте.
    useEffect(() => {
        setMusicQueue(currentChatId, currChatMessages
            .filter((m) => Number(m?.id) > 0 && !m.pending && !m.failed && messageFile(m)?.kind === "audio")
            .map((m) => ({id: m.id, file: messageFile(m)})));
    }, [currChatMessages, currentChatId]);

    // ===== Календарь: переход к дню =====
    const olderRef = useRef(olderByChat);
    olderRef.current = olderByChat;
    const messagesByChatRef = useRef(messagesByChat);
    messagesByChatRef.current = messagesByChat;
    const currChatMessagesRef = useRef(currChatMessages);
    currChatMessagesRef.current = currChatMessages;

    // дни с сообщениями: что уже есть здесь + полный список с сервера
    const calendarDays = useMemo(() => {
        const map = new Map();
        for (const m of currChatMessages) {
            const at = m?.info?.sent_at;
            if (!at || m.failed) continue;
            const key = localDayKey(at);
            const cur = map.get(key);
            if (cur) cur.count += 1;
            else map.set(key, {first_id: Number(m.id) || 0, count: 1});
        }
        const fromServer = chatDays.get(currentChatId);
        if (fromServer) {
            for (const [key, info] of fromServer) {
                const cur = map.get(key);
                map.set(key, cur && cur.count > info.count ? cur : info);
            }
        }
        return map;
    }, [currChatMessages, chatDays, currentChatId]);

    const openCalendar = (anchorEl, dayKey) => {
        if (calendar?.anchorEl === anchorEl) {
            setCalendar(null);
            return;
        }
        setCalendar({anchorEl, day: dayKey});
        loadChatDays(currentChatId);
    };

    // Дни чата с сообщениями (для календаря и статистики в карточке профиля).
    const loadChatDays = (chatId) => {
        askWS("get_chat_days", {
            chat_id: chatId,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        }, (p) => p.chat_id === chatId).then((res) => {
            if (!res.is_ok) return;
            const map = new Map((res.days ?? []).map((d) => [d.day, {first_id: d.first_id, count: d.count}]));
            setChatDays((prev) => new Map(prev).set(chatId, map));
        }).catch(() => {});
    };

    // ===== История: более ранние сообщения с сервера =====
    // Общий список с сервера — только последние сообщения чата (на каждый чат
    // от 5 до 100); более ранние догружаем страницами по 100: в фоне для всех
    // чатов (сначала открытый), при прокрутке вверх и для календаря. Всё
    // загруженное сохраняется в браузере (utils/HistoryCache).
    const [loadingOlder, setLoadingOlder] = useState(false);
    const olderBusyRef = useRef(false);
    const olderDoneRef = useRef(new Set()); // чаты, где раньше уже ничего нет
    // самое раннее загруженное по чату — сразу, не дожидаясь перерисовки
    const oldestKnownRef = useRef(new Map());
    const chatLocksRef = useRef(new Map()); // чат -> запрос страницы, который идёт сейчас
    // Сохранённая в браузере история, ещё не присоединённая к ленте: между ней
    // и последними сообщениями с сервера мог появиться разрыв (пока приложение
    // было закрыто, пришло больше сообщений, чем сервер отдаёт сразу).
    const parkedRef = useRef(new Map()); // чат -> {messages, complete, maxId}
    const [historyTick, setHistoryTick] = useState(0); // «сохранить ещё раз» (например, чат стал complete)
    const minId = (list, start = Infinity) =>
        (list ?? []).reduce((min, m) => Math.min(min, Number(m?.id) || Infinity), start);
    const oldestLoadedId = (chatId) => minId(
        messagesByChatRef.current.get(chatId),
        minId(olderRef.current.get(chatId), oldestKnownRef.current.get(chatId) ?? Infinity),
    );
    const noteOldest = (chatId, id) => {
        if (!Number.isFinite(id)) return;
        oldestKnownRef.current.set(chatId, Math.min(oldestKnownRef.current.get(chatId) ?? Infinity, id));
    };
    const markHistoryDone = (chatId) => {
        if (olderDoneRef.current.has(chatId)) return;
        olderDoneRef.current.add(chatId);
        setHistoryTick((n) => n + 1);
    };
    // добавить ранние сообщения в начало ленты чата (только те, что раньше уже загруженных)
    const prependOlder = (chatId, list) => {
        if (!list.length) return;
        noteOldest(chatId, minId(list));
        setOlderByChat((prev) => {
            const cur = prev.get(chatId) ?? [];
            const curMin = minId(cur);
            const add = list.filter((m) => (Number(m?.id) || 0) < curMin);
            return add.length ? new Map(prev).set(chatId, [...add, ...cur]) : prev;
        });
    };

    // Сохранённая история чата стыкуется с загруженной, если между ними нет
    // разрыва: её самое новое сообщение не раньше самого раннего загруженного.
    // noOlder — сервер сказал, что раньше загруженного ничего нет: значит, всё
    // сохранённое ниже удалено.
    const connectParked = (chatId, noOlder = false) => {
        const parked = parkedRef.current.get(chatId);
        if (!parked) return false;
        const oldest = oldestLoadedId(chatId);
        if (Number.isFinite(oldest) && oldest <= parked.maxId + 1) {
            parkedRef.current.delete(chatId);
            prependOlder(chatId, parked.messages.filter((m) => (Number(m?.id) || 0) < oldest));
            if (parked.complete) markHistoryDone(chatId);
            return true;
        }
        if (noOlder) {
            parkedRef.current.delete(chatId);
            dropHistoryChat(chatId); // сохранённое целиком удалено на сервере
            markHistoryDone(chatId);
        }
        return false;
    };

    // Одна страница раньше уже загруженного. Запросы по одному чату идут по
    // очереди (фон, прокрутка и календарь не берут одну и ту же страницу).
    // beforeApply — прямо перед тем, как страница попадёт в ленту (запомнить
    // прокрутку и т. п.).
    const fetchOlderPage = (chatId, {beforeApply, background = false} = {}) => {
        const prevLock = chatLocksRef.current.get(chatId) ?? Promise.resolve();
        const run = prevLock.catch(() => {}).then(async () => {
            if (olderDoneRef.current.has(chatId)) return {got: [], hasOlder: false};
            if (connectParked(chatId)) return {got: [], hasOlder: !olderDoneRef.current.has(chatId), connected: true};
            // ещё ничего не загружено (сервер прислал последние сообщения не всем
            // чатам) — без опоры: сервер отдаст самые новые
            const oldest = oldestLoadedId(chatId);
            const reqId = `hist-${chatId}-${oldest}-${Date.now()}`;
            const res = await askWS("get_chat_history_page", {
                chat_id: chatId,
                anchor_message_id: Number.isFinite(oldest) ? oldest : undefined,
                before_limit: 100,
                after_limit: 0,
                without_media: true,
                background,
                // загрузка истории — ещё не чтение: прочитанное сайт отмечает сам
                // (mark-chat-read), тогда и собеседник видит две галочки
                no_mark_read: true,
                req_id: reqId,
            }, (p) => p.req_id === reqId || (p.req_id == null && p.chat_id === chatId));
            if (!res.is_ok) return {got: [], hasOlder: false, failed: true};
            const got = (res.messages ?? [])
                .filter((m) => (Number(m?.id) || 0) < oldest)
                .sort(compareMessages);
            const hasOlder = Boolean(res.has_older) && got.length > 0;
            if (got.length) {
                beforeApply?.(got);
                prependOlder(chatId, got);
            }
            // дошли до сохранённой истории — дальше берём её, без запросов
            if (!connectParked(chatId, !hasOlder) && !hasOlder) markHistoryDone(chatId);
            return {got, hasOlder: hasOlder && !olderDoneRef.current.has(chatId)};
        });
        chatLocksRef.current.set(chatId, run);
        run.finally(() => {
            if (chatLocksRef.current.get(chatId) === run) chatLocksRef.current.delete(chatId);
        }).catch(() => {});
        return run;
    };

    // Для календаря: догружаем, пока не дойдём до нужного сообщения — без
    // пропусков в ленте.
    const loadOlderUntil = async (chatId, firstId) => {
        for (let page = 0; page < 200; page += 1) {
            const oldest = oldestLoadedId(chatId);
            if (!Number.isFinite(oldest) || oldest <= firstId || olderDoneRef.current.has(chatId)) return;
            const {got, hasOlder, connected} = await fetchOlderPage(chatId);
            if (connected) continue;
            if (!got.length || !hasOlder) return;
        }
    };

    // Прокрутили к самому верху, а показано уже всё загруженное — берём
    // следующую страницу с сервера; прокрутка остаётся на месте.
    useEffect(() => {
        const content = document.getElementById("ChatContent");
        if (!content || hasHiddenMessages || currentChatId == null) return undefined;
        const chatId = currentChatId;
        const onScroll = async () => {
            if (content.scrollTop > GROW_THRESHOLD_PX || olderBusyRef.current) return;
            if (olderDoneRef.current.has(chatId) || content.scrollHeight <= content.clientHeight) return;
            if (!Number.isFinite(oldestLoadedId(chatId))) return;
            olderBusyRef.current = true;
            setLoadingOlder(true);
            try {
                await fetchOlderPage(chatId, {
                    beforeApply: (got) => {
                        if (currentChatIdRef.current !== chatId) return;
                        growAnchorRef.current = {height: content.scrollHeight, top: content.scrollTop};
                        setRenderWindow({chatId, count: currChatMessagesRef.current.length + got.length});
                    },
                });
            } catch {
                // нет ответа — попробуем при следующей прокрутке
            } finally {
                olderBusyRef.current = false;
                setLoadingOlder(false);
            }
        };
        content.addEventListener("scroll", onScroll, {passive: true});
        return () => content.removeEventListener("scroll", onScroll);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasHiddenMessages, currentChatId]);

    // ===== Сохранённая в браузере история и фоновая подгрузка =====
    // При запуске: сохранённую историю откладываем (parkedRef), спрашиваем у
    // сервера, что из неё удалили, пока приложение было закрыто
    // (get_deleted_messages), и, когда пришли последние сообщения, стыкуем её с
    // ними. Затем в фоне догружаем раньше — для всех чатов, начиная с открытого.
    const [serverMessagesReady, setServerMessagesReady] = useState(false);
    const [historyReady, setHistoryReady] = useState(false); // удалённое сверено
    const historySyncedAtRef = useRef(null);
    const userChatsRef = useRef(userChats);
    userChatsRef.current = userChats;

    // убрать удалённые сообщения отовсюду: сохранённое, догруженное, последние
    const applyDeletedMessages = (pairs) => {
        if (!pairs.length) return;
        const byChat = new Map();
        for (const [chatId, id] of pairs) {
            if (!byChat.has(chatId)) byChat.set(chatId, new Set());
            byChat.get(chatId).add(Number(id));
        }
        const gone = (m) => byChat.get(m?.chat?.id)?.has(Number(m?.id));
        for (const [chatId, ids] of byChat) {
            const parked = parkedRef.current.get(chatId);
            if (!parked) continue;
            const left = parked.messages.filter((m) => !ids.has(Number(m?.id)));
            if (left.length === parked.messages.length) continue;
            parked.messages = left;
            // сразу в браузер: иначе при следующем запуске удалённое вернётся
            if (left.length) saveHistoryChat(chatId, left, parked.complete);
            else {
                parkedRef.current.delete(chatId);
                dropHistoryChat(chatId);
            }
        }
        setOlderByChat((prev) => {
            let next = null;
            for (const [chatId, list] of prev) {
                if (!byChat.has(chatId) || !list.some(gone)) continue;
                next = next ?? new Map(prev);
                next.set(chatId, list.filter((m) => !gone(m)));
            }
            return next ?? prev;
        });
        setUserMessages((prev) => (prev.some(gone) ? prev.filter((m) => !gone(m)) : prev));
    };

    const forgetSavedHistory = () => {
        for (const chatId of parkedRef.current.keys()) dropHistoryChat(chatId);
        parkedRef.current.clear();
    };

    useEffect(() => {
        let alive = true;
        let parkedOnce = false;
        const savedPromise = loadHistory();
        const sync = async () => {
            if (!alive || !isSessionReady()) return;
            const saved = await savedPromise;
            if (!alive) return;
            if (!parkedOnce) {
                parkedOnce = true;
                historySyncedAtRef.current = saved?.syncedAt ?? null;
                saved?.chats.forEach((entry, chatId) => {
                    const maxId = entry.messages.reduce((max, m) => Math.max(max, Number(m?.id) || 0), 0);
                    parkedRef.current.set(chatId, {messages: entry.messages, complete: entry.complete, maxId});
                });
            }
            const since = historySyncedAtRef.current;
            const reqId = `deleted-${Date.now()}`;
            try {
                const res = await askWS("get_deleted_messages", {
                    since: since == null ? null : Math.max(0, since - HISTORY_SYNC_MARGIN_S),
                    req_id: reqId,
                }, (p) => p.req_id === reqId);
                if (!alive) return;
                if (!res.is_ok) throw new Error(res.error || "get_deleted_messages failed");
                // удалённого слишком много — проще загрузить историю заново
                if (res.truncated) forgetSavedHistory();
                else applyDeletedMessages(res.deleted ?? []);
                historySyncedAtRef.current = Number(res.now) || null;
                if (res.now) setHistorySyncedAt(Number(res.now));
            } catch (e) {
                // сервер не ответил или ещё не знает запроса: не знаем, что удалено
                // за это время, — сохранённой истории не верим, загрузим заново
                if (!alive) return;
                console.warn("Could not check deleted messages, saved history is dropped:", e);
                forgetSavedHistory();
            }
            if (alive) setHistoryReady(true);
        };
        sync();
        // после переподключения: удалённое, пока связи не было
        window.addEventListener("fg:session-ready", sync);
        return () => {
            alive = false;
            window.removeEventListener("fg:session-ready", sync);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // последние сообщения пришли — стыкуем с ними сохранённую историю
    useEffect(() => {
        if (!historyReady || !serverMessagesReady) return;
        for (const chatId of [...parkedRef.current.keys()]) {
            if (messagesByChatRef.current.get(chatId)?.length) connectParked(chatId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [historyReady, serverMessagesReady]);

    // Фон: по странице за раз, сначала открытый чат, затем остальные по списку.
    // Для чата без последних сообщений (сервер отдаёт их не всем чатам сразу)
    // первая страница — самые новые сообщения.
    useEffect(() => {
        if (!historyReady || !serverMessagesReady) return undefined;
        let alive = true;
        const failures = new Map();
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        const pick = () => {
            const order = [currentChatIdRef.current, ...userChatsRef.current.map((c) => c?.chat_id)];
            return order.find((chatId) => chatId != null
                && !olderDoneRef.current.has(chatId)
                && (failures.get(chatId) ?? 0) < HISTORY_MAX_FAILURES) ?? null;
        };
        // своё сообщение ждёт подтверждения (часики) — фон не занимает соединение
        // и сервер, пока не подтвердят; и ещё немного после отправки
        const sending = () => pendingRef.current.some((m) => !m.failed)
            || Date.now() - lastSendAtRef.current < HISTORY_AFTER_SEND_MS;
        (async () => {
            while (alive) {
                if (sending()) {
                    await sleep(HISTORY_SEND_POLL_MS);
                    continue;
                }
                const chatId = pick();
                if (chatId == null) {
                    await sleep(HISTORY_IDLE_MS); // всё загружено — ждём новых чатов
                    continue;
                }
                try {
                    const {failed} = await fetchOlderPage(chatId, {background: true});
                    if (failed) failures.set(chatId, (failures.get(chatId) ?? 0) + 1);
                    else failures.delete(chatId);
                } catch {
                    failures.set(chatId, (failures.get(chatId) ?? 0) + 1);
                    await sleep(HISTORY_RETRY_MS);
                }
                await sleep(chatId === currentChatIdRef.current ? HISTORY_OPEN_CHAT_PAUSE_MS : HISTORY_PAUSE_MS);
            }
        })();
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [historyReady, serverMessagesReady]);

    // После переподключения сервер присылает последние сообщения заново. Если
    // пока связи не было, пришло больше, чем он отдаёт сразу, новый блок
    // начинается позже, чем кончался прежний, — между ним и догруженной историей
    // разрыв. Тогда догруженное (вместе с прежним блоком) откладываем и
    // стыкуем, как сохранённую историю: сразу или после фоновых запросов.
    const lastRecentRef = useRef(new Map()); // чат -> последние сообщения при прошлой проверке
    const reattachRef = useRef(new Set());   // чаты, которые надо состыковать после перерисовки
    useEffect(() => {
        if (!serverMessagesReady) return;
        for (const [chatId, list] of messagesByChat) {
            const prev = lastRecentRef.current.get(chatId);
            lastRecentRef.current.set(chatId, list);
            const prevServer = (prev ?? NO_MESSAGES).filter((m) => (Number(m?.id) || 0) > 0);
            if (!prevServer.length || !list.length || parkedRef.current.has(chatId)) continue;
            const prevMax = prevServer.reduce((max, m) => Math.max(max, Number(m.id)), 0);
            if (minId(list) <= prevMax + 1) continue;
            const older = olderRef.current.get(chatId) ?? NO_MESSAGES;
            const firstPrev = minId(prevServer);
            parkedRef.current.set(chatId, {
                messages: [...older.filter((m) => (Number(m?.id) || 0) < firstPrev), ...prevServer],
                complete: olderDoneRef.current.has(chatId),
                maxId: prevMax,
            });
            olderDoneRef.current.delete(chatId);
            oldestKnownRef.current.delete(chatId);
            reattachRef.current.add(chatId);
            setOlderByChat((cur) => {
                if (!cur.has(chatId)) return cur;
                const next = new Map(cur);
                next.delete(chatId);
                return next;
            });
            setHistoryTick((n) => n + 1);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [messagesByChat, serverMessagesReady]);
    useEffect(() => {
        for (const chatId of [...reattachRef.current]) {
            if (olderByChat.has(chatId)) continue; // ещё не перерисовали
            reattachRef.current.delete(chatId);
            if (historyReady) connectParked(chatId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [olderByChat, historyTick, historyReady]);

    // Сохраняем в браузер изменившиеся чаты: догруженное + последние сообщения.
    // Чат с ещё не состыкованной сохранённой историей не трогаем — иначе
    // затрём её более короткой.
    const savedSigRef = useRef(new Map());
    // Не сразу, а через HISTORY_SAVE_DELAY_MS после последнего изменения: перебор
    // всех чатов не должен идти в тот же кадр, что и отправка сообщения.
    useEffect(() => {
        if (!historyReady || !serverMessagesReady) return undefined;
        const timer = setTimeout(() => {
            const chatIds = new Set([...olderByChat.keys(), ...messagesByChat.keys()]);
            for (const chatId of chatIds) {
                if (parkedRef.current.has(chatId)) continue;
                const older = olderByChat.get(chatId) ?? NO_MESSAGES;
                const recent = (messagesByChat.get(chatId) ?? NO_MESSAGES).filter((m) => (Number(m?.id) || 0) > 0);
                const complete = olderDoneRef.current.has(chatId);
                const sig = `${older.length}:${older[0]?.id}:${older[older.length - 1]?.id}`
                    + `|${recent.length}:${recent[0]?.id}:${recent[recent.length - 1]?.id}|${complete}`;
                if (savedSigRef.current.get(chatId) === sig) continue;
                savedSigRef.current.set(chatId, sig);
                const firstRecent = minId(recent);
                saveHistoryChat(chatId, [...older.filter((m) => (Number(m?.id) || 0) < firstRecent), ...recent], complete);
            }
        }, HISTORY_SAVE_DELAY_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [olderByChat, messagesByChat, historyReady, serverMessagesReady, historyTick]);

    const pickCalendarDay = async (dayKey, info) => {
        const chatId = currentChatId;
        const hasDay = () => currChatMessagesRef.current.some((m) => m?.info?.sent_at && localDayKey(m.info.sent_at) === dayKey);
        if (!hasDay() && info?.first_id) {
            setLoadingDay(dayKey);
            try {
                await loadOlderUntil(chatId, info.first_id);
            } catch {
                // нет ответа — покажем, что успели загрузить
            }
            setLoadingDay(null);
        }
        setCalendar(null);
        setJumpTarget({chatId, day: dayKey});
    };

    // ===== Фото и ссылки в карточке профиля =====
    // Только пока карточка собеседника открыта: берём уже загруженные сообщения.
    // Весь список приходит от сервера сразу (get_chat_media: только превью, без самих
    // фото); к нему добавляем загруженное в чате — там уже есть свежие сообщения.
    const [mediaByChat, setMediaByChat] = useState(() => new Map());
    const [mediaLoading, setMediaLoading] = useState(false);
    const mediaOpen = profileCardOpen && profileCardWho === "peer" && currentChatId != null && !currChatProfile?.is_saved_messages;
    useEffect(() => {
        if (!mediaOpen) return undefined;
        const chatId = Number(currentChatId);
        if (!Number.isFinite(chatId) || chatId <= 0) return undefined;
        let alive = true;
        setMediaLoading(true);
        const reqId = `media-${chatId}-${Date.now()}`;
        askWS("get_chat_media", {chat_id: chatId, req_id: reqId}, (p) => p.req_id === reqId, 30000)
            .then((res) => {
                if (alive && res.is_ok) setMediaByChat((prev) => new Map(prev).set(chatId, res.messages ?? []));
            })
            .catch(() => {})
            .finally(() => alive && setMediaLoading(false));
        return () => {
            alive = false;
        };
    }, [mediaOpen, currentChatId]);

    const sharedMedia = useMemo(() => {
        if (!mediaOpen) return null;
        const loaded = new Set(currChatMessages.map((m) => Number(m?.id)));
        const extra = (mediaByChat.get(Number(currentChatId)) ?? []).filter((m) => !loaded.has(Number(m?.id)));
        const all = [...extra, ...currChatMessages].sort(compareMessages);
        const photos = [];
        const links = [];
        for (let i = all.length - 1; i >= 0; i -= 1) {
            const m = all[i];
            if (!m || m.info?.is_deleted || m.pending || m.failed) continue;
            const chatId = m.chat?.id ?? currentChatId;
            messagePhotos(m).forEach((photo, index) => photos.push({photo, chatId, messageId: m.id, index}));
            const text = String(m.contents?.text ?? "");
            if (text.includes("http") || text.includes("www.")) {
                for (const raw of text.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) ?? []) {
                    const clean = raw.replace(/[.,;:!?)\]}»]+$/, "");
                    const href = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
                    let host = "";
                    try {
                        host = new URL(href).hostname.replace(/^www\./, "");
                    } catch {
                        continue;
                    }
                    links.push({href, host, text: clean.replace(/^https?:\/\//i, ""), messageId: m.id});
                }
            }
        }
        return {photos, links};
    }, [mediaOpen, mediaByChat, currentChatId, currChatMessages]);

    // ===== Закреплённые сообщения =====
    // Список берём у сервера при открытии чата и после переподключения; дальше его
    // ведут события message_pinned и message_deleted.
    useEffect(() => {
        const chatId = Number(currentChatId);
        setPinnedIdx(0);
        if (!Number.isFinite(chatId) || chatId <= 0) return undefined;
        let alive = true;
        const load = async () => {
            if (!isSessionReady()) return;
            const reqId = `pinned-${chatId}-${Date.now()}`;
            try {
                const res = await askWS("get_pinned_messages", {chat_id: chatId, req_id: reqId}, (p) => p.req_id === reqId, 10000);
                if (!alive || !res.is_ok) return;
                setPinnedByChat((prev) => new Map(prev).set(chatId, res.messages ?? []));
            } catch {
                // нет ответа — останется то, что уже знаем
            }
        };
        load();
        window.addEventListener("fg:session-ready", load);
        return () => {
            alive = false;
            window.removeEventListener("fg:session-ready", load);
        };
    }, [currentChatId]);

    // Перейти к сообщению; нет его в загруженной истории — догружаем до него.
    const goToMessage = async (messageId) => {
        if (pinnedJumpBusy.current) return;
        pinnedJumpBusy.current = true;
        const chatId = currentChatId;
        try {
            if (!currChatMessagesRef.current.some((m) => Number(m?.id) === messageId)) {
                try {
                    await loadOlderUntil(chatId, messageId);
                } catch {
                    // нет ответа — покажем, что успели загрузить
                }
            }
            if (currentChatIdRef.current === chatId) setJumpTarget({chatId, messageId});
        } finally {
            pinnedJumpBusy.current = false;
        }
    };

    // Нажали на плашку: к показанному сообщению, а в плашке — следующее закреплённое.
    const openPinned = () => {
        if (!pinnedShown) return;
        goToMessage(Number(pinnedShown.id));
        setPinnedIdx((i) => (pinnedList.length > 1 ? (Math.min(i, pinnedList.length - 1) + 1) % pinnedList.length : 0));
    };

    const setMessagePinned = async (item, pinned, scope = "self") => {
        const chatId = Number(item?.chat?.id ?? currentChatId);
        const messageId = Number(item?.id);
        if (!chatId || !messageId) return;
        try {
            const res = await askWS("pin-message", {chat_id: chatId, message_id: messageId, pinned, scope},
                (p) => Number(p?.chat_id) === chatId && Number(p?.message_id) === messageId, 8000);
            if (!res?.is_ok) throw new Error(res?.error);
            // само событие придёт следом; не ждём его, чтобы плашка появилась сразу
            setPinnedByChat((prev) => {
                const rest = (prev.get(chatId) ?? []).filter((m) => Number(m?.id) !== messageId);
                const own = {...item, info: {...item.info, is_pinned: true, pin_scope: scope}};
                return new Map(prev).set(chatId, pinned ? [own, ...rest] : rest);
            });
            if (pinned) setPinnedIdx(0);
            showTopHint(pinned ? (scope === "both" ? "Pinned for both" : "Pinned for you") : "Message unpinned");
        } catch (e) {
            showTopHint(e?.message || (pinned ? "Could not pin the message" : "Could not unpin the message"), 3500);
        }
    };

    const pinnedPreview = (m) => {
        const text = String(m?.contents?.text ?? "").replace(/\s+/g, " ").trim();
        if (text) return text;
        if (messageFile(m)) return `File: ${messageFile(m).name}`;
        if (messageVoice(m)) return "Voice message";
        if (messageSticker(m)) return "Sticker";
        const photos = messagePhotos(m).length;
        if (photos) return photos > 1 ? "Photos" : "Photo";
        return callRecord(m) ? "Call" : "Message";
    };

    // ===== Поиск по сообщениям чата =====
    // Ищет сервер (по всей переписке, не только загруженной), от новых к старым.
    useEffect(() => {
        if (!chatSearchOpen) return undefined;
        const query = chatSearchQuery.trim();
        const chatId = Number(currentChatId);
        const seq = ++chatSearchSeq.current;
        if (!query || !Number.isFinite(chatId) || chatId <= 0) {
            setChatSearchRes({...EMPTY_CHAT_SEARCH, query});
            setChatSearchIdx(-1);
            return undefined;
        }
        setChatSearchRes((r) => ({...r, loading: true}));
        const timer = setTimeout(async () => {
            const reqId = `chat-search-${seq}`;
            try {
                const res = await askWS("search_chat_messages", {
                    chat_id: chatId, query, limit: CHAT_SEARCH_PAGE, req_id: reqId,
                }, (p) => p.req_id === reqId, 10000);
                if (seq !== chatSearchSeq.current) return;
                setChatSearchRes({
                    query,
                    results: res.is_ok ? (res.results ?? []) : [],
                    hasMore: Boolean(res.has_more),
                    loading: false,
                    error: !res.is_ok,
                });
                setChatSearchIdx(-1);
                setChatSearchListOpen(true);
            } catch {
                if (seq === chatSearchSeq.current) setChatSearchRes({...EMPTY_CHAT_SEARCH, query, error: true});
            }
        }, CHAT_SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [chatSearchOpen, chatSearchQuery, currentChatId]);

    // подсветка найденного сообщения гаснет сама
    useEffect(() => {
        if (!searchHit) return undefined;
        const timer = setTimeout(() => setSearchHit(null), SEARCH_HIT_MS);
        return () => clearTimeout(timer);
    }, [searchHit]);

    const openChatSearch = () => {
        setChatSearchOpen(true);
        setTimeout(() => chatSearchInputRef.current?.focus(), 0);
    };

    const closeChatSearch = () => {
        chatSearchSeq.current += 1;
        setChatSearchOpen(false);
        setChatSearchQuery("");
        setChatSearchRes(EMPTY_CHAT_SEARCH);
        setChatSearchIdx(-1);
        setChatSearchListOpen(false);
    };

    // Ctrl/Cmd+F в открытом чате — поиск по нему, а не по странице
    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f"
                && currentChatIdRef.current != null && chatInUrl) {
                e.preventDefault();
                openChatSearch();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chatInUrl]);

    // следующая страница совпадений (более старые)
    const loadMoreChatSearch = async () => {
        const {query, results} = chatSearchRes;
        const last = results[results.length - 1];
        const chatId = Number(currentChatId);
        if (!last || !Number.isFinite(chatId)) return results;
        const reqId = `chat-msg-search-more-${Date.now()}`;
        try {
            const res = await askWS("search_chat_messages", {
                chat_id: chatId, query, before_id: last.id, limit: CHAT_SEARCH_PAGE, req_id: reqId,
            }, (p) => p.req_id === reqId, 10000);
            if (!res.is_ok || query !== chatSearchRes.query) return results;
            const merged = [...results, ...(res.results ?? [])];
            setChatSearchRes((r) => (r.query === query ? {...r, results: merged, hasMore: Boolean(res.has_more)} : r));
            return merged;
        } catch {
            return results;
        }
    };

    // Перейти к i-му результату: нет его в загруженной истории — догружаем до него.
    const goToChatSearchResult = async (i, list = chatSearchRes.results) => {
        const hit = list[i];
        if (!hit || chatSearchJumping) return;
        const chatId = currentChatId;
        setChatSearchIdx(i);
        setChatSearchListOpen(false);
        if (!currChatMessagesRef.current.some((m) => Number(m?.id) === hit.id)) {
            setChatSearchJumping(true);
            try {
                await loadOlderUntil(chatId, hit.id);
            } catch {
                // нет ответа — покажем, что успели загрузить
            }
            setChatSearchJumping(false);
        }
        if (currentChatIdRef.current !== chatId) return;
        setJumpTarget({chatId, messageId: hit.id});
    };

    // ↑ / Enter — к более старому совпадению, ↓ / Shift+Enter — к более новому
    const stepChatSearch = async (direction) => {
        const {results, hasMore} = chatSearchRes;
        if (!results.length) return;
        if (direction > 0) {
            const next = chatSearchIdx + 1;
            if (next < results.length) return goToChatSearchResult(next);
            if (hasMore) {
                const merged = await loadMoreChatSearch();
                if (merged.length > next) return goToChatSearchResult(next, merged);
            }
            return undefined;
        }
        if (chatSearchIdx > 0) return goToChatSearchResult(chatSearchIdx - 1);
        return undefined;
    };

    // Профиль открытого чата берётся при открытии (иногда ещё из кэша) — когда
    // с сервера приходит свежий список, обновляем и его: username, телефон,
    // блокировка, имя контакта. Аватарку, если в новом списке её пока нет, оставляем.
    useEffect(() => {
        setCurrChatProfile((p) => {
            if (!p || p.chat_id == null) return p;
            const fresh = userChats.find((c) => c.chat_id === p.chat_id);
            if (!fresh || fresh === p) return p;
            return {...p, ...fresh, avatar_base64: fresh.avatar_base64 ?? p.avatar_base64};
        });
    }, [userChats]);

    // Звонок (из шапки чата и из карточки профиля). Служебные аккаунты звонки
    // не принимают — предупреждаем; остальным звонков пока нет.
    const handleCall = async () => {
        if (currChatProfile?.is_service_account) {
            Swal.fire({
                title: "Calls unavailable",
                text: `${userDisplayName(currChatProfile) || "This account"} doesn't accept calls.`,
                icon: "warning",
                confirmButtonText: "OK",
            });
            return;
        }
        // собеседник закрыл звонки от меня — сразу извиняемся, без окна звонка
        if (currChatProfile?.calls_hidden) {
            Swal.fire({
                title: "Sorry",
                text: `${userDisplayName(currChatProfile) || "This user"} doesn't accept calls.`,
                icon: "info",
                confirmButtonText: "OK",
            });
            return;
        }
        if (!currChatProfile || currChatProfile.is_saved_messages || currChatProfile.user_id == null) {
            showTopHint("You can't call yourself");
            return;
        }
        if (currChatProfile.is_blocked || currChatProfile.is_blocked_by_peer || isDeletedChat(currChatProfile)) {
            showTopHint("Calls are unavailable in this chat");
            return;
        }
        if (!isSessionReady()) {
            showTopHint("No connection to the server");
            return;
        }
        // звонок свёрнут в окошко, а нажали «позвонить» ещё раз
        if (!["idle", "ended"].includes(getCall().phase)) {
            showTopHint("You are already in a call");
            return;
        }
        // не умеет браузер — говорим сразу, не открывая окно звонка
        const unsupported = callSupportError();
        if (unsupported) {
            showTopHint(unsupported, 4500);
            return;
        }
        // сначала окно с превью и настройками, звонок — по кнопке в нём
        setCallSetupPeer({
            id: currChatProfile.user_id,
            name: userDisplayName(currChatProfile) || currChatProfile.name,
            avatar: avatarSrc(currChatProfile),
        });
    };

    const closeCallSetup = useCallback(() => setCallSetupPeer(null), []);
    const confirmCall = async (options) => {
        const peer = callSetupPeer;
        setCallSetupPeer(null);
        if (!peer) return;
        const res = await startCall(peer, options);
        if (res?.error) showTopHint(res.error, 3500);
    };
    // пока выбирали настройки, позвонили нам — окно закрываем
    useEffect(() => subscribeCall((call) => {
        if (call.phase === "incoming") setCallSetupPeer(null);
    }), []);

    // Писать в чат нельзя: я заблокировал собеседника или он меня.
    // Служебным аккаунтам писать можно.
    const messagingRestricted = Boolean(currChatProfile && !currChatProfile.is_saved_messages && (
        currChatProfile.is_blocked || currChatProfile.is_blocked_by_peer || isDeletedChat(currChatProfile)
    ));
    const isSavedChat = Boolean(currChatProfile?.is_saved_messages);
    // Архив: основной список без архивных чатов, в архиве — только они.
    const archivedChats = sortedChats.filter((c) => !c.is_saved_messages && archived.has(Number(c.chat_id)));
    const visibleChatRows = showArchive && archivedChats.length
        ? archivedChats
        : sortedChats.filter((c) => c.is_saved_messages || !archived.has(Number(c.chat_id)));
    useEffect(() => {
        if (showArchive && archivedChats.length === 0) setShowArchive(false);
    }, [showArchive, archivedChats.length]);
    const peerIsTyping = currentChatId != null && Boolean(typingChats.get(currentChatId));
    const pinnedList = (currentChatId != null && pinnedByChat.get(Number(currentChatId))) || [];
    const pinnedIds = new Set(pinnedList.map((m) => Number(m?.id)));
    const pinnedShown = pinnedList[Math.min(pinnedIdx, pinnedList.length - 1)] ?? null;

    // Прочитал: чат открыт и виден — сообщаем серверу номер последнего сообщения
    // собеседника. Сервер запомнит и пришлёт собеседнику «прочитано» (две галочки).
    const latestIncomingId = useMemo(() => {
        const myId = Number(myAccount?.id);
        let latest = 0;
        for (const m of currChatMessages) {
            const id = Number(m?.id) || 0;
            if (id > latest && Number(m?.user_data?.from_user?.id) !== myId) latest = id;
        }
        return latest;
    }, [currChatMessages, myAccount]);
    const markedReadRef = useRef(new Map());
    useEffect(() => onWS("mark-chat-read", () => {}), []); // ответ не нужен
    useEffect(() => {
        const chatId = Number(currentChatId);
        if (!Number.isFinite(chatId) || chatId <= 0 || isSavedChat || latestIncomingId <= 0) return undefined;
        const markRead = () => {
            if (document.visibilityState !== "visible" || (isMobile && showSidebar) || !isSessionReady()) return;
            if (latestIncomingId <= (markedReadRef.current.get(chatId) ?? 0)) return;
            markedReadRef.current.set(chatId, latestIncomingId);
            sendWS({
                type: "mark-chat-read",
                token: localStorage.getItem("DC1-DEVICE-TOKEN"),
                chat_id: chatId,
                last_read_message_id: latestIncomingId,
            });
        };
        const timer = setTimeout(markRead, 300);
        document.addEventListener("visibilitychange", markRead);
        window.addEventListener("fg:session-ready", markRead);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", markRead);
            window.removeEventListener("fg:session-ready", markRead);
        };
    }, [currentChatId, latestIncomingId, isSavedChat, isMobile, showSidebar]);

    // Поиск: свой аккаунт в выдаче заменяем на «Saved Messages» (чат с самим
    // собой). Он же находится по словам «saved messages» и «cloud».
    const searchItems = useMemo(() => {
        const myId = Number(myAccount?.id);
        const q = search.trim().toLowerCase().replace(/^@/, "");
        const serverItems = searchData?.is_ok ? searchData.data : [];
        const others = serverItems.filter((item) => Number(item.id) !== myId);
        if (!Number.isFinite(myId) || q.length < SEARCH_MIN_CHARS) return others;

        const fullName = [myAccount?.first_name, myAccount?.last_name].filter(Boolean).join(" ");
        const phrases = ["saved messages", "cloud", fullName, myAccount?.username]
            .filter(Boolean)
            .map((s) => String(s).toLowerCase());
        const words = phrases.flatMap((s) => s.split(/\s+/));
        const matches = phrases.some((s) => s.startsWith(q)) || words.some((w) => w.startsWith(q))
            || serverItems.some((item) => Number(item.id) === myId);
        if (!matches) return others;

        const saved = userChats.find((c) => c.is_saved_messages);
        const fromServer = serverItems.find((item) => Number(item.id) === myId && item.is_saved_messages);
        const entry = saved
            ? {...saved, id: saved.user_id ?? myId}
            : fromServer ?? {id: myId, user_id: myId, chat_id: null, name: "Saved Messages", is_saved_messages: true};
        return [entry, ...others];
    }, [search, searchData, myAccount, userChats]);

    // ☰ → Saved Messages: чат с самим собой (если его ещё нет — пустой,
    // сервер создаст при первом сообщении).
    const handleOpenSaved = () => {
        const myId = Number(myAccount?.id);
        if (!Number.isFinite(myId)) return;
        const saved = userChats.find((c) => c.is_saved_messages);
        const entry = saved
            ? {...saved, id: saved.user_id ?? myId}
            : {id: myId, user_id: myId, chat_id: null, name: "Saved Messages", is_saved_messages: true};
        openChat(entry.id, entry.chat_id);
        setCurrChatProfile(entry);
        if (entry.chat_id != null) removeFromUnread(entry.chat_id);
    };

    // Пришли по ссылке fast.pp.ua/username: как только сессия принята сервером,
    // ищем этого человека и открываем чат с ним.
    const openDeepLinkRef = useRef(null);
    openDeepLinkRef.current = async (mentioned) => {
        // тот же путь и для @username, на который нажали в сообщении
        const username = mentioned || pendingDeepLink();
        if (!username) return;
        if (!mentioned) clearDeepLink();
        const wanted = username.toLowerCase();
        if (String(myAccount?.username || "").toLowerCase() === wanted) {
            handleOpenSaved();
            return;
        }
        // собеседник уже в списке — открываем сразу, без запроса к серверу
        const known = userChats.find((c) => !c.is_saved_messages && c.user_id != null
            && String(c.username || "").toLowerCase() === wanted);
        if (known) {
            const entry = {...known, id: known.user_id};
            openChat(entry.id, entry.chat_id);
            setCurrChatProfile(entry);
            if (entry.chat_id != null) removeFromUnread(entry.chat_id);
            animateChatSwitch();
            return;
        }
        const requestId = `link-${Date.now()}`;
        showTopHint(`Opening @${username}…`, 1500);
        try {
            const res = await askWS("search", {query: username, request_id: requestId},
                (p) => p.request_id === requestId);
            const found = Object.values(res.items || {})
                .find((item) => String(item.username || "").toLowerCase() === wanted);
            if (!found) {
                // не человек: так может называться открытая группа или канал
                try {
                    const info = await askServer("channel-info", {username});
                    setOpenChannelId(info.channel.channel_id);
                } catch {
                    showTopHint(`@${username} was not found`, 4000);
                }
                return;
            }
            openChat(found.id, found.chat_id);
            setCurrChatProfile(found);
            removeFromUnread(found.chat_id);
            animateChatSwitch();
            setSearch("");
            await dbmgr('acc1', 'users', 'set', {key: found.id, value: found});
        } catch (error) {
            console.error("Could not open the chat from the link:", error);
            showTopHint(`Couldn't open @${username}`, 4000);
        }
    };
    useEffect(() => {
        const open = () => openDeepLinkRef.current();
        if (isSessionReady()) open();
        window.addEventListener("fg:session-ready", open);
        return () => window.removeEventListener("fg:session-ready", open);
    }, []);

    // Карточка профиля: изменить поля чата здесь же (в списке и в открытом чате).
    const updateChatFields = (chatId, fields) => {
        setUserChats((prev) => prev.map((c) => (c.chat_id === chatId ? {...c, ...fields} : c)));
        setCurrChatProfile((p) => (p && p.chat_id === chatId ? {...p, ...fields} : p));
    };

    // Заблокировать / разблокировать собеседника.
    const setPeerBlocked = async (isBlocked, chatId = currChatProfile?.chat_id) => {
        if (chatId == null) throw new Error("No chat");
        const res = await askWS("set-chat-block-state", {chat_id: chatId, is_blocked: isBlocked},
            (p) => p.chat_id === chatId || p.is_ok === false, 10000);
        if (!res.is_ok) throw new Error(res.error || "Could not change the block");
        updateChatFields(chatId, {is_blocked: isBlocked});
        showTopHint(isBlocked ? "User blocked" : "User unblocked");
    };

    // Уведомления чата: seconds > 0 — на время, 0 — насовсем, -1 — включить.
    // Применяем сразу, не дожидаясь сервера, и запоминаем на устройстве.
    const setChatMute = async (seconds, chatId = currChatProfile?.chat_id) => {
        if (chatId == null) return;
        const mutedUntil = seconds === -1 ? null : (seconds === 0 ? 0 : Math.floor(Date.now() / 1000) + seconds);
        writeLocalMute(chatId, mutedUntil);
        updateChatFields(chatId, {is_muted: mutedUntil != null, muted_until: mutedUntil ?? 0});
        showTopHint(seconds === -1 ? "Notifications on" : "Notifications off", 2500);
        try {
            const res = await askWS("set-chat-mute", {chat_id: chatId, duration_s: seconds},
                (p) => p.chat_id === chatId, 10000);
            if (!res.is_ok) throw new Error(res.error || "Could not change notifications");
            updateChatFields(chatId, {is_muted: res.is_muted, muted_until: res.muted_until});
        } catch (e) {
            showTopHint("Saved on this device only: the server did not confirm", 4000);
        }
    };

    // Записать собеседника в контакты под своим именем (или убрать оттуда).
    const savePeerContact = async (contact) => {
        const chatId = currChatProfile?.chat_id;
        if (chatId == null) throw new Error("No chat");
        const res = await askWS("set-contact", {
            chat_id: chatId,
            is_contact: Boolean(contact),
            first_name: contact?.firstName ?? "",
            last_name: contact?.lastName ?? "",
        }, (p) => p.chat_id === chatId, 10000);
        if (!res.is_ok) throw new Error(res.error || "Could not save the contact");
        updateChatFields(chatId, {
            is_contact: res.is_contact || undefined,
            contact_first_name: res.contact_first_name ?? undefined,
            contact_last_name: res.contact_last_name ?? undefined,
            ...(res.name ? {name: res.name} : {}),
        });
        showTopHint(contact ? "Contact saved" : "Contact deleted");
    };

    // ===== «Вы печатаете» (с другого устройства) =====
    function setOwnTyping(chatId, isTyping) {
        if (chatId == null || Number.isNaN(chatId)) return;
        const timers = ownTypingTimersRef.current;
        clearTimeout(timers.get(chatId));
        timers.delete(chatId);
        if (isTyping) {
            timers.set(chatId, setTimeout(() => setOwnTyping(chatId, false), TYPING_SHOW_MS));
        }
        setOwnTypingChats((prev) => {
            if (Boolean(prev.get(chatId)) === isTyping) return prev;
            const next = new Map(prev);
            if (isTyping) next.set(chatId, true);
            else next.delete(chatId);
            return next;
        });
    }

    // ===== Статус собеседника: «печатает» =====
    function setPeerTyping(chatId, isTyping) {
        if (chatId == null || Number.isNaN(chatId)) return;
        const timers = typingTimersRef.current;
        clearTimeout(timers.get(chatId));
        timers.delete(chatId);
        if (isTyping) {
            timers.set(chatId, setTimeout(() => setPeerTyping(chatId, false), TYPING_SHOW_MS));
        }
        setTypingChats((prev) => {
            if (Boolean(prev.get(chatId)) === isTyping) return prev;
            const next = new Map(prev);
            if (isTyping) next.set(chatId, true);
            else next.delete(chatId);
            return next;
        });
    }

    // Я печатаю — сообщаем собеседнику не чаще раза в TYPING_SEND_EVERY_MS;
    // перестал набирать (или отправил) — «больше не печатаю».
    const myTypingRef = useRef({chatId: null, sentAt: 0, idleTimer: 0});
    function sendTyping(chatId, isTyping) {
        if (chatId == null || !isSessionReady()) return;
        sendWS({type: "typing", chat_id: chatId, is_typing: isTyping, token: localStorage.getItem("DC1-DEVICE-TOKEN")});
    }
    function stopMyTyping() {
        const t = myTypingRef.current;
        clearTimeout(t.idleTimer);
        if (t.chatId != null) sendTyping(t.chatId, false);
        myTypingRef.current = {chatId: null, sentAt: 0, idleTimer: 0};
    }
    function noteMyTyping(text) {
        const chatId = currentChatIdRef.current;
        if (chatId == null || isSavedChat || !text.trim()) {
            stopMyTyping();
            return;
        }
        const t = myTypingRef.current;
        if (t.chatId != null && t.chatId !== chatId) stopMyTyping();
        const now = Date.now();
        const cur = myTypingRef.current;
        if (cur.chatId !== chatId || now - cur.sentAt >= TYPING_SEND_EVERY_MS) {
            sendTyping(chatId, true);
            cur.chatId = chatId;
            cur.sentAt = now;
        }
        clearTimeout(cur.idleTimer);
        cur.idleTimer = setTimeout(stopMyTyping, TYPING_IDLE_MS);
    }

    // шапка чата: открыть/закрыть карточку собеседника
    function toggleHeadProfileCard() {
        // в «Избранном» собеседник — я сам: открывается мой профиль
        const who = isSavedChat ? "me" : "peer";
        if (profileCardOpen && profileCardWho === who) {
            setProfileCardOpen(false);
            return;
        }
        setProfileCardWho(who);
        setProfileCardOpen(true);
    }

    // аватарка или ник у сообщения — карточка того, кто его написал
    function openAuthorProfileCard(mine) {
        if (!mine && isSavedChat) return;
        setProfileCardWho(mine ? "me" : "peer");
        setProfileCardOpen(true);
    }

    // Пока вкладка открыта и видна — раз в PRESENCE_PING_MS даём серверу знать,
    // что я здесь (любое сообщение с токеном продлевает «в сети»). Вкладка в
    // фоне — не пингуем: через полминуты собеседники увидят «был(а) в сети».
    useEffect(() => {
        const offEcho = onWS("echo", () => {});
        const offTyping = onWS("typing", () => {});
        const ping = () => {
            if (document.visibilityState !== "visible" || !isSessionReady()) return;
            sendWS({type: "echo", message: "presence", token: localStorage.getItem("DC1-DEVICE-TOKEN")});
        };
        ping();
        const timer = setInterval(ping, PRESENCE_PING_MS);
        const onVisible = () => {
            if (document.visibilityState === "visible") ping();
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("fg:session-ready", ping);
        const clock = setInterval(() => setPresenceNow(Date.now()), 30000);
        return () => {
            offEcho();
            offTyping();
            clearInterval(timer);
            clearInterval(clock);
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("fg:session-ready", ping);
        };
    }, []);

    // Телефон: чат занимает ровно видимую часть экрана — над клавиатурой
    // (см. «Телефон: экранная клавиатура» в main-container.css).
    useEffect(() => {
        const vv = window.visualViewport;
        if (!vv) return undefined;
        const root = document.documentElement;
        let frame = 0;
        const update = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                if (vv.scale > 1.01) return; // увеличили пальцами — раскладку не трогаем
                root.style.setProperty("--fg-vv-h", `${Math.round(vv.height)}px`);
                root.style.setProperty("--fg-vv-top", `${Math.round(vv.offsetTop)}px`);
                // заметно меньше окна — открыта клавиатура
                root.classList.toggle("fg-keyboard-open", window.innerHeight - vv.height > 120);
            });
        };
        update();
        vv.addEventListener("resize", update);
        vv.addEventListener("scroll", update);
        return () => {
            cancelAnimationFrame(frame);
            vv.removeEventListener("resize", update);
            vv.removeEventListener("scroll", update);
            root.style.removeProperty("--fg-vv-h");
            root.style.removeProperty("--fg-vv-top");
            root.classList.remove("fg-keyboard-open");
        };
    }, []);

    // другой чат — выбранные фото не переносим
    useEffect(() => {
        setReplyTo(null);
        setEditing((prev) => {
            if (prev) setMessage("");
            return null;
        });
        clearAttachments();
        setDropActive(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentChatId, selectedChat]);

    // другой чат — «печатаю» в прежнем гасим
    useEffect(() => () => stopMyTyping(),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [currentChatId]);

    // другой чат — календарь и карточку профиля закрываем
    useEffect(() => {
        setCalendar(null);
        setProfileCardOpen(false);
        // чат открыли пунктом «View profile» в списке
        if (pendingProfileRef.current != null && pendingProfileRef.current === currentChatId) {
            setProfileCardWho("peer");
            setProfileCardOpen(true);
        }
        pendingProfileRef.current = null;
        setLoadingDay(null);
        setChatSearchOpen(false);
        setChatSearchQuery("");
        setChatSearchRes(EMPTY_CHAT_SEARCH);
        setChatSearchIdx(-1);
        setChatSearchListOpen(false);
    }, [currentChatId]);

    // Переход к дню: расширяем окно отрисовки до этого дня, затем ставим его
    // начало вверх ленты (под шапку).
    useLayoutEffect(() => {
        if (!jumpTarget) return;
        if (jumpTarget.chatId !== currentChatId) {
            setJumpTarget(null);
            return;
        }
        // переход к сообщению (из поиска): оно — по центру ленты и подсвечено
        if (jumpTarget.messageId != null) {
            const targetId = jumpTarget.messageId;
            const at = currChatMessages.findIndex((m) => Number(m?.id) === targetId);
            if (at === -1) {
                setJumpTarget(null);
                showTopHint("Message not found", 2500);
                return;
            }
            const needCount = Math.min(currChatMessages.length, currChatMessages.length - at + 10);
            if (needCount > renderCount) {
                setRenderWindow({chatId: currentChatId, count: needCount});
                return;
            }
            const content = document.getElementById("ChatContent");
            const el = content?.querySelector(`.message[data-msg-id="${targetId}"]`);
            if (content && el) {
                const box = content.getBoundingClientRect();
                const rect = el.getBoundingClientRect();
                content.scrollTop += rect.top + rect.height / 2 - (box.top + box.height / 2);
            }
            // сначала гасим прежнюю подсветку — к тому же сообщению вспышка повторится
            const hitChat = currentChatId;
            setSearchHit(null);
            requestAnimationFrame(() => setSearchHit({chatId: hitChat, id: targetId}));
            setJumpTarget(null);
            return;
        }
        const idx = currChatMessages.findIndex((m) => m?.info?.sent_at && localDayKey(m.info.sent_at) === jumpTarget.day);
        if (idx === -1) {
            setJumpTarget(null);
            return;
        }
        const need = Math.min(currChatMessages.length, currChatMessages.length - idx + 10);
        if (need > renderCount) {
            setRenderWindow({chatId: currentChatId, count: need});
            return;
        }
        const content = document.getElementById("ChatContent");
        const section = content?.querySelector(`section[data-day="${jumpTarget.day}"]`);
        if (content && section) {
            const head = document.getElementById("ChatHead")?.getBoundingClientRect().bottom ?? content.getBoundingClientRect().top;
            content.scrollTop += section.getBoundingClientRect().top - head - 8;
        }
        setJumpTarget(null);
    }, [jumpTarget, currChatMessages, renderCount, currentChatId]);

    // Новые сообщения (отправленные и пришедшие в открытый чат) плавно
    // «вылетают» снизу. Новое — то, чего не было в ленте этого чата при
    // прошлой отрисовке; при открытии чата и подгрузке истории ничего не летит.
    const seenRowsRef = useRef({chatId: null, keys: new Set(), newAt: new Map()});
    const seenRows = seenRowsRef.current;
    // пачка из многих разом (загрузилась переписка) — это не «новые», не летят
    const tracksNewRows = seenRows.chatId === currentChatId
        && visibleMessages.slice(-10).filter((m) => !seenRows.keys.has(rowKey(m))).length <= 3;
    const nowMs = Date.now();
    const isNewRow = (item, idx) => {
        if (!tracksNewRows || idx < visibleMessages.length - 10) return false;
        const key = rowKey(item);
        if (seenRows.keys.has(key) && !seenRows.newAt.has(key)) return false;
        if (!seenRows.newAt.has(key)) seenRows.newAt.set(key, nowMs);
        return nowMs - seenRows.newAt.get(key) < NEW_MESSAGE_ANIM_MS;
    };
    useEffect(() => {
        const seen = seenRowsRef.current;
        if (seen.chatId !== currentChatId) {
            seenRowsRef.current = {chatId: currentChatId, keys: new Set(visibleMessages.map(rowKey)), newAt: new Map()};
            return;
        }
        visibleMessages.forEach((m) => seen.keys.add(rowKey(m)));
        const now = Date.now();
        seen.newAt.forEach((at, key) => {
            if (now - at >= NEW_MESSAGE_ANIM_MS) seen.newAt.delete(key);
        });
    }, [visibleMessages, currentChatId]);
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

    // чат открыли, а сообщения пришли позже — встаём к последним до кадра
    useLayoutEffect(() => {
        if (!stickToEndRef.current || visibleMessages.length === 0) return;
        const content = document.getElementById("ChatContent");
        if (!content) return;
        content.scrollTop = content.scrollHeight;
        if (content.scrollHeight > content.clientHeight) stickToEndRef.current = false;
    }, [visibleMessages]);
    // Search subscription
    useEffect(() => {
        const unsub = onWS("search", (payload) => {
            const requestId = payload.request_id;
            const key = searchPendingRef.current.get(requestId);
            searchPendingRef.current.delete(requestId);
            const data = payload.is_ok
                ? {is_ok: true, data: Object.values(payload.items || {})}
                : {is_ok: false, data: payload.error};
            if (key && payload.is_ok) {
                const cache = searchCacheRef.current;
                cache.set(key, {data, at: Date.now()});
                if (cache.size > 50) cache.delete(cache.keys().next().value);
            }
            // ответ на прежний запрос (уже набрали другое) — не показываем
            if (requestId != null && requestId !== searchRequestId.current) return;
            setSearchIsLoading(false);
            setSearchData(data);
        });

        return () => unsub();
    }, []);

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

    // Моё сообщение прочитано собеседником: так сказал сервер при загрузке
    // (read_by_peer) или пришло событие о прочтении.
    function isReadByPeer(m) {
        const id = Number(m?.id) || 0;
        if (id <= 0) return false;
        const chatId = m?.chat?.id;
        return Boolean(m?.info?.read_by_peer)
            || (peerReadByChat.get(chatId) ?? 0) >= id
            || (peerReadFromChats.get(chatId) ?? 0) >= id;
    }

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

    // Строка под именем чата: «You: текст» для своих сообщений. В «Saved Messages»
    // все сообщения свои — там без «You:».
    function processMessageToChatList(message, other_name, isSaved = false) {
        if (!message) return "No messages";

        let entities = null;
        let sender = "Me";
        let msg = "Message";

        if (message.user_data?.from_user) {
            const fromId = message.user_data.from_user.id;
            if (parseInt(fromId) === parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id) || 0) {
                sender = "Me";
            } else if (other_name) {
                sender = "";
            } else {
                sender = "Unknown";
            }

            const call = callRecord(message);
            if (call) return callTitle(call, sender === "Me");

            // Определяем текст
            const photoCount = messagePhotos(message).length;
            if (isUnsupported(message)) {
                msg = "Unsupported message";
            } else if (photoCount) {
                msg = message.contents?.text || (photoCount > 1 ? `${photoCount} photos` : "Photo");
            } else if (messageFile(message) && !message.contents?.text) {
                msg = `File: ${messageFile(message).name}`;
            } else if (messageVoice(message)) {
                msg = "Voice message";
            } else if (messageSticker(message)) {
                msg = "Sticker";
            } else if (message.contents?.text) {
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
        // форматирование — только когда в строке сам текст сообщения
        if (msg === message.contents?.text) entities = message.contents?.entities;
        const prefix = sender === "" || isSaved ? "" : `${sender}: `;
        return (<>{prefix}<PreviewText text={msg} entities={entities}/></>);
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


    // в списке по записи на каждое непрочитанное сообщение — убираем все
    function removeFromUnread(num) {
        unreadChats = unreadChats.filter((id) => id !== num);
        serverUnread.delete(num);
    }

    function isChatInUnread(num) {
        return unreadChats.indexOf(num) !== -1 || serverUnread.has(num);
    }

    // ===== Список чатов: открыть, меню по правому клику и долгому нажатию =====
    async function openFromList(chat) {
        if (chat.user_id === undefined) return;
        openChat(chat.user_id, chat.chat_id);
        setCurrChatProfile(chat);
        removeFromUnread(chat.chat_id);
        setSearch("");
        // к последним сообщениям прокручивает layout-эффект открытия чата
        await dbmgr('acc1', 'users', 'set', {key: chat.user_id, value: chat});
    }

    const toggleArchived = (chat) => {
        const id = Number(chat?.chat_id);
        if (!Number.isFinite(id)) return;
        setArchived((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            saveArchived(next);
            return next;
        });
        showTopHint(archived.has(id) ? "Chat returned to the list" : "Chat moved to the archive");
    };

    const openChatListMenu = (chat, x, y) => {
        setChatListMenu({open: true, view: "main", userId: chat.user_id, x, y});
    };
    const closeChatListMenu = () => setChatListMenu((menu) => menu && {...menu, open: false});

    const cancelLongPress = () => clearTimeout(longPressRef.current.timer);
    const chatListMenuHandlers = (chat) => ({
        onContextMenu: (event) => {
            event.preventDefault();
            cancelLongPress();
            openChatListMenu(chat, event.clientX + 2, event.clientY - 6);
        },
        // долгое нажатие: iPhone сам события contextmenu не присылает
        onTouchStart: (event) => {
            cancelLongPress();
            const {clientX: x, clientY: y} = event.touches[0];
            longPressRef.current = {
                x, y, fired: false,
                timer: setTimeout(() => {
                    longPressRef.current.fired = true;
                    openChatListMenu(chat, x, y);
                }, 500),
            };
        },
        onTouchMove: (event) => {
            const {clientX, clientY} = event.touches[0];
            const press = longPressRef.current;
            if (Math.hypot(clientX - press.x, clientY - press.y) > 10) cancelLongPress(); // это прокрутка
        },
        onTouchEnd: (event) => {
            cancelLongPress();
            // иначе отпускание пальца сработало бы как нажатие и закрыло меню
            if (longPressRef.current.fired && event.cancelable) event.preventDefault();
        },
        onTouchCancel: cancelLongPress,
    });

    // «Прочитано» без открытия чата: собеседник увидит две галочки
    const markChatRead = (chat) => {
        const myId = Number(myAccount?.id);
        let latest = 0;
        for (const m of messagesByChat.get(chat.chat_id) ?? NO_MESSAGES) {
            const id = Number(m?.id) || 0;
            if (id > latest && Number(m?.user_data?.from_user?.id) !== myId) latest = id;
        }
        removeFromUnread(chat.chat_id);
        setUnreadTick((n) => n + 1);
        if (latest > 0 && isSessionReady()) {
            sendWS({
                type: "mark-chat-read",
                token: localStorage.getItem("DC1-DEVICE-TOKEN"),
                chat_id: Number(chat.chat_id),
                last_read_message_id: latest,
            });
        }
    };

    // карточка собеседника показывается в открытом чате
    const viewProfileFromList = (chat) => {
        const alreadyCurrent = chat.chat_id === currentChatId;
        if (!alreadyCurrent) pendingProfileRef.current = chat.chat_id;
        openFromList(chat);
        if (alreadyCurrent) {
            setProfileCardWho("peer");
            setProfileCardOpen(true);
        }
    };

    // чата больше нет: из списка, из памяти и из сохранённой в браузере истории
    const removeChatRef = useRef(null);
    removeChatRef.current = (chatId) => {
        const chat = userChatsRef.current.find((c) => c?.chat_id === chatId);
        if (chat && String(selectedChatRef.current) === String(chat.user_id)) handleShowSidebar();
        removeFromUnread(chatId);
        parkedRef.current.delete(chatId);
        dropHistoryChat(chatId);
        setPinnedByChat((prev) => {
            if (!prev.has(chatId)) return prev;
            const next = new Map(prev);
            next.delete(chatId);
            return next;
        });
        setUserChats((prev) => prev.filter((c) => c.chat_id !== chatId));
        setUserMessages((prev) => prev.filter((m) => m?.chat?.id !== chatId));
        setPendingMessages((prev) => prev.filter((m) => m?.chat?.id !== chatId));
        setOlderByChat((prev) => {
            if (!prev.has(chatId)) return prev;
            const next = new Map(prev);
            next.delete(chatId);
            return next;
        });
    };

    const deleteChat = async (chat) => {
        const chatId = Number(chat.chat_id);
        try {
            const res = await askWS("delete-chat", {chat_id: chatId}, (p) => p.chat_id === chatId, 20000);
            if (!res.is_ok) throw new Error(res.error);
            removeChatRef.current(chatId);
            showTopHint("Chat deleted");
        } catch (e) {
            showTopHint("Could not delete the chat", 3500);
        }
    };

    const setBlockedFromList = async (chat, isBlocked) => {
        try {
            await setPeerBlocked(isBlocked, chat.chat_id);
        } catch (e) {
            showTopHint(e?.message || "Could not change the block", 3500);
        }
    };

    const showChatListView = (view) => setChatListMenu((menu) => menu && {...menu, view});

    const renderChatListMenu = () => {
        const chat = chatListMenu && userChats.find((c) => c.user_id === chatListMenu.userId);
        if (!chat) return null;
        const saved = Boolean(chat.is_saved_messages);
        const hasChat = chat.chat_id != null;
        const muted = isChatMuted(chat);
        const isOpen = selectedChat === chat.user_id;
        const canBlock = !saved && !chat.is_service_account && hasChat;
        const item = (icon, label, onClick, danger = false) => (
            <button type="button" role="menuitem" className={`message-menu-item${danger ? " is-danger" : ""}`}
                    onClick={onClick}>
                <span className="message-menu-icon">{icon}</span>
                <span className="message-menu-label">{label}</span>
            </button>
        );
        const run = (action) => () => {
            closeChatListMenu();
            action();
        };
        // предупреждение — в том же меню: что будет, подтвердить или вернуться
        const warning = (title, text, icon, label, action) => (
            <>
                <div className="message-menu-title">{title}</div>
                <p className="message-menu-text">{text}</p>
                <div className="message-menu-sep"/>
                {item(icon, label, run(action), true)}
                {item(<MenuCloseIcon/>, "Cancel", () => showChatListView("main"))}
            </>
        );
        let content;
        if (chatListMenu.view === "mute") {
            content = (
                <>
                    <div className="message-menu-title">Mute notifications for</div>
                    {MUTE_OPTIONS.map((opt) => (
                        <Fragment key={opt.label}>
                            {item(<MenuBellOffIcon/>, opt.label, run(() => setChatMute(opt.seconds, chat.chat_id)))}
                        </Fragment>
                    ))}
                </>
            );
        } else if (chatListMenu.view === "block") {
            content = warning(
                `Block ${chat.name}?`,
                "They will not be able to message or call you.",
                <MenuBlockIcon/>, "Block user", () => setBlockedFromList(chat, true),
            );
        } else if (chatListMenu.view === "delete") {
            content = warning(
                saved ? "Delete Saved Messages?" : `Delete the chat with ${chat.name}?`,
                saved
                    ? "Everything you saved here will be deleted. This cannot be undone."
                    : `All messages will be deleted for you and for ${chat.name}. This cannot be undone.`,
                <MenuDeleteIcon/>, "Delete chat", () => deleteChat(chat),
            );
        } else {
            content = (
                <>
                    {!isOpen && item(<MenuChatIcon/>, "Open chat", run(() => openFromList(chat)))}
                    {isChatInUnread(chat.chat_id) && item(<MarkReadIcon/>, "Mark as read", run(() => markChatRead(chat)))}
                    {!saved && item(<MenuPersonIcon/>, "View profile", run(() => viewProfileFromList(chat)))}
                    {!saved && hasChat && (muted
                        ? item(<MenuBellIcon/>, "Turn on notifications", run(() => setChatMute(-1, chat.chat_id)))
                        : item(<MenuBellOffIcon/>, "Mute notifications", () => showChatListView("mute")))}
                    {!saved && hasChat && item(
                        archived.has(Number(chat.chat_id)) ? <UnarchiveIcon/> : <ArchiveIcon/>,
                        archived.has(Number(chat.chat_id)) ? "Unarchive" : "Archive",
                        run(() => toggleArchived(chat)),
                    )}
                    {hasChat && (
                        <>
                            <div className="message-menu-sep"/>
                            {canBlock && (chat.is_blocked
                                ? item(<MenuBlockIcon/>, "Unblock user", run(() => setBlockedFromList(chat, false)))
                                : item(<MenuBlockIcon/>, "Block user", () => showChatListView("block"), true))}
                            {item(<MenuDeleteIcon/>, "Delete chat", () => showChatListView("delete"), true)}
                        </>
                    )}
                </>
            );
        }
        return (
            <div key={chatListMenu.view} className="message-menu" role="menu" aria-label="Chat actions"
                 onKeyDown={handleMessageMenuKeyDown}>
                {content}
            </div>
        );
    };

    // ===== Контекстное меню сообщения (правый клик) =====
    const closeMessageMenu = () => setMessageMenu(null);

    // Что можно переслать: текст, фото (по хешу, оно уже на сервере), файлы и голосовые (сервер берёт их из моей копии).
    const forwardableMessage = (item) => {
        if (!item || item.pending || item.failed || !(Number(item.id) > 0) || callRecord(item) || isUnsupported(item)) return false;
        const type = String(item?.contents?.type || "text");
        if (type === "text") return Boolean(item?.contents?.text);
        if (type === "photo") {
            const photos = messagePhotos(item);
            return photos.length > 0 && photos.every((p) => p?.hash);
        }
        // a file or a voice message: the server takes it from my copy, nothing is sent again
        if (type === "file" || type === "voice") return Number(item?.chat?.id) > 0;
        if (type === "sticker") return Boolean(messageSticker(item));
        return false;
    };

    // Меню открываем, только если в нём будет хотя бы один пункт. Удаление —
    // только для своих сообщений; у чужих его нет совсем.
    const openMessageMenu = (event, item) => {
        // выделен текст в этом сообщении: пусть откроется обычное меню браузера
        if (hasTextSelectionIn(event.currentTarget)) return;
        const isOwn = Number(item?.user_data?.from_user?.id) === Number(myAccount?.id);
        const saved = !item?.pending && !item?.failed && Number(item?.id) > 0;
        const hasText = Boolean(item?.contents?.text) && !callRecord(item) && !isUnsupported(item);
        const canDeleteForMe = isOwn && saved;
        const canDeleteForEveryone = isOwn && saved;
        const canCopy = hasText;
        const canForward = forwardableMessage(item);
        const canSelect = saved && !callRecord(item);
        // ответить можно на отправленное и только там, где можно писать
        const canReply = saved && !callRecord(item) && !currChatProfile?.is_blocked && !currChatProfile?.is_blocked_by_peer && !isDeletedChat(currChatProfile);
        // исправить можно своё отправленное: текст или подпись к фото
        const itemType = String(item?.contents?.type || "text");
        const canEdit = isOwn && canReply && (itemType === "text" || itemType === "photo" || itemType === "file");
        const canShowInfo = saved;
        // закрепить можно только отправленное и только там, где можно писать
        const canPin = saved && !callRecord(item) && !currChatProfile?.is_blocked && !currChatProfile?.is_blocked_by_peer && !isDeletedChat(currChatProfile);
        if (!canCopy && !canForward && !canSelect && !canShowInfo && !canDeleteForMe && !canPin && !canReply && !canEdit) return;
        event.preventDefault();
        event.stopPropagation();
        setMessageMenu({
            mouseX: event.clientX + 2,
            mouseY: event.clientY - 6,
            message: item,
            canCopy,
            canForward,
            canSelect,
            canReply,
            canEdit,
            canShowInfo,
            canDeleteForMe,
            canDeleteForEveryone,
            canPin,
            isPinned: pinnedIds.has(Number(item?.id)),
        });
    };

    const pinMenuMessage = () => {
        const item = messageMenu?.message;
        const pin = !messageMenu?.isPinned;
        const canPin = messageMenu?.canPin;
        closeMessageMenu();
        if (!item || !canPin) return;
        // закрепить — сначала спрашиваем, для кого; открепить — сразу
        if (pin) setPinDialog({item, both: false});
        else setMessagePinned(item, false);
    };

    // Меню, у которого курсор побывал и ушёл, закрывается само. Если курсор на него
    // так и не попал (открыли с клавиатуры, пальцем), оно остаётся, пока не закроют.
    const hoverMenu = (name, close, paperClass) => {
        const state = () => (menuHoverRef.current[name] ??= {entered: false, timer: 0});
        const canHover = () => Boolean(window.matchMedia?.("(hover: hover)").matches);
        return {
            PaperProps: {
                className: paperClass,
                onMouseEnter: () => {
                    const h = state();
                    h.entered = canHover();
                    clearTimeout(h.timer);
                },
                onMouseLeave: () => {
                    const h = state();
                    if (!h.entered) return;
                    clearTimeout(h.timer);
                    h.timer = setTimeout(() => {
                        h.entered = false;
                        close();
                    }, 180);
                },
            },
            TransitionProps: {
                onEnter: () => {
                    const h = state();
                    h.entered = false;
                    clearTimeout(h.timer);
                },
            },
        };
    };

    // Стрелки вверх/вниз внутри меню — как в обычном контекстном меню.
    const handleMessageMenuKeyDown = (event) => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const items = Array.from(event.currentTarget.querySelectorAll(".message-menu-item"));
        if (!items.length) return;
        event.preventDefault();
        const current = items.indexOf(document.activeElement);
        let next = 0;
        if (event.key === "End") next = items.length - 1;
        else if (event.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % items.length;
        else if (event.key === "ArrowUp") next = current <= 0 ? items.length - 1 : current - 1;
        items[next].focus();
    };

    const copyMenuMessage = async () => {
        const text = messageMenu?.message?.contents?.text;
        closeMessageMenu();
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            showTopHint("Message copied");
        } catch (e) {
            showTopHint("Could not copy the message");
        }
    };

    // Исправленное сообщение — на место прежнего во всех списках, что держит страница.
    applyEditedRef.current = (msg) => {
        const key = `${msg?.chat?.id}:${msg?.id}`;
        const keyOf = (m) => `${m?.chat?.id}:${m?.id}`;
        const swap = (m) => (keyOf(m) === key
            ? {
                ...m,
                contents: {...m.contents, text: msg?.contents?.text ?? m?.contents?.text ?? ""},
                info: {...m.info, is_edited: true, edited_at: msg?.info?.edited_at ?? m?.info?.edited_at},
            }
            : m);
        setUserMessages((prev) => (prev.some((m) => keyOf(m) === key) ? prev.map(swap) : prev));
        setOlderByChat((prev) => {
            const list = prev.get(msg?.chat?.id);
            if (!list || !list.some((m) => keyOf(m) === key)) return prev;
            return new Map(prev).set(msg.chat.id, list.map(swap));
        });
        // и в сохранённой в браузере истории, ещё не показанной
        const parked = parkedRef.current.get(msg?.chat?.id);
        if (parked?.messages.some((m) => keyOf(m) === key)) {
            parked.messages = parked.messages.map(swap);
            saveHistoryChat(msg.chat.id, parked.messages, parked.complete);
        }
    };

    const editMenuMessage = () => {
        const item = messageMenu?.message;
        const canEdit = messageMenu?.canEdit;
        closeMessageMenu();
        if (!item || !canEdit) return;
        beginEditing(item);
    };

    // Стрелка вверх в пустом поле: если последнее сообщение чата — моё, его можно исправить.
    const editLastOwnMessage = () => {
        const item = currChatMessages[currChatMessages.length - 1];
        if (!item || Number(item?.user_data?.from_user?.id) !== Number(myAccount?.id)) return false;
        if (item.pending || item.failed || !(Number(item.id) > 0) || callRecord(item) || messagingRestricted) return false;
        if (currChatProfile?.is_blocked || currChatProfile?.is_blocked_by_peer) return false;
        const type = String(item?.contents?.type || "text");
        if (type !== "text" && type !== "photo" && type !== "file") return false;
        beginEditing(item);
        return true;
    };

    const beginEditing = (item) => {
        setReplyTo(null);
        setEditing(item);
        setMessage(String(item?.contents?.text ?? ""));
        setTimeout(() => {
            const input = messageInputRef.current;
            if (!input) return;
            input.focus();
            input.setSelectionRange?.(input.value.length, input.value.length);
        }, 0);
    };

    const cancelEditing = () => {
        setEditing(null);
        setMessage("");
        stopMyTyping();
    };

    // Сохранить исправление: сервер меняет сообщение у обоих и рассылает событие.
    const submitEdit = async () => {
        const item = editing;
        if (!item) return;
        const text = message.trim();
        const type = String(item?.contents?.type || "text");
        if (type === "text" && !text) {
            showTopHint("The message can't be empty", 2500);
            return;
        }
        if (text === String(item?.contents?.text ?? "").trim()) {
            cancelEditing();
            return;
        }
        const chatId = Number(item?.chat?.id ?? currentChatId);
        const messageId = Number(item?.id);
        const reqId = `edit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        try {
            const res = await askWS("edit-message", {
                chat_id: chatId, message_id: messageId, text, req_id: reqId,
            }, (payload) => payload?.req_id === reqId, 8000);
            if (!res?.is_ok) {
                showTopHint(res?.error || "Could not edit the message", 3500);
                return;
            }
            if (res.message && res.changed !== false) applyEditedRef.current?.(res.message);
            setEditing(null);
            setMessage("");
            stopMyTyping();
        } catch (e) {
            showTopHint("Could not edit the message", 3500);
        }
    };

    const replyMenuMessage = () => {
        const item = messageMenu?.message;
        const canReply = messageMenu?.canReply;
        closeMessageMenu();
        if (!item || !canReply) return;
        if (editing) cancelEditing();
        setReplyTo(item);
        setTimeout(() => messageInputRef.current?.focus(), 0);
    };

    // Двойной щелчок по сообщению или по пустому месту сбоку от него (на той же
    // строке) — ответить на это сообщение.
    const replyByDoubleClick = (event) => {
        // двойной щелчок по слову выделяет его; ответом он становится, только если выделять нечего
        if (hasAnyTextSelection()) return;
        if (currChatProfile?.is_blocked || currChatProfile?.is_blocked_by_peer) return;
        const target = event.target;
        // кнопки, ссылки, медиа и поля — у них свой двойной щелчок
        if (target?.closest?.("a, button, input, textarea, video, audio, img, canvas, [role='button'], .message-reply, .chat-day-date")) return;
        const rows = Array.from(event.currentTarget.querySelectorAll(".message[data-msg-id]"));
        let hit = target?.closest?.(".message[data-msg-id]") ?? null;
        if (!hit) {
            const y = event.clientY;
            hit = rows.find((el) => {
                const r = el.getBoundingClientRect();
                return y >= r.top && y <= r.bottom;
            }) ?? null;
        }
        if (!hit) return;
        const id = Number(hit.getAttribute("data-msg-id"));
        const item = currChatMessages.find((m) => Number(m?.id) === id);
        if (!item || item.pending || item.failed || callRecord(item)) return;
        window.getSelection?.()?.removeAllRanges();
        if (editing) cancelEditing();
        setReplyTo(item);
        setTimeout(() => messageInputRef.current?.focus(), 0);
    };

    const openForward = (messages) => {
        setFwdPicked(new Set());
        setFwdQuery("");
        setFwdComment("");
        setFwdShowName(true);
        setForwarding({messages});
    };
    const forwardMenuMessage = () => {
        const item = messageMenu?.message;
        const canForward = messageMenu?.canForward;
        closeMessageMenu();
        if (!item || !canForward) return;
        openForward([item]);
    };

    // Выбор нескольких сообщений: меню → «Select», дальше нажатия по сообщениям.
    const beginSelect = () => {
        const item = messageMenu?.message;
        closeMessageMenu();
        if (item && Number(item.id) > 0) setSelection(new Set([Number(item.id)]));
    };
    const toggleSelect = (item) => {
        const id = Number(item?.id);
        if (!(id > 0)) return;
        setSelection((prev) => {
            if (!prev) return prev;
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next.size ? next : null;
        });
    };
    const forwardSelected = () => {
        const list = currChatMessages.filter((m) => selection?.has(Number(m.id)) && forwardableMessage(m));
        if (!list.length) {
            showTopHint("These messages can't be forwarded", 3500);
            return;
        }
        openForward(list);
    };
    useEffect(() => setSelection(null), [currentChatId]);

    // От кого было сообщение: если оно уже пересланное — первоисточник, как в Telegram.
    const forwardOrigin = (item) => {
        if (item?.forward?.name) return item.forward;
        const authorId = Number(item?.user_data?.from_user?.id) || 0;
        const mine = authorId === Number(myAccount?.id);
        const name = String((mine ? userDisplayName(myAccount) : (userDisplayName(currChatProfile) || currChatProfile?.name)) || "").trim();
        return {
            name: name || "Unknown",
            ...(authorId > 0 ? {from_id: authorId} : {}),
            ...(Number(item?.info?.sent_at) > 0 ? {sent_at: Number(item.info.sent_at)} : {}),
        };
    };

    const forwardBody = (item) => {
        const type = String(item?.contents?.type || "text");
        const text = String(item?.contents?.text ?? "");
        const entities = item?.contents?.entities;
        const forward = fwdShowName ? forwardOrigin(item) : undefined;
        if (type === "file" || type === "voice") {
            return {
                text, forward, content_type: type,
                forward_of: {chat_id: Number(item?.chat?.id), message_id: Number(item?.id)},
            };
        }
        if (type === "sticker") {
            const sticker = messageSticker(item);
            return {
                text: "", forward, content_type: "sticker",
                contents: {type: "sticker", text: "", media: {sticker: {pack_id: sticker.pack_id, sticker_id: sticker.sticker_id}}},
            };
        }
        if (type === "photo") {
            // фото уходят по хешу — на сервере они уже есть, заново не грузим
            const photos = messagePhotos(item).map(({data, small, ...rest}) => rest);
            return {
                text, forward, content_type: "photo",
                contents: {type: "photo", text, media: {photos}, ...(entities ? {entities} : {})},
            };
        }
        return {text, forward, ...(entities ? {contents: {type: "text", text, entities}} : {})};
    };

    const postToChat = async (targetId, body) => {
        const fromId = Number(myAccount?.id) || 0;
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const cid = `fwd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
            const res = await askWS("send-message", {
                message: {
                    ...body,
                    client_message_id: cid,
                    from_user: {id: fromId},
                    chat: {id: targetId},
                    is_deleted: false,
                    datetime: Math.floor(Date.now() / 1000),
                },
            }, (payload) => String(payload?.message?.client_message_id || payload?.client_message_id || "") === cid, 8000);
            if (res?.is_ok) return res;
            if (res?.error === "Too many messages" || res?.error === "Try again") {
                await new Promise((resolve) => setTimeout(resolve, Math.max(250, Number(res.retry_after_ms) || 400)));
                continue;
            }
            throw new Error(res?.error || "Could not forward the message");
        }
        throw new Error("Too many messages. Try again in a moment");
    };

    // «Save»: копия сообщения в Saved Messages (чат с самим собой), без подписи.
    const saveMessageToSaved = async () => {
        const item = messageMenu?.message;
        closeMessageMenu();
        const myId = Number(myAccount?.id) || 0;
        if (!item || !myId || !forwardableMessage(item)) return;
        try {
            const {forward, ...body} = forwardBody(item);
            const res = await postToChat(myId, body);
            const sent = res?.message;
            if (sent && Number(sent?.chat?.id) === Number(currentChatId)) {
                setUserMessages((prev) => (prev.some((m) => `${m?.chat?.id}:${m?.id}` === `${sent?.chat?.id}:${sent?.id}`) ? prev : [...prev, sent]));
            }
            showTopHint("Saved to Saved Messages");
        } catch (e) {
            showTopHint(e?.message || "Could not save the message", 3500);
        }
    };

    // Пересылка в выбранные чаты. Сначала комментарий (если есть), потом сообщения по порядку.
    const sendForward = async () => {
        const list = forwarding?.messages || [];
        const targets = sortedChats.filter((c) => fwdPicked.has(Number(c.user_id)));
        const fromId = Number(myAccount?.id) || 0;
        if (!list.length || !targets.length || !fromId || fwdBusy) return;
        setFwdBusy(true);
        const comment = fwdComment.trim();
        const post = postToChat;
        let failed = 0;
        let lastError = "";
        for (const chat of targets) {
            const targetId = Number(chat.user_id);
            try {
                const bodies = [...(comment ? [{text: comment}] : []), ...list.map(forwardBody)];
                for (const body of bodies) {
                    const res = await post(targetId, body);
                    const sent = res.message;
                    if (sent) {
                        const sentKey = `${sent?.chat?.id}:${sent?.id}`;
                        setUserMessages((prev) => (prev.some((m) => `${m?.chat?.id}:${m?.id}` === sentKey) ? prev : [...prev, sent]));
                        if (Number(sent?.chat?.id) === Number(currentChatId)) scrollChatToEnd();
                    }
                }
            } catch (e) {
                failed += 1;
                lastError = e?.message || "";
            }
        }
        setFwdBusy(false);
        setForwarding(null);
        setSelection(null);
        const ok = targets.length - failed;
        if (failed) showTopHint(ok ? `Forwarded to ${ok} of ${targets.length} chats` : (lastError || "Could not forward the message"), 4000);
        else showTopHint(ok === 1 ? `Forwarded to ${userDisplayName(targets[0]) || "chat"}` : `Forwarded to ${ok} chats`);
    };

    const showMenuMessageInfo = () => {
        const item = messageMenu?.message;
        const canShowInfo = messageMenu?.canShowInfo;
        closeMessageMenu();
        if (!item || !canShowInfo) return;
        setMessageInfo({message: item});
    };

    const deleteMenuMessage = (forEveryone) => {
        const item = messageMenu?.message;
        const allowed = forEveryone ? messageMenu?.canDeleteForEveryone : messageMenu?.canDeleteForMe;
        closeMessageMenu();
        if (!item || !allowed) return;
        const chatId = Number(item?.chat?.id ?? currentChatId);
        const messageId = Number(item?.id);
        if (!chatId || !messageId) return;
        Swal.fire({
            title: forEveryone ? 'Delete for everyone?' : 'Delete for me?',
            text: forEveryone
                ? 'The message will be deleted for you and the other person.'
                : 'The message will be hidden for you only.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Delete',
            cancelButtonText: 'Cancel',
            // красная кнопка для «удалить у всех» (стили — css/swal-theme.css)
            customClass: forEveryone ? {confirmButton: 'fg-swal-danger'} : undefined,
        }).then(async (result) => {
            if (!result.isConfirmed) return;
            try {
                const res = await askWS("delete-message", {
                    chat_id: chatId,
                    message_id: messageId,
                    delete_for_everyone: Boolean(forEveryone),
                }, (payload) => Number(payload?.chat_id) === chatId && Number(payload?.message_id) === messageId, 8000);
                if (!res?.is_ok) {
                    showTopHint(res?.error || "Could not delete the message", 3500);
                    return;
                }
                forgetMessageMedia(chatId, messageId);
                // убираем сразу, не дожидаясь события — чтобы не мигало
                const goneKey = `${chatId}:${messageId}`;
                setUserMessages((prev) => prev.filter((m) => `${m?.chat?.id}:${m?.id}` !== goneKey));
                setOlderByChat((prev) => {
                    const list = prev.get(chatId);
                    if (!list || !list.some((m) => `${m?.chat?.id}:${m?.id}` === goneKey)) return prev;
                    const next = new Map(prev);
                    next.set(chatId, list.filter((m) => `${m?.chat?.id}:${m?.id}` !== goneKey));
                    return next;
                });
            } catch (e) {
                showTopHint("Could not delete the message", 3500);
            }
        });
    };

    // Данные для окна «Информация о сообщении».
    const menuPeerName = userDisplayName(currChatProfile) || "Unknown";
    const infoMessage = messageInfo?.message ?? null;
    const infoIsOwn = Boolean(infoMessage)
        && Number(infoMessage?.user_data?.from_user?.id) === Number(myAccount?.id);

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
                                onOpenSaved={handleOpenSaved}
                                onInviteFriend={handleInviteFriend}
                                onOpenSettings={handleOpenSettings}
                            />
                            {profileCardWho === "me" ? (
                            <ProfileCard
                                open={profileCardOpen && Boolean(chatInUrl)}
                                onClose={() => setProfileCardOpen(false)}
                                profile={myAccount}
                                statusText="Online"
                                statusClass="is-online"
                                isSelf
                                canManage={false}
                            />
                            ) : (
                            <ProfileCard
                                open={profileCardOpen && Boolean(chatInUrl)}
                                onClose={() => setProfileCardOpen(false)}
                                profile={currChatProfile}
                                statusText={peerIsTyping && !currChatProfile?.is_service_account ? "typing…" : presenceLabel(currChatProfile, Date.now())}
                                statusClass={currChatProfile?.is_service_account
                                    ? "is-service"
                                    : currChatProfile?.is_online || peerIsTyping ? "is-online" : undefined}
                                onMessage={() => messageInputRef.current?.focus()}
                                canManage={currChatProfile?.chat_id != null && !currChatProfile?.is_saved_messages}
                                onCall={handleCall}
                                onSetBlocked={setPeerBlocked}
                                onSaveContact={savePeerContact}
                                media={sharedMedia}
                                mediaLoading={mediaLoading}
                                onShowMessage={(messageId) => goToMessage(Number(messageId))}
                            />
                            )}
                            <Modal open={Boolean(pinDialog)} onClose={() => setPinDialog(null)} hideBackdrop className="profile-modal-root">
                                <div className="profile-modal is-in">
                                    <div className="profile-modal-backdrop" onClick={() => setPinDialog(null)} aria-hidden="true"/>
                                    <div className="profile-card-drop">
                                        <div
                                            className="profile-card pin-dialog"
                                            role="dialog"
                                            aria-modal="true"
                                            aria-labelledby="PinDialogTitle"
                                            onKeyDown={(e) => {
                                                if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                                                    e.preventDefault();
                                                    setPinDialog((d) => d && {...d, both: !d.both});
                                                }
                                            }}
                                        >
                                            <div className="pin-dialog-head">
                                                <span className="pin-dialog-badge"><PinIcon/></span>
                                                <span className="pin-dialog-title" id="PinDialogTitle">Pin message</span>
                                                <button type="button" className="profile-card-close" onClick={() => setPinDialog(null)} aria-label="Close">
                                                    <MenuCloseIcon/>
                                                </button>
                                            </div>
                                            {pinDialog && (
                                                <div className="pin-dialog-quote">
                                                    <span className="pin-dialog-quote-author">
                                                        {String(pinDialog.item?.user_data?.from_user?.id) === String(myAccount?.id)
                                                            ? "You"
                                                            : (currChatProfile?.first_name || currChatProfile?.name || "")}
                                                    </span>
                                                    <span className="pin-dialog-quote-text"><EmojiText text={pinnedPreview(pinDialog.item)}/></span>
                                                </div>
                                            )}
                                            <div className="pin-dialog-options" role="radiogroup" aria-label="Who sees the pin">
                                                {[
                                                    {both: false, icon: <OnlyYouIcon/>, title: "Only for me", note: "Only you will see this pin"},
                                                    {both: true, icon: <BothIcon/>, title: `For me and ${currChatProfile?.first_name || currChatProfile?.name || "the other person"}`,
                                                        note: "It will be pinned in the chat for both of you"},
                                                ].map((opt) => {
                                                    const selected = Boolean(pinDialog?.both) === opt.both;
                                                    return (
                                                        <button
                                                            key={String(opt.both)}
                                                            type="button"
                                                            role="radio"
                                                            aria-checked={selected}
                                                            className={`pin-option${selected ? " is-selected" : ""}`}
                                                            onClick={() => setPinDialog((d) => d && {...d, both: opt.both})}
                                                        >
                                                            <span className="pin-option-icon">{opt.icon}</span>
                                                            <span className="pin-option-text">
                                                                <span className="pin-option-title">{opt.title}</span>
                                                                <span className="pin-option-note">{opt.note}</span>
                                                            </span>
                                                            <span className="pin-option-radio" aria-hidden="true"/>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <div className="pin-dialog-actions">
                                                <button type="button" className="pin-dialog-btn" onClick={() => setPinDialog(null)}>Cancel</button>
                                                <button
                                                    type="button"
                                                    className="pin-dialog-btn is-primary"
                                                    autoFocus
                                                    onClick={() => {
                                                        const d = pinDialog;
                                                        setPinDialog(null);
                                                        if (d) setMessagePinned(d.item, true, d.both ? "both" : "self");
                                                    }}
                                                >
                                                    <PinIcon/>Pin
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </Modal>
                            <ChatCalendar
                                anchorEl={calendar?.anchorEl ?? null}
                                open={Boolean(calendar)}
                                onClose={() => {
                                    if (!loadingDay) setCalendar(null);
                                }}
                                initialDay={calendar?.day}
                                days={calendarDays}
                                loadingDay={loadingDay}
                                onPick={pickCalendarDay}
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
                                    input: {color: "var(--fg-ink)"},
                                    "& .MuiInput-underline:before": {borderBottomColor: "var(--fg-ink)"},
                                    "&:hover .MuiInput-underline:before": {borderBottomColor: "white !important"},
                                    "& .MuiInput-underline:after": {borderBottomColor: "var(--fg-ink)"},
                                    alignSelf: "center",
                                }}
                                onChange={(e) => {
                                    const value = e.target.value;
                                    setSearch(value);
                                    debouncedSearch(value);
                                    if (value.trim().length === 0) setSearchData(null);
                                    // «Searching…» сразу, не дожидаясь паузы в наборе
                                    else if (value.trim().length >= SEARCH_MIN_CHARS) setSearchIsLoading(true);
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
                            {!search && (notifPermission === "default" || notifPermission === "denied") && (
                                <div className="notif-banner" role="status">
                                    <span className="notif-banner-icon-wrap"><svg className="notif-banner-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                                        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
                                        <path d="M10 20.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
                                        <path d="M4 4l16 16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
                                    </svg></span>
                                    <span className="notif-banner-text">
                                        <b>Notifications are off</b>
                                        <small>{notifPermission === "denied" ? "Blocked in your browser's site settings" : "Get new messages right away"}</small>
                                    </span>
                                    <button type="button" className="notif-banner-btn" onClick={enableNotifications}>
                                        Turn on
                                    </button>
                                </div>
                            )}
                            {search ? (
                                <>
                                    {search.trim().length >= SEARCH_MIN_CHARS && channelsFound.map((channel) => (
                                        <ChannelListRow key={`found-${channel.channel_id}`} row={{channel}} onOpen={(id) => {
                                            setSearch("");
                                            setOpenChannelId(id);
                                        }}/>
                                    ))}
                                    {search.trim().length < SEARCH_MIN_CHARS ? (
                                        <SearchHint typed={search.trim().length}/>
                                    ) : searchIsLoading && searchItems.length === 0 && channelsFound.length === 0 ? (
                                        <SearchLoading/>
                                    ) : searchItems.length > 0 ? (
                                        <SearchResults
                                            refreshing={searchIsLoading}
                                            data={searchItems}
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
                                    ) : channelsFound.length > 0 ? null : (
                                        <SearchNotFound/>
                                    )}
                                </>
                            ) : (
                                sortedChats.length > 0 || channelList.length > 0 ? (
                                    <>
                                        {archivedChats.length > 0 && (
                                            <div id="parent-chatlist-item-container" key="archive-row">
                                                <div className="search-result-item archive-row" role="button" tabIndex={0}
                                                     style={{cursor: "pointer", width: "100%"}}
                                                     onClick={() => setShowArchive((v) => !v)}
                                                     onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setShowArchive((v) => !v)}>
                                                    <div className="archive-row-body">
                                                        <span className="archive-row-icon">{showArchive ? <BackIcon/> : <ArchiveIcon/>}</span>
                                                        <span className="archive-row-text">
                                                            <b>Archive</b>
                                                            <small>{showArchive ? "Back to chats" : archivedChats.map((c) => userDisplayName(c) || c.name).filter(Boolean).slice(0, 3).join(", ")}</small>
                                                        </span>
                                                        <span className="archive-row-count">{archivedChats.length}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                        {mergeChannelRows(visibleChatRows, showArchive ? [] : channelList, (c) => getLastMessage(c.chat_id)?.info?.sent_at).map((chat) => chat.is_channel ? (
                                            <ChannelListRow key={chat.key} row={chat} onOpen={setOpenChannelId}/>
                                        ) : (
                                            <div id="parent-chatlist-item-container" key={chat.user_id}>
                                                <div className={`search-result-item${selectedChat === chat.user_id ? " is-selected" : ""}${chatListMenu?.open && chatListMenu.userId === chat.user_id ? " is-menu-open" : ""}`} style={{cursor: "pointer", width: "100%"}}
                                                     onClick={() => openFromList(chat)}
                                                     {...chatListMenuHandlers(chat)}>
                                                    {getLastMessage(chat.chat_id) && (
                                                        <span className="chat-item-time">
                                                            <ChatListTicks message={getLastMessage(chat.chat_id)} myId={myAccount?.id} isRead={isReadByPeer}/>
                                                            <span>{chatListTime(getLastMessage(chat.chat_id))}</span>
                                                        </span>
                                                    )}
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
                                                            <OnlineDot online={Boolean(chat.is_online) && !chat.is_saved_messages && !chat.is_service_account}/>
                                                        </div>
                                                        <div className="chat-item-text" style={{width: "100%", minWidth: 0}}>
                                                            <h2 style={{margin: 0, fontSize: "1.2rem", color: "var(--fg-ink)"}}>
                                                                <EmojiText text={chat.name}/> {chat['is_verified'] &&
                                                                <VerifiedBadge/>}
                                                                {isChatMuted(chat) && (
                                                                    <span className="chat-item-muted" title={muteStatusText(chat)} aria-label="Notifications off"><NotificationOffIcon/></span>
                                                                )}

                                                            </h2>


                                                            <div className="chat-item-line">
                                                            <p style={{
                                                                color: "rgba(var(--fg-ink-rgb), 0.6)",
                                                                width: "100%"
                                                            }}>{typingChats.get(chat.chat_id) && !chat.is_saved_messages ? (
                                                                <span className="chat-item-typing">typing<span className="typing-dots" aria-hidden="true"><i/><i/><i/></span></span>
                                                            ) : ownTypingChats.get(chat.chat_id) && !chat.is_saved_messages ? (
                                                                <span className="chat-item-typing">you are typing<span className="typing-dots" aria-hidden="true"><i/><i/><i/></span></span>
                                                            ) : (
                                                                <span className="chat-item-preview"><span>
                                                                    <ChatListCallIcon message={getLastMessage(chat.chat_id)}/>
                                                                    {processMessageToChatList(getLastMessage(chat.chat_id), chat.name, chat.is_saved_messages)}
                                                                </span></span>
                                                            )}
                                                                </p>
                                                            {isChatInUnread(chat.chat_id) && (
                                                                <span className={`unread-badge${isChatMuted(chat) ? " is-muted" : ""}`} aria-label={`${unreadCountOf(chat.chat_id)} unread`}>
                                                                    {unreadCountOf(chat.chat_id) > 99 ? "99+" : unreadCountOf(chat.chat_id) || ""}
                                                                </span>
                                                            )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                </div>
                                            </div>
                                        ))}
                                    </>
                                    ) :
                                    <ChatsNotFound/>
                            )}
                        </div>
                    </div>
                    {openChannelId != null && (
                        <ChannelOverlay channelId={openChannelId} onClose={() => {
                            setOpenChannelId(null);
                            reloadChannels();
                        }} onMention={(username) => {
                            setOpenChannelId(null);
                            openDeepLinkRef.current(username);
                        }}/>
                    )}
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
                {chatInUrl && (
                    <>
                        <div id="ChatHead">
                            {/* закрыть чат: на телефоне — стрелка «назад», на компьютере — крестик */}
                            {isMobile ? !showSidebar && (
                                <IconButton className="chat-head-btn" onClick={handleShowSidebar} aria-label="Back">
                                    <ArrowBackIcon/>
                                </IconButton>
                            ) : (
                                <IconButton className="chat-head-btn chat-close-btn" onClick={handleShowSidebar} aria-label="Close chat" title="Close chat">
                                    <CloseChatIcon/>
                                </IconButton>
                            )}
                            <div
                                id="AvatarContainer"
                                className="chat-head-profile"
                                ref={chatHeadAvatarRef}
                                role="button"
                                tabIndex={0}
                                aria-label="Open profile"
                                onClick={() => toggleHeadProfileCard()}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        toggleHeadProfileCard();
                                    }
                                }}
                            >
                                <img
                                    src={avatarSrc(currChatProfile)}
                                    alt="UserPhoto"
                                    className="user-avatar"
                                />
                            </div>
                            <div id="ChatInfoContainer" className="chat-head-profile" onClick={() => toggleHeadProfileCard()}>
                                <h1 id="ChatTitle">
                                    <EmojiText text={currChatProfile
                                        ? currChatProfile.name ? currChatProfile.name : `${currChatProfile.first_name}${currChatProfile.last_name ? ' ' + currChatProfile.last_name : ''}`
                                        : 'Unknown User'}/> {currChatProfile?.['is_verified'] &&
                                    <VerifiedBadge/>}
                                </h1>
                                {!isSavedChat && !currChatProfile?.is_blocked_by_peer && (
                                <span
                                    id="ChatStatus"
                                    className={currChatProfile?.is_service_account
                                        ? 'is-service'
                                        : peerIsTyping ? 'is-typing'
                                            : currChatProfile?.is_online ? 'is-online' : undefined}
                                    aria-live="polite"
                                >
                                    {peerIsTyping && !currChatProfile?.is_service_account
                                        ? <>typing<span className="typing-dots" aria-hidden="true"><i/><i/><i/></span></>
                                        : presenceLabel(currChatProfile, Date.now())}
                                </span>
                                )}
                            </div>
                            <AudioBar inline chatId={currentChatId}/>
                            <div id='RightChatMenu'>
                                {!isSavedChat && (
                                <IconButton
                                    className={`chat-head-btn${isChatMuted(currChatProfile) ? " is-muted" : ""}`}
                                    aria-label="Notifications"
                                    aria-haspopup="menu"
                                    onClick={(e) => setMuteMenuAnchor(e.currentTarget)}
                                ><NotificationIcon/></IconButton>
                                )}
                                {!isSavedChat && !isDeletedChat(currChatProfile) && (
                                    <IconButton className="chat-head-btn" aria-label="Call" onClick={handleCall}><CallIcon/></IconButton>
                                )}
                                <IconButton className="chat-head-btn" aria-label="Search in chat" onClick={openChatSearch}><SearchIcon/></IconButton>
                                <IconButton
                                    className="chat-head-btn"
                                    aria-label="More"
                                    aria-haspopup="menu"
                                    aria-expanded={Boolean(chatMenuAnchor)}
                                    onClick={(e) => setChatMenuAnchor(e.currentTarget)}
                                ><ChatMenuIcon/></IconButton>
                            </div>
                            {chatSearchOpen && (
                                <ChatSearchBar
                                    inputRef={chatSearchInputRef}
                                    query={chatSearchQuery}
                                    onQuery={(v) => setChatSearchQuery(v)}
                                    state={chatSearchRes}
                                    index={chatSearchIdx}
                                    jumping={chatSearchJumping}
                                    listOpen={chatSearchListOpen}
                                    onListOpen={setChatSearchListOpen}
                                    onPick={(i) => goToChatSearchResult(i)}
                                    onStep={stepChatSearch}
                                    onClose={closeChatSearch}
                                    peerName={isSavedChat ? "" : currChatProfile?.name}
                                    myId={myAccount?.id}
                                />
                            )}
                        </div>
                    </>
                )}
                {/* Лента и поле ввода в одной обёртке: сообщения уезжают под поле, а
                    у поля — размытая полоса (см. .chat-edge-blur). */}
                <div
                    id="ChatViewport"
                    ref={chatViewportRef}
                    className={`${dropActive ? "is-drop-target" : ""}${chatInUrl && pinnedShown ? " has-pinned" : ""}`.trim() || undefined}
                    onDragOver={(event) => {
                        if (messagingRestricted || !selectedChat || !Array.from(event.dataTransfer?.types || []).includes("Files")) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "copy";
                        if (!dropActive) setDropActive(true);
                    }}
                    onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setDropActive(false);
                    }}
                    onDrop={(event) => {
                        if (!dropActive) return;
                        event.preventDefault();
                        setDropActive(false);
                        addPickedFiles(event.dataTransfer?.files);
                    }}
                >
                {chatInUrl && pinnedShown && (
                    <div className="chat-pinned" role="region" aria-label="Pinned message">
                        <div className="chat-pinned-progress" aria-hidden="true">
                            {pinnedList.map((m, i) => (
                                <span key={m.id} className={i === Math.min(pinnedIdx, pinnedList.length - 1) ? "is-active" : undefined}/>
                            ))}
                        </div>
                        <button type="button" className="chat-pinned-main" onClick={openPinned}
                                title={pinnedList.length > 1 ? "Next pinned message" : "Go to the message"}>
                            <PinIcon className="chat-pinned-icon"/>
                            {pinnedShown?.info?.pin_scope === "self" && (
                                <OnlyYouIcon className="chat-pinned-private" titleAccess="Only you can see this pin"/>
                            )}
                            <span className="chat-pinned-body">
                                <span className="chat-pinned-title">
                                    {pinnedList.length > 1
                                        ? `Pinned message ${Math.min(pinnedIdx, pinnedList.length - 1) + 1} of ${pinnedList.length}`
                                        : "Pinned message"}
                                </span>
                                <span className="chat-pinned-text"><EmojiText text={pinnedPreview(pinnedShown)}/></span>
                            </span>
                        </button>
                        {!currChatProfile?.is_blocked && !currChatProfile?.is_blocked_by_peer && (
                            <button type="button" className="chat-pinned-close" aria-label="Unpin" title="Unpin"
                                    onClick={() => setMessagePinned(pinnedShown, false)}>
                                <MenuCloseIcon/>
                            </button>
                        )}
                    </div>
                )}
                <div id="ChatContent" onDoubleClick={replyByDoubleClick}>
                    {/* догружаем более ранние сообщения (прокрутка вверх) */}
                    {chatInUrl && loadingOlder && (
                        <div className="chat-history-loader" role="status" aria-label="Loading earlier messages"/>
                    )}
                    {chatInUrl ? (
                        currChatMessages.length > 0
                            // Сообщения сгруппированы по дням: дата дня закреплена (sticky) вверху
                            // своей группы и уезжает вместе с ней, когда при прокрутке начинается
                            // другой день, — так наверху всегда дата видимых сообщений.
                            ? groupMessagesByDay(visibleMessages, formatDate, screenshotChips.get(currentChatId)).map(({day, dayKey, entries}) => (
                                <section className="chat-day" key={dayKey} data-day={dayKey}>
                                    {/* нажатие на дату — календарь с днями, где есть сообщения */}
                                    <span
                                        id="DateSpan"
                                        className="chat-day-date"
                                        role="button"
                                        tabIndex={0}
                                        aria-label={`${day}. Jump to date`}
                                        onClick={(e) => openCalendar(e.currentTarget, dayKey)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                openCalendar(e.currentTarget, dayKey);
                                            }
                                        }}
                                    >{day}</span>
                                    {entries.map(({item, idx, chip}) => {
                                        if (chip) {
                                            return (
                                                <div className="chat-chip" key={chip.key} role="status">
                                                    <ScreenshotIcon/>
                                                    <span>
                                                        {chip.mine ? "You took a screenshot" : <><EmojiText text={String(chip.name || "").trim().split(/\s+/)[0]}/> took a screenshot</>}
                                                    </span>
                                                </div>
                                            );
                                        }
                                        // в «Saved Messages» (чат с собой) все сообщения — мои
                                        let messageAuthor =
                                            !isSavedChat && item?.user_data?.from_user?.id === selectedChat
                                                ? "MessageFromCompanion"
                                                : "MessageFromMe";
                                        // Аватарка — только у последнего сообщения в серии от одного
                                        // отправителя: серия прерывается другим отправителем или новым днём.
                                        const nextItem = visibleMessages[idx + 1];
                                        const isSeriesEnd = !nextItem
                                            || nextItem['user_data']?.['from_user']?.['id'] !== item['user_data']?.['from_user']?.['id']
                                            || formatDate(nextItem?.info?.sent_at ?? 0) !== formatDate(item?.info?.sent_at ?? 0);
                                        // Ник — только у первого сообщения серии (начало серии — тоже
                                        // смена отправителя или нового дня).
                                        const prevItem = visibleMessages[idx - 1];
                                        const isSeriesStart = !prevItem
                                            || prevItem['user_data']?.['from_user']?.['id'] !== item['user_data']?.['from_user']?.['id']
                                            || formatDate(prevItem?.info?.sent_at ?? 0) !== formatDate(item?.info?.sent_at ?? 0);
                                        const isNew = isNewRow(item, idx);
                                        // только смайлики (до 5) — крупно и без пузыря
                                        const photos = messagePhotos(item);
                                        const jumbo = photos.length ? 0 : emojiOnlyCount(item['contents']?.['text']);
                                        const jumboClass = jumbo ? ` is-jumbo jumbo-${jumbo}` : "";
                                        const call = callRecord(item);
                                        const unsupported = isUnsupported(item);
                                        const pinned = pinnedIds.has(Number(item.id));
                                        const pinnedSelf = pinned && pinnedList.find((m) => Number(m?.id) === Number(item.id))?.info?.pin_scope === "self";
                                        // Невидимая копия времени: держит для него место в конце
                                        // текста (в карточке звонка — в её нижней строке). Само
                                        // время закреплено в правом нижнем углу пузыря.
                                        const timeSpacer = (
                                            <small className={`message-time-spacer${pinned ? " is-pinned" : ""}`} aria-hidden="true">
                                                {item?.info?.is_edited && <span className="message-edited">edited</span>}
                                                {new Date((item?.info?.sent_at ?? 0) * 1000)
                                                    .toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                                                {messageAuthor === "MessageFromMe" && !item.pending && !item.failed && (
                                                    <MessageTicks read={false}/>
                                                )}
                                            </small>
                                        );
                                        return (
                                            <Fragment key={rowKey(item)}>
                                                <div
                                                    className={`message ${messageAuthor}${jumboClass}${isSeriesEnd ? " has-tail" : ""}${photos.length ? " has-photo" : ""}${messageFile(item) || messageVoice(item) ? " is-file" : ""}${messageSticker(item) ? " is-sticker" : ""}${photos.length && !item?.contents?.text ? " is-photo-only" : ""}${item.pending ? " is-pending" : ""}${item.failed ? " is-failed" : ""}${call ? " is-call" : ""}${unsupported ? " is-unsupported" : ""}${isNew ? " is-new" : ""}${searchHit && searchHit.chatId === currentChatId && Number(item.id) === searchHit.id ? " is-search-hit" : ""}`}
                                                    data-msg-id={Number(item.id) > 0 ? item.id : undefined}
                                                    onContextMenu={(event) => openMessageMenu(event, item)}
                                                    onClickCapture={selection ? (event) => {
                                                        event.preventDefault();
                                                        event.stopPropagation();
                                                        toggleSelect(item);
                                                    } : undefined}
                                                >
                                                    {selection && Number(item.id) > 0 && (
                                                        <span className={`message-pick${selection.has(Number(item.id)) ? " is-on" : ""}`} aria-hidden="true">
                                                            <CheckRoundIcon/>
                                                        </span>
                                                    )}
                                                    {item?.forward?.name && (
                                                        <div className="message-forwarded" data-i18n="">
                                                            Forwarded from <b><EmojiText text={item.forward.name}/></b>
                                                        </div>
                                                    )}
                                                    {/* одиночные крупные эмодзи — без ника */}
                                                    {isSeriesStart && !(jumbo && isSeriesEnd) && (
                                                        <div
                                                            id={`${messageAuthor}Nickname`}
                                                            className="message-author-link"
                                                            role="button"
                                                            tabIndex={0}
                                                            title="Open profile"
                                                            onClick={() => openAuthorProfileCard(messageAuthor === "MessageFromMe")}
                                                            onKeyDown={(e) => {
                                                                if (e.key === "Enter" || e.key === " ") {
                                                                    e.preventDefault();
                                                                    openAuthorProfileCard(messageAuthor === "MessageFromMe");
                                                                }
                                                            }}
                                                        >
                                                            <EmojiText text={currChatProfile?.name}/> {currChatProfile?.['is_verified'] &&
                                                            <VerifiedBadge/>}
                                                        </div>
                                                    )}

                                                    {item?.reply_to?.id > 0 && (
                                                        <div
                                                            className="message-reply"
                                                            role="button"
                                                            tabIndex={0}
                                                            title="Go to the message"
                                                            onClick={() => goToMessage(Number(item.reply_to.id))}
                                                            onKeyDown={(e) => {
                                                                if (e.key === "Enter" || e.key === " ") {
                                                                    e.preventDefault();
                                                                    goToMessage(Number(item.reply_to.id));
                                                                }
                                                            }}
                                                        >
                                                            <span className="message-reply-name">
                                                                {Number(item.reply_to.from_user_id) === Number(myAccount?.id)
                                                                    ? "You"
                                                                    : <EmojiText text={userDisplayName(currChatProfile) || currChatProfile?.name || ""}/>}
                                                            </span>
                                                            <span className="message-reply-text">{replyPreviewText(item.reply_to)}</span>
                                                        </div>
                                                    )}
                                                    {photos.length > 0 && (
                                                        <MessagePhotos photos={photos} chatId={item?.chat?.id} messageId={item?.id} uploadId={!item.failed && item.client_message_id && ((item.pending) || (hasUploadProgress(item.client_message_id) && !isRevealed(item.client_message_id))) ? item.client_message_id : null}/>
                                                    )}
                                                    {messageFile(item) && (
                                                        <FileAttachment
                                                            file={messageFile(item)}
                                                            chatId={item?.chat?.id}
                                                            messageId={item?.id}
                                                            failed={item.failed}
                                                            uploadId={!item.failed && item.client_message_id && item.pending ? item.client_message_id : null}
                                                            onError={() => showTopHint("Couldn't download the file", 3500)}
                                                        />
                                                    )}
                                                    {messageVoice(item)?.file && (
                                                        <FileAttachment
                                                            voice={messageVoice(item)}
                                                            file={messageVoice(item).file}
                                                            chatId={item?.chat?.id}
                                                            messageId={item?.id}
                                                            failed={item.failed}
                                                            uploadId={!item.failed && item.client_message_id && item.pending ? item.client_message_id : null}
                                                            onError={() => showTopHint("Couldn't play the voice message", 3500)}
                                                        />
                                                    )}
                                                    {messageSticker(item) && (
                                                        <StickerView sticker={messageSticker(item)} size={168}/>
                                                    )}
                                                    {unsupported ? (
                                                        <div className="message-unsupported">
                                                            <span className="message-unsupported-icon" aria-hidden="true">
                                                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                                    <path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>
                                                                </svg>
                                                            </span>
                                                            <span>
                                                                <strong>Unsupported message</strong>
                                                                <span>Reload the page to get the latest version</span>
                                                            </span>
                                                        </div>
                                                    ) : call ? (
                                                        <CallRecordRow call={call} own={messageAuthor === "MessageFromMe"} onCall={handleCall} timeSpace={timeSpacer}/>
                                                    ) : (
                                                        <MessageText text={item?.contents?.text ?? ""} entities={item?.contents?.entities}
                                                                     onMention={(username) => openDeepLinkRef.current(username)}/>
                                                    )}
                                                    {!call && timeSpacer}
                                                    <small id={`Time${messageAuthor}`}>
                                                        {pinned && (
                                                            <span className="message-pin-badge" title={pinnedSelf ? "Pinned for you" : "Pinned"}>
                                                                <PinIcon className="message-pin"/>
                                                                {pinnedSelf && <OnlyYouIcon className="message-pin-private"/>}
                                                            </span>
                                                        )}
                                                        {item?.info?.is_edited && <span className="message-edited">edited</span>}
                                                        {new Date((item?.info?.sent_at ?? 0) * 1000)
                                                            .toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                                                        {/* одна галочка — доставлено на сервер, две — прочитано */}
                                                        {messageAuthor === "MessageFromMe" && !item.pending && !item.failed && (
                                                            <MessageTicks read={isReadByPeer(item)}/>
                                                        )}
                                                    </small>
                                                    {/* Статус снаружи, слева от пузыря: часики, пока сервер не
                                                        подтвердил (видны, только если ждём дольше 500 мс), и
                                                        красный «!», если сообщение не отправилось. */}
                                                    {item.pending && !item.failed && (
                                                        <span className={`message-pending-clock${item.throttled ? " is-now" : ""}`} role="img" aria-label="Sending" title="Sending"/>
                                                    )}
                                                    {item.failed && (
                                                        <span className="message-failed-badge" role="img" aria-label="Not sent" title="Not sent">!</span>
                                                    )}
                                                </div>
                                                {/* «Хвостик» и аватарка у последнего сообщения серии. Отдельный
                                                    элемент рядом с пузырём (не внутри): маска пузыря, убирающая
                                                    рамку в месте стыка, иначе может срезать их в Chrome. */}
                                                {isSeriesEnd && (
                                                    <span
                                                        className={`message-tail ${messageAuthor === "MessageFromMe" ? "is-mine" : "is-theirs"}${jumbo ? " is-jumbo" : ""}${isNew ? " is-new" : ""}`}
                                                    >
                                                        <span className="message-tail-shape" aria-hidden="true">
                                                            <svg viewBox="0 0 11 20" width="11" height="20" focusable="false">
                                                                <path d="M0 0C0.6 10 5 16.5 10.5 19.1Q11.6 19.5 10.4 20H0"/>
                                                            </svg>
                                                        </span>
                                                        <span
                                                            id="AvatarWrapper"
                                                            className={messageAuthor === "MessageFromMe" ? "is-own" : undefined}
                                                            {...(messageAuthor === "MessageFromMe" ? {} : {
                                                                role: "button",
                                                                tabIndex: 0,
                                                                title: "Open profile",
                                                                "aria-label": "Open profile",
                                                                onClick: () => openAuthorProfileCard(false),
                                                                onKeyDown: (e) => {
                                                                    if (e.key === "Enter" || e.key === " ") {
                                                                        e.preventDefault();
                                                                        openAuthorProfileCard(false);
                                                                    }
                                                                },
                                                            })}
                                                        >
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
                            // переписка пуста (а не ещё грузится) — приветствие
                            : (currentChatId == null || serverMessagesReady) && !loadingOlder ? (
                                <EmptyChatGreeting
                                    saved={isSavedChat}
                                    canWrite={!messagingRestricted}
                                    profile={currChatProfile}
                                />
                            ) : null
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
                <div id="ChatComposer" ref={composerRef} className={selection ? "is-selecting" : undefined}>
                    {selection && (
                        <div className="select-bar" role="toolbar" aria-label="Selected messages">
                            <button type="button" className="select-bar-cancel" onClick={() => setSelection(null)}>Cancel</button>
                            <span className="select-bar-count">{selection.size} selected</span>
                            <button type="button" className="select-bar-forward" onClick={forwardSelected}>
                                <MenuForwardIcon/> Forward
                            </button>
                        </div>
                    )}
                    {editing && !messagingRestricted && (
                        <div className="composer-reply is-editing">
                            <span className="composer-reply-icon" aria-hidden="true"><MenuEditIcon/></span>
                            <div className="composer-reply-body">
                                <span className="composer-reply-name">Editing message</span>
                                <span className="composer-reply-text">{replyPreviewText(replySnapshotOf(editing))}</span>
                            </div>
                            <button
                                type="button"
                                className="composer-reply-close"
                                aria-label="Cancel editing"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={cancelEditing}
                            >
                                <CloseIcon/>
                            </button>
                        </div>
                    )}
                    {replyTo && !editing && !messagingRestricted && (
                        <div className="composer-reply" style={stripsHeight > 0 ? {bottom: `calc(100% + ${8 + stripsHeight}px)`} : undefined}>
                            <span className="composer-reply-icon" aria-hidden="true"><MenuReplyIcon/></span>
                            <div className="composer-reply-body">
                                <span className="composer-reply-name">
                                    Reply to {Number(replyTo?.user_data?.from_user?.id) === Number(myAccount?.id)
                                        ? "yourself"
                                        : <EmojiText text={userDisplayName(currChatProfile) || currChatProfile?.name || ""}/>}
                                </span>
                                <span className="composer-reply-text">{replyPreviewText(replySnapshotOf(replyTo))}</span>
                            </div>
                            <button
                                type="button"
                                className="composer-reply-close"
                                aria-label="Cancel reply"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => setReplyTo(null)}
                            >
                                <CloseIcon/>
                            </button>
                        </div>
                    )}
                    {stagedFiles.length > 0 && !messagingRestricted && (
                        <div
                            className="composer-files"
                            style={{bottom: `calc(100% + ${8 + (attachments.length > 0 ? 88 : 0)}px)`}}
                            aria-label="Files to send"
                        >
                            <div className="composer-files-row" role="list">
                                {stagedFiles.map((s) => (
                                    <div key={s.id} className="composer-file" role="listitem" title={s.file.name}>
                                        <span className="composer-file-icon" aria-hidden="true"><MenuFileIcon/></span>
                                        <span className="composer-file-info">
                                            <span className="composer-file-name">{s.file.name}</span>
                                            <span className="composer-file-size">{fileSizeLabel(s.file.size)}</span>
                                        </span>
                                        <button
                                            type="button"
                                            className="composer-attachment-remove"
                                            aria-label="Remove file"
                                            onMouseDown={(event) => event.preventDefault()}
                                            onClick={() => setStagedFiles((prev) => prev.filter((x) => x.id !== s.id))}
                                        >
                                            <CloseIcon/>
                                        </button>
                                    </div>
                                ))}
                            </div>
                            <div className="composer-files-quota">
                                {uploadQuota
                                    ? `Uploaded today: ${fileSizeLabel(uploadQuota.used_bytes)} of ${fileSizeLabel(uploadQuota.limit_bytes)}`
                                    : "Up to 50 MB per file, 200 MB per day"}
                                {" · up to 50 MB per file · temporary limit for now"}
                            </div>
                        </div>
                    )}
                    {attachments.length > 0 && !messagingRestricted && (
                        <div className="composer-attachments" role="list" aria-label="Photos to send">
                            {attachments.map((a) => (
                                <div key={a.id} className={`composer-attachment${a.ready ? " is-ready" : ""}${a.failed ? " is-failed" : ""}`} role="listitem">
                                    {/* своё превью (готово через миг) — его покажет любой браузер;
                                        до него — сам файл, если браузер умеет его показать */}
                                    {(a.preview || !a.broken) && (
                                        <img
                                            src={a.preview || a.url}
                                            alt=""
                                            onError={a.preview ? undefined : () => setAttachments((prev) => prev.map((x) => (x.id === a.id ? {...x, broken: true} : x)))}
                                        />
                                    )}
                                    {!a.ready && !a.failed && <span className="msg-photo-spinner" aria-hidden="true"/>}
                                    <button
                                        type="button"
                                        className="composer-attachment-remove"
                                        aria-label="Remove photo"
                                        onMouseDown={(event) => event.preventDefault()}
                                        onClick={() => removeAttachment(a.id)}
                                    >
                                        <CloseIcon/>
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                    {messagingRestricted ? (
                    <div id="ChatFooter" className="composer-restricted" role="status">
                        <span className="composer-restricted-icon" aria-hidden="true">!</span>
                        <span>Messaging restricted</span>
                    </div>
                    ) : (<>
                    <div id="ChatFooter" className={voiceRec ? "is-recording" : undefined}>
                        {voiceRec && (
                            <div className="voice-rec" role="status" aria-label="Recording a voice message">
                                <button
                                    type="button"
                                    className="voice-rec-cancel"
                                    aria-label="Cancel recording"
                                    title="Cancel"
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => stopVoiceRecording(false)}
                                >
                                    <MenuDeleteMineIcon/>
                                </button>
                                <span className="voice-rec-dot" aria-hidden="true"/>
                                <span className="voice-rec-time">
                                    {Math.floor(voiceSeconds / 60)}:{String(voiceSeconds % 60).padStart(2, "0")}
                                </span>
                                <span className="voice-rec-wave" ref={voiceWaveRef} aria-hidden="true"/>
                            </div>
                        )}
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
                        <IconButton
                            className={`composer-emoji${stickerAnchor ? " is-open" : ""}`}
                            aria-label="Stickers"
                            aria-haspopup="dialog"
                            aria-expanded={Boolean(stickerAnchor)}
                            tabIndex={-1}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                                const button = event.currentTarget;
                                setStickerAnchor((prev) => (prev ? null : button));
                            }}
                        >
                            <StickyNote2Icon/>
                        </IconButton>
                        <StickerPicker
                            anchorEl={stickerAnchor}
                            open={Boolean(stickerAnchor)}
                            onClose={() => setStickerAnchor(null)}
                            onSelect={sendSticker}
                        />
                        <EmojiPicker
                            anchorEl={emojiAnchor}
                            open={Boolean(emojiAnchor)}
                            onClose={closeEmojiPicker}
                            onSelect={insertEmoji}
                        />
                        <div className={`composer-input${messageHasEmoji ? " has-emoji" : ""}`}>
                        <TextField
                            id="MessageContainer"
                            variant="outlined"
                            placeholder="Message"
                            multiline
                            maxRows={6}
                            autoComplete="off"
                            value={message}
                            inputRef={messageInputRef}
                            slotProps={{htmlInput: {onScroll: syncMirror}}}
                            onChange={(event) => {
                                // смайлики «текстом» (вставка из системы/сайта) → смайлики набора
                                const {value, selectionStart} = event.target;
                                const fixed = normalizeEmojiText(value, selectionStart ?? value.length);
                                if (fixed.text !== value) pendingCaretRef.current = fixed.caret;
                                setMessage(fixed.text);
                                noteMyTyping(fixed.text);
                            }}
                            // вставили картинку (Ctrl+V) — она уходит в выбранные фото
                            onPaste={(event) => {
                                const files = event.clipboardData?.files;
                                if (files?.length) {
                                    event.preventDefault();
                                    addPickedFiles(files);
                                }
                            }}
                            // запоминаем курсор, когда фокус уходит (например, в поиск смайликов)
                            onBlur={(event) => {
                                messageSelectionRef.current = {
                                    start: event.target.selectionStart,
                                    end: event.target.selectionEnd,
                                };
                            }}
                            onKeyDown={(event) => {
                                // Стрелка вверх в пустом поле — исправить своё последнее сообщение
                                if (event.key === "ArrowUp" && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey
                                    && !event.nativeEvent.isComposing && !editing && !event.target.value
                                    && editLastOwnMessage()) {
                                    event.preventDefault();
                                    return;
                                }
                                // Esc — отменить ответ или исправление
                                if (event.key === "Escape" && (replyTo || editing)) {
                                    event.preventDefault();
                                    if (editing) cancelEditing();
                                    else setReplyTo(null);
                                    return;
                                }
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
                                '& .MuiInputBase-input::placeholder': {color: 'var(--fg-ink)', opacity: 1},
                            }}
                        />
                        {messageHasEmoji && (
                            <div className="composer-mirror" ref={mirrorRef} aria-hidden="true">
                                {messageParts.map((part, i) => (typeof part === "string" ? part : (
                                    <span key={i} className="composer-mirror-emoji" style={{backgroundImage: `url(${part.url})`}}>
                                        {part.emoji}
                                    </span>
                                )))}
                                {/* textarea показывает пустую строку после последнего переноса — зеркало тоже */}
                                {"\u200b"}
                            </div>
                        )}
                        </div>
                        <IconButton
                            className="composer-attach"
                            aria-label="Attach photos or files"
                            title={uploadQuota
                                ? `Attach photos or files (uploaded today: ${fileSizeLabel(uploadQuota.used_bytes)} of ${fileSizeLabel(uploadQuota.limit_bytes)}, temporary limit)`
                                : "Attach photos or files (up to 50 MB each, 200 MB per day, temporary limit)"}
                            tabIndex={-1}
                            onMouseDown={(event) => event.preventDefault() /* фокус остаётся в поле */}
                            onClick={() => {
                                refreshQuota();
                                photoInputRef.current?.click();
                            }}
                        >
                            <AttachIcon/>
                        </IconButton>
                        <input
                            ref={photoInputRef}
                            type="file"
                            multiple
                            hidden
                            onChange={(event) => {
                                addPickedFiles(event.target.files);
                                event.target.value = ""; // тот же файл можно выбрать снова
                            }}
                        />
                    </div>
                    <button
                        type="button"
                        className={`composer-action ${hasMessageText || voiceRec ? "is-send" : "is-mic"}`}
                        aria-label={voiceRec ? "Send voice message" : hasMessageText ? "Send message" : "Voice message"}
                        title={voiceRec ? "Send voice message" : hasMessageText ? "Send (Enter)" : "Voice message"}
                        onMouseDown={(event) => event.preventDefault() /* фокус остаётся в поле */}
                        onClick={hasMessageText ? sendMessage : toggleVoiceRecording}
                    >
                        <MicIcon className="composer-icon composer-icon-mic"/>
                        <SendIcon className="composer-icon composer-icon-send"/>
                    </button>
                    </>)}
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
                        {newBelowCount > 0 && (
                            <span className="chat-scroll-down-badge" aria-label={`${newBelowCount} new messages`}>
                                {newBelowCount > 99 ? "99+" : newBelowCount}
                            </span>
                        )}
                    </button>
                </div>
                )}
                </div>
            </div>
            {callSetupPeer && <CallSetup peer={callSetupPeer} onCall={confirmCall} onClose={closeCallSetup}/>}
            <CallOverlay/>
            <AudioBar offsetLeft={!isMobile && showSidebar ? size.width : 0}/>

            {/* Уведомления чата: на сколько выключить или включить обратно. */}
            <Popover
                open={Boolean(muteMenuAnchor)}
                anchorEl={muteMenuAnchor}
                onClose={() => setMuteMenuAnchor(null)}
                anchorOrigin={{vertical: "bottom", horizontal: "right"}}
                transformOrigin={{vertical: "top", horizontal: "right"}}
                className="message-menu-popper"
                {...hoverMenu("mute", () => setMuteMenuAnchor(null), "message-menu-paper")}
                transitionDuration={140}
            >
                <div className="message-menu" role="menu" aria-label="Notifications" onKeyDown={handleMessageMenuKeyDown}>
                    <div className="message-menu-title">
                        {isChatMuted(currChatProfile) ? muteStatusText(currChatProfile) : "Mute notifications for"}
                    </div>
                    {isChatMuted(currChatProfile) && (
                        <>
                            <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                                setMuteMenuAnchor(null);
                                setChatMute(-1);
                            }}>
                                <span className="message-menu-icon"><MenuBellIcon/></span>
                                <span className="message-menu-label">Turn on notifications</span>
                            </button>
                            <div className="message-menu-sep"/>
                        </>
                    )}
                    {MUTE_OPTIONS.map((opt) => (
                        <button key={opt.label} type="button" role="menuitem" className="message-menu-item" onClick={() => {
                            setMuteMenuAnchor(null);
                            setChatMute(opt.seconds);
                        }}>
                            <span className="message-menu-icon"><MenuBellOffIcon/></span>
                            <span className="message-menu-label">{opt.label}</span>
                        </button>
                    ))}
                </div>
            </Popover>

            {/* «Три точки» в шапке чата: действия с чатом. */}
            <Popover
                open={Boolean(chatMenuAnchor)}
                anchorEl={chatMenuAnchor}
                onClose={() => setChatMenuAnchor(null)}
                anchorOrigin={{vertical: "bottom", horizontal: "right"}}
                transformOrigin={{vertical: "top", horizontal: "right"}}
                className="message-menu-popper"
                {...hoverMenu("chat", () => setChatMenuAnchor(null), "message-menu-paper")}
                transitionDuration={140}
            >
                <div className="message-menu" role="menu" aria-label="Chat actions" onKeyDown={handleMessageMenuKeyDown}>
                    <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                        setChatMenuAnchor(null);
                        toggleHeadProfileCard();
                    }}>
                        <span className="message-menu-icon"><MenuPersonIcon/></span>
                        <span className="message-menu-label">View profile</span>
                    </button>
                    <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                        setChatMenuAnchor(null);
                        openChatSearch();
                    }}>
                        <span className="message-menu-icon"><MenuSearchIcon/></span>
                        <span className="message-menu-label">Search in chat</span>
                    </button>
                    {!isSavedChat && !currChatProfile?.is_service_account && currChatProfile?.chat_id != null && (
                        <>
                            <button
                                type="button"
                                role="menuitem"
                                className={`message-menu-item${currChatProfile?.is_blocked ? "" : " is-danger"}`}
                                onClick={async () => {
                                    setChatMenuAnchor(null);
                                    try {
                                        await setPeerBlocked(!currChatProfile?.is_blocked);
                                    } catch (e) {
                                        showTopHint(e?.message || "Could not change the block", 3500);
                                    }
                                }}
                            >
                                <span className="message-menu-icon"><MenuBlockIcon/></span>
                                <span className="message-menu-label">{currChatProfile?.is_blocked ? "Unblock user" : "Block user"}</span>
                            </button>
                        </>
                    )}
                    {!isSavedChat && (
                    <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                        setMuteMenuAnchor(chatMenuAnchor);
                        setChatMenuAnchor(null);
                    }}>
                        <span className="message-menu-icon">{isChatMuted(currChatProfile) ? <MenuBellOffIcon/> : <MenuBellIcon/>}</span>
                        <span className="message-menu-label">{isChatMuted(currChatProfile) ? "Notifications off" : "Mute notifications"}</span>
                    </button>
                    )}
                </div>
            </Popover>

            {/* Правый клик или долгое нажатие по чату в списке. */}
            <Popover
                open={Boolean(chatListMenu?.open)}
                action={chatListPopoverRef}
                onClose={closeChatListMenu}
                onContextMenu={(event) => {
                    event.preventDefault();
                    closeChatListMenu();
                }}
                anchorReference="anchorPosition"
                anchorPosition={chatListMenu ? {top: chatListMenu.y, left: chatListMenu.x} : undefined}
                className="message-menu-popper"
                {...hoverMenu("chatList", closeChatListMenu, "message-menu-paper chat-list-menu-paper")}
                transitionDuration={140}
            >
                {renderChatListMenu()}
            </Popover>

            {/* Правый клик по сообщению: действия с сообщением. */}
            <Popover
                open={Boolean(messageMenu)}
                onClose={closeMessageMenu}
                anchorReference="anchorPosition"
                anchorPosition={messageMenu ? {top: messageMenu.mouseY, left: messageMenu.mouseX} : undefined}
                className="message-menu-popper"
                {...hoverMenu("message", closeMessageMenu, "message-menu-paper")}
                transitionDuration={140}
            >
                {messageMenu && (
                    <div
                        className="message-menu"
                        role="menu"
                        aria-label="Message actions"
                        onKeyDown={handleMessageMenuKeyDown}
                    >
                        {messageMenu.canReply && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={replyMenuMessage}>
                                <span className="message-menu-icon"><MenuReplyIcon/></span>
                                <span className="message-menu-label">Reply</span>
                            </button>
                        )}
                        {messageMenu.canEdit && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={editMenuMessage}>
                                <span className="message-menu-icon"><MenuEditIcon/></span>
                                <span className="message-menu-label">Edit</span>
                            </button>
                        )}
                        {messageMenu.canPin && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={pinMenuMessage}>
                                <span className="message-menu-icon"><MenuPinIcon/></span>
                                <span className="message-menu-label">{messageMenu.isPinned ? "Unpin" : "Pin"}</span>
                            </button>
                        )}
                        {messageMenu.canCopy && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={copyMenuMessage}>
                                <span className="message-menu-icon"><MenuCopyIcon/></span>
                                <span className="message-menu-label">Copy text</span>
                            </button>
                        )}
                        {messageMenu.canForward && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={forwardMenuMessage}>
                                <span className="message-menu-icon"><MenuForwardIcon/></span>
                                <span className="message-menu-label">Forward</span>
                            </button>
                        )}
                        {messageMenu.canForward && !currChatProfile?.is_saved_messages && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={saveMessageToSaved}>
                                <span className="message-menu-icon"><BookmarkAddIcon/></span>
                                <span className="message-menu-label">Save</span>
                            </button>
                        )}
                        {messageMenu.canSelect && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={beginSelect}>
                                <span className="message-menu-icon"><MenuSelectIcon/></span>
                                <span className="message-menu-label">Select</span>
                            </button>
                        )}
                        {messageMenu.canShowInfo && (
                            <button type="button" role="menuitem" className="message-menu-item" onClick={showMenuMessageInfo}>
                                <span className="message-menu-icon"><MenuInfoIcon/></span>
                                <span className="message-menu-label">Message info</span>
                            </button>
                        )}
                        {(messageMenu.canReply || messageMenu.canEdit || messageMenu.canPin || messageMenu.canCopy || messageMenu.canForward || messageMenu.canShowInfo)
                            && (messageMenu.canDeleteForMe || messageMenu.canDeleteForEveryone) && (
                            <div className="message-menu-sep"/>
                        )}
                        {messageMenu.canDeleteForMe && (
                            <button
                                type="button"
                                role="menuitem"
                                className="message-menu-item is-danger"
                                onClick={() => deleteMenuMessage(false)}
                            >
                                <span className="message-menu-icon"><MenuDeleteMineIcon/></span>
                                <span className="message-menu-label">Delete for me</span>
                            </button>
                        )}
                        {messageMenu.canDeleteForEveryone && (
                            <button
                                type="button"
                                role="menuitem"
                                className="message-menu-item is-danger is-strong"
                                onClick={() => deleteMenuMessage(true)}
                            >
                                <span className="message-menu-icon"><MenuDeleteIcon/></span>
                                <span className="message-menu-label">Delete for everyone</span>
                            </button>
                        )}
                    </div>
                )}
            </Popover>

            {/* Пересылка, как в Telegram: поиск, несколько чатов сразу, комментарий. */}
            <Dialog
                open={Boolean(forwarding)}
                onClose={() => !fwdBusy && setForwarding(null)}
                maxWidth="xs"
                fullWidth
                PaperProps={{className: "fg-glass-dialog forward-dialog"}}
            >
                {forwarding && (() => {
                    const list = forwarding.messages || [];
                    const query = fwdQuery.trim().toLowerCase();
                    const candidates = sortedChats.filter((c) => c.user_id != null && !c.is_blocked && !c.is_blocked_by_peer
                        && !isDeletedChat(c) && !c.is_service_account);
                    const shown = candidates.filter((c) => !query
                        || `${userDisplayName(c) || ""} ${c.username || ""}`.toLowerCase().includes(query));
                    const first = list[0];
                    const snippet = String(first?.contents?.text || "") || (messagePhotos(first).length ? "Photo" : "");
                    return (
                        <>
                            <div className="fg-dialog-head">
                                <h3>{list.length > 1 ? `Forward ${list.length} messages` : "Forward message"}</h3>
                                <button type="button" className="fg-dialog-close" onClick={() => setForwarding(null)} aria-label="Close">
                                    <CloseIcon/>
                                </button>
                            </div>
                            <div className="forward-dialog-snippet">
                                {snippet}{list.length > 1 ? ` · +${list.length - 1} more` : ""}
                            </div>
                            <input
                                className="forward-search"
                                type="search"
                                placeholder="Search"
                                value={fwdQuery}
                                onChange={(e) => setFwdQuery(e.target.value)}
                                autoFocus
                            />
                            <div className="forward-dialog-list" role="listbox" aria-multiselectable="true" aria-label="Choose chats">
                                {shown.length > 0 ? shown.map((chat) => {
                                    const picked = fwdPicked.has(Number(chat.user_id));
                                    return (
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={picked}
                                            className={`forward-chat${picked ? " is-picked" : ""}`}
                                            key={chat.chat_id ?? chat.user_id}
                                            onClick={() => setFwdPicked((prev) => {
                                                const next = new Set(prev);
                                                const id = Number(chat.user_id);
                                                if (next.has(id)) next.delete(id);
                                                else next.add(id);
                                                return next;
                                            })}
                                        >
                                            <span className="forward-chat-face">
                                                <img className="forward-chat-avatar" src={avatarSrc(chat)} alt=""/>
                                                {picked && <span className="forward-chat-check"><CheckRoundIcon/></span>}
                                            </span>
                                            <span className="forward-chat-name">
                                                <EmojiText text={chat.is_saved_messages ? "Saved Messages" : (userDisplayName(chat) || "Unknown")}/>
                                            </span>
                                        </button>
                                    );
                                }) : (
                                    <div className="forward-dialog-empty">{query ? "Nothing found" : "No chats yet"}</div>
                                )}
                            </div>
                            <label className="forward-toggle">
                                <input type="checkbox" checked={fwdShowName} onChange={(e) => setFwdShowName(e.target.checked)}/>
                                <span className="forward-toggle-box" aria-hidden="true"><CheckRoundIcon/></span>
                                <span>Show sender name</span>
                            </label>
                            <div className="forward-footer">
                                <input
                                    className="forward-comment"
                                    type="text"
                                    placeholder="Add a comment…"
                                    value={fwdComment}
                                    maxLength={1000}
                                    onChange={(e) => setFwdComment(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && sendForward()}
                                />
                                <button
                                    type="button"
                                    className="forward-send"
                                    disabled={!fwdPicked.size || fwdBusy}
                                    onClick={sendForward}
                                >
                                    {fwdBusy ? "Sending…" : fwdPicked.size > 1 ? `Forward to ${fwdPicked.size} chats` : "Forward"}
                                </button>
                            </div>
                        </>
                    );
                })()}
            </Dialog>

            {/* Информация о сообщении: отправитель, время, статус доставки. */}
            <Dialog
                open={Boolean(messageInfo)}
                onClose={() => setMessageInfo(null)}
                maxWidth="xs"
                fullWidth
                PaperProps={{className: "fg-glass-dialog message-info-dialog"}}
            >
                {infoMessage && (
                    <>
                        <div className="fg-dialog-head">
                            <h3>Message info</h3>
                            <button
                                type="button"
                                className="fg-dialog-close"
                                onClick={() => setMessageInfo(null)}
                                aria-label="Close"
                            >
                                <CloseIcon/>
                            </button>
                        </div>
                        <div className="message-info-body">
                            <div className="message-info-row">
                                <span>From</span>
                                <strong>{infoIsOwn ? "You" : menuPeerName}</strong>
                            </div>
                            <div className="message-info-row">
                                <span>To</span>
                                <strong>{infoIsOwn ? menuPeerName : "You"}</strong>
                            </div>
                            <div className="message-info-row">
                                <span>Sent</span>
                                <strong>
                                    {infoMessage.info?.sent_at
                                        ? new Date(infoMessage.info.sent_at * 1000).toLocaleString([], {
                                            day: 'numeric',
                                            month: 'short',
                                            year: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        })
                                        : "Unknown"}
                                </strong>
                            </div>
                            <div className="message-info-row">
                                <span>Status</span>
                                <strong>{infoIsOwn ? (isReadByPeer(infoMessage) ? "Read" : "Delivered") : "Received"}</strong>
                            </div>
                            <div className="message-info-row">
                                <span>Type</span>
                                <strong>{infoMessage.contents?.type || "text"}</strong>
                            </div>
                            <div className="message-info-row">
                                <span>Message ID</span>
                                <strong>#{infoMessage.id}</strong>
                            </div>
                        </div>
                    </>
                )}
            </Dialog>
        </div>
    );
}

// Делит сообщения на дни (по formatDate) с сохранением порядка; idx — индекс в общем списке.
function groupMessagesByDay(messages, formatDate, chips = null) {
    const groups = [];
    messages.forEach((item, idx) => {
        const at = item?.info?.sent_at ?? 0;
        const day = formatDate(at);
        const last = groups[groups.length - 1];
        if (last && last.day === day) last.entries.push({item, idx});
        else groups.push({day, dayKey: localDayKey(at), entries: [{item, idx}]});
    });
    // плашки «сделал скриншот» — на своё место по времени (раньше самого раннего
    // показанного сообщения не ставим)
    if (chips?.length && messages.length) {
        const firstAt = messages[0]?.info?.sent_at ?? 0;
        const lastAt = messages[messages.length - 1]?.info?.sent_at ?? 0;
        for (const chip of chips) {
            if (chip.at < firstAt) continue;
            const group = groups.find((g) => g.day === formatDate(chip.at))
                ?? (chip.at >= lastAt ? groups[groups.length - 1] : null);
            if (!group) continue;
            const at = group.entries.findIndex((e) => e.item && (e.item?.info?.sent_at ?? 0) > chip.at);
            const entry = {chip, idx: -1};
            if (at === -1) group.entries.push(entry);
            else group.entries.splice(at, 0, entry);
        }
    }
    return groups;
}

// Пустой чат: по центру живая «капля» — стеклянное пятно, которое медленно
// меняет форму, с аватаркой собеседника (в «Saved Messages» — облако) и
// парой строк о чате.
// Зелёная точка «в сети» на аватарке в списке чатов. Появляется с лёгким
// «выскакиванием», а когда человек выходит — «лопается»: точка ещё
// ONLINE_DOT_POP_MS на экране, пока играет анимация, и только потом убирается.
const ONLINE_DOT_POP_MS = 420;
function OnlineDot({online}) {
    const [state, setState] = useState(online ? "on" : "off"); // on | popping | off
    useEffect(() => {
        if (online) {
            setState("on");
            return undefined;
        }
        if (state === "off") return undefined;
        setState("popping");
        const timer = setTimeout(() => setState("off"), ONLINE_DOT_POP_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [online]);
    if (state === "off") return null;
    return (
        <span
            className={`chat-item-online-dot${state === "popping" ? " is-popping" : ""}`}
            title={state === "on" ? "online" : undefined}
            aria-hidden="true"
        />
    );
}

// Статус моего сообщения у времени: одна галочка — отправлено, две внахлёст — прочитано.
function MessageTicks({read, className = ""}) {
    return (
        <svg
            className={`message-ticks${read ? " is-read" : ""}${className ? ` ${className}` : ""}`}
            viewBox="0 0 20 12"
            width="18"
            height="11"
            role="img"
            aria-label={read ? "Read" : "Sent"}
        >
            <title>{read ? "Read" : "Sent"}</title>
            <path d="M1.5 6.5l3.2 3.2L11 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
            {read && (
                <path d="M8.6 9.2l.5.5L15.5 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
            )}
        </svg>
    );
}

// Кусок текста вокруг совпадения, совпадение выделено.
function SearchSnippet({text, query}) {
    const source = String(text || "").replace(/\s+/g, " ");
    const at = query ? source.toLowerCase().indexOf(query.toLowerCase()) : -1;
    if (at === -1) return <EmojiText text={source}/>;
    const start = Math.max(0, at - 24);
    const before = (start > 0 ? "…" : "") + source.slice(start, at);
    const match = source.slice(at, at + query.length);
    const after = source.slice(at + query.length);
    return (
        <>
            <EmojiText text={before}/>
            <mark className="chat-msg-search-mark"><EmojiText text={match}/></mark>
            <EmojiText text={after}/>
        </>
    );
}

function searchResultDate(sentAt) {
    if (!sentAt) return "";
    const d = new Date(sentAt * 1000);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
        return d.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});
    }
    return d.toLocaleDateString([], d.getFullYear() === now.getFullYear()
        ? {day: "numeric", month: "short"}
        : {day: "numeric", month: "short", year: "numeric"});
}

// Строка поиска поверх шапки чата и список совпадений под ней.
function ChatSearchBar({
    inputRef, query, onQuery, state, index, jumping, listOpen, onListOpen,
    onPick, onStep, onClose, peerName, myId,
}) {
    const {results, loading, hasMore, error} = state;
    const typed = query.trim();
    const total = results.length;
    let status = "";
    if (typed && !loading) {
        if (error) status = "Search failed";
        else if (!total) status = "No results";
        else if (index >= 0) status = `${index + 1} of ${total}${hasMore ? "+" : ""}`;
        else status = `${total}${hasMore ? "+" : ""} found`;
    }
    const onKeyDown = (e) => {
        if (e.key === "Escape") {
            e.preventDefault();
            if (listOpen && total) onListOpen(false);
            else onClose();
        } else if (e.key === "Enter") {
            e.preventDefault();
            onStep(e.shiftKey ? -1 : 1);
        } else if (e.key === "ArrowUp" && !listOpen) {
            e.preventDefault();
            onStep(1);
        } else if (e.key === "ArrowDown" && !listOpen) {
            e.preventDefault();
            onStep(-1);
        }
    };
    return (
        <div className="chat-msg-search" role="search">
            <div className="chat-msg-search-row">
                <SearchIcon className="chat-msg-search-glyph"/>
                <input
                    ref={inputRef}
                    className="chat-msg-search-input"
                    type="text"
                    placeholder="Search messages"
                    value={query}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={100}
                    onChange={(e) => onQuery(e.target.value)}
                    onFocus={() => total && onListOpen(true)}
                    onKeyDown={onKeyDown}
                    aria-label="Search messages in this chat"
                />
                {(loading || jumping) && <CircularProgress size={16} thickness={5} className="chat-msg-search-spinner"/>}
                {!loading && !jumping && status && <span className="chat-msg-search-status">{status}</span>}
                <IconButton
                    className="chat-head-btn"
                    aria-label="Older match"
                    disabled={!total || (index >= total - 1 && !hasMore)}
                    onClick={() => onStep(1)}
                ><ArrowUpIcon/></IconButton>
                <IconButton
                    className="chat-head-btn"
                    aria-label="Newer match"
                    disabled={!total || index <= 0}
                    onClick={() => onStep(-1)}
                ><ScrollDownIcon/></IconButton>
                <IconButton className="chat-head-btn" aria-label="Close search" onClick={onClose}><CloseIcon/></IconButton>
            </div>
            {listOpen && total > 0 && (
                <div className="chat-msg-search-results" role="listbox" aria-label="Search results">
                    {results.map((r, i) => (
                        <button
                            type="button"
                            role="option"
                            aria-selected={i === index}
                            key={r.id}
                            className={`chat-msg-search-result${i === index ? " is-current" : ""}`}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onPick(i)}
                        >
                            <span className="chat-msg-search-result-head">
                                <span className="chat-msg-search-result-from">
                                    {Number(r.from_user_id) === Number(myId) ? "You" : <EmojiText text={peerName || "You"}/>}
                                </span>
                                <span className="chat-msg-search-result-date">{searchResultDate(r.sent_at)}</span>
                            </span>
                            <span className="chat-msg-search-result-text">
                                <SearchSnippet text={r.text} query={state.query}/>
                            </span>
                        </button>
                    ))}
                    {hasMore && <div className="chat-msg-search-more">Press ↑ to see older matches</div>}
                </div>
            )}
        </div>
    );
}

// В списке чатов: последнее сообщение моё — перед текстом его галочки.
function ChatListTicks({message, myId, isRead}) {
    if (!message || myId == null || Number(message?.user_data?.from_user?.id) !== Number(myId)) return null;
    if ((Number(message.id) || 0) <= 0) return null;
    if (callRecord(message)) return null; // у звонка перед текстом только трубка
    return <MessageTicks read={isRead(message)} className="chat-list-ticks"/>;
}

export function EmptyChatGreeting({saved = false, canWrite = false, profile}) {
    const firstName = String(profile?.first_name || profile?.name || "").trim().split(/\s+/)[0];
    let title;
    let text;
    if (saved) {
        title = "Your personal cloud";
        text = "Keep messages, notes and links here. Only you see them — on every device you use.";
    } else if (canWrite) {
        title = "It's quiet here… for now";
        text = <>Be the first to write{firstName ? <> to <EmojiText text={firstName}/></> : null}.</>;
    } else {
        title = "No messages yet";
        text = "Messaging isn't available in this chat.";
    }
    return (
        <div className={`chat-greeting${saved ? " is-saved" : ""}`} role="status">
            <div className="chat-greeting-blob" aria-hidden="true"/>
            <div className="chat-greeting-body">
                <span className="chat-greeting-avatar">
                    <img src={avatarSrc(saved ? {is_saved_messages: true} : profile)} alt=""/>
                </span>
                <div className="chat-greeting-title">{title}</div>
                <div className="chat-greeting-text">{text}</div>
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

