import React, {useEffect, useMemo, useRef, useState} from "react";
import Popper from "@mui/material/Popper";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightIcon from "@mui/icons-material/ChevronRightRounded";
import DropTransition from "./DropTransition";
import "./css/chat-calendar.css";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

// «2026-12-04» по местному времени
export function localDayKey(timestampSec) {
    const d = new Date(timestampSec * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const monthIndex = (key) => {
    const [y, m] = key.split("-").map(Number);
    return y * 12 + (m - 1);
};

// Календарь у даты в чате: дни с сообщениями подсвечены, по ним можно нажать —
// чат откроется на этом дне. days — Map «ГГГГ-ММ-ДД» → {first_id, count}.
export default function ChatCalendar({anchorEl, open, onClose, initialDay, days, loadingDay, onPick}) {
    const todayKey = localDayKey(Date.now() / 1000);
    const [month, setMonth] = useState(() => monthIndex(initialDay || todayKey));
    // открыли у другой даты — показываем её месяц
    useEffect(() => {
        if (open) setMonth(monthIndex(initialDay || todayKey));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, initialDay]);

    const [minMonth, maxMonth] = useMemo(() => {
        const keys = [...days.keys()];
        if (!keys.length) return [monthIndex(todayKey), monthIndex(todayKey)];
        keys.sort();
        return [monthIndex(keys[0]), Math.max(monthIndex(keys[keys.length - 1]), monthIndex(todayKey))];
    }, [days, todayKey]);

    const year = Math.floor(month / 12);
    const monthNo = month % 12;
    const title = new Date(year, monthNo, 1).toLocaleDateString("en-US", {month: "long", year: "numeric"});
    const cells = useMemo(() => {
        const first = new Date(year, monthNo, 1);
        const lead = (first.getDay() + 6) % 7; // неделя с понедельника
        const total = new Date(year, monthNo + 1, 0).getDate();
        const list = [];
        for (let i = 0; i < lead; i += 1) list.push(null);
        for (let d = 1; d <= total; d += 1) {
            list.push(`${year}-${String(monthNo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
        }
        while (list.length % 7) list.push(null);
        return list;
    }, [year, monthNo]);

    const gridRef = useRef(null);
    const handleClickAway = (event) => {
        if (anchorEl && anchorEl.contains(event.target)) return;
        onClose();
    };

    return (
        <Popper
            open={open}
            anchorEl={anchorEl}
            placement="bottom"
            className="chat-calendar-popper"
            modifiers={[
                {name: "offset", options: {offset: [0, 6]}},
                {name: "preventOverflow", options: {padding: 8}},
                {name: "flip", options: {fallbackPlacements: ["top"]}},
            ]}
            transition
        >
            {({TransitionProps}) => (
                <DropTransition
                    {...TransitionProps}
                    className="chat-calendar-drop"
                    exitAnimationName="fg-cal-clip-out"
                >
                    <ClickAwayListener onClickAway={handleClickAway}>
                        <div
                            className="chat-calendar"
                            role="dialog"
                            aria-label="Jump to date"
                            onKeyDown={(e) => {
                                if (e.key === "Escape") onClose();
                            }}
                        >
                            <div className="chat-calendar-head">
                                <button
                                    type="button"
                                    className="chat-calendar-nav"
                                    aria-label="Previous month"
                                    disabled={month <= minMonth}
                                    onClick={() => setMonth((m) => m - 1)}
                                >
                                    <ChevronLeftIcon/>
                                </button>
                                <span className="chat-calendar-title">{title}</span>
                                <button
                                    type="button"
                                    className="chat-calendar-nav"
                                    aria-label="Next month"
                                    disabled={month >= maxMonth}
                                    onClick={() => setMonth((m) => m + 1)}
                                >
                                    <ChevronRightIcon/>
                                </button>
                            </div>
                            <div className="chat-calendar-grid" ref={gridRef}>
                                {WEEKDAYS.map((w) => (
                                    <span key={w} className="chat-calendar-weekday">{w}</span>
                                ))}
                                {cells.map((key, i) => {
                                    if (!key) return <span key={`e${i}`} className="chat-calendar-empty"/>;
                                    const info = days.get(key);
                                    const cls = [
                                        "chat-calendar-day",
                                        info ? "has-messages" : "",
                                        key === todayKey ? "is-today" : "",
                                        key === initialDay ? "is-current" : "",
                                        key === loadingDay ? "is-loading" : "",
                                    ].filter(Boolean).join(" ");
                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            className={cls}
                                            disabled={!info || Boolean(loadingDay)}
                                            title={info ? `${info.count} message${info.count === 1 ? "" : "s"}` : undefined}
                                            onClick={() => onPick(key, info)}
                                        >
                                            {Number(key.slice(8))}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </ClickAwayListener>
                </DropTransition>
            )}
        </Popper>
    );
}
