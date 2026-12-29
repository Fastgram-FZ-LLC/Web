import {hasAnyTextSelection, hasTextSelectionIn} from "../utils/Selection";
import {Fragment, createContext, useContext, useCallback, useEffect, useMemo, useRef, useState} from "react";
import {createPortal} from "react-dom";
import Popover from "@mui/material/Popover";
import ScrollDownIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import CopyIcon from "@mui/icons-material/ContentCopyRounded";
import ArrowBackIcon from "@mui/icons-material/ArrowBackRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import BellOffIcon from "@mui/icons-material/NotificationsOffRounded";
import BellOnIcon from "@mui/icons-material/NotificationsActiveRounded";
import JoinIcon from "@mui/icons-material/CampaignRounded";
import CampaignIcon from "@mui/icons-material/CampaignRounded";
import GroupsIcon from "@mui/icons-material/GroupsRounded";
import VerifiedBadge from "./components/VerifiedBadge";
import MessageText from "./MessageText";
import PatternBackground from "../components/PatternBackground";
import {forgetMessageMedia} from "../utils/MediaStore";
import {loadChannelAvatars, saveChannelAvatar} from "../utils/AvatarStore";
import ReplyIcon from "@mui/icons-material/ReplyRounded";
import PhotoCameraIcon from "@mui/icons-material/PhotoCameraRounded";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOffRounded";
import NotificationsIcon from "@mui/icons-material/NotificationsNoneRounded";
import EditIcon from "@mui/icons-material/EditRounded";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import LogoutIcon from "@mui/icons-material/LogoutRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import {onWS} from "../utils/Websocket";
import ChannelComposer from "./ChannelComposer";
import GroupSettings, {SETTINGS_TITLES} from "./GroupSettings";
import Modal from "@mui/material/Modal";
import AlternateEmailIcon from "@mui/icons-material/AlternateEmailRounded";
import InfoIcon from "@mui/icons-material/InfoOutlined";
import ShieldIcon from "@mui/icons-material/ShieldOutlined";
import LockIcon from "@mui/icons-material/LockOutlined";
import LinkIcon from "@mui/icons-material/LinkRounded";
import ChatIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import CheckIcon from "@mui/icons-material/CheckRounded";
import ShareIcon from "@mui/icons-material/ShareOutlined";
import HistoryIcon from "@mui/icons-material/HistoryRounded";
import ChevronRightIcon from "@mui/icons-material/ChevronRightRounded";
import {SharedMedia} from "./ProfileCard";
import "./css/profile-card.css";
import MessagePhotos from "./MessagePhotos";
import FileAttachment from "./FileAttachment";
import {avatarSrc} from "../utils/Avatars";
import {request, InlineError, useTwoStepConfirm} from "./settingsCommon";
import "./css/message-context-menu.css";
import "./css/channels.css";

// Каналы: читать может любой, писать — владелец и админы. Пост хранится на сервере
// в одном экземпляре, поэтому у всех подписчиков он один и тот же.

const TITLE_MAX = 64;
const DESCRIPTION_MAX = 255;
const USERNAME_RE = /^[A-Za-z](?:[A-Za-z0-9]|_(?!_))*[A-Za-z0-9]$/;
const AVATAR_SIZE = 512;
const AVATAR_MAX_FILE_BYTES = 15 * 1024 * 1024;

// Картинки каналов: в списке сервер их не отдаёт (экономия), запоминаем то, что уже видели.
const avatarCache = new Map();

function channelAvatar(channel) {
    const data = channel?.avatar_base64 ?? avatarCache.get(channel?.channel_id);
    return avatarSrc({avatar_base64: data || null, name: channel?.title || ""});
}

// Что уже видели: посты открываются сразу, а новое подтягивается поверх.
const postCache = new Map();
const avatarStamp = new Map();

function rememberAvatar(channel) {
    if (channel && channel.channel_id != null && "avatar_base64" in channel) {
        avatarCache.set(channel.channel_id, channel.avatar_base64 || null);
        avatarStamp.set(channel.channel_id, channel.avatar_updated_at || 0);
        saveChannelAvatar(channel.channel_id, channel.avatar_updated_at || 0, channel.avatar_base64 || null);
    }
}

// Логотипы с прошлых посещений: после перезагрузки показываются сразу, свежее подтянется поверх.
const avatarsReady = loadChannelAvatars().then((stored) => {
    Object.entries(stored).forEach(([id, rec]) => {
        const key = Number(id);
        if (!avatarCache.get(key) && rec?.data) {
            avatarCache.set(key, rec.data);
            avatarStamp.set(key, rec.stamp || 0);
        }
    });
});

// Что у канала общее для всех (без роли и отметок самого читателя).
function sharedFields(channel) {
    const copy = {...channel};
    ["role", "is_member", "last_read_post_id", "is_muted", "unread_count"].forEach((key) => delete copy[key]);
    return copy;
}

function usernameProblem(value) {
    const username = String(value || "").trim().replace(/^@+/, "");
    // without a username the chat is private: people come in by an invite link
    if (!username) return null;
    if (username.length < 5) return "At least 5 characters.";
    if (username.length > 32) return "At most 32 characters.";
    if (!USERNAME_RE.test(username)) {
        return "Latin letters, digits and single underscores. Start with a letter, don't end with an underscore.";
    }
    return null;
}

async function imageToAvatarBase64(file) {
    if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
    if (file.size > AVATAR_MAX_FILE_BYTES) throw new Error("This image is too large. Choose one under 15 MB.");
    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error("Couldn't read this image. Try another one."));
            image.src = url;
        });
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        if (!side) throw new Error("Couldn't read this image. Try another one.");
        const size = Math.min(AVATAR_SIZE, side);
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#0c2c25";
        ctx.fillRect(0, 0, size, size);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
        return dataUrl.slice(dataUrl.indexOf(",") + 1);
    } finally {
        URL.revokeObjectURL(url);
    }
}

function timeLabel(seconds) {
    if (!seconds) return "";
    const d = new Date(seconds * 1000);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});
    const days = (now - d) / 86400000;
    if (days < 7) return d.toLocaleDateString([], {weekday: "short"});
    return d.toLocaleDateString([], {day: "numeric", month: "short"});
}

