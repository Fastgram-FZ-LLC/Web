import {lazy, Suspense, useEffect, useRef, useState} from "react"
import {connectWebSocket} from "../utils/Websocket"
import "./css/auth.css"
import "./css/swal-theme.css"
import "./css/mobile-lite.css"

import ServerError from "../system-pages/ServerError"
import Loader from "../utils/Loaders"
import {markSessionReady, sendWS, subscribeWS} from "../utils/Websocket"
import {clearChatCache, primeChatCache} from "../utils/ChatCache"
import AuthContainer from "./auth/Container"
import AuthBackground from "../components/AuthBackground"
import PatternBackground from "../components/PatternBackground"

// Экран чатов тяжёлый (react-rnd, MUI-иконки, меню) и не нужен до входа.
// Выносим его в отдельный чанк, чтобы форма входа грузилась быстрее.
const loadMainContainer = () => import("./MainContainer")
const MainContainer = lazy(loadMainContainer)

function hasSavedSession() {
    return Boolean(localStorage.getItem("DC1-USR-ACC") && localStorage.getItem("DC1-DEVICE-TOKEN"))
}

if (hasSavedSession()) {
    loadMainContainer().catch((error) => {
        console.error("Failed to preload chat interface:", error)
    })
    // пока идёт подключение — уже читаем сохранённые чаты и сообщения,
    // чтобы экран чатов открылся сразу с ними
    primeChatCache()
}

export default function App_a() {

    const [status, setStatus] = useState("connecting")
    // Не блокируем первый экран ожиданием WebSocket:
    // новому пользователю сразу показываем форму входа.
    // С сохранённой сессией сразу открываем чаты (из кэша), а сессию
    // подтверждаем в фоне; не подтвердилась — уходим на экран входа.
    const [page, setPage] = useState(() => (hasSavedSession() ? "main" : "auth"))
    const pageRef = useRef(page)
    pageRef.current = page

    // После входа/регистрации не перезагружаем страницу (это рвало WebSocket),
    // а сразу переключаем интерфейс на главный экран.
    useEffect(() => {
        const onAuthenticated = () => {
            window.__fgAuthHandled = true;
            // вход принят сервером — можно запрашивать чаты и сообщения
            markSessionReady();
            setPage("main");
        };
        window.addEventListener("fg:authenticated", onAuthenticated);
        return () => window.removeEventListener("fg:authenticated", onAuthenticated);
    }, []);

    useEffect(() => {
        async function init() {
            try {
                connectWebSocket(setStatus)
            } catch (e) {
                console.error(e)
                setStatus("failed")
            }
        }

        init()

    }, [])

    // Ограничиваем ожидание только для возвращающихся пользователей:
    // на форме входа соединение может догонять в фоне, интерфейс уже доступен.
    useEffect(() => {
        if (status !== "connecting" || page !== "loading") return

        const timer = setTimeout(() => setStatus("failed"), 15000)
        return () => clearTimeout(timer)
    }, [status, page])


    useEffect(() => {

        if (status !== "connected") return

        if (localStorage.getItem("DC1-USR-ACC") && localStorage.getItem("DC1-DEVICE-TOKEN")) {

            sendWS({
                type: "resume-session",
                token: localStorage.getItem("DC1-DEVICE-TOKEN")
            })

            const unsub = subscribeWS("resume-session", (payload) => {

                if (payload.is_ok) {

                    if (payload.old_token === localStorage.getItem("DC1-DEVICE-TOKEN")) {

                        localStorage.setItem("DC1-DEVICE-TOKEN", payload.new_token)

                        // сессия принята (в т.ч. после переподключения) — экран
                        // чатов по этому сигналу запрашивает свежие данные
                        markSessionReady()

                        setPage("main")

                    } else {

                        clearChatCache()
                        setPage("auth")

                    }

                } else {

                    console.error(payload)
                    // сессия больше не действует — сохранённую переписку не храним
                    clearChatCache()
                    setPage("auth")

                }

            })

            return unsub

        } else {

            setPage("auth")

        }

    }, [status])


    // Подложка страницы (html) — в цвет текущего фона, см. public/index.html.
    useEffect(() => {
        document.documentElement.classList.toggle("fg-main-bg", page !== "auth")
    }, [page])

    let content = null

    if (page === "loading") {
        content = status === "failed"
            ? <ServerError/>
            : <Loader text="Just a moment..."/>
    } else if (page === "main") {
        content = (
            <Suspense fallback={<Loader text="Just a moment..."/>}>
                <MainContainer setPage={setPage}/>
            </Suspense>
        )
    } else if (page === "auth") {
        content = <AuthContainer/>
    }

    // Оба фона смонтированы всегда и не пересоздаются при смене экрана —
    // меняется только класс активности, поэтому они плавно перетекают
    // друг в друга, а не мигают при перезагрузке/входе/выходе.
    // Синий фон — только у экрана входа. Загрузка (она бывает лишь при
    // сохранённой сессии) уже идёт на фоне чатов: синий → зелёный не мигает.
    const isAuthScreen = page === "auth"
    return (
        <>
            <AuthBackground active={isAuthScreen}/>
            <PatternBackground active={!isAuthScreen}/>
            {content}
        </>
    )
}
