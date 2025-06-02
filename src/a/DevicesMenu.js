import {decrypt, encrypt, handshake, loadKey} from "./FGProto";
import {useEffect, useState} from "react";
import MenuItem from '@mui/material/MenuItem';
import FormHelperText from '@mui/material/FormHelperText';
import FormControl from '@mui/material/FormControl';
import Select from '@mui/material/Select';
import Divider from '@mui/material/Divider';
import Swal from 'sweetalert2';


import AndroidIcon from '@mui/icons-material/Android';
import CLIIcon from '@mui/icons-material/Terminal';
import WebIcon from '@mui/icons-material/Public';
import WindowsIcon from '@mui/icons-material/DesktopWindows';
import LinuxIcon from '@mui/icons-material/Laptop';
import IphoneIcon from '@mui/icons-material/PhoneIphone';
import MacbookIcon from '@mui/icons-material/LaptopMac';
import UnkDeviceIcon from '@mui/icons-material/DevicesOther';
import StopIcon from '@mui/icons-material/PanTool';


import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import InboxIcon from '@mui/icons-material/Inbox';
import DraftsIcon from '@mui/icons-material/Drafts';


export default function DevicesMenu({socket, KEYS, setOpenUserMenu, selectedMenu, setSelectedMenu}) {
    const [timeouts, setTimeouts] = useState([]);
    const [currentTimeout, setCurrentTimeout] = useState(7776000);
    const [timeoutErr, setTimeoutErr] = useState(undefined);
    const [currentDeviceHash, setCurrentDeviceHash] = useState(undefined);
    const [devices, setDevices] = useState([]);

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
            <DevicesList
                devices={devices}
                currentDeviceHash={currentDeviceHash}
                setCurrentDeviceHash={setCurrentDeviceHash}
                socket={socket}
                setDevices={setDevices}
                setOpenUserMenu={setOpenUserMenu}
                selectedMenu={selectedMenu}
                setSelectedMenu={setSelectedMenu}
            />
            <ChangeDeviceTimeout
                timeouts={timeouts}
                currentTimeout={currentTimeout}
                setCurrentTimeout={setCurrentTimeout}
                socket={socket}
                KEYS={KEYS}
            />
        </>
    )
}

function DevicesList({devices, currentDeviceHash, setCurrentDeviceHash, socket, setDevices, setOpenUserMenu, selectedMenu, setSelectedMenu}) {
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
            <List>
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
                        }).then((result) => {
                            setSelectedMenu(prev_entry);
                            setOpenUserMenu(true);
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