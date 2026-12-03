import "./auth-background.css";

/**
 * Фон экранов авторизации и загрузки.
 *
 * Это намеренно другой рисунок, чем в чате: вместо россыпи «дудлов» —
 * спокойный тёмно-синий фон с мягкими светящимися пятнами. Так экран
 * входа не спорит с формой, а чат остаётся узнаваемым по своим «обоям».
 */
export default function AuthBackground({active = true, className = ""}) {
    return (
        <div className={`fg-auth-bg ${active ? "fg-bg-active" : ""} ${className}`.trim()} aria-hidden="true">
            <span className="fg-auth-orb fg-auth-orb-a"/>
            <span className="fg-auth-orb fg-auth-orb-b"/>
            <span className="fg-auth-orb fg-auth-orb-c"/>
            <span className="fg-auth-vignette"/>
        </div>
    );
}
