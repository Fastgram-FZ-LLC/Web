import {decrypt, encrypt, handshake, loadKey} from "./FGProto";
import {useEffect, useRef, useState} from "react";
import ServerError from "../system-pages/ServerError";
import {log} from "../utils/Loggers";
import "./css/auth.css";
import {ForwardedAuthContainer} from "./auth/Container";
import {AuthHat, AuthForm, SubmitBtn} from "./auth/Container";


export default function App_a() {
    const socketRef = useRef(null);
    const [isConnected, setIsConnected] = useState(true);
    const [newMessageFromServer, setNewMessageFromServer] = useState(undefined);
    const [hasTriedConnecting, setHasTriedConnecting] = useState(false);
    const [KEYS, setKEYS] = useState(undefined);

    if (!navigator.onLine) {
        setIsConnected(false);
    }

    window.onbeforeunload = () => {
        if (socketRef.current) {
            socketRef.current.close();
        }
    };

    const connect = async (isUnmounted) => {
        if (isUnmounted) return;

        log("Attempting to connect to DC1...");
        socketRef.current = new WebSocket('wss://192.168.0.203:8000/apiws');

        socketRef.current.onopen = async () => {
            log('Connected to DC1. Doing handshake.');
            try {
                const key = await handshake(socketRef.current);
                setKEYS(await key);
                const exportedKey = await crypto.subtle.exportKey("raw", key['key']);
                const base64Key = btoa(String.fromCharCode(...new Uint8Array(exportedKey)))
                localStorage.setItem("DC1_SRV_KEY", base64Key);
                log('Handshake done.');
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
        document.body.style.background = "#002743"
        return (
            <>
                <div className="background-layer"></div>
                <ForwardedAuthContainer KEYS={KEYS} ref={socketRef}/>
            </>
        )
    }
}
