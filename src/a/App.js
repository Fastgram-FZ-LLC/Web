import { handshake, encrypt, decrypt } from "./FGProto";
import { useRef, useEffect, useState } from "react";
import ServerError from "../system-pages/ServerError";
import { log } from "../utils/Loggers";
import { engine } from "../utils/DevToolsMgr";
import { getImgPath, delImgPath, Img } from "../utils/ImageMgr";
import "./css/auth.css";
import TextField from '@mui/material/TextField';

export default function App_a() {
    const socketRef = useRef(null);
    const [isConnected, setIsConnected] = useState(true);
    const [newMessageFromServer, setNewMessageFromServer] = useState(undefined);
    const [hasTriedConnecting, setHasTriedConnecting] = useState(false);
    const FastgramLogo = useRef(null);

    if (!navigator.onLine) {
        setIsConnected(false);
    }

    const connect = async (isUnmounted) => {
        if (isUnmounted) return;

        log("Attempting to connect to DC1...");
        socketRef.current = new WebSocket('ws://127.0.0.1:8000/apiws');

        socketRef.current.onopen = async () => {
            log('Connected to DC1. Doing handshake.');
            try {
                const KEYS = await handshake(socketRef.current);
                localStorage.setItem("DC1_SRV_KEYS", KEYS);
                log('Handshake done.');

                const encryptedBytes = await encrypt(
                    JSON.stringify({ type: "echo", message: "TEST_MSG_FGPROTO_WORKS" }),
                    KEYS['key']
                );

                socketRef.current.send(encryptedBytes);
                socketRef.current.onmessage = async (event) => {
                    const arrayBuffer = await event.data.arrayBuffer();
                    const encryptedData = new Uint8Array(arrayBuffer);
                    const decrypted = await decrypt(encryptedData, KEYS['key']);
                    try {
                        setNewMessageFromServer(JSON.parse(decrypted));
                    } catch (e) {
                        console.error(e);
                        socketRef.current.close();
                    }
                };

                setIsConnected(true);
            } catch (err) {
                console.error('Handshake failed:', err);
                socketRef.current.close(); // закрываем соединение при неудаче
            }
        };

        socketRef.current.onerror = (error) => {
            console.error('WebSocket error:', error);
        };

        socketRef.current.onclose = () => {
            log('Connection closed. Retrying in 3 seconds...');
            setIsConnected(false);
            if (!isUnmounted) {
                setTimeout(connect, 3000); // попытка переподключения через 3 секунды
            }
        };
    };

    useEffect(() => {
        // setInterval(engine, 1000); // to ban devtools

        let isUnmounted = false;

        connect(isUnmounted);
        setHasTriedConnecting(true);

        return () => {
            isUnmounted = true;
            if (socketRef.current) {
                socketRef.current.close();
            }
        };
    }, []);

    if (!isConnected && hasTriedConnecting) {
        return <ServerError c={connect}/>; // показываем ошибку до тех пор, пока не соединится
    }

    if (localStorage.getItem("DC1_AUTH_KEY")) {
        return <>{newMessageFromServer ? newMessageFromServer['message'] : "null"}</>;
    } else {
        document.body.style.background = "#003961FF"


        return (
            <>
                <div id="auth-container">
                <Img src="/logo.ico" alt='FastgramLogo' id='fastgram-logo' style={{width: "200px", height: "200px"}} />
                    <span id='auth-title'>Fastgram</span>
                    <br/>
                    <span id='auth-action-hint'>Please, authorize to continue</span>
                    <br/>
                    <TextField
                        id="outlined-basic"
                        label="Phone number"
                        variant="outlined"
                        InputLabelProps={{
                            style: { color: '#B0CFFF' }, // Цвет лейбла
                        }}
                        InputProps={{
                            style: {
                                color: '#FFFFFF',         // Цвет текста
                                borderColor: '#66B2FF',   // Это для кастомных бордеров, см. ниже
                            },
                        }}
                        sx={{
                            '& .MuiOutlinedInput-root': {
                                '& fieldset': {
                                    borderColor: '#3399FF',
                                },
                                '&:hover fieldset': {
                                    borderColor: '#66B2FF',
                                },
                                '&.Mui-focused fieldset': {
                                    borderColor: '#00BFFF',
                                },
                            },
                        }}
                        style={{
                        width: "80%",
                        }}
                    />

                </div>
            </>
        )
    }
}
