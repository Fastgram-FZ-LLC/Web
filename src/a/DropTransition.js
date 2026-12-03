import React, {useLayoutEffect, useRef} from "react";

// Переход «каплей» для Popper (передайте TransitionProps): обёртка получает
// классы `${className} is-in` / `is-out`, а сами анимации задаются в CSS.
// Popper держит содержимое смонтированным, пока мы не вызовем onExited —
// это происходит, когда доиграет анимация закрытия `exitAnimationName`.
// Общий для меню ☰ (quick-menu.css) и панели смайликов (emoji-picker.css).
export default function DropTransition({
    in: inProp,
    onEnter,
    onExited,
    className,
    exitAnimationName,
    style,
    children,
}) {
    const exitedRef = useRef(false);
    const finishExit = () => {
        if (exitedRef.current) return;
        exitedRef.current = true;
        onExited?.();
    };

    useLayoutEffect(() => {
        if (inProp) {
            exitedRef.current = false;
            onEnter?.();
            return undefined;
        }
        // Запасной выход: если браузер не проиграл анимацию (фоновая вкладка),
        // всё равно убираем содержимое.
        const timer = setTimeout(finishExit, 500);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inProp]);

    return (
        <div
            className={`${className} ${inProp ? "is-in" : "is-out"}`}
            style={style}
            onAnimationEnd={(e) => {
                // закрытие закончилось, когда стекло полностью «втянулось»
                if (!inProp && e.animationName === exitAnimationName) finishExit();
            }}
        >
            {children}
        </div>
    );
}
