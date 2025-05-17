import { handshake } from "./FGProto";
import { useRef, useEffect } from "react";
export default function App_a() {
    const socketRef = useRef(null);

    useEffect(() => {
        socketRef.current = new WebSocket('ws://127.0.0.1:8000/apiws');

        socketRef.current.onopen = () => {
            console.log('Connected to DC1. Doing handhake.');
            handshake(socketRef.current);
            console.log('Handshake done.');
        };

        socketRef.current.onmessage = (event) => {
            console.log('Received:', event.data);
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