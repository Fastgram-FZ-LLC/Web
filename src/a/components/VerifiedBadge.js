import {useId} from "react";
import "../css/verified-badge.css";

// Знак подтверждённого аккаунта — «кольцо»: тёмная середина в цвет темы,
// тонкий ободок с переливом «лайм» (лаймовый → зелёный → бирюзовый) и галочка
// того же перелива. Без анимаций.

const CHECK = "M7.4 12.3l3.1 3.1 6.1-6.5";

// Размер по умолчанию — от шрифта ника рядом (см. verified-badge.css): знак
// чуть выше заглавных букв и стоит по их центру. size (px) — фиксированный размер.
export default function VerifiedBadge({size, className = "", title = "Verified account"}) {
    const ring = `vb-ring-${useId().replace(/:/g, "")}`;
    // в мелком размере линии чуть толще, чтобы знак читался
    const small = !size || size <= 20;
    const ringWidth = small ? 2.6 : 2.2;
    const checkWidth = small ? 3 : 2.4;
    const r = 12 - ringWidth / 2;
    return (
        <span
            className={`verified-badge ${className}`.trim()}
            style={size ? {"--vb-size": `${size}px`} : undefined}
            role="img"
            aria-label={title}
            title={title}
        >
            <svg viewBox="-1.5 -1.5 27 27" width="100%" height="100%" focusable="false" aria-hidden="true" style={{overflow: "visible"}}>
                <defs>
                    <linearGradient id={ring} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                        <stop offset="0" stopColor="#d9ff8a"/>
                        <stop offset="0.5" stopColor="#6fe39a"/>
                        <stop offset="1" stopColor="#22b8a6"/>
                    </linearGradient>
                </defs>
                <circle cx="12" cy="12" r={r} fill="#16302b"/>
                <circle cx="12" cy="12" r={r} fill="none" stroke={`url(#${ring})`} strokeWidth={ringWidth}/>
                <path d={CHECK} fill="none" stroke={`url(#${ring})`} strokeWidth={checkWidth}
                      strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
        </span>
    );
}
