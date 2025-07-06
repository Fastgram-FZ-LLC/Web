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
import {Fade} from '@mui/material';


export default function MainContainer({socket, KEYS}) {
    const [openUserMenu, setOpenUserMenu] = useState(false);
    const usr_name = JSON.parse(localStorage.getItem("DC1-USR-ACC"))["first_name"];
    const [search, setSearch] = useState(undefined);
    const [searchData, setSearchData] = useState(null);
    const [searchIsLoading, setSearchIsLoading] = useState(false);
    const [selectedChat, setSelectedChat] = useState(null);
    const [showSidebar, setShowSidebar] = useState(true);
    const navigate = useNavigate();
    const [currChatProfile, setCurrChatProfile] = useState(null);
    const [message, setMessage] = useState("");
    const [isMessageSent, setIsMessageSent] = useState(false);
    const [currChatMessages, setCurrChatMessages] = useState([]);
    const [userChats, setUserChats] = useState([]);
    const [size, setSize] = useState({
        width: window.innerWidth * 0.3,
        height: window.innerHeight,
    });

    console.warn(JSON.parse(localStorage.getItem("DC1-USR-ACC")));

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

    if (window.location.hash && !selectedChat) {
        setSelectedChat(window.location.hash.split("#")[1]);
    }

    useEffect(() => {
        async function fetchProfile() {
            if (selectedChat && !currChatProfile) {
                const profile = await dbmgr("acc1", "users", "get", {key: selectedChat});
                setCurrChatProfile(profile);
            }
        }

        fetchProfile();
    }, [selectedChat, currChatProfile]);

    function sendMessage(event, socket) {
        if (message.trim().length > 0) {
alert(parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))['id']))
            loadKey()
                .then(key => encrypt(JSON.stringify({
                    type: "send-message",
                    message: {
                        text: message,
                        from_user: {
                            id: parseInt(JSON.parse(localStorage.getItem("DC1-USR-ACC"))['id'])
                        },
                        chat: {
                            id: parseInt(selectedChat)
                        },
                        is_deleted: false,
                        datetime: Math.floor(new Date().getTime() / 1000)
                    },
                    token: localStorage.getItem("DC1-DEVICE-TOKEN")
                }), key))
                .then(encryptedData => {
                    socket.send(encryptedData);
                });

        }
    }
    socket.onmessage = async (event) => {
        const arrayBuffer = await event.data.arrayBuffer();
        const encryptedData = new Uint8Array(arrayBuffer);
        let decrypted = await decrypt(encryptedData, KEYS['key']);
        try {

            decrypted = JSON.parse(decrypted);
            if (decrypted['is_ok']) {
                if (decrypted['is_message_sent']) {
                    setIsMessageSent(true);
                    setCurrChatMessages([currChatMessages, decrypted['message']]);
                }
            } else {

            }

        } catch (e) {
            console.error(e);
            socket.close();

        }


    };


    useEffect(() => {
        loadKey()
            .then(key => encrypt(JSON.stringify({
                type: "get-chats",
                token: localStorage.getItem("DC1-DEVICE-TOKEN")
            }), key))
            .then(encryptedData => {
                socket.send(encryptedData);
            });

        socket.onmessage = async (event) => {
            const arrayBuffer = await event.data.arrayBuffer();
            const encryptedData = new Uint8Array(arrayBuffer);
            let decrypted = await decrypt(encryptedData, KEYS['key']);
            try {

                decrypted = JSON.parse(decrypted);
                if (decrypted['is_ok']) {
                    alert(JSON.stringify(decrypted));
                } else {

                }

            } catch (e) {
                console.error(e);
                socket.close();

            }


        };
    }, []);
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
                                    {search.trim().length < 3 ? (
                                        <SearchHint/>
                                    ) : searchIsLoading ? (
                                        <SearchLoading/>
                                    ) : searchData?.is_ok && Object.keys(searchData.data).length > 0 ? (
                                        <SearchResults data={searchData.data} setSelectedChat={setSelectedChat}
                                                       selectedChat={selectedChat} navigate={navigate}
                                                       setCurrChatProfile={setCurrChatProfile}/>
                                    ) : (
                                        <SearchNotFound/>
                                    )}
                                </>
                            ) : (
                                ["Chat 1", "Chat 2", "Chat 3"].map((chatName) => (
                                    <button
                                        key={chatName}
                                        className="chat-list-item"
                                        onClick={() => handleChatSelect(chatName)}
                                    >
                                        {chatName}
                                    </button>
                                ))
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
                {selectedChat && window.location.hash && window.location.hash === "#" + selectedChat ? (
                    <>
                        <div id="ChatHead">
                            {window.innerWidth <= 768 && !showSidebar && (
                                <IconButton onClick={handleShowSidebar} aria-label="Back to chat list">
                                    ← Back
                                </IconButton>
                            )}
                            <div id='AvatarContainer'>
                                <img
                                    src="https://192.168.0.111:3000/DefaultUser.png"
                                    alt="DefaultUserPhoto"
                                    className="user-avatar"
                                />
                            </div>
                            <div id="ChatInfoContainer">
                                <h1 id="ChatTitle">
                                    {currChatProfile
                                        ? `${currChatProfile.first_name}${currChatProfile.last_name ? ' ' + currChatProfile.last_name : ''}`
                                        : 'Unknown User'}
                                </h1>
                                <span id="ChatStatus">
    {currChatProfile?.status ?? 'Offline'}
  </span>
                            </div>

                            <div id='RightChatMenu'>
                                <NotificationIcon id='ChatHeadIcon' fontSize="large"/>
                                <CallIcon id='ChatHeadIcon' fontSize="large"/>
                                <SearchIcon id='ChatHeadIcon' fontSize="large"/>
                                <ChatMenuIcon id='ChatHeadIcon' fontSize="large"/>
                            </div>
                        </div>
                        <Divider component="div" sx={{
                            backgroundColor: "white",
                        }}/> </>) : null}
                <div id="ChatContent">
                    {selectedChat && window.location.hash && window.location.hash === "#" + selectedChat ? (
                        <div>
                            {currChatMessages.length > 0 ? currChatMessages.map((item) => {
                                return (
                                    <>
                                        {JSON.stringify(item, null, 2)}
                                    </>
                                );
                            }) : null}
                        </div>
                    ) : (
                        <StartNewChatSign />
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
                        onChange={(event) => {
                            setMessage(event.target.value)
                        }}
                        sx={{
                            flex: 1,
                            '& .MuiOutlinedInput-root': {
                                padding: '8px 12px',
                                borderRadius: '20px',
                                backgroundColor: 'white',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                                '& fieldset': {
                                    border: 'none',
                                },
                                '&:hover fieldset': {
                                    border: 'none',
                                },
                                '&.Mui-focused fieldset': {
                                    border: 'none',
                                },
                            },
                            '& .MuiInputBase-input': {
                                fontSize: '1rem',
                            },
                        }}
                    />
                    <div style={{position: 'relative', width: '2.5rem', height: '2.5rem'}}>
                        <Fade in={message.trim().length > 0} timeout={200} unmountOnExit>
                            <div style={{position: 'absolute', top: 0, left: 0}}>
                                <SendIcon id="SendIcon" onClick={(event) => sendMessage(event, socket)}/>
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