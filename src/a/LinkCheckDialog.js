import Swal from "sweetalert2";
import {checkLink, hostOf} from "../utils/LinkReputation";
import "./css/link-check.css";

// Окно перед переходом по ссылке — обычное окно приложения (как остальные): вердикт, шкала
// репутации, кому принадлежит домен и пара строк о том, что проверено.

const VERDICTS = {
    safe: {title: "Safe", icon: "success", tone: "safe"},
    unknown: {title: "Not verified", icon: "question", tone: "unknown"},
    warning: {title: "Be careful", icon: "warning", tone: "warning"},
    danger: {title: "Dangerous", icon: "error", tone: "danger"},
};

function ago(days) {
    if (days < 1) return "registered today";
    if (days < 60) return `registered ${days} days ago`;
    if (days < 730) return `registered ${Math.round(days / 30)} months ago`;
    return `registered ${Math.floor(days / 365)} years ago`;
}

// Строка о признаке, который прислал сервер.
function note(signal) {
    switch (signal.id) {
        case "phishing_list": return "Listed in phishing databases";
        case "malware_list": return "Listed in malware databases";
        case "dns_blocked": return "Blocked by security DNS filters";
        case "dns_clean": return "Not blocked by security DNS filters";
        case "threat_lists": return "Not found in threat lists";
        case "not_resolving": return "The domain does not resolve";
        case "popular": return `One of the most visited sites (top ${Number(signal.rank).toLocaleString("en-US")})`;
        case "not_in_top": return "Not among the most visited sites";
        case "age": return `Domain ${ago(signal.days)}`;
        case "safe_browsing": return signal.good ? "Clean on Google Safe Browsing" : "Flagged by Google Safe Browsing";
        case "virustotal": return signal.good ? "Clean on VirusTotal" : `Flagged by ${signal.engines} VirusTotal engine${signal.engines === 1 ? "" : "s"}`;
        case "company": return "Official site of a known company";
        case "ip_address": return "The address is a bare IP number";
        case "userinfo": return "The address hides the real site behind “@”";
        case "lookalike_letters": return "The name uses look-alike letters";
        case "imitates": return `The name imitates “${signal.brand}”`;
        case "risky_zone": return "Domain zone often used for abuse";
        case "odd_structure": return "Unusually long or tangled name";
        case "no_https": return "The connection is not encrypted";
        default: return null;
    }
}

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

function body(host, result) {
    const root = el("div", "lc");
    root.append(el("div", "lc-host", host));
    if (!result) return root;

    const scale = el("div", "lc-scale");
    const bar = el("div", "lc-bar");
    const marker = el("span", "lc-marker");
    marker.style.left = "0%";
    bar.append(marker);
    scale.append(bar, el("div", "lc-score", `${result.score} / 100`));
    root.append(scale);
    // шкала заполняется после появления окна
    requestAnimationFrame(() => requestAnimationFrame(() => {
        marker.style.left = `${result.score}%`;
    }));

    const fastgram = result.brand?.kind === "fastgram";
    if (fastgram) root.append(brandRow(logoUrl(), "Official domain", "Fastgram"));
    else if (result.reason) root.append(el("div", "lc-reason", result.reason));
    else if (result.brand?.kind === "company") root.append(brandRow(result.brand.logo, "Verified domain", result.brand.name));

    if (!fastgram) {
        const notes = (result.signals || []).map((s) => ({s, text: note(s)})).filter((n) => n.text);
        if (notes.length) {
            const list = el("ul", "lc-notes");
            notes.forEach(({s, text}) => list.append(el("li", s.good === true ? "is-good" : s.good === false ? "is-bad" : "", text)));
            root.append(list);
        }
    }
    if (fastgram || result.verified_by === "fastgram") {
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
    const open = () => {
        // открываем прямо из клика по кнопке — иначе браузер примет за всплывающее окно
        window.open(href, "_blank", "noopener,noreferrer");
    };
    Swal.fire({
        title: "Checking…",
        html: body(host, null),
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
                    Swal.update({
                        title: verdict.title,
                        icon: verdict.icon,
                        html: body(host, result),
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
                    Swal.update({
                        title: "Could not check",
                        icon: "question",
                        html: (() => {
                            const root = body(host, null);
                            root.append(el("div", "lc-foot", "The reputation of this domain could not be checked right now. Open it only if you trust the sender."));
                            return root;
                        })(),
                        customClass: {popup: "lc-popup is-unknown"},
                    });
                });
        },
    });
}
