import React from "react";
import CircularProgress from "@mui/material/CircularProgress";
import dbmgr from "../../utils/IDB";

export function SearchHint() {
    return (
        <div className="search-info-block" style={{
            marginTop: "20px"
        }}>
            <div style={{ fontSize: "40px", marginBottom: "10px" }}>🔍</div>
            <h2 style={{ color: "#ff4c4c" }}>Search</h2>
            <p style={{ color: "#aaaaaa" }}>To start searching, you need to write at least 3 characters.</p>
        </div>
    );
}

export function SearchLoading() {
    return (
        <div className="search-info-block" style={{ height: "30vh", marginTop: "20px" }}>
            <CircularProgress size={60} style={{ color: "#00bcd4" }} />
            <h2 style={{ marginTop: "16px" }}>Searching...</h2>
        </div>
    );
}

export function SearchNotFound() {
    return (
        <div className="search-info-block" style={{
            marginTop: "20px"
        }}>
            <div style={{ fontSize: "40px", marginBottom: "10px" }}>🔍</div>
            <h2 style={{ color: "#ff4c4c" }}>Not found</h2>
            <p style={{ color: "#aaaaaa" }}>Try changing your request or formulating it differently.</p>
        </div>
    );
}

export function SearchResults({ data, setSelectedChat, selectedChat, navigate, setCurrChatProfile }) {
    return (
        <div id="SearchData" style={{  width: "95%", margin: "auto", marginTop: "20px !important", }}>
            {Object.values(data).map((item, id) =>
                !item.is_hidden && !item.is_deleted ? (
                    <div key={id} className="search-result-item" style={selectedChat === Object.keys(data).find(key => data[key] === item) ? {backgroundColor: "grey", cursor: "pointer"} : {cursor: "pointer", backgroundColor: "#39395a"}} onClick={
                        async (event) => {
                            setSelectedChat(Object.keys(data).find(key => data[key] === item));
                            window.history.replaceState(null, "", `/a/#${Object.keys(data).find(key => data[key] === item)}`);
                            // setCurrChatProfile(item);
                            await dbmgr('acc1', 'users', 'set', { key: Object.keys(data).find(key => data[key] === item), value: item });
                        }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                            <img
                                src="https://192.168.0.111:3000/DefaultUser.png"
                                alt="DefaultUserPhoto"
                                className="user-avatar"
                            />
                            <div>
                                <h2 style={{ margin: 0, fontSize: "1.2rem", color: "#ffffff" }}>
                                    {item.first_name} {item.last_name || ""}
                                </h2>
                                <p style={{ color: "#aaa" }}>MESSAGE</p>
                            </div>
                        </div>
                    </div>
                ) : null
            )}
        </div>
    );
}