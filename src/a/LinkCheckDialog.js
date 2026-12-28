import Swal from "sweetalert2";
import {checkLink, hostOf} from "../utils/LinkReputation";
import "./css/link-check.css";

// Окно перед переходом по ссылке — обычное окно приложения (как остальные): вердикт, шкала
// репутации, кому принадлежит домен и пара строк о том, что проверено.

const VERDICTS = {
    safe: {tone: "safe"},
    unknown: {tone: "unknown"},
    warning: {tone: "warning"},
    danger: {tone: "danger"},
};

// Только createElement и textContent: ни домен, ни название компании из ответа не становятся разметкой.
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function logoUrl() {
    return `${process.env.PUBLIC_URL || ""}/logo.ico?v=1`;
}

const SVG = "http://www.w3.org/2000/svg";

function svg(tag, attrs) {
    const node = document.createElementNS(SVG, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    return node;
}

// Щит с отметкой вердикта: галочка, вопрос, восклицательный знак или крест.
const SHIELD_MARK = {
    safe: "M8.5 12.4l2.5 2.5 4.6-5.2",
    unknown: "M9.6 9.6a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.2 1-1.2 1.9M12 16.6v.1",
    warning: "M12 8v5M12 16.4v.1",
    danger: "M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6",
};

function shield(tone) {
    const box = el("div", "lc-shield");
    const icon = svg("svg", {viewBox: "0 0 24 24", width: "44", height: "44", fill: "none"});
    icon.append(svg("path", {
        d: "M12 2.6l7.4 2.7v5.6c0 4.5-3 8.2-7.4 10.5-4.4-2.3-7.4-6-7.4-10.5V5.3L12 2.6z",
        class: "lc-shield-body",
    }));
    if (tone) {
        icon.append(svg("path", {
            d: SHIELD_MARK[tone] || SHIELD_MARK.unknown,
            class: "lc-shield-mark",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
        }));
    } else {
        icon.append(svg("circle", {cx: "12", cy: "11.6", r: "3.2", class: "lc-shield-scan"}));
    }
    box.append(icon);
    return box;
}

const HEADLINE = {
    safe: "This link looks safe",
    unknown: "We could not verify this link",
    warning: "Be careful with this link",
    danger: "This link is dangerous",
};

// Полукруглая шкала: заливка растёт до баллa, число — в середине.
function gauge(score) {
    const root = el("div", "lc-gauge");
    const arc = svg("svg", {viewBox: "0 0 120 68", width: "168", height: "95"});
    const path = "M10 60 A50 50 0 0 1 110 60";
    const defs = svg("defs");
    const grad = svg("linearGradient", {id: "lc-grad", x1: "0", x2: "1", y1: "0", y2: "0"});
    [["0", "#ff5d5d"], ["0.3", "#ff9c4d"], ["0.55", "#ffd24d"], ["0.78", "#9bdc5a"], ["1", "#3ed68c"]].forEach(([o, c]) => {
        grad.append(svg("stop", {offset: o, "stop-color": c}));
    });
    defs.append(grad);
    const track = svg("path", {d: path, class: "lc-gauge-track", "stroke-linecap": "round"});
    const fill = svg("path", {d: path, class: "lc-gauge-fill", "stroke-linecap": "round", stroke: "url(#lc-grad)"});
    const length = Math.PI * 50;
    fill.style.strokeDasharray = `${length}`;
    fill.style.strokeDashoffset = `${length}`;
    arc.append(defs, track, fill);
    const value = el("div", "lc-gauge-value");
    value.append(el("b", null, score == null ? "…" : String(score)), el("small", null, "of 100"));
    root.append(arc, value);
    if (score != null) {
        requestAnimationFrame(() => requestAnimationFrame(() => {
            fill.style.strokeDashoffset = `${length * (1 - score / 100)}`;
        }));
    }
    return root;
}

function brandRow(image, label, name) {
    const row = el("div", "lc-brand");
    if (image) {
        const img = el("img");
        img.src = image;
        img.alt = "";
        img.width = 36;
        img.height = 36;
        row.append(img);
    } else {
        row.append(el("span", "lc-brand-letter", name.slice(0, 1)));
    }
    const text = el("span", "lc-brand-text");
    text.append(el("small", null, label), el("b", null, name));
    row.append(text);
    return row;
}

function body(host, result, secure) {
    const root = el("div", "lc");
    root.append(shield(result ? result.verdict : null));
    root.append(el("div", "lc-headline", result ? (HEADLINE[result.verdict] || HEADLINE.unknown) : "Checking the link…"));

    const chip = el("div", "lc-host");
    chip.append(el("span", `lc-lock${secure ? "" : " is-open"}`), el("span", "lc-host-text", host));
    root.append(chip);
    if (!result) {
        root.append(gauge(null));
        return root;
    }
    root.append(gauge(result.score));

    const fastgram = result.brand?.kind === "fastgram";
    if (fastgram) root.append(brandRow(logoUrl(), "Official domain", "Fastgram"));
    else if (result.reason) root.append(el("div", "lc-reason", result.reason));
    else if (result.brand?.kind === "company") root.append(brandRow(result.brand.logo, "Verified domain", result.brand.name));

    if (fastgram) {
        // «Official domain» уже говорит всё: вторую плашку не добавляем
    } else if (result.verified_by === "fastgram") {
        const verified = el("div", "lc-verified");
        const img = el("img");
        img.src = logoUrl();
        img.alt = "";
        img.width = 18;
        img.height = 18;
        verified.append(img, document.createTextNode("Verified by Fastgram representatives"));
        root.append(verified);
    } else {
        root.append(el("div", "lc-foot", `Checked against ${result.checked} of ${result.total} sources`));
    }
    return root;
}

export function openLinkCheck(href) {
    const host = hostOf(href);
    const secure = /^https:/i.test(href);
    const open = () => {
        // открываем прямо из клика по кнопке — иначе браузер примет за всплывающее окно
        window.open(href, "_blank", "noopener,noreferrer");
    };
    Swal.fire({
        title: "",
        html: body(host, null, secure),
        icon: undefined,
        showCancelButton: true,
        showConfirmButton: true,
        confirmButtonText: "Open",
        cancelButtonText: "Cancel",
        customClass: {popup: "lc-popup"},
        preConfirm: open,
        didOpen: () => {
            Swal.showLoading();
            checkLink(href)
                .then((result) => {
                    if (!Swal.isVisible()) return;
                    const verdict = VERDICTS[result.verdict] || VERDICTS.unknown;
                    const danger = result.verdict === "danger";
                    Swal.hideLoading();
                    Swal.getHtmlContainer()?.replaceChildren();
                    Swal.update({
                        title: "",
                        icon: undefined,
                        html: body(host, result, secure),
                        showDenyButton: danger,
                        confirmButtonText: danger ? "Stay safe" : "Open",
                        denyButtonText: "Open anyway",
                        cancelButtonText: "Cancel",
                        showCancelButton: !danger,
                        customClass: {popup: `lc-popup is-${verdict.tone}`},
                        preConfirm: danger ? undefined : open,
                        preDeny: open,
                    });
                })
                .catch(() => {
                    if (!Swal.isVisible()) return;
                    Swal.hideLoading();
                    Swal.getHtmlContainer()?.replaceChildren();
                    Swal.update({
                        title: "",
                        icon: undefined,
                        html: (() => {
                            const root = el("div", "lc");
                            root.append(shield("unknown"), el("div", "lc-headline", "Could not check this link"));
                            const chip = el("div", "lc-host");
                            chip.append(el("span", `lc-lock${secure ? "" : " is-open"}`), el("span", "lc-host-text", host));
                            root.append(chip, el("div", "lc-foot", "The reputation of this domain could not be checked right now. Open it only if you trust the sender."));
                            return root;
                        })(),
                        customClass: {popup: "lc-popup is-unknown"},
                    });
                });
        },
    });
}
