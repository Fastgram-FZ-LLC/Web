import {openLinkCheck} from "./LinkCheckDialog";
import React, {useEffect, useRef, useState} from "react";
import Modal from "@mui/material/Modal";
import AlternateEmailIcon from "@mui/icons-material/AlternateEmailRounded";
import PhoneIcon from "@mui/icons-material/PhoneRounded";
import ChatIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import CopyIcon from "@mui/icons-material/ContentCopyRounded";
import CheckIcon from "@mui/icons-material/CheckRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import ShareIcon from "@mui/icons-material/ShareOutlined";
import CallIcon from "@mui/icons-material/CallOutlined";
import AddContactIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import EditIcon from "@mui/icons-material/EditOutlined";
import BlockIcon from "@mui/icons-material/BlockOutlined";
import RemoveContactIcon from "@mui/icons-material/PersonRemoveOutlined";
import LinkIcon from "@mui/icons-material/LinkRounded";
import DownloadIcon from "@mui/icons-material/DownloadRounded";
import OpenIcon from "@mui/icons-material/OpenInNewRounded";
import ShowInChatIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import VerifiedBadge from "./components/VerifiedBadge";
import {EmojiText} from "./emoji/Emoji";
import Popover from "@mui/material/Popover";
import {GalleryTile, PhotoViewer, downloadPhoto} from "./MessagePhotos";
import {avatarSrc, isDeletedChat} from "../utils/Avatars";
import "./css/profile-card.css";

const COPIED_MS = 1400;
const CLOSE_MS = 130; // = анимация закрытия в profile-card.css
const NAME_MAX = 64; // = CONTACT_NAME_MAX на сервере

function formatPhone(phone) {
    const value = String(phone || "").trim();
    if (!value) return "";
    return value.startsWith("+") ? value : `+${value}`;
}

export function profileName(profile) {
    if (!profile) return "Unknown User";
    if (profile.name) return profile.name;
    return `${profile.first_name ?? ""}${profile.last_name ? ` ${profile.last_name}` : ""}`.trim() || "Unknown User";
}

// Скопировать текст и на время показать «Copied».
function useCopied() {
    const [copied, setCopied] = useState(false);
    const timerRef = useRef(0);
    useEffect(() => () => clearTimeout(timerRef.current), []);
    const copy = (text) => {
        navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setCopied(false), COPIED_MS);
        }).catch(() => {});
    };
    return [copied, copy];
}

// Строка с данными: нажатие копирует значение.
function InfoRow({icon, label, value}) {
    const [copied, copy] = useCopied();
    return (
        <button type="button" className="profile-card-row" onClick={() => copy(value)} title={`Copy ${label.toLowerCase()}`}>
            <span className="profile-card-row-icon">{icon}</span>
            <span className="profile-card-row-text">
                <span className="profile-card-row-value">{value}</span>
                <span className="profile-card-row-label">{copied ? "Copied" : label}</span>
            </span>
            <span className={`profile-card-row-copy${copied ? " is-copied" : ""}`} aria-hidden="true">
                {copied ? <CheckIcon/> : <CopyIcon/>}
            </span>
        </button>
    );
}

// Строка-действие: иконка и надпись акцентного (или красного) цвета.
function ActionRow({icon, children, danger, ...props}) {
    return (
        <button type="button" className={`profile-card-action${danger ? " is-danger" : ""}`} {...props}>
            <span className="profile-card-row-icon">{icon}</span>
            <span>{children}</span>
        </button>
    );
}

// Имя для формы контакта: сохранённое имя контакта или имя из профиля.
function initialContactName(profile) {
    if (profile?.is_contact) {
        return {firstName: profile.contact_first_name ?? "", lastName: profile.contact_last_name ?? ""};
    }
    const name = profileName(profile);
    const space = name.indexOf(" ");
    return space === -1
        ? {firstName: name, lastName: ""}
        : {firstName: name.slice(0, space), lastName: name.slice(space + 1)};
}

