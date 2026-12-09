import {useEffect, useMemo, useState} from "react";
import "./pattern-background.css";
import {PATTERN_EVENT, getPatternId} from "../utils/Patterns";

// Набор «дудлов» в духе обоев Telegram/WhatsApp: контурные рисунки,
// предметы и простые каракули. Все они рисуются currentColor, поэтому
// цвет и прозрачность задаются снаружи.
const DOODLES = [
    {
        name: "heart",
        body: <path d="M12 20.2 4.8 13a4.5 4.5 0 0 1 6.4-6.4l.8.8.8-.8A4.5 4.5 0 1 1 19.2 13Z"/>,
    },
    {
        name: "star",
        body: <path d="m12 3.4 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z"/>,
    },
    {
        name: "smile",
        body: <>
            <circle cx="12" cy="12" r="8.6"/>
            <path d="M8.3 14.2c.9 1.5 2.2 2.2 3.7 2.2s2.8-.7 3.7-2.2"/>
            <circle cx="9.2" cy="9.9" r=".8" fill="currentColor" stroke="none"/>
            <circle cx="14.8" cy="9.9" r=".8" fill="currentColor" stroke="none"/>
        </>,
    },
    {
        name: "chat",
        body: <>
            <path d="M4.2 5.2h15.6v10.9H9.5l-4 3v-3H4.2Z"/>
            <circle cx="8.8" cy="10.6" r=".7" fill="currentColor" stroke="none"/>
            <circle cx="12" cy="10.6" r=".7" fill="currentColor" stroke="none"/>
            <circle cx="15.2" cy="10.6" r=".7" fill="currentColor" stroke="none"/>
        </>,
    },
    {
        name: "plane",
        body: <>
            <path d="M21 3 3.4 10.4l6.2 2.2L12 20l3.2-5.8L21 3Z"/>
            <path d="M9.6 12.6 21 3"/>
        </>,
    },
    {
        name: "flower",
        body: <>
            {[0, 60, 120, 180, 240, 300].map((deg) => (
                <ellipse key={deg} cx="12" cy="7" rx="2" ry="3.2" transform={`rotate(${deg} 12 12)`}/>
            ))}
            <circle cx="12" cy="12" r="1.9"/>
        </>,
    },
    {
        name: "leaf",
        body: <>
            <path d="M5 19C5 11 10 5.5 19.2 4.8 19 14 13 19 5 19Z"/>
            <path d="M5.5 18.5C8.5 14 12 10.5 17 8"/>
        </>,
    },
    {
        name: "sun",
        body: <>
            <circle cx="12" cy="12" r="4.2"/>
            <path d="M12 2.2v2.2M12 19.6v2.2M2.2 12h2.2M19.6 12h2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6"/>
        </>,
    },
    {
        name: "moon",
        body: <path d="M20.3 14.2A8.6 8.6 0 0 1 9.8 3.7 8.6 8.6 0 1 0 20.3 14.2Z"/>,
    },
    {
        name: "cloud",
        body: <path d="M6.9 18.3a4.1 4.1 0 0 1-.4-8.2 5.6 5.6 0 0 1 10.7 1.2 3.6 3.6 0 0 1-.3 7Z"/>,
    },
    {
        name: "note",
        body: <>
            <path d="M10 18V6.3l8-2V16"/>
            <circle cx="7.6" cy="18" r="2.4"/>
            <circle cx="15.6" cy="16" r="2.4"/>
        </>,
    },
    {
        name: "camera",
        body: <>
            <path d="M3.8 8.2h4L9.3 6h5.4l1.5 2.2h4v10.6H3.8Z"/>
            <circle cx="12" cy="13.2" r="3.2"/>
        </>,
    },
    {
        name: "coffee",
        body: <>
            <path d="M5 8.3h11v7.4a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z"/>
            <path d="M16 10h1.3a2.4 2.4 0 0 1 0 4.8H16"/>
            <path d="M8.2 4.2c0 .8-.9 1.1-.9 2M11.8 4.2c0 .8-.9 1.1-.9 2"/>
        </>,
    },
    {
        name: "cat",
        body: <>
            <path d="M4.8 9.2 4 4.2l4.7 2.9h6.6L20 4.2l-.8 5v4.4a7.2 7.2 0 0 1-14.4 0Z"/>
            <circle cx="9.3" cy="11.3" r=".8" fill="currentColor" stroke="none"/>
            <circle cx="14.7" cy="11.3" r=".8" fill="currentColor" stroke="none"/>
            <path d="M10.4 14.4h3.2l-1.6 1.5Z"/>
            <path d="M5 13.4 2 12.8M5 15.1 2 16M19 13.4l3-.6M19 15.1l3 .9"/>
        </>,
    },
    {
        name: "fish",
        body: <>
            <path d="M3 12c2.8-4.4 6.6-6 10.2-5.2 2 .5 3.4 1.9 4.8 3.2l3-2.3v8.6l-3-2.3c-1.4 1.3-2.8 2.7-4.8 3.2C9.6 18 5.8 16.4 3 12Z"/>
            <circle cx="8.2" cy="11" r=".8" fill="currentColor" stroke="none"/>
            <path d="M13.4 8.4c-1.2 2-1.2 4.8 0 6.8"/>
        </>,
    },
    {
        name: "balloon",
        body: <>
            <path d="M12 3.2a6 6 0 0 1 6 6c0 3.8-3.2 6.2-6 9-2.8-2.8-6-5.2-6-9a6 6 0 0 1 6-6Z"/>
            <path d="M10.6 18.4 12 20l1.4-1.6"/>
            <path d="M12 20c1.4 1.2.4 2.6-1 3.2"/>
        </>,
    },
    {
        name: "gift",
        body: <>
            <path d="M3.8 8.6h16.4v4.2H3.8Z"/>
            <path d="M5.2 12.8h13.6v7.4H5.2Z"/>
            <path d="M12 8.6v11.6"/>
            <path d="M12 8.6C10.6 5.4 6.5 4.8 6.5 7c0 1.6 2.6 1.6 5.5 1.6Zm0 0c1.4-3.2 5.5-3.8 5.5-1.6 0 1.6-2.6 1.6-5.5 1.6Z"/>
        </>,
    },
    {
        name: "book",
        body: <>
            <path d="M12 6.4C10.2 5 7.2 4.6 4 5v13.2c3.2-.4 6.2 0 8 1.4 1.8-1.4 4.8-1.8 8-1.4V5c-3.2-.4-6.2 0-8 1.4Z"/>
            <path d="M12 6.4v13.2"/>
        </>,
    },
    {
        name: "pencil",
        body: <>
            <path d="m5 19 1.3-4.2L16.6 4.5a2 2 0 0 1 2.9 2.9L9.2 17.7Z"/>
            <path d="m15.5 5.6 2.9 2.9M6.3 14.8l2.9 2.9"/>
        </>,
    },
    {
        name: "apple",
        body: <>
            <path d="M12 7.2c-1.6-1.2-4.6-1.4-6.2.6-2 2.6-.7 8.4 2 11 1.3 1.2 2.8 1.2 4.2.4 1.4.8 2.9.8 4.2-.4 2.7-2.6 4-8.4 2-11-1.6-2-4.6-1.8-6.2-.6Z"/>
            <path d="M12 7c.2-2 1.4-3.4 3.4-4M12.2 4.4c.4-1.2 1.6-1.8 2.8-1.6"/>
        </>,
    },
    {
        name: "paw",
        body: <>
            <path d="M12 21c-3.6 0-5.6-2-5.6-4.4 0-2.2 2.4-4.2 5.6-4.2s5.6 2 5.6 4.2c0 2.4-2 4.4-5.6 4.4Z"/>
            <circle cx="6.8" cy="9" r="2"/>
            <circle cx="10" cy="6.2" r="2.1"/>
            <circle cx="14" cy="6.2" r="2.1"/>
            <circle cx="17.2" cy="9" r="2"/>
        </>,
    },
    {
        name: "planet",
        body: <>
            <circle cx="12" cy="12" r="5.6"/>
            <ellipse cx="12" cy="12" rx="10.2" ry="3.4" transform="rotate(-20 12 12)"/>
        </>,
    },
    {
        name: "bolt",
        body: <path d="M13.2 2.4 5.4 13.4h5.4l-1 8.2 7.8-11h-5.4Z"/>,
    },
    {
        name: "clock",
        body: <>
            <circle cx="12" cy="12" r="8.4"/>
            <path d="M12 7.2v5.2l3 1.8"/>
        </>,
    },
    {
        name: "key",
        body: <>
            <circle cx="8.4" cy="8.4" r="4"/>
            <path d="m11.4 11.4 8 8M16.2 16.2l2-2M18.4 18.4l2-2"/>
        </>,
    },
    {
        name: "umbrella",
        body: <>
            <path d="M3.4 12a8.6 8.6 0 0 1 17.2 0Z"/>
            <path d="M12 12v6.2a2.2 2.2 0 0 1-4.4 0"/>
            <path d="M9.2 4.8c.6-1.6 2.2-2.4 3.8-1.8"/>
        </>,
    },
    {
        name: "bell",
        body: <>
            <path d="M6 16.8h12l-1.4-2.4v-4a4.6 4.6 0 0 0-9.2 0v4Z"/>
            <path d="M10 19.6a2 2 0 0 0 4 0"/>
        </>,
    },
    {
        name: "pin",
        body: <>
            <path d="M12 21s6-5.6 6-10.2a6 6 0 1 0-12 0C6 15.4 12 21 12 21Z"/>
            <circle cx="12" cy="10.6" r="2.2"/>
        </>,
    },
    {
        name: "phone",
        body: <path d="M6.5 3.5 9 8l-2 2c1 2.2 2.8 4 5 5l2-2 4.5 2.5-1 3c-.3 1-1.2 1.5-2.2 1.4C8.6 19.5 4.5 15.4 4 8.7c-.1-1 .4-1.9 1.4-2.2Z"/>,
    },
    {
        name: "mail",
        body: <>
            <rect x="3.5" y="6" width="17" height="12" rx="2"/>
            <path d="m4 7 8 6 8-6"/>
        </>,
    },
    {
        name: "mic",
        body: <>
            <rect x="9" y="3" width="6" height="10" rx="3"/>
            <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>
        </>,
    },
    {
        name: "clip",
        body: <path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7.5-7.5"/>,
    },
    {
        name: "play",
        body: <>
            <circle cx="12" cy="12" r="8.5"/>
            <path d="m10 8.5 5 3.5-5 3.5Z"/>
        </>,
    },
    {
        name: "squiggle",
        body: <path d="M3 14c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/>,
    },
    {
        name: "wave",
        body: <path d="M2.5 12c2.6-5 5.2 5 7.8 0s5.2 5 7.8 0 2.6-3.4 3.4-1.4"/>,
    },
    {
        name: "spiral",
        body: <path d="M12 12a1.5 1.5 0 1 0 3 0 3 3 0 0 0-6 0 4.5 4.5 0 0 0 9 0 6 6 0 0 0-12 0"/>,
    },
    {
        name: "asterisk",
        body: <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>,
    },
    {
        name: "dots",
        body: <>
            <circle cx="6" cy="8" r="1.3" fill="currentColor" stroke="none"/>
            <circle cx="12" cy="5.5" r=".9" fill="currentColor" stroke="none"/>
            <circle cx="17.5" cy="9" r="1.5" fill="currentColor" stroke="none"/>
            <circle cx="9" cy="14" r="1.1" fill="currentColor" stroke="none"/>
            <circle cx="15.5" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>
            <circle cx="6.5" cy="19" r=".8" fill="currentColor" stroke="none"/>
        </>,
    },
    {
        name: "zigzag",
        body: <path d="m3 15 4.5-6 4.5 6 4.5-6 4.5 6"/>,
    },
    {
        name: "feather",
        body: <>
            <path d="M20 4C9 4 4.5 10 4 18c8 .5 14-4 16-14Z"/>
            <path d="M4.5 19.5 19 5M8 15.5h5M11 12h5M14 8.5h4"/>
        </>,
    },
    {
        name: "house",
        body: <>
            <path d="m3.8 11.2 8.2-7 8.2 7"/>
            <path d="M6 10v9.2h12V10"/>
            <path d="M10 19.2v-5h4v5"/>
        </>,
    },
    {
        name: "mushroom",
        body: <>
            <path d="M4.2 11.2c0-4.1 3.5-7.2 7.8-7.2s7.8 3.1 7.8 7.2Z"/>
            <path d="M9.2 11.2v5.4a2.8 2.8 0 0 0 5.6 0v-5.4"/>
            <circle cx="9.4" cy="7.8" r=".7" fill="currentColor" stroke="none"/>
            <circle cx="13.6" cy="6.9" r=".9" fill="currentColor" stroke="none"/>
        </>,
    },
    {
        name: "duck",
        body: <>
            <path d="M3.4 16.2c2.6 1.6 6.6 1.7 9.5-.2 2-1.3 2.5-3.4 1.9-5.2-.5-1.6-1.9-2.6-3.4-2.3-1.7.3-2.5 1.9-2.3 3.5l-2.6.9-2.3 1.5Z"/>
            <path d="M14.2 9.2c1.1-.4 2.3-.3 3.1.4l2.1 1.6-2.8.6"/>
            <circle cx="13.2" cy="8" r=".6" fill="currentColor" stroke="none"/>
            <path d="m5.8 14.6-.8 2M8.6 15.1l-.4 2.2"/>
        </>,
    },
    {
        name: "arrow",
        body: <>
            <path d="M4 12h15"/>
            <path d="m13.4 6.2 6.1 5.8-6.1 5.8"/>
        </>,
    },
    {
        name: "cherry",
        body: <>
            <circle cx="8.2" cy="17" r="3.4"/>
            <circle cx="15.8" cy="18" r="3"/>
            <path d="M8.4 13.6c.4-3.2 2-5.6 4.4-7.2M16 15c-.6-3 .2-5.4 2.2-7.2M12.8 6.4c-1.4-.2-2.4-.9-3-2.1 1.6-.2 2.8.4 3.6 1.5"/>
        </>,
    },
    {
        name: "crown",
        body: <>
            <path d="M4 17.2h16l1-9.2-5.2 4.2L12 4.6l-3.8 7.6L3 8Z"/>
            <path d="M4.6 20h14.8"/>
        </>,
    },
    // ---- дополнительные рисунки для тематических наборов ----
    {name: "rocket", body: <>
        <path d="M12 2.8c3 2.2 4.2 5.6 4.2 9.2l-1 4.4H8.8L7.8 12c0-3.6 1.2-7 4.2-9.2Z"/>
        <circle cx="12" cy="9.6" r="1.6"/>
        <path d="M7.9 13.4 5 16.6l.6 2.8 3.2-1.6M16.1 13.4 19 16.6l-.6 2.8-3.2-1.6M10.4 19.4 12 22l1.6-2.6"/>
    </>},
    {name: "comet", body: <>
        <circle cx="16" cy="8" r="3.2"/>
        <path d="M13.6 10.4 4 20M11.4 8 3 11M16 12.6 13 21"/>
    </>},
    {name: "ufo", body: <>
        <ellipse cx="12" cy="14" rx="9" ry="3.4"/>
        <path d="M7.6 12.6c0-3 2-5.2 4.4-5.2s4.4 2.2 4.4 5.2M9 17.2 6.6 21M15 17.2l2.4 3.8"/>
        <circle cx="8" cy="14.2" r=".7" fill="currentColor" stroke="none"/>
        <circle cx="12" cy="15" r=".7" fill="currentColor" stroke="none"/>
        <circle cx="16" cy="14.2" r=".7" fill="currentColor" stroke="none"/>
    </>},
    {name: "tree", body: <>
        <path d="M12 3.2 6 11h3.4l-3.8 5.6h12.8L14.6 11H18Z"/>
        <path d="M12 16.6V21"/>
    </>},
    {name: "mountain", body: <>
        <path d="M2.8 19.6 9.4 7.6l4 6.8 2.4-3.6 5.4 8.8Z"/>
        <path d="m7.4 11.2 2 1.6 2-1.6"/>
    </>},
    {name: "butterfly", body: <>
        <path d="M12 7.6c-1-3.6-5-4.8-6.8-2.8-1.6 2 0 5.2 2.4 6.2-2.6 1-3.2 4.6-1.2 6 2 1.4 4.8-.4 5.6-3.4"/>
        <path d="M12 7.6c1-3.6 5-4.8 6.8-2.8 1.6 2 0 5.2-2.4 6.2 2.6 1 3.2 4.6 1.2 6-2 1.4-4.8-.4-5.6-3.4"/>
        <path d="M12 6.6v11M12 6.6 10 4M12 6.6 14 4"/>
    </>},
    {name: "drop", body: <>
        <path d="M12 3.4c3.6 4.4 5.8 7.4 5.8 10.4a5.8 5.8 0 0 1-11.6 0c0-3 2.2-6 5.8-10.4Z"/>
        <path d="M9.2 14.4a3 3 0 0 0 2 2.6"/>
    </>},
    {name: "snowflake", body: <>
        <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>
        <path d="m9.6 4.8 2.4 2 2.4-2M9.6 19.2l2.4-2 2.4 2"/>
    </>},
    {name: "lips", body: <>
        <path d="M3.4 12.2c2.6-3.4 5.2-4 8.6-2 3.4-2 6-1.4 8.6 2-2.6 4.8-5.4 6.2-8.6 6.2s-6-1.4-8.6-6.2Z"/>
        <path d="M3.4 12.2c3.2 1 5.4 1.2 8.6 1.2s5.4-.2 8.6-1.2"/>
    </>},
    {name: "ring", body: <>
        <circle cx="12" cy="15" r="5.6"/>
        <path d="M9.4 6.2 12 3l2.6 3.2L12 9.4Z"/>
    </>},
    {name: "rose", body: <>
        <path d="M12 4.4c-3 0-5 2-5 4.6s2.2 4.8 5 4.8 5-2.2 5-4.8-2-4.6-5-4.6Z"/>
        <path d="M9.4 8.8c1-1 3.4-1.2 4.4.2M12 13.8V21M12 17.6c-1.8-.2-3.2-1.2-3.8-2.8 1.8-.2 3.2.6 3.8 2.8Z"/>
    </>},
    {name: "anchor", body: <>
        <circle cx="12" cy="5.6" r="1.8"/>
        <path d="M12 7.4V21M7.4 11.4h9.2M4.4 14c.6 3.8 3.8 7 7.6 7s7-3.2 7.6-7"/>
    </>},
    {name: "shell", body: <>
        <path d="M12 20.4 4.6 12.4C3.8 8.4 7 4.6 12 4.6s8.2 3.8 7.4 7.8Z"/>
        <path d="M12 20.4V4.6M12 20.4 8 5.4M12 20.4l4-15"/>
    </>},
    {name: "sailboat", body: <>
        <path d="M12 3.4V16H5.2ZM12 6.6 18.8 16H12M3.6 18.4h16.8l-2.4 3H6Z"/>
    </>},
    {name: "whale", body: <>
        <path d="M3 14c0-4 3.6-7 8.2-7 3.6 0 6.4 2 7.6 5 1-.2 2-1 2.4-2.2.2 2-.6 4-2.4 5-1.6 2.4-4.6 3.6-7.8 3.4C6 18 3 16.6 3 14Z"/>
        <path d="M9 7c0-1.6.6-2.6 1.6-3.4M12.4 7c.4-1.4 1.4-2.4 2.8-2.8"/>
        <circle cx="7.4" cy="12" r=".8" fill="currentColor" stroke="none"/>
    </>},
    {name: "gamepad", body: <>
        <path d="M7 8h10a4.6 4.6 0 0 1 4.4 5.4l-.6 3.2a2.6 2.6 0 0 1-4.4 1.4L14.6 16H9.4l-1.8 2a2.6 2.6 0 0 1-4.4-1.4l-.6-3.2A4.6 4.6 0 0 1 7 8Z"/>
        <path d="M7.4 10.6v3.2M5.8 12.2H9"/>
        <circle cx="15.6" cy="11.4" r=".8" fill="currentColor" stroke="none"/>
        <circle cx="17.6" cy="13" r=".8" fill="currentColor" stroke="none"/>
    </>},
    {name: "dice", body: <>
        <rect x="4" y="4" width="16" height="16" rx="3"/>
        {[[8.6, 8.6], [15.4, 8.6], [12, 12], [8.6, 15.4], [15.4, 15.4]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r=".9" fill="currentColor" stroke="none"/>
        ))}
    </>},
    {name: "headphones", body: <>
        <path d="M4.4 14v-2a7.6 7.6 0 0 1 15.2 0v2"/>
        <rect x="3.4" y="13.6" width="4" height="6.4" rx="1.8"/>
        <rect x="16.6" y="13.6" width="4" height="6.4" rx="1.8"/>
    </>},
    {name: "pizza", body: <>
        <path d="M12 20.8 3.6 6.2c5.6-3.2 11.2-3.2 16.8 0Z"/>
        <path d="M5.6 9.6c4-2 8.8-2 12.8 0"/>
        <circle cx="10" cy="11.6" r="1.1"/>
        <circle cx="13.6" cy="8.4" r="1"/>
        <circle cx="12" cy="15.2" r="1"/>
    </>},
    {name: "icecream", body: <>
        <path d="M7.6 11.4 12 21l4.4-9.6"/>
        <path d="M6.6 11.4a5.4 5.4 0 0 1 10.8 0ZM12 6c0-1.6.8-2.6 2-3"/>
    </>},
    {name: "donut", body: <>
        <circle cx="12" cy="12" r="8.4"/>
        <circle cx="12" cy="12" r="2.8"/>
        <path d="m8 7.2 1.4 1M16 7l-1.4 1.2M5.4 12.4l1.8.2M17 15.8l1.6.8M10 18.2l.4-1.8"/>
    </>},
    {name: "burger", body: <>
        <path d="M4.2 10.2a7.8 7 0 0 1 15.6 0ZM3.6 13.6h16.8"/>
        <path d="M4.6 16.8h14.8c0 2.2-1.6 3.4-3.4 3.4H8c-1.8 0-3.4-1.2-3.4-3.4Z"/>
    </>},
];

