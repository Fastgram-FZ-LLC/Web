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

        const clear = () => {
            current?.classList.remove("is-glass-hovered");
            current = null;
        };

        const onMove = (e) => {
            const el = e.target instanceof Element ? e.target.closest(GLASS_SELECTOR) : null;
            if (el !== current) {
                clear();
                current = el;
                el?.classList.add("is-glass-hovered");
            }
            if (el) {
                const rect = el.getBoundingClientRect();
                el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
                el.style.setProperty("--my", `${e.clientY - rect.top}px`);
            }
        };

        document.addEventListener("pointermove", onMove, {passive: true});
        document.documentElement.addEventListener("pointerleave", clear);
        window.addEventListener("blur", clear);
        return () => {
            clear();
            document.removeEventListener("pointermove", onMove);
            document.documentElement.removeEventListener("pointerleave", clear);
            window.removeEventListener("blur", clear);
        };
    }, []);
}
