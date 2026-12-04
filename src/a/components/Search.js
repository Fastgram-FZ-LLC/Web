import React from "react";
import CircularProgress from "@mui/material/CircularProgress";
import dbmgr from "../../utils/IDB";
import {avatarSrc} from "../../utils/Avatars";
import VerifiedBadge from "./VerifiedBadge";
import {EmojiText} from "../emoji/Emoji";

export function SearchHint() {
    return (
        <div className="search-info-block" style={{
            marginTop: "20px"
        }}>
            <div style={{fontSize: "40px", marginBottom: "10px"}}>🔍</div>
            <h2 style={{color: "#ff4c4c"}}>Search</h2>
            <p style={{color: "#aaaaaa"}}>To start searching, you need to write at least 3 characters.</p>
        </div>
    );
}

export function SearchLoading() {
    return (
        <div className="search-info-block" style={{height: "30vh", marginTop: "20px"}}>
            <CircularProgress size={60} style={{color: "#00bcd4"}}/>
            <h2 style={{marginTop: "16px"}}>Searching...</h2>
        </div>
    );
}

export function SearchNotFound() {
    return (
        <div className="search-info-block" style={{
            marginTop: "20px"
        }}>
            <div style={{fontSize: "40px", marginBottom: "10px"}}>🔍</div>
            <h2 style={{color: "#ff4c4c"}}>Not found</h2>
            <p style={{color: "#aaaaaa"}}>Try changing your request or formulating it differently.</p>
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
                                  setSearch
                              }) {
    return (
        <div id="SearchData" style={{width: "95%", margin: "auto", marginTop: "20px !important",}}>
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
                                <h2 style={{margin: 0, fontSize: "1.2rem", color: "#ffffff"}}>
                                    <EmojiText text={`${item.first_name ?? ""} ${item.last_name || ""}`.trim()}/> {item['is_verified'] &&
                                    <VerifiedBadge/>}
                                </h2>
                                <p style={{color: "#aaa"}}><EmojiText text={processMessageToChatList(getLastMessage(item.chat_id), item.name)}/> {isChatInUnread(item.chat_id) && <span className="unread-badge"></span>}</p>

                            </div>
                        </div>
                    </div>
                ) : null
            )}
        </div>
    );
}