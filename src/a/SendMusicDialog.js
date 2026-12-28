import Swal from "sweetalert2";
import {fileSizeLabel} from "../utils/Files";
import {formatClock} from "./VideoViewer";
import "./css/send-music.css";

// Окно при отправке «картинки с музыкой»: превью обложки и два варианта на выбор.
// Только createElement и textContent: название файла не становится разметкой.

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function option(kind, glyph, title, text, size, recommended) {
    const button = el("button", `sm-option${recommended ? " is-recommended" : ""}`);
    button.type = "button";
    button.dataset.choice = kind;
    button.append(el("span", "sm-glyph", glyph));
    const body = el("span", "sm-option-body");
    body.append(el("b", null, title), el("small", null, text));
    button.append(body, el("span", "sm-size", size));
    return button;
}

// Возвращает "music", "video" или null (отправку отменили).
export async function askSendAsMusic({file, cover, title, audioBytes, seconds}) {
    const root = el("div", "sm");
    const art = el("div", "sm-art");
    const image = el("img");
    image.alt = "";
    image.draggable = false;
    image.src = URL.createObjectURL(cover);
    art.append(image, el("span", "sm-badge", "♪"));
    const name = el("div", "sm-name", title);
    name.title = title;
    const meta = el("div", "sm-meta", `One picture with sound${seconds > 0 ? ` · ${formatClock(seconds)}` : ""}`);
    const list = el("div", "sm-options");
    list.append(
        option("music", "♪", "Send as music", "Plays in the audio player, the picture becomes its cover",
            audioBytes > 0 ? fileSizeLabel(audioBytes) : "", true),
        option("video", "▶", "Send as video", "Stays a video, as it is", fileSizeLabel(file.size), false)
    );
    root.append(art, name, meta, list);

    let choice = null;
    await Swal.fire({
        html: root,
        showConfirmButton: false,
        showCloseButton: true,
        backdrop: true,
        customClass: {popup: "sm-popup"},
        didOpen: () => {
            list.addEventListener("click", (event) => {
                const picked = event.target.closest?.("[data-choice]");
                if (!picked) return;
                choice = picked.dataset.choice;
                Swal.close();
            });
            list.querySelector("[data-choice=music]")?.focus();
        },
        willClose: () => URL.revokeObjectURL(image.src),
    });
    return choice;
}