function dayLabel(seconds) {
    const d = new Date(seconds * 1000);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return "Today";
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString([], {day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric"});
}

// Цвет имени автора в группе — постоянный для человека, как в Telegram.
const NAME_COLORS = ["#ff845e", "#9ad164", "#e5ca77", "#5caffa", "#b694f9", "#ff8aac", "#4dd9d1"];
function nameColor(id) {
    const n = Math.abs(Number(id) || 0);
    return NAME_COLORS[n % NAME_COLORS.length];
}

function membersLabel(count, group = false) {
    const word = group ? "member" : "subscriber";
    return `${count} ${count === 1 ? word : word + "s"}`;
}

const isGroup = (channel) => channel?.kind === "group";
const kindWord = (channel) => (isGroup(channel) ? "group" : "channel");

function myId() {
    try {
        return Number(JSON.parse(localStorage.getItem("DC1-USR-ACC"))?.id) || 0;
    } catch {
        return 0;
    }
}

// Текст поста — как в личных чатах: форматирование, ссылки (с проверкой домена), @username, смайлики.
const MentionContext = createContext(null);

function PostText({text, entities}) {
    const onMention = useContext(MentionContext);
    return <MessageText text={text} entities={entities} onMention={onMention || undefined}/>;
}

export function useChannelList() {
    const [channels, setChannels] = useState([]);
    const reload = useCallback(async () => {
        try {
            await avatarsReady; // сохранённые логотипы уже в памяти — список сразу с ними
            const res = await request("channel-list");
            setChannels(res.channels);
            // картинки — отдельно и только новые: список приходит сразу
            const need = res.channels
                .filter((c) => c.has_avatar && (!avatarCache.get(c.channel_id) || avatarStamp.get(c.channel_id) !== (c.avatar_updated_at || 0)))
                .map((c) => c.channel_id);
            if (need.length) {
                const full = await request("channel-list", {avatar_ids: need});
                full.channels.forEach(rememberAvatar);
                setChannels(full.channels);
            }
        } catch {
            // нет связи или сеанса: попробуем при следующем событии
        }
    }, []);
    useEffect(() => {
        reload();
        const onReady = () => reload();
        window.addEventListener("fg:session-ready", onReady);
        const timer = setInterval(reload, 60000);
        const off = onWS("event", (payload) => {
            if (String(payload?.event_data?.type || "").startsWith("channel_")) reload();
        });
        return () => {
            window.removeEventListener("fg:session-ready", onReady);
            clearInterval(timer);
            off();
        };
    }, [reload]);
    return {channels, reload};
}

// Поиск каналов и групп по названию и юзернейму (для общего поиска).
export function useChannelSearch(query) {
    const [found, setFound] = useState([]);
    useEffect(() => {
        const q = String(query || "").trim().replace(/^@/, "");
        if (q.length < 2) {
            setFound([]);
            return undefined;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await request("channel-search", {query: q});
                res.channels.forEach(rememberAvatar);
                if (!cancelled) setFound(res.channels);
            } catch {
                if (!cancelled) setFound([]);
            }
        }, 250);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [query]);
    return found;
}

// Каналы и группы встают в список чатов по времени последнего поста.
export function mergeChannelRows(chats, channels, lastTimeOf) {
    if (!channels.length) return chats;
    const rows = channels.map((channel) => ({
        is_channel: true, channel, key: `ch-${channel.channel_id}`,
        at: channel.last_post?.sent_at || channel.created_at || 0,
    }));
    rows.sort((a, b) => b.at - a.at);
    const out = [];
    let i = 0;
    chats.forEach((chat) => {
        const at = lastTimeOf(chat) || 0;
        while (i < rows.length && rows[i].at > at) out.push(rows[i++]);
        out.push(chat);
    });
    while (i < rows.length) out.push(rows[i++]);
    return out;
}

// Строка канала или группы в общем списке: то же оформление, что и у людей.
export function ChannelListRow({row, onOpen}) {
    const channel = row.channel;
    const last = channel.last_post;
    const group = isGroup(channel);
    const mine = Boolean(last) && last.content_type !== "service" && last.author_id === myId();
    const preview = last
        ? `${!mine && group && last.content_type !== "service" && last.author_name ? `${last.author_name}: ` : ""}${postSummary(last)}`
        : (group ? "No messages yet" : "No posts yet");
    return (
        <div id="parent-chatlist-item-container">
            <div className="search-result-item" style={{cursor: "pointer", width: "100%"}} onClick={() => onOpen(channel.channel_id)}>
                {last && <span className="chat-item-time">{timeLabel(last.sent_at)}</span>}
                <div className="chat-item-row" title={channel.title}
                     style={{display: "flex", alignItems: "center", gap: "15px", width: "100%", flexDirection: "row"}}>
                    <div className="chat-item-avatar">
                        <img src={channelAvatar(channel)} alt="" className="user-avatar"/>
                        {channel.unread_count > 0 && <span className="chat-item-unread-dot"/>}
                    </div>
                    <div className="chat-item-text" style={{width: "100%", minWidth: 0}}>
                        <h2 style={{margin: 0, fontSize: "1.2rem", color: "var(--fg-ink)"}}>
                            {group ? <GroupsIcon className="ch-kind-icon"/> : <CampaignIcon className="ch-kind-icon"/>}
                            {channel.title} {channel.is_verified && <VerifiedBadge/>}
                            {channel.is_muted && <span className="chat-item-muted" aria-label="Notifications off"><NotificationsOffIcon/></span>}
                        </h2>
                        <p style={{color: "rgba(var(--fg-ink-rgb), 0.6)", width: "100%"}}>
                            <span className="chat-item-preview">{mine && <b className="chat-item-me">Me: </b>}<span>{preview}</span></span>
                            {channel.unread_count > 0 && <span className={`unread-badge${channel.is_muted ? " is-muted" : ""}`}></span>}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Пост одной строкой: слова, а без них — что приложено.
function postSummary(post) {
    if (post?.text) return post.text.replace(/\s+/g, " ");
    if (post?.content_type === "photo") return "Photo";
    if (post?.content_type === "voice") return "Voice message";
    if (post?.content_type === "file") return `File: ${post.media?.file?.name || "file"}`;
    return "";
}

// Набранное и не отправленное — по чатам, до перезагрузки страницы.
const drafts = new Map();
const PHONE_QUERY = "(max-width: 768px)";

// На широком экране канал и группа стоят там же, где личный чат, а список слева
// остаётся рабочим: выбрали в нём другой чат — этот закрывается.
function useChatPane(onClose) {
    const [style, setStyle] = useState(undefined);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
        const pane = document.getElementById("ChatContainer");
        if (!pane) return undefined;
        const place = () => {
            if (window.matchMedia(PHONE_QUERY).matches) return setStyle(undefined);
            const r = pane.getBoundingClientRect();
            setStyle({left: r.left, top: r.top, width: r.width, height: r.height, right: "auto", bottom: "auto", zIndex: 1200});
        };
        place();
        const watcher = new ResizeObserver(place);
        watcher.observe(pane);
        window.addEventListener("resize", place);
        const list = document.getElementById("ChatList");
        const pick = (event) => {
            if (event.target.closest?.(".search-result-item")) closeRef.current?.();
        };
        list?.addEventListener("click", pick, true);
        return () => {
            watcher.disconnect();
            window.removeEventListener("resize", place);
            list?.removeEventListener("click", pick, true);
        };
    }, []);
    return style;
}

// Свайп вправо на телефоне — назад, как в личном чате: экран едет за пальцем.
function useSwipeAway(node, onBack) {
    const backRef = useRef(onBack);
    backRef.current = onBack;
    useEffect(() => {
        if (!node) return undefined;
        let start = null;
        let mode = null;
        let lastX = 0;
        let lastT = 0;
        let speed = 0;
        const onStart = (e) => {
            start = null;
            mode = null;
            if (!window.matchMedia(PHONE_QUERY).matches || e.touches.length !== 1) return;
            if (e.target.closest?.("input, textarea, button, .ch-composer-host")) return;
            start = {x: e.touches[0].clientX, y: e.touches[0].clientY};
            lastX = start.x;
            lastT = e.timeStamp;
            speed = 0;
        };
        const onMove = (e) => {
            if (!start) return;
            const t = e.touches[0];
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (!mode) {
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
                mode = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.2 ? "swipe" : "scroll";
                if (mode === "swipe") node.style.transition = "none";
            }
            if (mode !== "swipe") return;
            e.preventDefault();
            const dt = e.timeStamp - lastT;
            if (dt > 0) speed = (t.clientX - lastX) / dt;
            lastX = t.clientX;
            lastT = e.timeStamp;
            node.style.transform = `translateX(${Math.max(0, dx)}px)`;
        };
        const onEnd = () => {
            if (mode === "swipe") {
                const done = lastX - start.x > node.offsetWidth * 0.35 || speed > 0.5;
                node.style.transition = "transform 0.22s ease-out";
                node.style.transform = done ? "translateX(100%)" : "";
                if (done) setTimeout(() => backRef.current(), 220);
            }
            start = null;
            mode = null;
        };
        node.addEventListener("touchstart", onStart, {passive: true});
        node.addEventListener("touchmove", onMove, {passive: false});
        node.addEventListener("touchend", onEnd);
        node.addEventListener("touchcancel", onEnd);
        return () => {
            node.removeEventListener("touchstart", onStart);
            node.removeEventListener("touchmove", onMove);
            node.removeEventListener("touchend", onEnd);
            node.removeEventListener("touchcancel", onEnd);
        };
    }, [node]);
}

// Канал или группа поверх страницы, открытые из общего списка.
export function ChannelOverlay({channelId, onClose, onMention}) {
    return (
        <MentionContext.Provider value={onMention || null}>
            <ChannelView key={channelId} channelId={channelId} initial={null} onClose={onClose} onChanged={() => {}}/>
        </MentionContext.Provider>
    );
}

// Профиль канала или группы: картинка, описание, действия и участники.
function ChannelProfile({channel, posts, onClose, onChanged, onEdit, onAdd, onLeft, onShowPost}) {
    const [members, setMembers] = useState(null);
    const [error, setError] = useState(null);
    const [leaveArmed, armLeave, resetLeave] = useTwoStepConfirm();
    const group = isGroup(channel);
    const me = myId();
    // в канале подписчиков видят только владелец и админы
    const seesMembers = group || channel.role === "owner" || channel.role === "admin";
    const load = useCallback(async () => {
        if (!seesMembers) return;
        try {
            const res = await request("channel-members", {channel_id: channel.channel_id});
            setMembers(res.members);
        } catch (e) {
            setMembers((prev) => prev || []);
            setError(e.message);
        }
    }, [channel.channel_id, seesMembers]);
    useEffect(() => {
        load();
        return onWS("event", (payload) => {
            const data = payload?.event_data;
            if (data?.type === "channel_updated" && data.channel?.channel_id === channel.channel_id) load();
        });
    }, [load, channel.channel_id]);
    const staff = channel.role === "owner" || channel.role === "admin";
    const can = channel.can || {};
    const [page, setPage] = useState(null);
    const pages = [
        group && can.ban_users && "permissions",
        staff && "admins",
        can.manage_links && "links",
        staff && channel.can && "log",
    ].filter(Boolean);
    const manage = async (m, what) => {
        try {
            if (what === "remove") {
                await request("channel-remove-member", {channel_id: channel.channel_id, user_id: m.user_id});
                setMembers((prev) => (prev || []).filter((x) => x.user_id !== m.user_id));
                onChanged({members_count: Math.max(0, (channel.members_count || 1) - 1)});
            } else {
                const role = m.role === "admin" ? "member" : "admin";
                await request("channel-set-role", {channel_id: channel.channel_id, user_id: m.user_id, role});
                setMembers((prev) => (prev || []).map((x) => (x.user_id === m.user_id ? {...x, role} : x)));
            }
        } catch (e) {
            setError(e.message);
        }
    };
    const mute = async () => {
        try {
            await request("channel-mute", {channel_id: channel.channel_id, muted: !channel.is_muted});
            onChanged({is_muted: !channel.is_muted});
        } catch (e) {
            setError(e.message);
        }
    };
    const leave = async () => {
        if (!leaveArmed) return armLeave();
        resetLeave();
        try {
            await request("channel-leave", {channel_id: channel.channel_id});
            onLeft();
        } catch (e) {
            setError(e.message);
        }
    };
    const [shared, setShared] = useState(false);
    const share = () => navigator.clipboard?.writeText(`${channel.title}\n@${channel.username}`)
        .then(() => {
            setShared(true);
            setTimeout(() => setShared(false), 1500);
        })
        .catch(() => {});
    // фото и ссылки из постов — те же вкладки, что в профиле человека
    const media = useMemo(() => {
        const photos = [];
        const links = [];
        [...(posts || [])].reverse().forEach((post) => {
            (post.media?.photos || []).forEach((photo, index) => photos.push({photo, chatId: -channel.channel_id, messageId: post.post_id, index}));
            (String(post.text || "").match(/https?:\/\/[^\s<>"]+/g) || []).forEach((href) => {
                let host = href;
                try {
                    host = new URL(href).host;
                } catch {
                    // не разобрали — показываем как есть
                }
                links.push({href, host, text: href, messageId: post.post_id, chatId: -channel.channel_id});
            });
        });
        return {photos, links};
    }, [posts, channel.channel_id]);
    const pageIcons = {permissions: <LockIcon/>, admins: <ShieldIcon/>, links: <LinkIcon/>, log: <HistoryIcon/>};
    const pageTints = {permissions: "182, 156, 255", admins: "255, 198, 107", links: "124, 196, 255", log: "var(--fg-accent2-rgb)"};
    const permissionValues = Object.values(channel.permissions || {});
    const staffCount = members ? members.filter((m) => m.role === "admin" || m.role === "owner").length : null;
    const pageNotes = {
        permissions: permissionValues.length ? `${permissionValues.filter(Boolean).length} of ${permissionValues.length} allowed` : "What members can do",
        admins: staffCount != null ? `Administrators: ${staffCount}` : "Who can manage",
        links: "Join by link, limits and expiry",
        log: "Who changed what",
    };
    const action = (icon, label, onClick, danger) => (
        <button type="button" className={`profile-card-action${danger ? " is-danger" : ""}`} onClick={onClick}>
            <span className="profile-card-row-icon">{icon}</span>
            <span>{label}</span>
        </button>
    );
    const info = (icon, label, value) => (
        <button type="button" className="profile-card-row" onClick={() => navigator.clipboard?.writeText(value).catch(() => {})}>
            <span className="profile-card-row-icon">{icon}</span>
            <span className="profile-card-row-text">
                <span className="profile-card-row-value">{value}</span>
                <span className="profile-card-row-label">{label}</span>
            </span>
        </button>
    );
    return (
        <Modal open onClose={onClose} hideBackdrop className="profile-modal-root">
            <div className="profile-modal is-in">
                <div className="profile-modal-backdrop" onClick={onClose} aria-hidden="true"/>
                <div className="profile-card-drop">
                    <div className="profile-card" role="dialog" aria-modal="true" aria-label={`${kindWord(channel)} info`}>
                        <div className="profile-card-bar">
                            <span className="profile-card-title">{page ? SETTINGS_TITLES[page] : group ? "Group Info" : "Channel Info"}</span>
                            <div className="profile-card-bar-buttons">
                                {page && (
                                    <button type="button" className="profile-card-close" onClick={() => setPage(null)} aria-label="Back"><ArrowBackIcon/></button>
                                )}
                                <button type="button" className="profile-card-close" onClick={onClose} aria-label="Close"><CloseIcon/></button>
                            </div>
                        </div>
                        <div className="profile-card-head">
                            <img className="profile-card-avatar" src={channelAvatar(channel)} alt=""/>
                            <div className="profile-card-head-text">
                                <div className="profile-card-name">{channel.title} {channel.is_verified && <VerifiedBadge/>}</div>
                                <div className="profile-card-status">{membersLabel(channel.members_count || 0, group)}</div>
                            </div>
                        </div>
                        {page ? (
                            <div className="profile-card-view" key={page}>
                                <div className="profile-card-sep"/>
                                <GroupSettings channel={channel} page={page} me={me}/>
                            </div>
                        ) : (
                            <div className="profile-card-view">
                                <div className="profile-card-sep"/>
                                <div className="profile-card-group">
                                    {channel.description && info(<InfoIcon/>, "Description", channel.description)}
                                    {info(<AlternateEmailIcon/>, "Username", `@${channel.username}`)}
                                </div>
                                <div className="profile-card-sep"/>
                                <div className="profile-card-group">
                                    {/* тот же порядок, что в карточке человека: написать, изменить, поделиться */}
                                    {channel.is_member && group && action(<ChatIcon/>, "Send Message", onClose)}
                                    {(can.change_info ?? channel.role === "owner") && action(<EditIcon/>, `Edit ${group ? "Group" : "Channel"}`, onEdit)}
                                    {action(shared ? <CheckIcon/> : <ShareIcon/>, shared ? "Copied" : `Share ${group ? "Group" : "Channel"}`, share)}
                                    {channel.is_member && action(channel.is_muted ? <NotificationsIcon/> : <NotificationsOffIcon/>, channel.is_muted ? "Unmute" : "Mute", mute)}
                                    {channel.is_member && (can.add_members ?? (group || staff)) && action(<AddIcon/>, "Add Members", onAdd)}
                                </div>
                                {pages.length > 0 && (
                                    <>
                                        <div className="gs-caption gs-caption-hub">Management</div>
                                        <div className="gs-hub">
                                            {pages.map((key, index) => (
                                                <button type="button" className="gs-hub-row" key={key} style={{"--i": index, "--tint": pageTints[key]}} onClick={() => setPage(key)}>
                                                    <span className="gs-tile" style={{"--tint": pageTints[key]}}>{pageIcons[key]}</span>
                                                    <span className="gs-hub-text">
                                                        <b>{SETTINGS_TITLES[key]}</b>
                                                        <small>{pageNotes[key]}</small>
                                                    </span>
                                                    <ChevronRightIcon className="gs-hub-arrow"/>
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                                {error && <p className="profile-card-error" role="alert">{error}</p>}
                                <div className="profile-card-sep"/>
                                <SharedMedia media={media} loading={false} onShowMessage={(chatId, messageId) => onShowPost(messageId)}/>
                                {seesMembers && (
                                    <>
                                        <div className="profile-card-sep"/>
                                        <div className="profile-card-group">
                                            {members === null && <div className="ch-hint">Loading…</div>}
                                            {members && members.map((m) => (
                                                <div className="ch-member" key={m.user_id}>
                                                    <img src={avatarSrc({avatar_base64: m.avatar_base64 || null, name: m.name})} alt=""/>
                                                    <span className="ch-member-text">
                                                        <b>{m.user_id === me ? `${m.name} (you)` : m.name}</b>
                                                        {m.username && <small>@{m.username}</small>}
                                                    </span>
                                                    {(m.role === "owner" || m.role === "admin") && <span className="ch-role">{m.role === "owner" ? "Owner" : "Admin"}</span>}
                                                    {m.user_id !== me && m.role !== "owner" && (channel.role === "owner" || ((can.ban_users ?? staff) && m.role !== "admin")) && (
                                                        <span className="ch-member-tools">
                                                            {channel.role === "owner" && (
                                                                <button type="button" onClick={() => manage(m, "role")}>{m.role === "admin" ? "Remove admin" : "Make admin"}</button>
                                                            )}
                                                            <button type="button" className="is-danger" onClick={() => manage(m, "remove")}>Remove</button>
                                                        </span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </>
                                )}
                                {channel.is_member && channel.role !== "owner" && (
                                    <>
                                        <div className="profile-card-sep"/>
                                        <div className="profile-card-group">
                                            {action(<LogoutIcon/>, leaveArmed ? "Tap again to leave" : `Leave ${group ? "Group" : "Channel"}`, leave, true)}
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
}

// Ответ сервера встаёт на место отправленного: тот же ключ и уже показанные фото.
function settle(old, post) {
    const photos = post.media?.photos && old.media?.photos
        ? post.media.photos.map((p, i) => (old.media.photos[i]?.data ? {...p, data: old.media.photos[i].data} : p))
        : null;
    return {...post, ckey: old.ckey, ...(photos ? {media: {...post.media, photos}} : {})};
}

// Пост пришёл: заменяем серую «отправляется» копию, иначе добавляем в конец.
function mergePost(list, post) {
    if (list.some((p) => p.post_id === post.post_id)) return list.map((p) => (p.post_id === post.post_id ? settle(p, post) : p));
    const temp = list.findIndex((p) => p.pending && p.text === post.text && p.author_id === post.author_id);
    if (temp >= 0) return list.map((p, i) => (i === temp ? settle(p, post) : p));
    return [...list, post];
}

function Ticks() {
    return (
        <svg className="ch-ticks" viewBox="0 0 20 12" width="16" height="10" aria-label="Sent">
            <path d="M1.5 6.5l3.2 3.2L11 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
    );
}

// Кого добавить: ищем людей по имени или @нику и отмечаем галочкой.
function PeoplePicker({selected, onToggle, exclude = []}) {
    const [query, setQuery] = useState("");
    const [people, setPeople] = useState([]);
    const [busy, setBusy] = useState(false);
    const seq = useRef(0);
    useEffect(() => {
        const text = query.trim().replace(/^@+/, "");
        if (text.length < 2) {
            setPeople([]);
            setBusy(false);
            return undefined;
        }
        setBusy(true);
        const mine = ++seq.current;
        const timer = setTimeout(async () => {
            try {
                const res = await request("search", {query: text, request_id: `ch-people-${mine}`});
                if (mine !== seq.current) return;
                const list = Object.values(res.items || {}).filter((u) => u && u.id && !u.is_saved_messages && !u.is_service_account
                    && !exclude.includes(u.id));
                setPeople(list);
            } catch {
                if (mine === seq.current) setPeople([]);
            } finally {
                if (mine === seq.current) setBusy(false);
            }
        }, 280);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query]);
    return (
        <div className="ch-people">
            <div className="ch-search">
                <SearchIcon/>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people by name or @username"
                       autoCapitalize="none" autoCorrect="off" spellCheck={false}/>
            </div>
            {selected.size > 0 && (
                <div className="ch-chips">
                    {[...selected.values()].map((u) => (
                        <button type="button" key={u.id} className="ch-chip" onClick={() => onToggle(u)}>
                            {u.name || u.username || u.id} <CloseIcon/>
                        </button>
                    ))}
                </div>
            )}
            <div className="ch-list">
                {busy && <div className="ch-hint">Searching…</div>}
                {!busy && query.trim().length >= 2 && !people.length && <div className="ch-hint">Nobody found</div>}
                {!busy && query.trim().length < 2 && !selected.size && <div className="ch-hint">Type a name or @username</div>}
                {people.map((u) => (
                    <button type="button" key={u.id} className="ch-row" onClick={() => onToggle(u)}>
                        <img src={avatarSrc(u)} alt=""/>
                        <span className="ch-row-text">
                            <span className="ch-row-title">{u.name || u.username}</span>
                            <span className="ch-row-sub">{u.username ? `@${u.username}` : ""}</span>
                        </span>
                        <span className={`ch-check${selected.has(u.id) ? " is-on" : ""}`}><i/></span>
                    </button>
                ))}
            </div>
        </div>
    );
}

// Добавить людей в уже созданную группу или канал.
function AddMembersDialog({channel, onClose}) {
    const [selected, setSelected] = useState(() => new Map());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const toggle = (u) => setSelected((prev) => {
        const next = new Map(prev);
        if (next.has(u.id)) next.delete(u.id); else next.set(u.id, u);
        return next;
    });
    const add = async () => {
        if (!selected.size) return onClose();
        setBusy(true);
        try {
            await request("channel-add-members", {channel_id: channel.channel_id, user_ids: [...selected.keys()]});
            onClose();
        } catch (e) {
            setError(e.message);
            setBusy(false);
        }
    };
    return (
        <Portal>
            <div className="ch-overlay" role="dialog" aria-label="Add members">
                <div className="ch-bar">
                    <button type="button" className="ch-icon-btn" aria-label="Back" onClick={onClose}><ArrowBackIcon/></button>
                    <div className="ch-bar-title">Add members</div>
                    <button type="button" className="ch-text-btn" disabled={busy || !selected.size} onClick={add}>Add</button>
                </div>
                <div className="ch-scroll">
                    <div className="ch-form">
                        <PeoplePicker selected={selected} onToggle={toggle}/>
                        {error && <InlineError message={error} onClose={() => setError(null)}/>}
                    </div>
                </div>
            </div>
        </Portal>
    );
}

function Portal({children}) {
    return createPortal(children, document.body);
}

// ---------------- создание и правка ----------------

function ChannelEditor({channel, initialKind = "channel", onClose, onSaved, onDeleted}) {
    const editing = Boolean(channel);
    const kind = editing ? (channel.kind || "channel") : initialKind;
    const word = kind === "group" ? "group" : "channel";
    const [title, setTitle] = useState(channel?.title || "");
    const [username, setUsername] = useState(channel?.username || "");
    const [description, setDescription] = useState(channel?.description || "");
    const [avatar, setAvatar] = useState(undefined); // undefined — не трогали, null — убрать
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [armed, arm] = useTwoStepConfirm();
    const [members, setMembers] = useState(() => new Map());
    const fileRef = useRef(null);
    const toggleMember = (u) => setMembers((prev) => {
        const next = new Map(prev);
        if (next.has(u.id)) next.delete(u.id); else next.set(u.id, u);
        return next;
    });

    const shownAvatar = avatar === undefined ? channelAvatar(channel || {title}) : avatar ? avatarSrc(avatar) : avatarSrc({name: title});
    const problem = username ? usernameProblem(username) : null;

    const pick = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try {
            setAvatar(await imageToAvatarBase64(file));
            setError(null);
        } catch (e) {
            setError(e.message);
        }
    };

    const save = async () => {
        const name = title.trim();
        if (!name) return setError("Enter a name for the channel.");
        const bad = usernameProblem(username);
        if (bad) return setError(bad);
        setBusy(true);
        setError(null);
        try {
            const clean = username.trim().replace(/^@+/, "");
            let res;
            if (editing) {
                const payload = {channel_id: channel.channel_id, title: name, username: clean, description: description.trim()};
                if (avatar !== undefined) payload.avatar_base64 = avatar;
                res = await request("channel-update", payload, 30000);
            } else {
                res = await request("channel-create", {
                    kind, title: name, member_ids: [...members.keys()], username: clean, description: description.trim(), avatar_base64: avatar || undefined,
                }, 30000);
            }
            rememberAvatar(res.channel);
            onSaved(res.channel);
        } catch (e) {
            setError(e.message);
            setBusy(false);
        }
    };

    const remove = async () => {
        if (!armed) return arm();
        setBusy(true);
        try {
            await request("channel-delete", {channel_id: channel.channel_id});
            onDeleted?.(channel.channel_id);
        } catch (e) {
            setError(e.message);
            setBusy(false);
        }
    };

    return (
        <Portal>
            <div className="ch-overlay" role="dialog" aria-label={editing ? `Edit ${word}` : `New ${word}`}>
                <div className="ch-bar">
                    <button type="button" className="ch-icon-btn" aria-label="Back" onClick={onClose}><ArrowBackIcon/></button>
                    <div className="ch-bar-title">{editing ? `Edit ${word}` : `New ${word}`}</div>
                    <button type="button" className="ch-text-btn" disabled={busy || !title.trim() || Boolean(problem && username)} onClick={save}>
                        {editing ? "Save" : "Create"}
                    </button>
                </div>
                <div className="ch-scroll">
                    <div className="ch-form">
                        <button type="button" className="ch-avatar-pick" onClick={() => fileRef.current?.click()} aria-label="Choose a picture">
                            <img src={shownAvatar} alt=""/>
                            <span className="ch-avatar-camera"><PhotoCameraIcon/></span>
                        </button>
                        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick}/>
                        {editing && channel.has_avatar && avatar !== null && (
                            <button type="button" className="ch-link-btn" onClick={() => setAvatar(null)}>Remove picture</button>
                        )}
                        <label className="ch-field">
                            <span>Name</span>
                            <input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder={`${word === "group" ? "Group" : "Channel"} name`} autoFocus/>
                        </label>
                        <label className="ch-field">
                            <span>Username</span>
                            <div className="ch-username">
                                <i>@</i>
                                <input value={username} maxLength={33} onChange={(e) => setUsername(e.target.value.replace(/^@+/, ""))}
                                       placeholder="channel_name" autoCapitalize="none" autoCorrect="off" spellCheck={false}/>
                            </div>
                            <small className={problem && username ? "is-bad" : undefined}>
                                {problem && username ? problem : `People find the ${word} by this name`}
                            </small>
                        </label>
                        <label className="ch-field">
                            <span>Description</span>
                            <textarea value={description} maxLength={DESCRIPTION_MAX} rows={3} onChange={(e) => setDescription(e.target.value)}
                                      placeholder={`What is this ${word} about?`}/>
                        </label>
                        {!editing && (
                            <div className="ch-field">
                                <span>Add members{members.size ? ` (${members.size})` : ""}</span>
                                <PeoplePicker selected={members} onToggle={toggleMember}/>
                            </div>
                        )}
                        {error && <InlineError message={error} onClose={() => setError(null)}/>}
                        {editing && channel.role === "owner" && (
                            <button type="button" className={`ch-danger${armed ? " is-armed" : ""}`} disabled={busy} onClick={remove}>
                                <DeleteIcon/> {armed ? "Tap again to delete for everyone" : `Delete ${word}`}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </Portal>
    );
}

// ---------------- сам канал ----------------

function ChannelView({channelId, initial, onClose, onChanged}) {
    const seen = postCache.get(channelId);
    const [channel, setChannel] = useState(initial || seen?.channel || null);
    const [posts, setPosts] = useState(seen?.posts || []);
    const [hasMore, setHasMore] = useState(seen?.hasMore || false);
    const [loading, setLoading] = useState(!seen);
    const [error, setError] = useState(null);
    const [text, setText] = useState(() => drafts.get(channelId) || "");
    const [postMenu, setPostMenu] = useState(null); // {post, x, y}
    const [deleting, setDeleting] = useState(null);
    const [highlighted, setHighlighted] = useState(null);
    const [newBelow, setNewBelow] = useState(0);
    const [away, setAway] = useState(false);
    const [screen, setScreen] = useState(null);
    const olderRef = useRef(false);
    const pressRef = useRef({});
    const paneStyle = useChatPane(() => onClose(false));
    useSwipeAway(screen, () => onClose(false));
    useEffect(() => {
        drafts.set(channelId, text);
    }, [channelId, text]);
    const [editingPost, setEditingPost] = useState(null);
    const [editor, setEditor] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [addOpen, setAddOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);
    const [replyPost, setReplyPost] = useState(null);
    const [leaveArmed, armLeave, resetLeave] = useTwoStepConfirm();
    const knownRef = useRef(new Set((seen?.posts || []).map((p) => p.post_id))); // посты, что были при открытии: они не «выпрыгивают»
    const tempRef = useRef(0);
    const listRef = useRef(null);
    const stickRef = useRef(true);
    const lastReadRef = useRef(0);

    const isMember = Boolean(channel?.is_member);
    const group = isGroup(channel);
    const staff = channel?.role === "owner" || channel?.role === "admin";
    const canWrite = group ? isMember && channel?.can?.write !== false : staff;
    const me = myId();
    const canChange = (post) => (group ? post.author_id === me : staff);
    const deletesAny = channel?.can?.delete_messages ?? staff;
    const canRemove = (post) => (group ? post.author_id === me || deletesAny : staff && (deletesAny || post.author_id === me));

    // лица пишущих в группе: сами посты их не несут
    const [faces, setFaces] = useState({});
    const strangers = group && isMember && posts.some((p) => p.author_id !== me && !(p.author_id in faces));
    useEffect(() => {
        if (!strangers) return;
        request("channel-members", {channel_id: channelId}).then((res) => {
            setFaces((prev) => {
                const next = {...prev};
                posts.forEach((p) => {
                    if (!(p.author_id in next)) next[p.author_id] = null; // вышел из группы: лица не будет
                });
                res.members.forEach((m) => {
                    next[m.user_id] = m.avatar_base64 || null;
                });
                return next;
            });
        }).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [strangers, channelId]);

    const update = useCallback((next) => {
        rememberAvatar(next);
        setChannel((prev) => ({...(prev || {}), ...next}));
        onChanged?.(next);
    }, [onChanged]);

    const markRead = useCallback((list, member) => {
        if (!member || !list.length) return;
        const newest = list[list.length - 1].post_id;
        if (newest <= lastReadRef.current) return;
        lastReadRef.current = newest;
        request("channel-read", {channel_id: channelId, post_id: newest}).catch(() => {});
    }, [channelId]);

    // первая загрузка: сведения (с картинкой) и последние посты
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                // посты и сведения приходят одним ответом; картинка — уже в памяти или отдельно
                const page = await request("channel-posts", {channel_id: channelId});
                if (!alive) return;
                const info = {channel: {...page.channel}};
                if (info.channel.has_avatar && !avatarCache.get(channelId)) {
                    request("channel-info", {channel_id: channelId}).then((full) => {
                        rememberAvatar(full.channel);
                        if (alive) setChannel((prev) => ({...(prev || {}), ...full.channel}));
                    }).catch(() => {});
                }
                setChannel((prev) => ({...(prev || {}), ...info.channel}));
                postCache.set(channelId, {channel: info.channel, posts: page.posts, hasMore: Boolean(page.has_more)});
                page.posts.forEach((p) => knownRef.current.add(p.post_id));
                setPosts(page.posts);
                setHasMore(Boolean(page.has_more));
                lastReadRef.current = info.channel.last_read_post_id || 0;
                markRead(page.posts, info.channel.is_member);
                onChanged?.(info.channel);
            } catch (e) {
                if (alive) setError(e.message);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [channelId]);

    // события: новый пост, правка, удаление, смена сведений
    useEffect(() => {
        return onWS("event", (payload) => {
            const data = payload?.event_data;
            const type = data?.type;
            if (type === "channel_post" && data.post?.channel_id === channelId) {
                setPosts((prev) => mergePost(prev, data.post));
                if (data.channel) update(sharedFields(data.channel));
            } else if (type === "channel_post_edited" && data.post?.channel_id === channelId) {
                setPosts((prev) => prev.map((p) => (p.post_id === data.post.post_id ? settle(p, data.post) : p)));
            } else if (type === "channel_post_deleted" && data.channel_id === channelId) {
                forgetMessageMedia(-channelId, data.post_id);
                setPosts((prev) => prev.filter((p) => p.post_id !== data.post_id));
            } else if (type === "channel_updated" && data.channel?.channel_id === channelId) {
                update(sharedFields(data.channel));
                // что человеку можно, могло измениться вместе с этим
                request("channel-info", {channel_id: channelId}).then((res) => update(res.channel)).catch(() => {});
            } else if (type === "channel_removed" && data.channel_id === channelId) {
                onClose(true);
            }
        });
    }, [channelId, onClose, update]);

    // новые посты — к концу, если читаем последние; отмечаем прочитанным
    useEffect(() => {
        const list = listRef.current;
        if (list && stickRef.current) list.scrollTop = list.scrollHeight;
        markRead(posts, isMember);
    }, [posts, isMember, markRead]);

    const onScroll = () => {
        const list = listRef.current;
        if (!list) return;
        stickRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
        setAway(!stickRef.current);
        if (stickRef.current) setNewBelow(0);
        // более ранние посты приходят сами, когда долистали до верха
        if (list.scrollTop < 60 && hasMore && !loading) loadOlder();
    };

    const loadOlder = async () => {
        if (!posts.length || olderRef.current) return;
        olderRef.current = true;
        const list = listRef.current;
        const before = list ? list.scrollHeight - list.scrollTop : 0;
        try {
            const page = await request("channel-posts", {channel_id: channelId, before_post_id: posts[0].post_id});
            stickRef.current = false;
            setPosts((prev) => [...page.posts, ...prev]);
            setHasMore(Boolean(page.has_more));
            requestAnimationFrame(() => {
                if (list) list.scrollTop = list.scrollHeight - before;
                olderRef.current = false;
            });
        } catch (e) {
            olderRef.current = false;
            setError(e.message);
        }
    };

    const scrollToEnd = () => {
        const list = listRef.current;
        list?.scrollTo({top: list.scrollHeight, behavior: "smooth"});
    };

    const replyTo = (post) => {
        if (!canWrite || post.pending || post.failed) return;
        setEditingPost(null);
        setReplyPost(post);
        setTimeout(() => screen?.querySelector(".ch-composer-host textarea")?.focus(), 0);
    };

    const jumpTo = (postId) => {
        const el = listRef.current?.querySelector(`[data-post-id="${postId}"]`);
        if (!el) return setError("The message is not available");
        el.scrollIntoView({block: "center", behavior: "smooth"});
        setHighlighted(postId);
        setTimeout(() => setHighlighted((id) => (id === postId ? null : id)), 1200);
    };

    const openPostMenu = (post, x, y) => {
        if (post.pending) return;
        setPostMenu({post, x, y});
    };
    const cancelPress = () => clearTimeout(pressRef.current.timer);
    // правый клик и долгое нажатие открывают меню, двойное нажатие отвечает
    const postHandlers = (post) => ({
        onContextMenu: (event) => {
            // выделен текст: пусть откроется обычное меню браузера
            if (hasTextSelectionIn(event.currentTarget)) return;
            event.preventDefault();
            cancelPress();
            openPostMenu(post, event.clientX + 2, event.clientY - 6);
        },
        onDoubleClick: (event) => {
            if (event.target.closest("a, button")) return;
            // двойной щелчок по слову выделяет его, а не отвечает
            if (hasAnyTextSelection()) return;
            replyTo(post);
        },
        onTouchStart: (event) => {
            cancelPress();
            const {clientX: x, clientY: y} = event.touches[0];
            pressRef.current = {x, y, timer: setTimeout(() => openPostMenu(post, x, y), 500)};
        },
        onTouchMove: (event) => {
            const {clientX, clientY} = event.touches[0];
            if (Math.hypot(clientX - pressRef.current.x, clientY - pressRef.current.y) > 10) cancelPress();
        },
        onTouchEnd: cancelPress,
        onTouchCancel: cancelPress,
    });

    // сколько пришло, пока читали выше
    const newestRef = useRef(0);
    useEffect(() => {
        const newest = posts.reduce((top, p) => Math.max(top, p.post_id), 0);
        if (newestRef.current && !stickRef.current) {
            const added = posts.filter((p) => p.post_id > newestRef.current && p.author_id !== me).length;
            if (added) setNewBelow((n) => n + added);
        }
        newestRef.current = newest;
    }, [posts, me]);

    const send = async ({text: words, media, content_type: type = "text"}) => {
        setError(null);
        if (editingPost && !media) {
            const target = editingPost;
            setEditingPost(null);
            setText("");
            try {
                const res = await request("channel-edit-post", {channel_id: channelId, post_id: target.post_id, text: words});
                setPosts((prev) => prev.map((p) => (p.post_id === res.post.post_id ? res.post : p)));
            } catch (e) {
                setError(e.message);
            }
            return;
        }
        const answering = replyPost;
        setReplyPost(null);
        // в списке сразу, серым; ответ сервера делает его настоящим
        tempRef.current -= 1;
        const temp = {post_id: tempRef.current, ckey: `t${tempRef.current}`, channel_id: channelId, author_id: me, author_name: "", text: words,
            entities: [], sent_at: Math.floor(Date.now() / 1000), pending: true, content_type: type, media: media || null,
            reply_to: answering ? {post_id: answering.post_id, author_name: answering.author_name || "", text: postSummary(answering).slice(0, 200)} : null};
        stickRef.current = true;
        setText("");
        setPosts((prev) => [...prev, temp]);
        try {
            const res = await request("channel-post", {
                channel_id: channelId, text: words, client_post_id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                ...(media ? {media} : {}),
                ...(answering && answering.post_id > 0 ? {reply_to: answering.post_id} : {}),
            });
            knownRef.current.add(res.post.post_id);
            setPosts((prev) => (prev.some((p) => p.post_id === res.post.post_id)
                ? prev.filter((p) => p.post_id !== temp.post_id)
                : prev.map((p) => (p.post_id === temp.post_id ? settle(p, res.post) : p))));
        } catch (e) {
            setPosts((prev) => prev.map((p) => (p.post_id === temp.post_id ? {...p, pending: false, failed: true} : p)));
            setError(e.message);
        }
    };

    const removePost = async (post) => {
        try {
            await request("channel-delete-post", {channel_id: channelId, post_id: post.post_id});
            setPosts((prev) => prev.filter((p) => p.post_id !== post.post_id));
        } catch (e) {
            setError(e.message);
        }
    };

    const join = async () => {
        try {
            const res = await request("channel-join", {channel_id: channelId});
            update(res.channel);
        } catch (e) {
            setError(e.message);
        }
    };

    const leave = async () => {
        if (!leaveArmed) return armLeave();
        resetLeave();
        try {
            await request("channel-leave", {channel_id: channelId});
            onClose(true);
        } catch (e) {
            setError(e.message);
        }
    };

    const toggleMute = async () => {
        const muted = !channel.is_muted;
        try {
            await request("channel-mute", {channel_id: channelId, muted});
            update({is_muted: muted});
        } catch (e) {
            setError(e.message);
        }
        setMenuOpen(false);
    };

    // посты по дням
    const rows = useMemo(() => {
        // по дням: дата закреплена вверху своей группы, как в личном чате
        const out = [];
        posts.forEach((post) => {
            const label = dayLabel(post.sent_at);
            const last = out[out.length - 1];
            if (last && last.label === label) last.posts.push(post);
            else out.push({key: label, label, posts: [post]});
        });
        return out;
    }, [posts]);

    if (addOpen) return <AddMembersDialog channel={channel} onClose={() => setAddOpen(false)}/>;
    if (editor) {
        return (
            <ChannelEditor
                channel={channel}
                onClose={() => setEditor(false)}
                onSaved={(saved) => {
                    update(saved);
                    setEditor(false);
                }}
                onDeleted={() => onClose(true)}
            />
        );
    }

    return (
        <Portal>
            {profileOpen && channel && (
                <ChannelProfile
                    channel={channel}
                    posts={posts}
                    onClose={() => setProfileOpen(false)}
                    onChanged={update}
                    onEdit={() => {
                        setProfileOpen(false);
                        setEditor(true);
                    }}
                    onAdd={() => {
                        setProfileOpen(false);
                        setAddOpen(true);
                    }}
                    onLeft={() => onClose(true)}
                    onShowPost={(postId) => {
                        setProfileOpen(false);
                        jumpTo(postId);
                    }}
                />
            )}
            <div className="ch-overlay" ref={setScreen} style={paneStyle} role="dialog" aria-label={channel?.title || "Channel"}>
                {/* тот же фон с рисунком, что и в обычных чатах (Настройки → Appearance) */}
                <PatternBackground className="ch-pattern"/>
                <div className="ch-bar">
                    <button type="button" className="ch-icon-btn" aria-label="Back" onClick={() => onClose(false)}><ArrowBackIcon/></button>
                    <img className="ch-bar-avatar" src={channelAvatar(channel || {title: ""})} alt=""/>
                    <div className="ch-bar-text is-clickable" role="button" tabIndex={0} onClick={() => channel && setProfileOpen(true)}
                         onKeyDown={(e) => e.key === "Enter" && channel && setProfileOpen(true)}>
                        <div className="ch-bar-title">{channel?.title || "Channel"} {channel?.is_verified && <VerifiedBadge/>}</div>
                        <div className="ch-bar-sub">{channel ? membersLabel(channel.members_count || 0, group) : ""}</div>
                    </div>
                    {isMember && (
                        <div className="ch-menu-wrap">
                            <button type="button" className="ch-icon-btn" aria-label="Channel menu" onClick={() => setMenuOpen((v) => !v)}>
                                <span className="ch-dots"><i/><i/><i/></span>
                            </button>
                            {menuOpen && (
                                <>
                                    <div className="ch-menu-shade" onClick={() => setMenuOpen(false)}/>
                                    <div className="ch-menu message-menu" role="menu">
                                        {(channel.can?.add_members ?? (group || staff)) && (
                                            <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                                                setMenuOpen(false);
                                                setAddOpen(true);
                                            }}><AddIcon/> Add members</button>
                                        )}
                                        <button type="button" role="menuitem" className="message-menu-item" onClick={toggleMute}>
                                            {channel.is_muted ? <NotificationsIcon/> : <NotificationsOffIcon/>}
                                            {channel.is_muted ? "Unmute" : "Mute"}
                                        </button>
                                        {(channel.can?.change_info ?? channel.role === "owner") && (
                                            <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                                                setMenuOpen(false);
                                                setEditor(true);
                                            }}><EditIcon/> Edit {kindWord(channel)}</button>
                                        )}
                                        {channel.role !== "owner" && (
                                            <button type="button" role="menuitem" className="message-menu-item is-danger" onClick={leave}>
                                                <LogoutIcon/> {leaveArmed ? "Tap again to leave" : `Leave ${kindWord(channel)}`}
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>

                <div className="ch-posts" ref={listRef} onScroll={onScroll}>
                    <div className="ch-posts-inner">
                        {channel && (
                            <div className="ch-about">
                                <img src={channelAvatar(channel)} alt=""/>
                                <div className="ch-about-title">{channel.title} {channel.is_verified && <VerifiedBadge/>}</div>
                                <div className="ch-about-user">@{channel.username}</div>
                                {channel.description && <div className="ch-about-text">{channel.description}</div>}
                            </div>
                        )}
                        {hasMore && <div className="ch-hint">Scroll up for earlier messages</div>}
                        {loading && <div className="ch-hint">Loading…</div>}
                        {!loading && !posts.length && !error && (
                            <div className="ch-hint">{canWrite ? "Nothing here yet. Write the first message." : "No posts yet."}</div>
                        )}
                        {rows.map((day) => (
                            <div key={day.key} className="ch-day-group">
                                <div className="ch-day"><span>{day.label}</span></div>
                                {day.posts.map((post, pi) => {
                                    if (post.content_type === "service") {
                                        return <div key={post.post_id} data-post-id={post.post_id} className="ch-service"><span>{post.text}</span></div>;
                                    }
                                    // серия сообщений одного автора: имя — над первым, аватарка — рядом с последним
                                    const sameAs = (other) => other && other.content_type !== "service" && other.author_id === post.author_id;
                                    const firstOfRun = !sameAs(day.posts[pi - 1]);
                                    const lastOfRun = !sameAs(day.posts[pi + 1]);
                                    const mine = group && post.author_id === me;
                                    const showFace = group && !mine;
                                    return (
                                    <div key={post.ckey || post.post_id} className={`ch-line${mine ? " is-me" : ""}${firstOfRun ? " is-first" : ""}`}>
                                    {showFace && (
                                        <span className="ch-face" aria-hidden="true">
                                            {lastOfRun && <img src={avatarSrc({avatar_base64: faces[post.author_id] || null, name: post.author_name || "User", id: post.author_id})} alt=""/>}
                                        </span>
                                    )}
                                    <article
                                        data-post-id={post.post_id}
                                        {...postHandlers(post)}
                                        className={`message ${group && post.author_id === me ? "MessageFromMe" : "MessageFromCompanion"} ch-msg${group ? "" : " is-channel-post"}${loading || knownRef.current.has(post.post_id) ? "" : " is-new"}${post.pending ? " is-pending" : ""}${post.failed ? " is-failed" : ""}${highlighted === post.post_id ? " is-highlighted" : ""}`}
                                    >
                                    {group && post.author_id !== me && firstOfRun && (
                                        <div className="ch-post-author" style={{color: nameColor(post.author_id)}}>
                                            {post.author_name || "User"}
                                        </div>
                                    )}
                                    {post.reply_to && (
                                        <div className="ch-reply-quote" role="button" tabIndex={0} onClick={() => jumpTo(post.reply_to.post_id)}>
                                            <b>{post.reply_to.author_name || "Post"}</b>
                                            <span>{post.reply_to.text}</span>
                                        </div>
                                    )}
                                    {post.media?.photos && (
                                            <MessagePhotos photos={post.media.photos} chatId={-channelId} messageId={post.post_id}/>
                                        )}
                                        {(post.media?.file || post.media?.voice) && !post.pending && (
                                            <FileAttachment file={post.media.file || post.media.voice.file} voice={post.media.voice || null}
                                                            chatId={-channelId} messageId={post.post_id} onError={setError}/>
                                        )}
                                        {(post.media?.file || post.media?.voice) && post.pending && <div className="ch-post-text">{postSummary(post)}</div>}
                                        {post.text && <div className="ch-post-text"><PostText text={post.text} entities={post.entities}/></div>}
                                    <div className="ch-post-meta">
                                        {post.edited_at ? <span>edited</span> : null}
                                        <span>{timeLabel(post.sent_at)}</span>
                                        {group && post.author_id === me && !post.pending && !post.failed && <Ticks/>}
                                        {post.failed && <span className="ch-failed">not sent</span>}
                                    </div>
                                    </article>
                                    </div>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>

                <div className="ch-down-wrap">
                    <button type="button" className={`ch-down${away ? " is-visible" : ""}`} aria-label="Scroll to the end"
                            tabIndex={away ? 0 : -1} onClick={scrollToEnd}>
                        <ScrollDownIcon/>
                        {newBelow > 0 && <span className="ch-down-badge">{newBelow}</span>}
                    </button>
                </div>

                <Popover
                    open={Boolean(postMenu)}
                    onClose={() => setPostMenu(null)}
                    anchorReference="anchorPosition"
                    anchorPosition={postMenu ? {top: postMenu.y, left: postMenu.x} : undefined}
                    className="message-menu-popper ch-menu-popper"
                    slotProps={{paper: {className: "message-menu-paper"}}}
                    transitionDuration={140}
                >
                    {postMenu && (
                        <div className="message-menu" role="menu" aria-label="Message actions">
                            {canWrite && !postMenu.post.failed && (
                                <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                                    setPostMenu(null);
                                    replyTo(postMenu.post);
                                }}>
                                    <span className="message-menu-icon"><ReplyIcon/></span>
                                    <span className="message-menu-label">Reply</span>
                                </button>
                            )}
                            {canChange(postMenu.post) && !postMenu.post.failed && (
                                <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                                    setPostMenu(null);
                                    setReplyPost(null);
                                    setEditingPost(postMenu.post);
                                    setText(postMenu.post.text);
                                }}>
                                    <span className="message-menu-icon"><EditIcon/></span>
                                    <span className="message-menu-label">Edit</span>
                                </button>
                            )}
                            <button type="button" role="menuitem" className="message-menu-item" onClick={() => {
                                navigator.clipboard?.writeText(postSummary(postMenu.post)).catch(() => {});
                                setPostMenu(null);
                            }}>
                                <span className="message-menu-icon"><CopyIcon/></span>
                                <span className="message-menu-label">Copy text</span>
                            </button>
                            {canRemove(postMenu.post) && !postMenu.post.failed && (
                                <button type="button" role="menuitem" className="message-menu-item is-danger is-strong" onClick={() => {
                                    setDeleting(postMenu.post);
                                    setPostMenu(null);
                                }}>
                                    <span className="message-menu-icon"><DeleteIcon/></span>
                                    <span className="message-menu-label">Delete for everyone</span>
                                </button>
                            )}
                        </div>
                    )}
                </Popover>

                {deleting && (
                    <div className="ch-confirm" role="alertdialog" aria-label="Delete the message">
                        <span>Delete for everyone?</span>
                        <button type="button" onClick={() => setDeleting(null)}>Cancel</button>
                        <button type="button" className="is-danger" onClick={() => {
                            removePost(deleting);
                            setDeleting(null);
                        }}>Delete</button>
                    </div>
                )}

                {error && <div className="ch-error"><InlineError message={error} onClose={() => setError(null)}/></div>}

                {canWrite ? (
                    <ChannelComposer
                        text={text}
                        setText={setText}
                        onSend={send}
                        onError={setError}
                        strip={editingPost
                            ? {icon: <EditIcon/>, title: "", text: "Editing post"}
                            : replyPost
                                ? {icon: <ReplyIcon/>, title: replyPost.author_name || "Post", text: postSummary(replyPost).slice(0, 80)}
                                : null}
                        onCancel={() => {
                            if (editingPost) {
                                setEditingPost(null);
                                setText("");
                            } else {
                                setReplyPost(null);
                            }
                        }}
                    />
                ) : channel ? (
                    <div className="ch-footer">
                        {isMember ? (
                            <button type="button" className={`ch-footer-btn is-quiet${channel.is_muted ? " is-off" : ""}`} onClick={toggleMute}>
                                {channel.is_muted ? <BellOnIcon/> : <BellOffIcon/>}
                                <span>{channel.is_muted ? "Unmute" : "Mute"}</span>
                            </button>
                        ) : (
                            <button type="button" className="ch-footer-btn is-primary" onClick={join}>
                                <JoinIcon/>
                                <span>{group ? "Join" : "Subscribe"}</span>
                            </button>
                        )}
                    </div>
                ) : null}
            </div>
        </Portal>
    );
}

// ---------------- раздел «Channels» в настройках ----------------

function ChannelRow({channel, onOpen}) {
    const last = channel.last_post;
    return (
        <button type="button" className="ch-row" onClick={() => onOpen(channel)}>
            <img src={channelAvatar(channel)} alt=""/>
            <span className="ch-row-text">
                <span className="ch-row-top">
                    <span className="ch-row-title">{channel.title}{channel.is_verified && <VerifiedBadge/>}</span>
                    <span className="ch-row-time">{timeLabel(last?.sent_at || 0)}</span>
                </span>
                <span className="ch-row-bottom">
                    <span className="ch-row-sub">
                        {last ? last.text.replace(/\s+/g, " ") : channel.is_member ? "No posts yet" : membersLabel(channel.members_count || 0, isGroup(channel))}
                    </span>
                    {channel.unread_count > 0 && (
                        <span className={`ch-badge${channel.is_muted ? " is-muted" : ""}`}>{channel.unread_count > 99 ? "99+" : channel.unread_count}</span>
                    )}
                </span>
            </span>
        </button>
    );
}

export default function ChannelsMenu() {
    const [mine, setMine] = useState(null);
    const [query, setQuery] = useState("");
    const [found, setFound] = useState(null);
    const [searching, setSearching] = useState(false);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(null); // канал, открытый на весь экран
    const [creating, setCreating] = useState(null); // "channel" | "group"
    const searchSeq = useRef(0);

    const reload = useCallback(async () => {
        try {
            const res = await request("channel-list");
            res.channels.forEach(rememberAvatar);
            setMine(res.channels);
            setError(null);
        } catch (e) {
            setError(e.message);
            setMine((prev) => prev || []);
        }
    }, []);

    useEffect(() => {
        reload();
    }, [reload]);

    // новые посты и смена списка каналов — подтягиваем список
    useEffect(() => {
        return onWS("event", (payload) => {
            const type = payload?.event_data?.type;
            if (type === "channel_post" || type === "channel_updated" || type === "channel_removed" || type === "channel_post_deleted") {
                reload();
            }
        });
    }, [reload]);

    // поиск с небольшой задержкой, чтобы не слать запрос на каждую букву
    useEffect(() => {
        const text = query.trim().replace(/^@+/, "");
        if (text.length < 2) {
            setFound(null);
            setSearching(false);
            return undefined;
        }
        setSearching(true);
        const seq = ++searchSeq.current;
        const timer = setTimeout(async () => {
            try {
                const res = await request("channel-search", {query: text});
                if (seq === searchSeq.current) setFound(res.channels);
            } catch (e) {
                if (seq === searchSeq.current) {
                    setFound([]);
                    setError(e.message);
                }
            } finally {
                if (seq === searchSeq.current) setSearching(false);
            }
        }, 280);
        return () => clearTimeout(timer);
    }, [query]);

    const closeView = useCallback(() => {
        setOpen(null);
        reload();
    }, [reload]);

    const searchMode = query.trim().replace(/^@+/, "").length >= 2;

    return (
        <div className="ch-menu-page">
            <button type="button" className="ch-create" onClick={() => setCreating("channel")}>
                <span className="ch-create-icon"><CampaignIcon/></span>
                <span className="ch-create-text">
                    <b>New channel</b>
                    <small>Post to everyone who subscribes</small>
                </span>
                <AddIcon/>
            </button>
            <button type="button" className="ch-create" onClick={() => setCreating("group")}>
                <span className="ch-create-icon"><GroupsIcon/></span>
                <span className="ch-create-text">
                    <b>New group</b>
                    <small>Everyone who joins can write</small>
                </span>
                <AddIcon/>
            </button>

            <div className="ch-search">
                <SearchIcon/>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a channel or group by name or @username"
                       autoCapitalize="none" autoCorrect="off" spellCheck={false}/>
                {query && <button type="button" aria-label="Clear" onClick={() => setQuery("")}><CloseIcon/></button>}
            </div>

            {error && <InlineError message={error} onClose={() => setError(null)}/>}

            {searchMode ? (
                <div className="ch-list">
                    {searching && !found && <div className="ch-hint">Searching…</div>}
                    {found && !found.length && !searching && <div className="ch-hint">Nothing found</div>}
                    {found && found.map((c) => <ChannelRow key={c.channel_id} channel={c} onOpen={setOpen}/>)}
                </div>
            ) : (
                <div className="ch-list">
                    {mine === null && <div className="ch-hint">Loading…</div>}
                    {mine && !mine.length && (
                        <div className="ch-empty">
                            <CampaignIcon/>
                            <b>No channels or groups yet</b>
                            <span>Create one, or find it above and join.</span>
                        </div>
                    )}
                    {mine && mine.map((c) => <ChannelRow key={c.channel_id} channel={c} onOpen={setOpen}/>)}
                </div>
            )}

            {creating && (
                <ChannelEditor
                    initialKind={creating}
                    onClose={() => setCreating(null)}
                    onSaved={(created) => {
                        setCreating(null);
                        reload();
                        setOpen(created);
                    }}
                />
            )}
            {open && (
                <ChannelView
                    key={open.channel_id}
                    channelId={open.channel_id}
                    initial={open}
                    onClose={closeView}
                    onChanged={() => {}}
                />
            )}
        </div>
    );
}
