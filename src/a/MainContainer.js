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

export default function MainContainer({socket, KEYS}) {
    const [openUserMenu, setOpenUserMenu] = useState(false);
    const usr_name = JSON.parse(localStorage.getItem("DC1-USR-ACC"))['first_name'];

    const [size, setSize] = useState({
        width: window.innerWidth * 0.3,
        height: window.innerHeight,
    });

    useEffect(() => {
        const onResize = () => {
            setSize({
                width: window.innerWidth * 0.3,
                height: window.innerHeight,
            });
        };
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    return (
        <div id="main-container">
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
            >
                <div id="LeftSideBar">
                    <div id="LeftSideBarHead">
                        <ProfileMenu title={`Good ${getTimeOfDay()}, ${usr_name}!`} openUserMenu={openUserMenu} setOpenUserMenu={setOpenUserMenu} socket={socket} KEYS={KEYS} />
                        <IconButton id="MenuButton" onClick={(event) => {setOpenUserMenu(!openUserMenu)}}  >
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
                    <div id="ChatList"></div>
                </div>
            </Rnd>

            <div id="ChatContainer">
                <div id="ChatHead"></div>
                <div id="ChatContent">
                    <StartNewChatSign />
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