// Вкладки «Photos» и «Links»: плитка фото и ссылок из переписки с собеседником.
// Берём то, что уже загружено; более старое догружается кнопкой.
export function SharedMedia({media, loading, onShowMessage}) {
    const photos = media?.photos ?? [];
    const links = media?.links ?? [];
    const [tab, setTab] = useState("photos");
    const [viewer, setViewer] = useState(null);
    const [ctx, setCtx] = useState(null); // меню по правому клику: {x, y, kind, item}
    const [copied, copy] = useCopied();
    const hoverRef = useRef({entered: false, timer: 0});
    const showPhotos = tab === "photos";
    const empty = showPhotos ? !photos.length : !links.length;
    useEffect(() => () => clearTimeout(hoverRef.current.timer), []);
    const openMenu = (e, kind, item) => {
        e.preventDefault();
        e.stopPropagation();
        hoverRef.current.entered = false;
        setCtx({x: e.clientX + 2, y: e.clientY - 6, kind, item});
    };
    const closeMenu = () => setCtx(null);
    const showInChat = (item) => {
        closeMenu();
        setViewer(null);
        onShowMessage?.(item.chatId ?? item.photoChatId, item.messageId);
    };
    const menuItem = (icon, label, onClick) => (
        <button type="button" role="menuitem" className="message-menu-item" onClick={onClick}>
            <span className="message-menu-icon">{icon}</span>
            <span className="message-menu-label">{label}</span>
        </button>
    );
    return (
        <div className="shared-media">
            <div className="shared-media-tabs" role="tablist">
                {[["photos", "Photos", photos.length], ["links", "Links", links.length]].map(([id, label, count]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id}
                            className={`shared-media-tab${tab === id ? " is-active" : ""}`} onClick={() => setTab(id)}>
                        {label}{count ? <span className="shared-media-count">{count}</span> : null}
                    </button>
                ))}
            </div>
            {showPhotos && photos.length > 0 && (
                <div className="shared-media-grid">
                    {photos.map((p, i) => (
                        <div key={`${p.messageId}:${p.index}`} onContextMenu={(e) => openMenu(e, "photo", p)}>
                            <GalleryTile photo={p.photo} chatId={p.chatId}
                                         messageId={p.messageId} index={p.index} onOpen={() => setViewer(i)}/>
                        </div>
                    ))}
                </div>
            )}
            {!showPhotos && links.length > 0 && (
                <div className="shared-media-links">
                    {links.map((l, i) => (
                        <a key={`${l.messageId}:${i}`} className="shared-link" href={l.href} target="_blank" rel="noopener noreferrer"
                           onContextMenu={(e) => openMenu(e, "link", l)}>
                            <span className="shared-link-icon"><LinkIcon/></span>
                            <span className="shared-link-text">
                                <span className="shared-link-host">{l.host}</span>
                                <span className="shared-link-url">{l.text}</span>
                            </span>
                        </a>
                    ))}
                </div>
            )}
            {loading && <p className="shared-media-empty is-loading">Loading…</p>}
            {empty && !loading && (
                <p className="shared-media-empty">{showPhotos ? "No photos yet" : "No links yet"}</p>
            )}
            {viewer != null && (
                <PhotoViewer photos={photos.map((p) => p.photo)} refs={photos} index={viewer}
                             onIndex={setViewer} onClose={() => setViewer(null)}
                             onShowMessage={(p) => showInChat(p)}/>
            )}
            <Popover
                open={Boolean(ctx)}
                onClose={closeMenu}
                anchorReference="anchorPosition"
                anchorPosition={ctx ? {top: ctx.y, left: ctx.x} : undefined}
                className="message-menu-popper shared-media-popper"
                transitionDuration={140}
                onContextMenu={(e) => { e.preventDefault(); closeMenu(); }}
                PaperProps={{
                    className: "message-menu-paper shared-media-menu",
                    // курсор побывал на меню и ушёл — закрываем
                    onMouseEnter: () => { hoverRef.current.entered = true; clearTimeout(hoverRef.current.timer); },
                    onMouseLeave: () => {
                        if (!hoverRef.current.entered) return;
                        clearTimeout(hoverRef.current.timer);
                        hoverRef.current.timer = setTimeout(closeMenu, 180);
                    },
                }}
            >
                {ctx && (
                    <div className="message-menu" role="menu">
                        {ctx.kind === "photo" ? (
                            <>
                                {menuItem(<OpenIcon/>, "Open", () => { setViewer(photos.indexOf(ctx.item)); closeMenu(); })}
                                {menuItem(<DownloadIcon/>, "Download", () => { downloadPhoto(ctx.item.photo, ctx.item); closeMenu(); })}
                            </>
                        ) : (
                            <>
                                {menuItem(<OpenIcon/>, "Open link", () => { openLinkCheck(ctx.item.href); closeMenu(); })}
                                {menuItem(copied ? <CheckIcon/> : <CopyIcon/>, copied ? "Copied" : "Copy link", () => { copy(ctx.item.href); setTimeout(closeMenu, 450); })}
                            </>
                        )}
                        {menuItem(<ShowInChatIcon/>, "Show in chat", () => showInChat(ctx.item))}
                    </div>
                )}
            </Popover>
        </div>
    );
}