// Наборы рисунков: «Doodles» — исходные, остальные тематические.
const BASE_NAMES = DOODLES.slice(0, DOODLES.findIndex(({name}) => name === "rocket")).map(({name}) => name);
export const DOODLE_SETS = {
    doodles: BASE_NAMES,
    space: ["rocket", "comet", "ufo", "planet", "star", "moon", "bolt", "asterisk"],
    nature: ["tree", "mountain", "butterfly", "drop", "snowflake", "leaf", "flower", "sun", "cloud", "mushroom", "feather"],
    love: ["heart", "lips", "ring", "rose", "gift", "mail", "cherry", "balloon", "smile"],
    sea: ["anchor", "shell", "sailboat", "whale", "fish", "wave", "drop", "duck"],
    games: ["gamepad", "dice", "headphones", "note", "play", "mic", "crown", "bolt", "key"],
    food: ["pizza", "icecream", "donut", "burger", "coffee", "apple", "cherry", "mushroom"],
};

const ICON_NAMES = BASE_NAMES;
const DOODLE_BODY = Object.fromEntries(DOODLES.map(({name, body}) => [name, body]));

// Простой PRNG: рисунок должен быть случайным при загрузке страницы,
// но стабильным между ре-рендерами и при переходе авторизация → чаты.
function createRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const PAGE_SEED = (Math.random() * 0xffffffff) >>> 0;
const layoutCache = new Map();

