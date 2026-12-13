import React from "react";
import CircularProgress from "@mui/material/CircularProgress";
import dbmgr from "../../utils/IDB";
import {avatarSrc} from "../../utils/Avatars";
import VerifiedBadge from "./VerifiedBadge";
import {EmojiText} from "../emoji/Emoji";
import {ChatListCallIcon} from "../CallRecordRow";

export const SEARCH_MIN_CHARS = 3;

function SearchGlyph({crossed = false}) {
    return (
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="2"/>
            <path d="M15 15l5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/>
            {crossed && (
                <path d="M8.3 8.3l4.4 4.4M12.7 8.3l-4.4 4.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
            )}
        </svg>
    );
}

// Набрано меньше трёх символов: сколько ещё осталось — точками.
export function SearchHint({typed = 0}) {
    const left = Math.max(0, SEARCH_MIN_CHARS - typed);
    return (
        <div className="search-state" role="status">
            <div className="search-state-icon"><SearchGlyph/></div>
            <div className="search-state-title">Keep typing</div>
            <div className="search-state-text">
                Enter at least {SEARCH_MIN_CHARS} characters
            </div>
            <div className="search-state-dots" aria-label={`${left} more`}>
                {Array.from({length: SEARCH_MIN_CHARS}, (_, i) => (
                    <span key={i} className={i < typed ? "is-filled" : undefined}/>
                ))}
            </div>
        </div>
    );
}

// Пока ищем: строка «Searching…» и заготовки строк выдачи с бегущим бликом,
// на их месте потом появятся найденные люди.
export function SearchLoading() {
    return (
        <div className="search-loading" role="status" aria-live="polite">
            <div className="search-loading-head">
                <CircularProgress size={16} thickness={5} className="search-loading-spinner"/>
                <span>Searching…</span>
            </div>
            {[0, 1, 2].map((i) => (
                <div key={i} className="search-skeleton" style={{animationDelay: `${i * 90}ms`}} aria-hidden="true">
                    <span className="search-skeleton-avatar"/>
                    <span className="search-skeleton-lines">
                        <span className="search-skeleton-line" style={{width: `${62 - i * 12}%`}}/>
                        <span className="search-skeleton-line is-short" style={{width: `${40 + i * 8}%`}}/>
                    </span>
                </div>
            ))}
        </div>
    );
}

export function SearchNotFound() {
    return (
        <div className="search-state is-empty" role="status">
            <div className="search-state-icon"><SearchGlyph crossed/></div>
            <div className="search-state-title">No results</div>
            <div className="search-state-text">
                Check the spelling or try something else.
            </div>
        </div>
    );
}

export function SearchResults({
                                  data,
                                  setSelectedChat,
                                  selectedChat,
                                  navigate,
                                  setCurrChatProfile,
                                  removeFromArray,
                                  isChatInUnread,
                                  processMessageToChatList,
                                  getLastMessage,
                                  setSearch,
                                  refreshing = false
                              }) {
    return (
        <div id="SearchData" className={refreshing ? "is-refreshing" : undefined} style={{width: "95%", margin: "auto", marginTop: "20px !important",}}>
            {/* уточняем запрос: прежняя выдача остаётся, сверху бежит тонкая полоска */}
            <div className="search-refresh-bar" aria-hidden="true"/>
            {Object.values(data).map((item, id) =>
                !item.is_hidden && !item.is_deleted ? (
                    <div key={item.id} className={`search-result-item${selectedChat === item.id ? " is-selected" : ""}`} style={{cursor: "pointer"}} onClick={
                        async (event) => {
                            // setSelectedChat(Object.keys(data).find(key => data[key] === item));
                            // window.history.replaceState(null, "", `/a/#${Object.keys(data).find(key => data[key] === item)}`);
                            const chatId = item.id; // вместо поиска ключа
                            // открываем чат вместе с id его переписки — сообщения
                            // подставятся сами, даже если ещё догружаются
                            setSelectedChat(chatId, item.chat_id);
                            removeFromArray(item.chat_id);
                            setSearch("");
                            setCurrChatProfile(item)
                            // setCurrChatProfile(item);
                            // await dbmgr('acc1', 'users', 'set', { key: Object.keys(data).find(key => data[key] === item), value: item });
                            await dbmgr('acc1', 'users', 'set', {key: item.id, value: item});
                            setTimeout(() => {
                                const chatContent = document.getElementById("ChatContent");
                                chatContent.scrollTop = chatContent.scrollHeight;
                            }, 100);
                        }}>
                        <div style={{display: "flex", alignItems: "center", gap: "15px"}}>
                            <img
                                src={avatarSrc(item)}
                                alt="UserPhoto"
                                className="user-avatar"
                            />
                            <div>
                                <h2 style={{margin: 0, fontSize: "1.2rem", color: "var(--fg-ink)"}}>
                                    <EmojiText text={item.is_saved_messages
                                        ? "Saved Messages"
                                        : `${item.first_name ?? ""} ${item.last_name || ""}`.trim()}/> {item['is_verified'] &&
                                    <VerifiedBadge/>}
                                </h2>
                                <p style={{color: "rgba(var(--fg-ink-rgb), 0.6)"}}><span className="chat-item-preview"><span><ChatListCallIcon message={getLastMessage(item.chat_id)}/>{processMessageToChatList(getLastMessage(item.chat_id), item.name, item.is_saved_messages)}</span></span> {isChatInUnread(item.chat_id) && <span className="unread-badge"></span>}</p>

                            </div>
                        </div>
                    </div>
                ) : null
            )}
        </div>
    );
}