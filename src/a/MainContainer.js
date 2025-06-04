import "./css/main-container.css";
import {useState, useEffect} from "react";
import {Rnd} from "react-rnd";
import MenuIcon from "@mui/icons-material/Menu";
import IconButton from "@mui/material/IconButton";
import SearchIcon from "@mui/icons-material/Search";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import ProfileMenu from "./ProfileMenu";
import {getTimeOfDay} from "../utils/TimeMgr";
import {debounce} from "lodash";
import {decrypt, encrypt, loadKey} from "./FGProto";
import CircularProgress from '@mui/material/CircularProgress';


export default function MainContainer({socket, KEYS}) {
    const [openUserMenu, setOpenUserMenu] = useState(false);
    const usr_name = JSON.parse(localStorage.getItem("DC1-USR-ACC"))["first_name"];
    const [search, setSearch] = useState(undefined);
    const [searchData, setSearchData] = useState(null);
    const [searchIsLoading, setSearchIsLoading] = useState(false);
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

    const debouncedSearch = debounce((value, socket, setSearchData, setSearchIsLoading) => {
        if (value.trimEnd().length >= 3) {
            // <--- ДОЖИДАЕМСЯ LOADING
            sendSearchQuery(value, socket, setSearchData, setSearchIsLoading);
        }
        if (value.trimEnd().length === 0) {
            setSearchData(null); // очищаем
        }
    }, 700);


    return (
        <div id="main-container">
            {(showSidebar || window.innerWidth > 768) && (
                <Rnd
                    minWidth={window.innerWidth * 0.3}
                    maxWidth={window.innerWidth * 0.4}
                    size={{width: size.width, height: size.height}}
                    onResizeStop={(e, dir, ref) => {
                        setSize({
                            width: ref.offsetWidth,
                            height: ref.offsetHeight,
                        });
                    }}
                    enableResizing={false}
                    disableDragging
                    style={{backgroundColor: "transparent"}}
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
                                <MenuIcon id="MenuIcon"/>
                            </IconButton>

                            <TextField
                                placeholder="Search chats or users"
                                variant="standard"
                                id="ChatSearch"
                                value={search}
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
                                onChange={(event) => {
                                    if (event.target.value.length > 2) {
                                        setSearchIsLoading(true);
                                    }
                                    setSearch(event.target.value);
                                    debouncedSearch(event.target.value, socket, setSearchData, setSearchIsLoading);
                                    console.log(JSON.stringify(searchData));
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
                                    {search.trim().length > 0 && search.trim().length < 3 ? (
                                        <div style={{
                                            // backgroundColor: "#2c2f33",
                                            backgroundColor: "#39395a",
                                            color: "#ffffff",
                                            borderRadius: "10px",
                                            padding: "20px",
                                            maxWidth: "400px",
                                            margin: "20px auto",
                                            textAlign: "center",
                                            boxShadow: "0 4px 10px rgba(0, 0, 0, 0.3)"
                                        }}>
                                            <div style={{ fontSize: "40px", marginBottom: "10px" }}>🔍</div>
                                            <h2 style={{ color: "#ff4c4c", margin: "0 0 10px 0" }}>Search</h2>
                                            <p style={{ color: "#aaaaaa", margin: 0 }}>To start searching, you need to write at least 3 characters.</p>
                                        </div>
                                    ) : search.trim().length >= 3 ? (
                                        searchIsLoading ? (
                                            <>
                                                <div
                                                    id="SearchLoading"
                                                    style={{
                                                        display: "flex",
                                                        flexDirection: "column",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        height: "30vh",
                                                        userSelect: "none",
                                                        backgroundColor: "#39395a",
                                                        color: "#ffffff",
                                                        borderRadius: "10px",
                                                        padding: "20px",
                                                        maxWidth: "400px",
                                                        margin: "20px auto",
                                                        textAlign: "center",
                                                        boxShadow: "0 4px 10px rgba(0, 0, 0, 0.3)"
                                                    }}
                                                >
                                                    <CircularProgress
                                                        size={60}
                                                        style={{
                                                            color: "#00bcd4",
                                                        }}
                                                    />
                                                    <h2
                                                        style={{
                                                            marginTop: "16px",
                                                            fontWeight: "600",
                                                            fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                                                            letterSpacing: "0.05em",
                                                        }}
                                                    >
                                                        Searching...
                                                    </h2>
                                                </div>
                                            </>

                                        ) : searchData ? (
                                            searchData.is_ok && Object.keys(searchData['data']).length > 0 ? (
                                                <div id='SearchData' style={{
                                                    marginTop: "10px",
                                                    width: "95%",
                                                    marginLeft: "auto",
                                                    marginRight: "auto",
                                                }}>
                                                    {Object.values(searchData['data']).map((item, id) => !item.is_hidden && !item.is_deleted ? (
                                                        <div key={id} style={{
                                                            display: "flex",
                                                            flexDirection: "column",
                                                            padding: "10px 20px",
                                                            backgroundColor: "#39395a",
                                                            borderRadius: "10px",
                                                            marginBottom: "15px",
                                                            boxShadow: "0 4px 10px rgba(0, 0, 0, 0.3)"
                                                        }}>
                                                            <div style={{
                                                                display: "flex",
                                                                alignItems: "center",
                                                                gap: "15px"
                                                            }}>
                                                                <img
                                                                    src="https://192.168.0.111:3000/DefaultUser.png"
                                                                    alt="DefaultUserPhoto"
                                                                    style={{
                                                                        width: "60px",
                                                                        height: "60px",
                                                                        borderRadius: "50%",
                                                                        objectFit: "cover",
                                                                        border: "2px solid #fff",
                                                                        backgroundColor: "#ffffff"
                                                                    }}
                                                                />
                                                                <div>
                                                                    <h2 style={{
                                                                        margin: 0,
                                                                        fontSize: "1.2rem",
                                                                        color: "#ffffff"
                                                                    }}>
                                                                        {item.first_name} {item.last_name ? item.last_name : null}
                                                                    </h2>
                                                                     <p style={{ color: "#aaa" }}>MESSAGE</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ) : null
                                                    )}

                                                </div>
                                            ) : (
                                                <>
                                                    <div style={{
                                                        // backgroundColor: "#2c2f33",
                                                        backgroundColor: "#39395a",
                                                        color: "#ffffff",
                                                        borderRadius: "10px",
                                                        padding: "20px",
                                                        maxWidth: "400px",
                                                        margin: "20px auto",
                                                        textAlign: "center",
                                                        boxShadow: "0 4px 10px rgba(0, 0, 0, 0.3)"
                                                    }}>
                                                        <div style={{ fontSize: "40px", marginBottom: "10px" }}>🔍</div>
                                                        <h2 style={{ color: "#ff4c4c", margin: "0 0 10px 0" }}>Not found</h2>
                                                        <p style={{ color: "#aaaaaa", margin: 0 }}>Try changing your request or formulating it differently.</p>
                                                    </div>

                                                </>
                                            )
                                        ) : null
                                    ) : null}
                                </>
                            ) : (
                                <>
                                    {["Chat 1", "Chat 2", "Chat 3"].map((chatName) => (
                                        <button
                                            key={chatName}
                                            className="chat-list-item"
                                            onClick={() => handleChatSelect(chatName)}
                                        >
                                            {chatName}
                                        </button>
                                    ))}
                                </>
                            )}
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
                        <StartNewChatSign/>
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

export function sendSearchQuery(query, socket, setSearchData, setSearchIsLoading) {
    if (query.trim().length >= 3) {
        setSearchIsLoading(true);
        loadKey()
            .then(key => encrypt(JSON.stringify({
                type: "search",
                query: query.trim(),
                token: localStorage.getItem("DC1-DEVICE-TOKEN")
            }), key))
            .then(encryptedData => {
                socket.send(encryptedData);
            });

        socket.onmessage = async (event) => {
            const arrayBuffer = await event.data.arrayBuffer();
            const encryptedData = new Uint8Array(arrayBuffer);
            let decrypted = await decrypt(encryptedData, await loadKey(localStorage.getItem("DC1-DEVICE-TOKEN")));
            try {

                decrypted = JSON.parse(decrypted);
                if (decrypted['is_ok']) {
                    console.warn({is_ok: true, data: decrypted['items']})
                    setSearchData({is_ok: true, data: decrypted['items']});
                } else {
                    console.warn({is_ok: false, data: decrypted['items']})

                    setSearchData({is_ok: false, data: decrypted['error']});
                }

            } catch (e) {
                console.error(e);
                socket.close();

            }
            setSearchIsLoading(false);
        };
    } else {
        // setSearchData({is_ok: false, data: "Enter at least 3 characters to start search"});
    }
}