import {flushSync} from "react-dom";

// «Плеск»: новое оформление расходится кругом от точки клика (View Transitions).
// Где API нет или включено «уменьшить анимацию» — просто применяем сразу.
// На телефонах — лёгкое растворение вместо круга: маска-круг на весь экран
// перерисовывается каждый кадр и там лагает.
const isLightDevice = () => window.matchMedia?.("(max-width: 768px), (hover: none) and (pointer: coarse)").matches;

export function splash(event, apply) {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) {
        apply();
        return;
    }
    const rect = event?.currentTarget?.getBoundingClientRect?.();
    const x = event?.clientX || (rect ? rect.left + rect.width / 2 : window.innerWidth / 2);
    const y = event?.clientY || (rect ? rect.top + rect.height / 2 : window.innerHeight / 2);
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    document.documentElement.classList.add("fg-splashing");
    const transition = document.startViewTransition(() => flushSync(apply));
    transition.ready.then(() => {
        if (isLightDevice()) {
            document.documentElement.animate(
                {opacity: [0, 1]},
                {duration: 260, easing: "ease-out", pseudoElement: "::view-transition-new(root)"}
            );
            return;
        }
        document.documentElement.animate(
            {clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]},
            {duration: 750, easing: "cubic-bezier(0.22, 0.8, 0.28, 1)", pseudoElement: "::view-transition-new(root)"}
        );
    }).catch(() => {});
    transition.finished.finally(() => document.documentElement.classList.remove("fg-splashing"));
}
