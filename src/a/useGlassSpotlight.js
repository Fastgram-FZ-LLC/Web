import {useEffect} from "react";

// Все «стеклянные» блоки, которые подсвечиваются вокруг курсора.
const GLASS_SELECTOR = [
    ".search-result-item",
    "#StartNewChatSign",
    "#ChatFooter",
    "#DateSpan",
    ".message",
    ".profile-menu-group",
    ".quick-menu",
    ".chat-list-menu-paper",
    ".logout-btn",
].join(",");

// Один общий обработчик на документ: находит стеклянный блок под курсором,
// передаёт ему координаты мыши (--mx/--my) и класс .is-glass-hovered —
// остальное делает CSS (см. main-container.css).
export default function useGlassSpotlight() {
    useEffect(() => {
        let current = null;
        let leaveTimer = 0;

        const clear = () => {
            clearTimeout(leaveTimer);
            leaveTimer = 0;
            current?.classList.remove("is-glass-hovered");
            current = null;
        };

        // Не чаще раза за кадр: раньше на каждое движение мыши читалась геометрия блока
        // (принудительный пересчёт вёрстки) и менялись переменные у стеклянных пузырей.
        let frame = 0;
        let last = null;
        const apply = () => {
            frame = 0;
            const e = last;
            if (!e) return;
            const el = e.target instanceof Element ? e.target.closest(GLASS_SELECTOR) : null;
            if (el !== current) {
                if (el === null) {
                    // Курсор у края блока колеблется между блоком и промежутком: подсветка то
                    // включалась, то гасла каждый кадр — мигала. Гасим только если курсор
                    // действительно ушёл, а не на долю секунды.
                    if (current && !leaveTimer) leaveTimer = setTimeout(() => {
                        leaveTimer = 0;
                        clear();
                    }, 140);
                    return;
                }
                clearTimeout(leaveTimer);
                leaveTimer = 0;
                clear();
                current = el;
                el.classList.add("is-glass-hovered");
            } else if (leaveTimer) {
                clearTimeout(leaveTimer);
                leaveTimer = 0;
            }
            if (el) {
                const rect = el.getBoundingClientRect();
                el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
                el.style.setProperty("--my", `${e.clientY - rect.top}px`);
            }
        };
        const onMove = (e) => {
            last = e;
            if (!frame) frame = requestAnimationFrame(apply);
        };

        document.addEventListener("pointermove", onMove, {passive: true});
        document.documentElement.addEventListener("pointerleave", clear);
        window.addEventListener("blur", clear);
        return () => {
            cancelAnimationFrame(frame);
            clear();
            document.removeEventListener("pointermove", onMove);
            document.documentElement.removeEventListener("pointerleave", clear);
            window.removeEventListener("blur", clear);
        };
    }, []);
}
