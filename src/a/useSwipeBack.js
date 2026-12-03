import {useEffect, useRef} from "react";

// Свайп вправо по открытому чату на телефоне — назад к списку чатов, как в
// Telegram: чат едет за пальцем, а список въезжает слева вплотную к нему.
// Отпустили дальше трети экрана или резким движением — уходим к списку,
// иначе чат возвращается на место.
//
// Начать свайп можно в любом месте чата (не только у края: свайп от самого
// края iPhone забирает себе браузер). Вертикальная прокрутка сообщений не
// мешает: жест включается, только если палец явно пошёл вправо.

const IGNORE = "#ChatComposer, .emoji-picker-popper, input, textarea, button";
const START_SLOP = 10; // px — сдвиг, после которого решаем: свайп или прокрутка
const COMPLETE_RATIO = 0.35; // доля ширины экрана, после которой уходим назад
const FLICK_SPEED = 0.5; // px/мс — резкий свайп уводит назад и с малого сдвига

export default function useSwipeBack(enabled, onBack) {
    const onBackRef = useRef(onBack);
    onBackRef.current = onBack;

    useEffect(() => {
        if (!enabled) return undefined;
        const chat = document.getElementById("ChatContainer");
        const wrapper = document.querySelector(".sidebar-wrapper");
        const side = document.getElementById("LeftSideBar");
        if (!chat || !wrapper || !side) return undefined;

        let start = null; // {x, y} — где коснулись
        let mode = null; // null — ещё не решили, "swipe" или "scroll"
        let width = 0;
        let lastX = 0;
        let lastT = 0;
        let speed = 0;
        let frame = 0;

        // чат — на x, список — вплотную слева от него
        const place = (x) => {
            chat.style.transform = `translateX(${x}px)`;
            side.style.transform = `translateX(${x - width}px)`;
        };
        const setSwiping = (on) => {
            wrapper.classList.toggle("is-swiping", on);
            chat.classList.toggle("is-swiping", on);
        };

        const onStart = (e) => {
            if (e.touches.length !== 1 || e.target.closest?.(IGNORE)) {
                start = null;
                return;
            }
            const t = e.touches[0];
            start = {x: t.clientX, y: t.clientY};
            mode = null;
            width = chat.offsetWidth;
            lastX = t.clientX;
            lastT = e.timeStamp;
            speed = 0;
        };

        const onMove = (e) => {
            if (!start) return;
            const t = e.touches[0];
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (!mode) {
                if (Math.abs(dx) < START_SLOP && Math.abs(dy) < START_SLOP) return;
                mode = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.2 ? "swipe" : "scroll";
                if (mode === "swipe") setSwiping(true);
            }
            if (mode !== "swipe") return;
            e.preventDefault(); // пока тянем чат — страница не прокручивается
            const dt = e.timeStamp - lastT;
            if (dt > 0) speed = (t.clientX - lastX) / dt;
            lastX = t.clientX;
            lastT = e.timeStamp;
            place(Math.max(0, dx));
        };

        const onEnd = () => {
            if (mode === "swipe") {
                const dx = lastX - start.x;
                const done = dx > width * COMPLETE_RATIO || speed > FLICK_SPEED;
                // включаем переходы обратно и доводим экраны с текущего места
                setSwiping(false);
                if (done) {
                    place(width);
                    onBackRef.current();
                } else {
                    place(0);
                }
                // классы React дают те же конечные положения — встроенные
                // стили можно снять, переход доиграет сам
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(() => {
                    chat.style.transform = "";
                    side.style.transform = "";
                });
            }
            start = null;
            mode = null;
        };

        chat.addEventListener("touchstart", onStart, {passive: true});
        chat.addEventListener("touchmove", onMove, {passive: false});
        chat.addEventListener("touchend", onEnd);
        chat.addEventListener("touchcancel", onEnd);
        return () => {
            chat.removeEventListener("touchstart", onStart);
            chat.removeEventListener("touchmove", onMove);
            chat.removeEventListener("touchend", onEnd);
            chat.removeEventListener("touchcancel", onEnd);
            cancelAnimationFrame(frame);
            setSwiping(false);
            chat.style.transform = "";
            side.style.transform = "";
        };
    }, [enabled]);
}
