import Swal from "sweetalert2";
import {EmojiText} from "./emoji/Emoji";
import {findLinks} from "../utils/Links";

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

// Текст сообщения: ссылки подсвечены, смайлики — картинками.
export default function MessageText({text}) {
    const links = findLinks(text);
    if (!links.length) return <EmojiText text={text}/>;
    const parts = [];
    let from = 0;
    links.forEach((link) => {
        if (link.start > from) parts.push(<EmojiText key={`t${from}`} text={text.slice(from, link.start)}/>);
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
                {link.text}
            </a>,
        );
        from = link.end;
    });
    if (from < text.length) parts.push(<EmojiText key={`t${from}`} text={text.slice(from)}/>);
    return parts;
}
