import {useEffect, useRef} from "react";
import "./css/marquee.css";

// Название, которое не влезает: плавно уезжает влево, стоит в конце, затем начинает заново.
// Текст выводится только как текст.
const SPEED = 38;       // пикселей в секунду
const HOLD_MS = 1600;   // сколько стоит в начале и в конце

export default function Marquee({text, className = ""}) {
    const boxRef = useRef(null);
    const textRef = useRef(null);

    useEffect(() => {
        const box = boxRef.current;
        const inner = textRef.current;
        if (!box || !inner) return undefined;
        let animation = null;
        const apply = () => {
            animation?.cancel();
            animation = null;
            const shift = inner.scrollWidth - box.clientWidth;
            if (shift <= 2) return;
            if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
            const run = (shift / SPEED) * 1000;
            const total = HOLD_MS * 2 + run;
            animation = inner.animate([
                {transform: "translateX(0)", offset: 0},
                {transform: "translateX(0)", offset: HOLD_MS / total, easing: "linear"},
                {transform: `translateX(${-shift}px)`, offset: (HOLD_MS + run) / total},
                {transform: `translateX(${-shift}px)`, offset: 1},
            ], {duration: total, iterations: Infinity});
        };
        apply();
        const observer = typeof ResizeObserver === "function" ? new ResizeObserver(apply) : null;
        observer?.observe(box);
        return () => {
            observer?.disconnect();
            animation?.cancel();
        };
    }, [text]);

    return (
        <span ref={boxRef} className={`marquee ${className}`} title={text}>
            <span ref={textRef} className="marquee-text">{text}</span>
        </span>
    );
}