function buildLayout(width, height, set = "doodles") {
    const key = `${width}x${height}:${set}`;
    const cached = layoutCache.get(key);
    if (cached) return cached;

    const random = createRandom((PAGE_SEED ^ Math.imul(width, 73856093) ^ Math.imul(height, 19349663)) >>> 0);

    // Одна «дудла» на ячейку сетки со случайным смещением: так рисунок
    // распределён равномерно, но не выглядит как ровный тайл.
    // Ячейка мельче — рисунков больше и они плотнее (~2.5× прежнего).
    const cell = Math.max(40, Math.min(width, height) * 0.095);
    const cols = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    const items = [];

    let pool = [];
    const nextIcon = () => {
        if (!pool.length) {
            pool = [...(DOODLE_SETS[set] || ICON_NAMES)];
            for (let i = pool.length - 1; i > 0; i--) {
                const j = Math.floor(random() * (i + 1));
                [pool[i], pool[j]] = [pool[j], pool[i]];
            }
        }
        return pool.pop();
    };

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const x = (col + 0.5 + (random() - 0.5) * 0.7) * cell;
            const y = (row + 0.5 + (random() - 0.5) * 0.7) * cell;
            const size = cell * (0.4 + random() * 0.22);
            items.push({
                id: `${row}-${col}`,
                icon: nextIcon(),
                x,
                y,
                size,
                sx: 0.93 + random() * 0.14,
                sy: 0.93 + random() * 0.14,
                rotate: (random() * 2 - 1) * 62,
                // линии тоньше — чуть поднимаем непрозрачность, чтобы узор не пропал
                opacity: 0.08 + random() * 0.08,
            });
        }
    }

    layoutCache.set(key, items);
    return items;
}

