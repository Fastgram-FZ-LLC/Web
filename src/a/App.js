import {decrypt, encrypt, handshake, loadKey} from "./FGProto";
import {useEffect, useRef, useState} from "react";
import ServerError from "../system-pages/ServerError";
import {log} from "../utils/Loggers";
import "./css/auth.css";
import {ForwardedAuthContainer} from "./auth/Container";
import {AuthHat, AuthForm, SubmitBtn} from "./auth/Container";
import MainContainer from "./MainContainer";
import Loader from "../utils/Loaders";

export const sendRef = { current: null };

export default function App_a() {
    const socketRef = useRef(null);
    const [connectionStatus, setConnectionStatus] = useState("connecting"); // "connecting" | "connected" | "failed"
    const [KEYS, setKEYS] = useState(undefined);
    const [inMessages, setInMessages] = useState([]);
    const [outMessages, setOutMessages] = useState([]);
    useEffect(() => {
        sendRef.current = (message) => {
            setOutMessages(prev => [...prev, message]);
        };
    }, []);
    window.onbeforeunload = () => {
        if (socketRef.current) {
            socketRef.current.close();
        }
    };


    useEffect(() => {
        const sendMessages = async () => {
            for (let i = 0; i < outMessages.length; i++) {
                socketRef.current.send(JSON.stringify(outMessages[i]));
            }
        };
        sendMessages();
    }, [outMessages]);


    const connect = async (isUnmounted) => {
        if (isUnmounted) return;

        setConnectionStatus("connecting");
        log("Attempting to connect to DC1...");
        // socketRef.current = new WebSocket('wss://192.168.0.111:8000/apiws');
        socketRef.current = new WebSocket('wss://localhost:8000/apiws');

        let failTimeout = setTimeout(() => {
            if (!isUnmounted) {
                setConnectionStatus("failed");
            }
        }, 1000); // 1 секунда "буфера" перед ошибкой

        socketRef.current.onopen = async () => {
            clearTimeout(failTimeout); // соединение установлено — отменить ошибку
            log('Connected to DC1. Doing handshake.');
            try {
                const key = await handshake(socketRef.current, inMessages, sendRef.current);
                setKEYS(await key);
                console.log("handshake done")
                const exportedKey = await crypto.subtle.exportKey("raw", key['key']);
                const base64Key = btoa(String.fromCharCode(...new Uint8Array(exportedKey)))
                localStorage.setItem("DC1_SRV_KEY", base64Key);
                log('Handshake done.');
                setConnectionStatus("connected");
            } catch (err) {
                console.error('Handshake failed:', err);
                socketRef.current.close();
                setConnectionStatus("failed");
            }
        };
        socketRef.current.onmessage = async (event) => {
            if (localStorage.getItem("DC1_SRV_KEY") === undefined) {
                setInMessages([...inMessages, {"type": "handshake_msg", event: event}])
            } else {
                const arrayBuffer = await event.data.arrayBuffer();
                const encryptedData = new Uint8Array(arrayBuffer);
                let decrypted = await decrypt(encryptedData, await loadKey(localStorage.getItem("DC1-DEVICE-TOKEN")));
                setInMessages([...inMessages, decrypted])

            }
        }

        socketRef.current.onerror = (error) => {
            console.error('WebSocket error:', error);
        };

        socketRef.current.onclose = () => {
            clearTimeout(failTimeout); // на случай, если закрытие до таймера
            log('Connection closed. Retrying in 3 seconds...');
            if (!isUnmounted) {
                setTimeout(() => connect(isUnmounted), 3000);
            }
        };
    };


    useEffect(() => {
        if (!navigator.onLine) {
            setConnectionStatus("failed");
            return;
        }

        let isUnmounted = false;
        connect(isUnmounted);

        return () => {
            isUnmounted = true;
            if (socketRef.current) {
                socketRef.current.close();
            }
        };
    }, []);

    // === UI Logic ===

    if (connectionStatus === "connecting") {
        // return <div className="loader">Подключение...</div>;
        document.body.style.background = "#002743";

        return <div style={{transition: "background 0.5s ease"}}>
            <div className="background-layer"></div>
            <Loader text="Just a moment..."/></div>;
    }

    if (connectionStatus === "failed") {
        return <ServerError c={connect}/>;
    }

    if (localStorage.getItem("DC1-USR-ACC") && localStorage.getItem("DC1-DEVICE-TOKEN")) {
        if (socketRef.current.readyState === WebSocket.OPEN) {
            loadKey()
                .then(key => encrypt(JSON.stringify({
                    type: "resume-session",
                    token: localStorage.getItem("DC1-DEVICE-TOKEN")
                }), key))
                .then(encryptedData => {
                    socketRef.current.send(encryptedData);
                });
        }
        let isLogin = 0;
        socketRef.current.onmessage = async (event) => {
            const arrayBuffer = await event.data.arrayBuffer();
            const encryptedData = new Uint8Array(arrayBuffer);
            let decrypted = await decrypt(encryptedData, KEYS['key']);
            alert(1)
            try {

                decrypted = JSON.parse(decrypted);
                if (decrypted['is_ok']) {

                    if (decrypted['old_token'] === localStorage.getItem("DC1-DEVICE-TOKEN")) {
                        localStorage.setItem("DC1-DEVICE-TOKEN", decrypted['new_token']);
                    } else {
                        setConnectionStatus("failed");
                        return;
                    }
                } else {
                    // App();
                    // localStorage.clear();
                    // isLogin = 1;
                    setConnectionStatus("connecting");
                    await connect(true);
                }

            } catch (e) {
                console.error(e);
                socketRef.current.close();

            }


        };
        if (isLogin) {
            return (
                <>
                    <div className="background-layer"></div>
                    <ForwardedAuthContainer KEYS={KEYS} ref={socketRef}/>
                </>
            );
        }
        return <MainContainer socket={socketRef.current} KEYS={KEYS}/>;


    } else {
        document.body.style.background = "#002743";
        return (
            <>
                <div className="background-layer"></div>
                <ForwardedAuthContainer KEYS={KEYS} ref={socketRef}/>
            </>
        );
    }
}
