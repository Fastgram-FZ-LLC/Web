import {decrypt, encrypt, handshake, loadKey} from "./FGProto";
import {useEffect, useState} from "react";
import MenuItem from '@mui/material/MenuItem';
import FormHelperText from '@mui/material/FormHelperText';
import FormControl from '@mui/material/FormControl';
import Select from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import Swal from 'sweetalert2';
import PropTypes from 'prop-types';
import {Global} from '@emotion/react';
import {styled} from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import {grey} from '@mui/material/colors';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import SwipeableDrawer from '@mui/material/SwipeableDrawer';
import CloseIcon from '@mui/icons-material/Close';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import AndroidIcon from '@mui/icons-material/Android';
import CLIIcon from '@mui/icons-material/Terminal';
import WebIcon from '@mui/icons-material/Public';
import WindowsIcon from '@mui/icons-material/DesktopWindows';
import LinuxIcon from '@mui/icons-material/Laptop';
import IphoneIcon from '@mui/icons-material/PhoneIphone';
import MacbookIcon from '@mui/icons-material/LaptopMac';
import UnkDeviceIcon from '@mui/icons-material/DevicesOther';
import StopIcon from '@mui/icons-material/PanTool';
import Alert from '@mui/material/Alert';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import InboxIcon from '@mui/icons-material/Inbox';
import DraftsIcon from '@mui/icons-material/Drafts';
import "./css/device-menu.css";

const drawerBleeding = 56;

const Root = styled('div')(({theme}) => ({
    height: '100%',
    backgroundColor: grey[100],
    ...theme.applyStyles('dark', {
        backgroundColor: (theme.vars || theme).palette.background.default,
    }),
}));

const StyledBox = styled('div')(({theme}) => ({
    backgroundColor: '#fff',
    ...theme.applyStyles('dark', {
        backgroundColor: grey[800],
    }),
}));

const Puller = styled('div')(({theme}) => ({
    width: 30,
    height: 6,
    backgroundColor: grey[300],
    borderRadius: 3,
    position: 'absolute',
    top: 8,
    left: 'calc(50% - 15px)',
    ...theme.applyStyles('dark', {
        backgroundColor: grey[900],
    }),
}));


