// Поиск ссылок в тексте сообщения: http(s)://…, www.…, домен, IPv4 — с портом и путём.

// Домены без схемы, порта и пути считаем ссылкой только с известной зоной —
// иначе «index.js» или «привет.как дела» стали бы ссылками.
const KNOWN_TLDS = new Set((
    "com net org edu gov mil int info biz name pro app dev io ai me co tv gg cc ly to xyz online site website " +
    "store shop tech cloud digital space world live news blog top club fun art design studio agency email link " +
    "chat group team network systems solutions services company host page wiki games " +
    "ru su rf ua by kz uz kg tj am ge az md ee lv lt pl cz sk hu ro bg rs hr si gr tr cy il ae sa qa ir pk in " +
    "cn hk tw jp kr vn th my sg id ph au nz ca us mx br ar cl pe uy za eg ma ng ke " +
    "uk de fr it es pt nl be lu ch at dk se no fi is ie eu asia рф рус бел укр қаз москва онлайн сайт"
).split(" "));

const IPV4 = "(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)";
const LABEL = "[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]{0,61}[\\p{L}\\p{N}])?";
const DOMAIN = `(?:${LABEL}\\.)+(?:xn--[a-z0-9-]{2,}|\\p{L}{2,24})`;
const TAIL = "(?::\\d{1,5})?(?:[/?#][^\\s<>\"]*)?";
const LINK = new RegExp(
    `https?://[^\\s<>"]+|(?:${IPV4}|localhost(?=:\\d)|${DOMAIN})(?![\\p{L}\\p{N}_@-]|\\.[\\p{L}\\p{N}])${TAIL}`,
    "giu",
);

// знаки препинания и лишние скобки в конце — не часть ссылки
function trimTail(raw) {
    let link = raw;
    for (;;) {
        const last = link.slice(-1);
        const open = {")": "(", "]": "[", "}": "{"}[last];
        if (".,;:!?'»”’…*_".includes(last) || (open && link.split(open).length < link.split(last).length)) {
            link = link.slice(0, -1);
        } else {
            return link;
        }
    }
}

function toHref(link) {
    if (/^https?:\/\//i.test(link)) return link;
    const [, host, port, path] = link.match(/^([^:/?#]+)(?::(\d+))?([/?#].*)?$/u) ?? [];
    if (!host || (port && (Number(port) < 1 || Number(port) > 65535))) return null;
    const isIp = new RegExp(`^${IPV4}$`).test(host);
    const bare = !isIp && !port && !path && !/^www\./i.test(host);
    if (bare && !KNOWN_TLDS.has(host.split(".").pop().toLowerCase())) return null;
    // у адресов по IP и с нестандартным портом сертификата обычно нет
    const secure = port ? port === "443" : !isIp;
    return `${secure ? "https" : "http"}://${link}`;
}

// @username: не часть почты, слова или адреса
const MENTION = /(?<![\p{L}\p{N}_@./-])@([A-Za-z][A-Za-z0-9_]{2,31})(?![\p{L}\p{N}_@]|\.[\p{L}\p{N}])/gu;

// [{start, end, username}] по порядку появления.
export function findMentions(text) {
    const source = String(text ?? "");
    if (!source.includes("@")) return [];
    return Array.from(source.matchAll(MENTION),
        (match) => ({start: match.index, end: match.index + match[0].length, username: match[1]}));
}

// [{start, end, text, href}] по порядку появления.
export function findLinks(text) {
    const source = String(text ?? "");
    if (!source.includes(".") && !source.includes("://") && !source.includes("localhost:")) return [];
    const found = [];
    for (const match of source.matchAll(LINK)) {
        const before = source[match.index - 1] ?? "";
        // часть почты, слова или имени файла (user@mail.com, a_b.com)
        if (/[\p{L}\p{N}_@.-]/u.test(before)) continue;
        const link = trimTail(match[0]);
        let href = toHref(link);
        try {
            href = href && new URL(href).href;
        } catch {
            href = null;
        }
        if (href) found.push({start: match.index, end: match.index + link.length, text: link, href});
    }
    return found;
}