// Карточка собеседника — модальное окно как «User Info» в Telegram: данные,
// действия (написать, позвонить, контакт, поделиться) и блокировка.
// Закрывается кликом по фону, Esc или крестиком. Внутри два доп. экрана:
// форма контакта и подтверждение блокировки.
export default function ProfileCard({
    open, onClose, profile, statusText, statusClass, onMessage,
    canManage, onCall, onSetBlocked, onSaveContact,
    isSelf = false, // своя карточка: без звонка и «написать»
    media = null, mediaLoading = false, onShowMessage, // фото и ссылки из переписки
}) {
    // окно остаётся на экране, пока доигрывает анимация закрытия
    const [mounted, setMounted] = useState(open);
    const afterCloseRef = useRef(null);
    const [view, setView] = useState("main"); // main | contact | block
    const [form, setForm] = useState({firstName: "", lastName: ""});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [shared, copyContact] = useCopied();

    useEffect(() => {
        if (open) {
            setMounted(true);
            setView("main");
            setBusy(false);
            setError("");
            return undefined;
        }
        if (!mounted) return undefined;
        const timer = setTimeout(() => {
            setMounted(false);
            const next = afterCloseRef.current;
            afterCloseRef.current = null;
            next?.();
        }, CLOSE_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const username = String(profile?.username || "").trim();
    const phone = formatPhone(profile?.phone_number);
    const name = profileName(profile);
    const isContact = Boolean(profile?.is_contact);
    const isBlocked = Boolean(profile?.is_blocked);
    // служебные аккаунты нельзя ни заблокировать, ни записать в контакты
    const deleted = isDeletedChat(profile);
    const canBlock = canManage && !profile?.is_service_account && !deleted;
    const canContact = canBlock;

    // закрыть окно и потом сделать next (фокус в поле ввода, звонок)
    const closeThen = (next) => {
        afterCloseRef.current = next ?? null;
        onClose();
    };

    const go = (next) => {
        setError("");
        setBusy(false);
        setView(next);
    };

    // запрос к серверу из карточки: ждём, показываем ошибку, по успеху — назад
    const run = async (action) => {
        setBusy(true);
        setError("");
        try {
            await action();
            go("main");
        } catch (e) {
            setBusy(false);
            setError(e?.message === "No chat" ? "Open the chat first" : (e?.message || "Something went wrong"));
        }
    };

    const openContactForm = () => {
        setForm(initialContactName(profile));
        go("contact");
    };

    const submitContact = (e) => {
        e.preventDefault();
        const firstName = form.firstName.trim();
        if (!firstName) {
            setError("First name is required");
            return;
        }
        run(() => onSaveContact({firstName, lastName: form.lastName.trim()}));
    };

    const shareContact = () => copyContact([name, phone, username ? `@${username}` : ""].filter(Boolean).join("\n"));

    const title = view === "contact" ? (isContact ? "Edit Contact" : "New Contact")
        : view === "block" ? (isBlocked ? "Unblock User" : "Block User")
            : "User Info";

    return (
        <Modal
            open={mounted}
            onClose={onClose}
            hideBackdrop
            disableRestoreFocus={Boolean(afterCloseRef.current)}
            disableEnforceFocus={!open}
            className="profile-modal-root"
        >
            <div className={`profile-modal ${open ? "is-in" : "is-out"}`}>
                <div className="profile-modal-backdrop" onClick={onClose} aria-hidden="true"/>
                <div className="profile-card-drop">
                    <div className="profile-card" role="dialog" aria-modal="true" aria-labelledby="ProfileCardTitle">
                        <div className="profile-card-bar">
                            <span className="profile-card-title" id="ProfileCardTitle">{title}</span>
                            <div className="profile-card-bar-buttons">
                                {view === "main" && !isSelf && !deleted && (
                                    <button
                                        type="button"
                                        className="profile-card-close"
                                        onClick={() => closeThen(onCall)}
                                        aria-label="Call"
                                        title="Call"
                                    >
                                        <CallIcon/>
                                    </button>
                                )}
                                <button type="button" className="profile-card-close" onClick={onClose} aria-label="Close">
                                    <CloseIcon/>
                                </button>
                            </div>
                        </div>

                        <div className="profile-card-head">
                            <img className="profile-card-avatar" src={avatarSrc(profile)} alt=""/>
                            <div className="profile-card-head-text">
                                <div className="profile-card-name">
                                    <EmojiText text={name}/>
                                    {profile?.is_verified && <> <VerifiedBadge/></>}
                                </div>
                                {(isBlocked || statusText) && (
                                    <div className={`profile-card-status${statusClass ? ` ${statusClass}` : ""}`}>
                                        {isBlocked ? "Blocked" : statusText}
                                    </div>
                                )}
                            </div>
                        </div>

                        {view === "main" && (
                            <div className="profile-card-view" key="main">
                                {(username || phone) && (
                                    <>
                                        <div className="profile-card-sep"/>
                                        <div className="profile-card-group">
                                            {phone && <InfoRow icon={<PhoneIcon/>} label="Mobile" value={phone}/>}
                                            {username && (
                                                <InfoRow icon={<AlternateEmailIcon/>} label="Username" value={`@${username}`}/>
                                            )}
                                        </div>
                                    </>
                                )}

                                <div className="profile-card-sep"/>
                                <div className="profile-card-group">
                                    {/* курсор в поле — когда окно уже закрылось */}
                                    {!isSelf && (
                                        <ActionRow icon={<ChatIcon/>} autoFocus onClick={() => closeThen(onMessage)}>
                                            Send Message
                                        </ActionRow>
                                    )}
                                    {canContact && (
                                        <ActionRow icon={isContact ? <EditIcon/> : <AddContactIcon/>} onClick={openContactForm}>
                                            {isContact ? "Edit Contact" : "Add to Contacts"}
                                        </ActionRow>
                                    )}
                                    {(phone || username) && (
                                        <ActionRow icon={shared ? <CheckIcon/> : <ShareIcon/>} onClick={shareContact}>
                                            {shared ? "Contact copied" : "Share Contact"}
                                        </ActionRow>
                                    )}
                                </div>

                                {media && (
                                    <>
                                        <div className="profile-card-sep"/>
                                        <SharedMedia media={media} loading={mediaLoading}
                                                 onShowMessage={(chatId, messageId) => closeThen(() => onShowMessage?.(messageId))}/>
                                    </>
                                )}

                                {canBlock && (
                                    <>
                                        <div className="profile-card-sep"/>
                                        <div className="profile-card-group">
                                            <ActionRow icon={<BlockIcon/>} danger={!isBlocked} onClick={() => go("block")}>
                                                {isBlocked ? "Unblock User" : "Block User"}
                                            </ActionRow>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}

                        {view === "contact" && (
                            <form className="profile-card-view profile-card-form" key="contact" onSubmit={submitContact}>
                                <div className="profile-card-sep"/>
                                <div className="profile-card-fields">
                                    <label className="profile-card-field">
                                        <input
                                            type="text"
                                            value={form.firstName}
                                            maxLength={NAME_MAX}
                                            placeholder=" "
                                            autoFocus
                                            onChange={(e) => setForm((f) => ({...f, firstName: e.target.value}))}
                                        />
                                        <span>First name (required)</span>
                                    </label>
                                    <label className="profile-card-field">
                                        <input
                                            type="text"
                                            value={form.lastName}
                                            maxLength={NAME_MAX}
                                            placeholder=" "
                                            onChange={(e) => setForm((f) => ({...f, lastName: e.target.value}))}
                                        />
                                        <span>Last name (optional)</span>
                                    </label>
                                    <p className="profile-card-note">
                                        Only you will see this name — in your chat list and in this chat.
                                    </p>
                                    {error && <p className="profile-card-error" role="alert">{error}</p>}
                                </div>
                                {isContact && (
                                    <>
                                        <div className="profile-card-sep"/>
                                        <div className="profile-card-group">
                                            <ActionRow
                                                icon={<RemoveContactIcon/>}
                                                danger
                                                disabled={busy}
                                                onClick={() => run(() => onSaveContact(null))}
                                            >
                                                Delete Contact
                                            </ActionRow>
                                        </div>
                                    </>
                                )}
                                <div className="profile-card-buttons">
                                    <button type="button" className="profile-card-btn" disabled={busy} onClick={() => go("main")}>
                                        Cancel
                                    </button>
                                    <button type="submit" className="profile-card-btn is-primary" disabled={busy}>
                                        {busy ? "Saving…" : isContact ? "Save" : "Add"}
                                    </button>
                                </div>
                            </form>
                        )}

                        {view === "block" && (
                            <div className="profile-card-view" key="block">
                                <div className="profile-card-sep"/>
                                <div className="profile-card-fields">
                                    <p className="profile-card-confirm">
                                        {isBlocked
                                            ? <>Unblock <b><EmojiText text={name}/></b>? You will be able to message each other again.</>
                                            : <>Block <b><EmojiText text={name}/></b>? You won't be able to message each other and they won't see when you're online.</>}
                                    </p>
                                    {error && <p className="profile-card-error" role="alert">{error}</p>}
                                </div>
                                <div className="profile-card-buttons">
                                    <button type="button" className="profile-card-btn" disabled={busy} onClick={() => go("main")}>
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        className={`profile-card-btn ${isBlocked ? "is-primary" : "is-danger"}`}
                                        disabled={busy}
                                        autoFocus
                                        onClick={() => run(() => onSetBlocked(!isBlocked))}
                                    >
                                        {busy ? "…" : isBlocked ? "Unblock" : "Block"}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
}
