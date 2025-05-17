import { handshake, encrypt, decrypt } from "./FGProto";
import { useRef, useEffect } from "react";
export default function App_a() {
    const socketRef = useRef(null);

    useEffect(() => {
        socketRef.current = new WebSocket('ws://127.0.0.1:8000/apiws');

        socketRef.current.onopen = async () => {
            console.log('Connected to DC1. Doing handshake.');
            try {
                const KEYS = await handshake(socketRef.current);
                console.log('Handshake done.');
                const encryptedBytes = await encrypt(
                    JSON.stringify({ type: "echo", message: "TEST_MSG_FGPROTO_WORKS" }),
                    KEYS['key']
                );

                socketRef.current.send(encryptedBytes); // ← теперь отправляется Uint8Array
                socketRef.current.onmessage = async (event) => {
                    const arrayBuffer = await event.data.arrayBuffer();  // конвертируем Blob в ArrayBuffer
                    const encryptedData = new Uint8Array(arrayBuffer);
                    console.log(JSON.parse((await decrypt(encryptedData, KEYS['key']))));
                };

            } catch (err) {
                console.error('Handshake failed:', err);
            }
        };

        socketRef.current.onerror = (error) => {
            console.error('Connection error: ', error);
        };

        socketRef.current.onclose = () => {
            console.log('Connection to DC1 closed.');
        };
    }, []);

    return <>WEB A</>;
}