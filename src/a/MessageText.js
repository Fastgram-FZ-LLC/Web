import Swal from "sweetalert2";
import {EmojiText} from "./emoji/Emoji";
import {findLinks, findMentions} from "../utils/Links";

// Переход по ссылке — только после подтверждения, в новой вкладке.
// В окне показываем разобранный адрес: подменные буквы в домене видны как xn--…
function confirmOpen(event, href) {
    event.preventDefault();
    event.stopPropagation();
    Swal.fire({
        title: "Open link?",
        text: href,
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "Open",
        cancelButtonText: "Cancel",
        // открываем прямо из клика по кнопке — иначе браузер примет за всплывающее окно
        preConfirm: () => {
            window.open(href, "_blank", "noopener,noreferrer");
        },
    });
}

// Форматирование из contents.entities (позиции — как в JS-строке).
const STYLE_TAGS = {bold: "strong", italic: "em", underline: "u", strike: "s", code: "code", pre: "pre"};

// Кусок текста [start, end): режем по границам форматирования и оборачиваем в теги.
function renderStyled(text, start, end, styles, clean = (piece) => piece) {
    const cuts = new Set([start, end]);
    styles.forEach((s) => [s.offset, s.offset + s.length].forEach((at) => at > start && at < end && cuts.add(at)));
    const points = [...cuts].sort((a, b) => a - b);
    return points.slice(0, -1).map((from, i) => {
        const to = points[i + 1];
        return styles
            .filter((s) => s.offset <= from && s.offset + s.length >= to)
            .reduce((child, s) => {
                const Tag = STYLE_TAGS[s.type];
                return <Tag key={`${from}-${s.type}`}>{child}</Tag>;
            }, <EmojiText key={`t${from}`} text={clean(text.slice(from, to))}/>);
    });
}

// Строка в списке чатов: то же форматирование, без ссылок; пустые строки не занимают места.
export function PreviewText({text, entities}) {
    const source = String(text ?? "");
    const oneBreak = (piece) => piece.replace(/\n\s*\n/g, "\n");
    const styles = Array.isArray(entities) ? entities.filter((e) => STYLE_TAGS[e?.type] && e.length > 0) : [];
    if (!styles.length) return <EmojiText text={oneBreak(source)}/>;
    return renderStyled(source, 0, source.length, styles, oneBreak);
}

// Текст сообщения: ссылки и @username подсвечены, смайлики — картинками, форматирование — тегами.
export default function MessageText({text, entities, onMention}) {
    const styles = Array.isArray(entities) ? entities.filter((e) => STYLE_TAGS[e?.type] && e.length > 0) : [];
    // внутри ссылки и внутри кода «@» — просто буква
    const links = findLinks(text);
    const taken = links.concat(styles
        .filter((s) => s.type === "code" || s.type === "pre")
        .map((s) => ({start: s.offset, end: s.offset + s.length})));
    const mentions = onMention
        ? findMentions(text).filter((m) => !taken.some((t) => m.start < t.end && m.end > t.start))
        : [];
    const marked = links.concat(mentions).sort((a, b) => a.start - b.start);
    if (!marked.length && !styles.length) return <EmojiText text={text}/>;
    const parts = [];
    let from = 0;
    const pushText = (to) => {
        if (to > from) parts.push(...renderStyled(text, from, to, styles));
    };
    marked.forEach((link) => {
        pushText(link.start);
        if (link.username) {
            const open = (event) => {
                event.preventDefault();
                event.stopPropagation();
                onMention(link.username);
            };
            parts.push(
                <a
                    key={`m${link.start}`}
                    className="message-link message-mention"
                    href={`https://fast.pp.ua/${link.username}`}
                    draggable={false}
                    onClick={open}
                    onAuxClick={(e) => e.button === 1 && open(e)}
                >
                    {renderStyled(text, link.start, link.end, styles)}
                </a>,
            );
            from = link.end;
            return;
        }
        parts.push(
            <a
                key={`l${link.start}`}
                className="message-link"
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                draggable={false}
                onClick={(e) => confirmOpen(e, link.href)}
                onAuxClick={(e) => e.button === 1 && confirmOpen(e, link.href)}
            >
                {renderStyled(text, link.start, link.end, styles)}
            </a>,
        );
        from = link.end;
    });
    pushText(text.length);
    return parts;
}