export default function DevicesMenu({
                                        socket,
                                        KEYS,
                                        setOpenUserMenu,
                                        selectedMenu,
                                        setSelectedMenu,
                                        setOpenCurrDeviceDrawer,
                                        setCurrDeviceData,
                                        setCurrDeviceHash,
                                        devices,
                                        setDevices
                                    }) {
    const [timeouts, setTimeouts] = useState([]);
    const [currentTimeout, setCurrentTimeout] = useState(7776000);
    const [timeoutErr, setTimeoutErr] = useState(undefined);
    const [currentDeviceHash, setCurrentDeviceHash] = useState(undefined);

    useEffect(() => {
        loadKey()
            .then(key => encrypt(JSON.stringify({
                type: "s-upd-device-logout-timeout-list",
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
                    setTimeouts(decrypted['timeouts']);
                    setCurrentTimeout(decrypted['current_timeout']);
                    console.log(decrypted['current_timeout']);
                }

            } catch (e) {
                console.error(e);
                socket.close();

            }


            loadKey()
                .then(key => encrypt(JSON.stringify({
                    type: "s-get-active-devices",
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
                        setDevices(decrypted['devices']);
                    }

                } catch (e) {
                    console.error(e);
                    socket.close();

                }

            };
        };


    }, []);


    return (
        <>
        <Box
            sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%' }}
            // sx={{
            //     width: '100%',
            //     maxWidth: 600, // например, максимум для десктопа
            //     margin: '0 auto', // по центру
            //     padding: { xs: 1, sm: 2 }, // адаптивные отступы
            //     boxSizing: 'border-box',
            // }}
        >
            <DevicesList
                devices={devices}
                currentDeviceHash={currentDeviceHash}
                setCurrentDeviceHash={setCurrentDeviceHash}
                socket={socket}
                setDevices={setDevices}
                setOpenUserMenu={setOpenUserMenu}
                selectedMenu={selectedMenu}
                setSelectedMenu={setSelectedMenu}
                setOpenCurrDeviceDrawer={setOpenCurrDeviceDrawer}
                setCurrDeviceData={setCurrDeviceData}
                setCurrDeviceHash={setCurrDeviceHash}
            />
            <ChangeDeviceTimeout
                timeouts={timeouts}
                currentTimeout={currentTimeout}
                setCurrentTimeout={setCurrentTimeout}
                socket={socket}
                KEYS={KEYS}
            />
        </Box>
        </>
    )
}

function DevicesList({
                         devices,
                         currentDeviceHash,
                         setCurrentDeviceHash,
                         socket,
                         setDevices,
                         setOpenUserMenu,
                         selectedMenu,
                         setSelectedMenu,
                         setOpenCurrDeviceDrawer,
                         setCurrDeviceData,
                         setCurrDeviceHash
                     }) {

    console.warn(devices)
    const listItems = [];

    const sortedDevices = Object.entries(devices).sort(([_, a], [__, b]) => {
        return b.device_is_current - a.device_is_current;
    });
    let it = 0;
    for (const [key, item] of sortedDevices) {
        if (it === 0) {
            setCurrentDeviceHash(key);
            listItems.push(
                <>
                    <ListItem key={key} disablePadding style={{marginLeft: 0}}>
                        <ListItemButton onClick={() => {
                            setOpenCurrDeviceDrawer(true);
                            setOpenUserMenu(false)
                            setCurrDeviceData(devices[key]);
                            setCurrDeviceHash(key);
                        }}>
                            {platformToIcon(item.device_platform)}
                            <ListItemText primary={item.device_desc + " " + item.device_model}
                                          primaryTypographyProps={{style: {fontWeight: "bold"}}} style={{
                                marginLeft: 15,

                            }}/>
                            <ListItemText primary={'THIS'} style={{color: "purple"}}
                                          primaryTypographyProps={{style: {textAlign: "right", fontStyle: "italic"}}}/>
                        </ListItemButton>
                    </ListItem>
                    <ListItem key={"terminate"} disablePadding style={{marginLeft: 0}}>
                        <ListItemButton onClick={(event) => {
                            killAllDevices(event, currentDeviceHash, devices, socket, setDevices, setOpenUserMenu, selectedMenu, setSelectedMenu);
                        }}>
                            {<StopIcon style={{color: "red"}}/>}
                            <ListItemText primary={"Terminate all sessions except the current one"} style={{
                                marginLeft: 15,
                                color: "red",
                                fontWeight: "bold",
                                fontFamily: "monospace",
                                fontStyle: "italic",
                            }}/>

                        </ListItemButton>
                    </ListItem>
                    <Divider component="hr"/>
                    <br/>
                </>
            );
        } else {
            listItems.push(
                <ListItem key={key} disablePadding>
                    <ListItemButton onClick={() => {
                        setOpenCurrDeviceDrawer(true);
                        setOpenUserMenu(false)
                        setCurrDeviceData(devices[key]);
                        setCurrDeviceHash(key);
                    }}>
                        {platformToIcon(item.device_platform)}
                        <ListItemText
                            primary={item.device_desc + " " + item.device_model}
                            primaryTypographyProps={{style: {fontWeight: 'bold', marginLeft: 15}}}
                        />

                        <ListItemText primary={item.device_is_online ? 'ONLINE' : 'OFFLINE'}
                                      style={item.device_is_online ? {color: "green"} : {color: "red"}}
                                      primaryTypographyProps={{style: {textAlign: "right", fontStyle: "italic"}}}/>

                    </ListItemButton>
                </ListItem>
            );
        }
        it += 1;
    }

    return (
        <>
            {/*{JSON.stringify(devices)}*/}
            <List sx={{ width: '100%', padding: 0, margin: 0 }}>
                {/*{devices.forEach((device) => {*/}
                {/*    return (*/}
                {/*        <>*/}
                {/*            <ListItem disablePadding>*/}
                {/*                <ListItemButton>*/}
                {/*                    <ListItemIcon>*/}
                {/*                        {platformToIcon(device['platform'])}*/}
                {/*                    </ListItemIcon>*/}
                {/*                    <ListItemText primary="Inbox" />*/}
                {/*                </ListItemButton>*/}
                {/*            </ListItem>*/}
                {/*        </>*/}
                {/*    )*/}
                {/*    })}*/}
                {listItems}

            </List>
        </>
    );
}


function ChangeDeviceTimeout({
                                 timeouts,
                                 currentTimeout,
                                 setCurrentTimeout,
                                 socket,
                                 timeoutErr,
                                 setTimeoutErr,
                                 KEYS
                             }) {
    return (
        <>
            <Box sx={{
                width: '100%',
                maxWidth: 600,
                margin: '20px auto',
                padding: { xs: 1, sm: 2 },
                boxSizing: 'border-box',
                overflowX: 'auto', // если внутри таблица или список, чтоб скроллилась
            }}>
            <FormControl sx={{m: 1, minWidth: 120, marginTop: "-5% !important"}}>
                <Divider component="div"/>
                <br/>
                <Select
                    value={currentTimeout || ""}
                    onChange={(event) => {
                        timeoutChange(event, setCurrentTimeout, currentTimeout, socket, setTimeoutErr, KEYS)
                    }}
                    displayEmpty
                    inputProps={{'aria-label': 'device-timeouts'}}
                    style={{background: "white"}}
                >
                    {timeouts.map((timeout) => (
                        <MenuItem key={timeout} value={timeout}>{secondsToLabel(timeout)}</MenuItem>
                    ))}
                </Select>

                {!timeoutErr ? <FormHelperText>Select here the period after which inactive devices will be automatically
                        disconnected from your account.</FormHelperText> :
                    <FormHelperText style={{color: "red"}}>{timeoutErr}</FormHelperText>}
            </FormControl>
            </Box>
        </>
    )
}

function timeoutChange(
    event,
    setCurrentTimeout,
    currentTimeout,
    socket,
    setTimeoutErr,
    KEYS
) {
    if (event.target.value !== currentTimeout) {
        const prevTimeout = currentTimeout;
        setCurrentTimeout(event.target.value);


        loadKey()
            .then(key => encrypt(JSON.stringify({
                type: "s-change-token-exp-time",
                token: localStorage.getItem("DC1-DEVICE-TOKEN"),
                exp_time: event.target.value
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
                if (!decrypted['is_ok']) {
                    setTimeoutErr("Cannot change this now. Try again later.");
                    setCurrentTimeout(prevTimeout);
                }

            } catch (e) {
                console.error(e);
                socket.close();

            }

        };


    }
}

function platformToIcon(platform) {
    if (platform === "cli") {
        return <><CLIIcon fontSize='large' style={{color: "grey"}}/></>;
    } else if (platform === "Web") {
        return <><WebIcon fontSize='large' style={{color: "blue"}}/></>;
    } else if (platform === "windows") {
        return <><WindowsIcon fontSize='large' style={{color: "aqua"}}/></>;
    } else if (platform === "android") {
        return <><AndroidIcon fontSize='large' style={{color: "green"}}/></>;
    } else if (platform === "linux") {
        return <><LinuxIcon fontSize='large' style={{color: "yellow"}}/></>;
    } else if (platform === "ios") {
        return <><IphoneIcon fontSize='large' style={{color: "brown"}}/></>;
    } else if (platform === "macos") {
        return <><MacbookIcon fontSize='large' style={{color: "aqua"}}/></>;
    } else {
        return <><UnkDeviceIcon fontSize='large' style={{color: "orange"}}/></>;
    }
}


function secondsToLabel(seconds) {
    const WEEK = 7 * 24 * 60 * 60;         // 604800
    const MONTH = 30 * 24 * 60 * 60;       // 2592000
    const HALF_YEAR = 180 * 24 * 60 * 60;  // 15552000
    const YEAR = 360 * 24 * 60 * 60;       // 31104000

    if (seconds < MONTH) {
        const weeks = Math.floor(seconds / WEEK);
        return weeks === 1 ? `${weeks} week` : `${weeks} weeks`;
    } else if (seconds < HALF_YEAR) {
        const months = Math.floor(seconds / MONTH);
        return months === 1 ? `${months} month` : `${months} months`;
    } else if (seconds === HALF_YEAR) {
        return "6 months";
    } else if (seconds === YEAR) {
        return "1 year";
    } else {
        const years = Math.floor(seconds / YEAR);
        return `${years} years`;
    }
}


function killAllDevices(event, currentDeviceHash, devices, socket, setDevices, setOpenUserMenu, selectedMenu, setSelectedMenu) {
    if (currentDeviceHash) {
        const {[currentDeviceHash]: _, ...devicesToDel} = devices;
        for (const i in devicesToDel) {
            loadKey()
                .then(key => encrypt(JSON.stringify({
                    type: "s-kill-device",
                    device_hash: i,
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
                        let all_devices = JSON.parse(JSON.stringify(devices));
                        delete all_devices[i];
                        setDevices(all_devices);
                    } else {
                        const prev_entry = selectedMenu;

                        setOpenUserMenu(false);

                        Swal.fire({
                            title: 'Fastgram',
                            text: decrypted['error'],
                            icon: 'error',
                            showCancelButton: false,
                            confirmButtonText: 'OK',
                            allowOutsideClick: false,
                            allowEscapeKey: false,
                            allowEnterKey: true,
                            backdrop: true,
                        }).then((result) => {
                            if (result.isConfirmed) {
                                setSelectedMenu(prev_entry);
                                setOpenUserMenu(true);
                            }
                        });
                    }

                } catch (e) {
                    console.error(e);
                    socket.close();

                }
            };
        }


    }
}


export function CurrentDeviceDrawer({
                                        openCurrDeviceDrawer,
                                        setOpenCurrDeviceDrawer,
                                        selectedMenu,
                                        setOpenUserMenu,
                                        setSelectedMenu,
                                        currDeviceData,
                                        socket,
                                        currDeviceHash,
                                        devices,
                                        setDevices,
                                    }) {
    const [prevEntry, setPrevEntry] = useState(selectedMenu);
    const [tableData, setTableData] = useState([]);

    if (!prevEntry && selectedMenu) {
        setPrevEntry(selectedMenu);
    }

    const toggleDrawer = (newOpen) => () => {
        setOpenCurrDeviceDrawer(newOpen);

        if (!newOpen) {
            setSelectedMenu(prevEntry);
            setOpenUserMenu(true);
        }
    };

    useEffect(() => {
        if (currDeviceData) {
            const login_at = new Date(currDeviceData["device_login_at"] * 1000);
            let seen_at;
            if (!currDeviceData["device_is_online"]) {
                seen_at = new Date(currDeviceData["device_last_seen"] * 1000).toLocaleString();
            } else {
                seen_at = undefined;
            }

            let tableValues = [
                createData("IP", currDeviceData["device_ip"]),
                createData("Location", currDeviceData["device_city"] + ", " + currDeviceData["device_country"]),
                createData("Status", currDeviceData["device_is_online"] ? "Online" : "Offline"),
                createData(
                    "Last seen at",
                    currDeviceData["device_is_online"] ? "This device is active now" : seen_at
                ),
                createData("Completed auth", currDeviceData["device_is_completed_auth"] ? "Yes" : "No"),
                createData("Current", currDeviceData["device_is_current"] ? "Yes" : "No"),
                createData("Login at", login_at ? login_at.toLocaleString() : "-"),
                createData(
                    "Note",
                    Date.now() / 1000 < login_at.getTime() + 3600 * 24 * 1000
                        ? "This device was logged in less than 24 hours ago. Be careful!"
                        : "-"
                ),
            ];
            setTableData(tableValues);
        }
    }, [currDeviceData]);

    if (!currDeviceData) {
        return null;
    }

    // Иконки и стили оставляю без изменений (копирую твои)
    let icon = undefined;
    const baseStyle = {
        fontSize: "6rem",
        borderRadius: "50%",
        padding: "10px",
        alignSelf: "center",
        boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
        transition: "transform 0.3s ease",
    };

    let iconStyle = {
        ...baseStyle,
        color: "white",
        backgroundColor: "gray",
        cursor: "default",
    };

    if (currDeviceData["device_platform"] === "Web") {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
            color: "#005f99",
            boxShadow: "0 0 15px #00f2fe",
            cursor: "pointer",
        };
        icon = <WebIcon id="CurrentDeviceIcon" style={iconStyle} />;
    } else if (currDeviceData["device_platform"] === "cli") {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "#2d2d2d",
            color: "#f5f5f5",
            boxShadow: "0 0 15px #888",
            cursor: "pointer",
        };
        icon = <CLIIcon id="CurrentDeviceIcon" style={iconStyle} />;
    } else if (currDeviceData["device_platform"] === "windows") {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "#0078d7",
            color: "#fff",
            boxShadow: "0 0 15px #0078d7",
            cursor: "pointer",
        };
        icon = <WindowsIcon id="CurrentDeviceIcon" style={iconStyle} />;
    } else if (currDeviceData["device_platform"] === "android") {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "#3ddc84",
            color: "#004d28",
            boxShadow: "0 0 15px #3ddc84",
            cursor: "pointer",
        };
        icon = <AndroidIcon id="CurrentDeviceIcon" style={iconStyle} />;
    } else if (currDeviceData["device_platform"] === "linux") {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "#f0db4f",
            color: "#000",
            boxShadow: "0 0 15px #f0db4f",
            cursor: "pointer",
        };
        icon = <LinuxIcon id="CurrentDeviceIcon" style={iconStyle} />;
    } else if (currDeviceData["device_platform"] === "ios") {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "linear-gradient(135deg, #5fc3e4 0%, #007aff 100%)",
            color: "#fff",
            boxShadow: "0 0 15px #007aff",
            cursor: "pointer",
        };
        icon = <IphoneIcon id="CurrentDeviceIcon" style={iconStyle} />;
    } else if (currDeviceData["device_platform"] === "macos") {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "#333",
            color: "#bbb",
            boxShadow: "0 0 15px #555",
            cursor: "pointer",
        };
        icon = <MacbookIcon id="CurrentDeviceIcon" style={iconStyle} />;
    } else {
        iconStyle = {
            ...iconStyle,
            backgroundColor: "#aaa",
            color: "#444",
            boxShadow: "0 0 15px #666",
            cursor: "default",
        };
        icon = <UnkDeviceIcon id="CurrentDeviceIcon" style={iconStyle} />;
    }

    return (
        <>
            <SwipeableDrawer
                anchor="bottom"
                open={openCurrDeviceDrawer}
                onClose={toggleDrawer(false)}
                onOpen={toggleDrawer(true)}
                swipeAreaWidth={drawerBleeding}
                disableSwipeToOpen={true}
                PaperProps={{
                    sx: {
                        height: { xs: '87vh', sm: '87vh' }, // можно оставить или подогнать
                        borderTopLeftRadius: 12,
                        borderTopRightRadius: 12,
                        width: { xs: '100vw', sm: '40vw' }, // адаптация ширины дравера
                        marginLeft: { xs: 0, sm: '30vw' }, // убираем отступ на мобилках
                        display: 'flex',
                        backdropFilter: 'blur(5px)',
                        overflow: 'auto', // добавим скролл внутри, если содержимое длинное
                    }
                }}
            >
                <CloseIcon
                    sx={{
                        color: "grey",
                        alignSelf: "flex-end",
                        fontSize: { xs: "35px", sm: "45px" }, // чуть меньше на мобилке
                        cursor: "pointer",
                        marginRight: "5px",
                        marginTop: "5px",
                    }}
                    onClick={(event) => {
                        setOpenCurrDeviceDrawer(false);
                        setSelectedMenu(prevEntry);
                        setOpenUserMenu(true);
                    }}
                />
                {icon}
                <br />
                <h1
                    style={{
                        alignSelf: "center",
                        fontSize: { xs: "1.5rem", sm: "2rem" }, // масштабируем шрифт
                        textAlign: "center",
                        margin: 0,
                    }}
                >
                    {currDeviceData["device_desc"]}
                </h1>
                <small
                    style={{
                        color: "grey",
                        alignSelf: "center",
                        fontSize: { xs: "13px", sm: "17px" },
                        fontStyle: "italic",
                        marginBottom: 10,
                    }}
                >
                    Version {currDeviceData["device_model"]}
                </small>
                <DeviceTable tableData={tableData} />

                {currDeviceData["device_is_current"] ? (
                    <Alert
                        variant="outlined"
                        severity="info"
                        sx={{
                            width: { xs: "90%", sm: "70%" },
                            alignSelf: "center",
                            mt: 2,
                        }}
                    >
                        You can't end your current session here. To do this, use the logout button.
                    </Alert>
                ) : (
                    <Button
                        variant="contained"
                        color="error"
                        style={{
                            width: "80%",
                            alignSelf: "center",
                            marginTop: 20,
                        }}
                        onClick={(event) => {
                            killDevice(
                                event,
                                currDeviceHash,
                                socket,
                                setOpenCurrDeviceDrawer,
                                devices,
                                setDevices,
                                prevEntry,
                                setSelectedMenu,
                                setOpenUserMenu
                            );
                        }}
                    >
                        TERMINATE THIS SESSION
                    </Button>
                )}
            </SwipeableDrawer>
        </>
    );
}
export function DeviceTable({ tableData }) {
    return (
        <TableContainer
            sx={{
                width: { xs: "95vw", sm: "70%" }, // полная ширина на мобилках, 70% на десктопах
                marginLeft: { xs: 0, sm: "15%" }, // убрать отступы на мобилках, оставить на десктопе
                overflowX: "auto", // горизонтальный скролл если не помещается
            }}
        >
            <Table aria-label="simple table" size="small" sx={{ minWidth: 300 }}>
                <TableBody>
                    {tableData.map((row) => (
                        <TableRow
                            key={row.entryName}
                            sx={{ "&:last-child td, &:last-child th": { border: 0 } }}
                        >
                            <TableCell
                                component="th"
                                scope="row"
                                sx={{
                                    fontWeight: "bold",
                                    paddingLeft: { xs: 2, sm: "55px" },
                                    color: "blue",
                                    whiteSpace: "nowrap", // чтобы название не переносилось
                                }}
                            >
                                {row.entryName}
                            </TableCell>
                            <TableCell
                                align="right"
                                sx={{
                                    paddingRight: { xs: 2, sm: "55px" },
                                    whiteSpace: "normal", // для данных разрешаем перенос
                                }}
                            >
                                <span>{row.data}</span>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            <br />
        </TableContainer>
    );
}


function createData(entryName, data) {
    return {entryName, data};
}


function killDevice(event, device_hash, socket, setOpenCurrDeviceDrawer, devices, setDevices, prevEntry, setSelectedMenu, setOpenUserMenu) {
    if (device_hash) {
        loadKey()
            .then(key => encrypt(JSON.stringify({
                type: "s-kill-device",
                device_hash: device_hash,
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
                    const x = device_hash;
                    const {[device_hash]: _, ...otherDevices} = devices;
                    setSelectedMenu(prevEntry);
                    setDevices(otherDevices);
                    setOpenCurrDeviceDrawer(false);
                    setOpenUserMenu(true);
                } else {
                    setOpenCurrDeviceDrawer(false);
                    Swal.fire({
                        title: 'Fastgram',
                        text: decrypted['error'],
                        icon: 'error',
                        showCancelButton: false,
                        confirmButtonText: 'OK',
                    }).then((result) => {
                        setOpenCurrDeviceDrawer(true);
                    });
                }

            } catch (e) {
                console.error(e);
                socket.close();

            }
        };
    }


}
