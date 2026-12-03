import React, {useEffect, useLayoutEffect, useRef} from 'react';
import Popper from '@mui/material/Popper';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import AddCommentIcon from '@mui/icons-material/AddCommentOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import "./css/quick-menu.css";

// Точка, из которой растёт меню, — центр кнопки ☰ относительно левого верхнего угла меню
// (меню стоит под кнопкой, выровнено по её левому краю, с отступом 4px).
function getOriginFromAnchor(anchorEl) {
    if (!anchorEl) return "0 0";
    const {width, height} = anchorEl.getBoundingClientRect();
    return `${width / 2}px ${-(height / 2 + 4)}px`;
}

// Появление «каплей»: меню медленно вытягивается из кнопки ☰, растекается
// с перелётом и несколько раз упруго покачивается, прежде чем замереть.
// Закрываясь, втягивается обратно в кнопку. Анимация — в quick-menu.css;
// Popper держит меню смонтированным, пока мы не вызовем onExited.
function DropTransition({in: inProp, onEnter, onExited, origin, children}) {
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
        // всё равно убираем меню.
        const timer = setTimeout(finishExit, 500);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inProp]);

    return (
        <div
            className={`quick-menu-drop ${inProp ? "is-in" : "is-out"}`}
            style={{transformOrigin: origin}}
            onAnimationEnd={(e) => {
                // закрытие закончилось, когда стекло полностью «втянулось»
                if (!inProp && e.animationName === "fg-drop-clip-out") finishExit();
            }}
        >
            {children}
        </div>
    );
}

// Быстрое меню под кнопкой ☰: небольшое окошко без затемнения фона.
export default function QuickMenu({anchorEl, open, onClose, onCreateChat, onInviteFriend, onOpenSettings}) {
    const items = [
        {key: "create", label: "New chat", icon: <AddCommentIcon/>, action: onCreateChat},
        {key: "invite", label: "Invite a friend", icon: <PersonAddIcon/>, action: onInviteFriend},
        {key: "settings", label: "Settings", icon: <SettingsIcon/>, action: onOpenSettings, separated: true},
    ];

    const leaveTimerRef = useRef(null);
    useEffect(() => {
        if (!open) clearTimeout(leaveTimerRef.current);
        return () => clearTimeout(leaveTimerRef.current);
    }, [open]);

    const handleClickAway = (event) => {
        // клик по самой кнопке ☰ обрабатывает её onClick (переключение)
        if (anchorEl && anchorEl.contains(event.target)) return;
        onClose();
    };

    return (
        <Popper
            open={open}
            anchorEl={anchorEl}
            placement="bottom-start"
            className="quick-menu-popper"
            modifiers={[{name: "offset", options: {offset: [0, 4]}}]}
            transition
        >
            {({TransitionProps}) => (
            <DropTransition {...TransitionProps} origin={getOriginFromAnchor(anchorEl)}>
            <ClickAwayListener onClickAway={handleClickAway}>
                <div
                    className="quick-menu"
                    role="menu"
                    // Курсор побывал в меню и ушёл — закрываем (с небольшой задержкой,
                    // чтобы случайный выход за край не захлопывал меню).
                    onMouseEnter={() => clearTimeout(leaveTimerRef.current)}
                    onMouseLeave={() => {
                        clearTimeout(leaveTimerRef.current);
                        leaveTimerRef.current = setTimeout(onClose, 600);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") onClose();
                    }}
                >
                    {items.map((item, idx) => (
                        <React.Fragment key={item.key}>
                        {item.separated && <div className="quick-menu-sep" role="separator"/>}
                        <button
                            type="button"
                            role="menuitem"
                            className="quick-menu-item"
                            autoFocus={idx === 0}
                            onClick={() => {
                                onClose();
                                item.action?.();
                            }}
                        >
                            <span className="quick-menu-icon">{item.icon}</span>
                            <span>{item.label}</span>
                        </button>
                        </React.Fragment>
                    ))}
                </div>
            </ClickAwayListener>
            </DropTransition>
            )}
        </Popper>
    );
}
