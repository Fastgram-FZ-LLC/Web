// Рисунок фона чата: выбор хранится на устройстве, фон слушает PATTERN_EVENT.
const KEY = "fg-pattern";
export const PATTERN_EVENT = "fg:pattern-changed";

export const PATTERNS = [
    {id: "doodles", name: "Doodles"},
    {id: "space", name: "Space"},
    {id: "nature", name: "Nature"},
    {id: "love", name: "Love"},
    {id: "sea", name: "Sea"},
    {id: "games", name: "Games"},
    {id: "food", name: "Food"},
    {id: "dots", name: "Dots"},
    {id: "grid", name: "Grid"},
    {id: "lines", name: "Lines"},
    {id: "waves", name: "Waves"},
    {id: "plain", name: "Plain"},
];

export function getPatternId() {
    try {
        const id = localStorage.getItem(KEY);
        return PATTERNS.some((p) => p.id === id) ? id : "doodles";
    } catch {
        return "doodles";
    }
}

export function setPatternId(id) {
    try {
        localStorage.setItem(KEY, id);
    } catch {
        // хранилище недоступно — рисунок действует до перезагрузки
    }
    window.dispatchEvent(new CustomEvent(PATTERN_EVENT, {detail: id}));
}
