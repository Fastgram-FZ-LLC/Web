import "./css/main-container.css";
import { useState, useEffect } from "react";
import { Rnd } from "react-rnd";
import MenuIcon from "@mui/icons-material/Menu";
import IconButton from "@mui/material/IconButton";
import SearchIcon from "@mui/icons-material/Search";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import ProfileMenu from "./ProfileMenu";
import { getTimeOfDay } from "../utils/TimeMgr";

export default function MainContainer({ socket, KEYS }) {
    const [openUserMenu, setOpenUserMenu] = useState(false);
    const usr_name = JSON.parse(localStorage.getItem("DC1-USR-ACC"))["first_name"];

    const [size, setSize] = useState({
        width: window.innerWidth * 0.3,
        height: window.innerHeight,
    });

    // Добавляем выбранный чат
    const [selectedChat, setSelectedChat] = useState(null);

    // Для мобильного экрана — показывать ли сайдбар
    const [showSidebar, setShowSidebar] = useState(true);

    useEffect(() => {
        const onResize = () => {
            setSize({
                width: window.innerWidth * 0.3,
                height: window.innerHeight,
            });
            if (window.innerWidth > 768) {
                setShowSidebar(true);
            }
        };
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    // Функция выбора чата
    function handleChatSelect(chat) {
        setSelectedChat(chat);
        if (window.innerWidth <= 768) {
            setShowSidebar(false); // скрываем сайдбар на мобилках при выборе чата
        }
    }

    // Кнопка для показа сайдбара на мобилках
    function handleShowSidebar() {
        setShowSidebar(true);
        setSelectedChat(null);
    }

    return (
        <div id="main-container">
            {(showSidebar || window.innerWidth > 768) && (
                <Rnd
                    minWidth={window.innerWidth * 0.3}
                    maxWidth={window.innerWidth * 0.4}
                    size={{ width: size.width, height: size.height }}
                    onResizeStop={(e, dir, ref) => {
                        setSize({
                            width: ref.offsetWidth,
                            height: ref.offsetHeight,
                        });
                    }}
                    enableResizing={false}
                    disableDragging
                    style={{ backgroundColor: "transparent" }}
                    className="sidebar-rnd"
                >
                    <div id="LeftSideBar">
                        <div id="LeftSideBarHead">
                            <ProfileMenu
                                title={`Good ${getTimeOfDay()}, ${usr_name}!`}
                                openUserMenu={openUserMenu}
                                setOpenUserMenu={setOpenUserMenu}
                                socket={socket}
                                KEYS={KEYS}
                            />
                            <IconButton
                                id="MenuButton"
                                onClick={(event) => {
                                    setOpenUserMenu(!openUserMenu);
                                }}
                            >
                                <MenuIcon id="MenuIcon" />
                            </IconButton>

                            <TextField
                                placeholder="Search chats or users"
                                variant="standard"
                                id="ChatSearch"
                                sx={{
                                    input: {
                                        color: "white",
                                    },
                                    "& .MuiInput-underline:before": {
                                        borderBottomColor: "white",
                                    },
                                    "&:hover .MuiInput-underline:before": {
                                        borderBottomColor: "white !important",
                                    },
                                    "& .MuiInput-underline:after": {
                                        borderBottomColor: "white",
                                    },
                                    "& .MuiSvgIcon-root": {
                                        color: "white",
                                    },
                                    alignSelf: "center",
                                }}
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchIcon />
                                        </InputAdornment>
                                    ),
                                }}
                            />
                        </div>
                        <div id="ChatList">
                            {/* Тут должен быть список чатов, пример: */}
                            {["Chat 1", "Chat 2", "Chat 3"].map((chatName) => (
                                <button
                                    key={chatName}
                                    className="chat-list-item"
                                    onClick={() => handleChatSelect(chatName)}
                                >
                                    {chatName}
                                </button>
                            ))}
                        </div>
                    </div>
                </Rnd>
            )}

            <div
                id="ChatContainer"
                className={showSidebar ? "chat-hidden-mobile" : ""}
                style={{
                    marginLeft:
                        window.innerWidth > 768 && showSidebar ? size.width : 0,
                    width:
                        window.innerWidth > 768
                            ? `calc(100vw - ${size.width}px)`
                            : "100vw",
                }}
            >
                <div id="ChatHead">
                    {window.innerWidth <= 768 && !showSidebar && (
                        <IconButton onClick={handleShowSidebar} aria-label="Back to chat list">
                            ← Back
                        </IconButton>
                    )}
                </div>
                <div id="ChatContent">
                    {selectedChat ? (
                        <div>
                            {/* Здесь рендерим содержимое выбранного чата */}
                            <h2>{selectedChat}</h2>
                            <p>Здесь будет содержимое чата...</p>
                        </div>
                    ) : (
                        <StartNewChatSign />
                    )}
                </div>
                <div id="ChatFooter"></div>
            </div>
        </div>
    );
}

export function StartNewChatSign() {
    return (
        <span id="StartNewChatSign">Select a chat to start a conversation</span>
    );
}
