import {useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import ShieldIcon from "@mui/icons-material/VerifiedUserRounded";
import CautionIcon from "@mui/icons-material/GppMaybeRounded";
import DangerIcon from "@mui/icons-material/GppBadRounded";
import UnknownIcon from "@mui/icons-material/HelpOutlineRounded";
import GoodIcon from "@mui/icons-material/CheckCircleRounded";
import BadIcon from "@mui/icons-material/CancelRounded";
import NeutralIcon from "@mui/icons-material/RemoveCircleRounded";
import OpenIcon from "@mui/icons-material/OpenInNewRounded";
import {checkLink, hostOf} from "../utils/LinkReputation";
import "./css/link-check.css";

// Окно перед переходом по ссылке: проверка домена по базам, шкала репутации и, если домен
// принадлежит известной компании, её название и логотип.

const VERDICTS = {
    safe: {title: "Safe", Icon: ShieldIcon, tone: "safe"},
    unknown: {title: "Not verified", Icon: UnknownIcon, tone: "unknown"},
    warning: {title: "Be careful", Icon: CautionIcon, tone: "warning"},
    danger: {title: "Dangerous", Icon: DangerIcon, tone: "danger"},
};

function ago(days) {
    if (days < 1) return "today";
    if (days < 60) return `${days} day${days === 1 ? "" : "s"} ago`;
    if (days < 730) return `${Math.round(days / 30)} months ago`;
    return `${Math.floor(days / 365)} years ago`;
}

// Строка о каждом признаке, который прислал сервер.
function describe(signal) {
    switch (signal.id) {
        case "fastgram": return "Official Fastgram domain";
        case "phishing_list": return "Listed in a phishing database";
        case "malware_list": return "Listed in a database of malicious sites";
        case "dns_blocked": return `Blocked by security DNS filters (${(signal.by || []).join(", ")})`;
        case "dns_clean": return "Not blocked by security DNS filters";
        case "threat_lists": return "Not found in phishing and malware lists";
        case "not_resolving": return "The domain does not resolve";
        case "popular": return `One of the most visited sites (top ${Number(signal.rank).toLocaleString("en-US")})`;
        case "not_in_top": return "Not among the most visited sites";
        case "age": return `Domain registered ${ago(signal.days)}`;
        case "safe_browsing": return signal.good ? "Not flagged by Google Safe Browsing" : "Flagged by Google Safe Browsing";
        case "virustotal": return signal.good ? "No detections on VirusTotal" : `${signal.engines} engine${signal.engines === 1 ? "" : "s"} on VirusTotal flag it`;
        case "ip_address": return "The address is a bare IP number, not a name";
        case "userinfo": return "The address hides the real site behind a name and “@”";
        case "lookalike_letters": return "The name uses look-alike letters from other alphabets";
        case "imitates": return `The name imitates “${signal.brand}”`;
        case "risky_zone": return "Domain zone often used for abuse";
        case "odd_structure": return "Unusually long or tangled name";
        case "no_https": return "The connection is not encrypted (http)";
        default: return null;
    }
}

function Gauge({score}) {
    const [shown, setShown] = useState(0);
    useEffect(() => {
        const frame = requestAnimationFrame(() => setShown(score));
        return () => cancelAnimationFrame(frame);
    }, [score]);
    return (
        <div className="lc-gauge" role="meter" aria-label="Reputation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}>
            <div className="lc-gauge-head">
                <span>Reputation</span>
                <b>{score}<i>/100</i></b>
            </div>
            <div className="lc-gauge-scale">
                <span className="lc-gauge-marker" style={{left: `${shown}%`}}/>
            </div>
            <div className="lc-gauge-ends"><i>Dangerous</i><i>Safe</i></div>
        </div>
    );
}

function LinkCheck({href, onClose}) {
    const host = hostOf(href);
    const [state, setState] = useState({phase: "checking"});
    useEffect(() => {
        let alive = true;
        checkLink(href)
            .then((result) => alive && setState({phase: "done", result}))
            .catch(() => alive && setState({phase: "failed"}));
        return () => {
            alive = false;
        };
    }, [href]);
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const open = () => {
        window.open(href, "_blank", "noopener,noreferrer");
        onClose();
    };
    const result = state.phase === "done" ? state.result : null;
    const verdict = result ? VERDICTS[result.verdict] || VERDICTS.unknown : null;
    const tone = verdict?.tone || "checking";
    const brand = result?.brand;
    const unicodeHost = host.includes("xn--") ? null : host;
    const notes = (result?.signals || []).map((signal) => ({signal, text: describe(signal)})).filter((n) => n.text);

    return (
        <div className="lc-backdrop" role="dialog" aria-modal="true" aria-label="Open link" onClick={onClose}>
            <div className={`lc-card is-${tone}`} onClick={(e) => e.stopPropagation()}>
                <div className="lc-head">
                    <span className={`lc-shield is-${tone}`}>
                        {state.phase === "checking" && <span className="lc-spin" aria-hidden="true"/>}
                        {state.phase === "failed" && <UnknownIcon/>}
                        {verdict && <verdict.Icon/>}
                    </span>
                    <div className="lc-head-text">
                        <b className={`lc-verdict is-${tone}`}>
                            {state.phase === "checking" ? "Checking…" : state.phase === "failed" ? "Could not check" : verdict.title}
                        </b>
                        <span className="lc-host" title={href}>{unicodeHost || host}</span>
                    </div>
                </div>

                {state.phase === "checking" && (
                    <div className="lc-wait">
                        <div className="lc-gauge-scale is-loading"><span className="lc-shimmer"/></div>
                        <p>Checking the domain against security databases…</p>
                    </div>
                )}
                {state.phase === "failed" && (
                    <p className="lc-note">The reputation of this domain could not be checked right now. Open it only if you trust the sender.</p>
                )}
                {result && (
                    <>
                        <Gauge score={result.score}/>
                        {brand?.kind === "fastgram" && (
                            <div className="lc-brand is-fastgram">
                                <img src={`${process.env.PUBLIC_URL || ""}/logo.ico?v=1`} alt="" width="40" height="40"/>
                                <span><b>Verified by Fastgram representatives</b></span>
                            </div>
                        )}
                        {brand?.kind === "company" && (
                            <div className="lc-brand">
                                {brand.logo
                                    ? <img src={brand.logo} alt="" width="40" height="40"/>
                                    : <span className="lc-brand-letter" aria-hidden="true">{brand.name.slice(0, 1)}</span>}
                                <span><small>Verified domain</small><b>{brand.name}</b></span>
                            </div>
                        )}
                        {notes.length > 0 && (
                            <ul className="lc-notes">
                                {notes.map(({signal, text}) => (
                                    <li key={signal.id} className={signal.good === true ? "is-good" : signal.good === false ? "is-bad" : "is-mid"}>
                                        {signal.good === true ? <GoodIcon/> : signal.good === false ? <BadIcon/> : <NeutralIcon/>}
                                        <span>{text}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {brand?.kind !== "fastgram" && (
                            <p className="lc-foot">Checked against {result.checked} of {result.total} sources</p>
                        )}
                    </>
                )}

                <div className="lc-actions">
                    {result?.verdict === "danger" ? (
                        <>
                            <button type="button" className="lc-btn is-primary" onClick={onClose} autoFocus>Stay safe</button>
                            <button type="button" className="lc-btn is-ghost-danger" onClick={open}>Open anyway</button>
                        </>
                    ) : (
                        <>
                            <button type="button" className="lc-btn" onClick={onClose}>Cancel</button>
                            <button type="button" className={`lc-btn is-primary is-${tone}`} onClick={open} autoFocus>
                                <OpenIcon/> Open
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

// Показывает окно поверх страницы; вызывается прямо из клика по ссылке.
export function openLinkCheck(href) {
    const holder = document.createElement("div");
    document.body.appendChild(holder);
    const root = createRoot(holder);
    const close = () => {
        root.unmount();
        holder.remove();
    };
    root.render(<LinkCheck href={href} onClose={close}/>);
}