// Геометрические рисунки: один <pattern> на весь фон (или на плитку-превью).
export function GeometricPattern({kind, id, scale = 1}) {
    const k = scale;
    const common = {fill: "none", stroke: "currentColor", strokeWidth: 1, vectorEffect: "non-scaling-stroke", strokeLinecap: "round"};
    let size = 0;
    let body = null;
    if (kind === "dots") {
        size = 26 * k;
        body = <circle cx={size / 2} cy={size / 2} r={1.6} fill="currentColor"/>;
    } else if (kind === "grid") {
        size = 36 * k;
        body = <path d={`M ${size} 0 L 0 0 0 ${size}`} {...common}/>;
    } else if (kind === "lines") {
        size = 22 * k;
        body = <path d={`M -2 ${size + 2} L ${size + 2} -2`} {...common}/>;
    } else if (kind === "waves") {
        size = 48 * k;
        body = <path d={`M 0 ${size / 2} Q ${size / 4} ${size / 5} ${size / 2} ${size / 2} T ${size} ${size / 2}`} {...common}/>;
    }
    if (!body) return null;
    return (
        <>
            <defs>
                <pattern id={id} width={size} height={kind === "waves" ? size * 0.5 : size} patternUnits="userSpaceOnUse">
                    {kind === "waves" ? <g transform={`translate(0 ${-size * 0.25})`}>{body}</g> : body}
                </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${id})`}/>
        </>
    );
}

// Превью набора для настроек: четыре рисунка набора.
export function DoodleSample({set}) {
    const names = (DOODLE_SETS[set] || []).slice(0, 4);
    return (
        <svg viewBox="0 0 96 30" width="100%" height="100%" aria-hidden="true" style={{color: "inherit"}}>
            {names.map((name, i) => (
                <g key={name} transform={`translate(${2 + i * 23.5} 3) scale(0.95)`} fill="none" stroke="currentColor"
                   strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    {DOODLE_BODY[name]}
                </g>
            ))}
        </svg>
    );
}

function getViewport() {
    if (typeof window === "undefined") return {width: 1440, height: 900};
    return {width: window.innerWidth, height: window.innerHeight};
}

export default function PatternBackground({active = true, className = ""}) {
    const [viewport, setViewport] = useState(getViewport);
    const [pattern, setPattern] = useState(getPatternId);
    useEffect(() => {
        const onPattern = (e) => setPattern(e.detail || getPatternId());
        window.addEventListener(PATTERN_EVENT, onPattern);
        return () => window.removeEventListener(PATTERN_EVENT, onPattern);
    }, []);
    const items = useMemo(
        () => (DOODLE_SETS[pattern] ? buildLayout(viewport.width, viewport.height, pattern) : []),
        [viewport.width, viewport.height, pattern]
    );

    useEffect(() => {
        let timer = null;
        const onResize = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const next = getViewport();
                setViewport((prev) => (
                    Math.abs(prev.width - next.width) < 24 && Math.abs(prev.height - next.height) < 24
                        ? prev
                        : next
                ));
            }, 150);
        };
        window.addEventListener("resize", onResize);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("resize", onResize);
        };
    }, []);

    return (
        <div className={`fg-pattern-bg ${active ? "fg-bg-active" : ""} ${className}`.trim()} aria-hidden="true">
            <svg
                className="fg-pattern-svg"
                viewBox={`0 0 ${viewport.width} ${viewport.height}`}
                width="100%"
                height="100%"
                preserveAspectRatio="xMidYMid slice"
                focusable="false"
            >
                {!DOODLE_SETS[pattern] && pattern !== "plain" && (
                    <g opacity="0.16"><GeometricPattern kind={pattern} id="fg-bg-geo"/></g>
                )}
                {items.map(({id, icon, x, y, size, sx, sy, rotate, opacity}) => (
                    <g
                        key={id}
                        transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rotate.toFixed(2)}) scale(${(size / 24 * sx).toFixed(4)} ${(size / 24 * sy).toFixed(4)}) translate(-12 -12)`}
                        opacity={opacity}
                        fill="none"
                        stroke="currentColor"
                        /* толщина в пикселях экрана (vector-effect в CSS), а не
                           растущая вместе с размером рисунка */
                        strokeWidth="1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        {DOODLE_BODY[icon]}
                    </g>
                ))}
            </svg>
        </div>
    );
}
