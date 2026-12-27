import {useEffect, useState} from "react";
import {createRoot} from "react-dom/client";
import CheckIcon from "@mui/icons-material/CheckRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import RemoveIcon from "@mui/icons-material/RemoveRounded";
import LockIcon from "@mui/icons-material/LockRounded";
import LockOpenIcon from "@mui/icons-material/LockOpenRounded";
import OpenIcon from "@mui/icons-material/OpenInNewRounded";
import VerifiedIcon from "@mui/icons-material/VerifiedRounded";
import {checkLink, hostOf} from "../utils/LinkReputation";
import "./css/link-check.css";

// Окно перед переходом по ссылке: полукруглая шкала репутации домена, вердикт, кому принадлежит
// домен и короткий список того, что проверено.

const VERDICTS = {
    safe: {word: "Safe", tone: "safe"},
    unknown: {word: "Not verified", tone: "unknown"},
    warning: {word: "Be careful", tone: "warning"},
    danger: {word: "Dangerous", tone: "danger"},
};

// Дуга шкалы: полукруг радиуса R, длина дуги = PI * R.
const R = 88;
const ARC = Math.PI * R;
const arcPoint = (fraction) => {
    const angle = Math.PI * (1 - fraction);
    return {x: 110 + R * Math.cos(angle), y: 104 - R * Math.sin(angle)};
};

function ago(days) {
    if (days < 1) return "today";
    if (days < 60) return `${days}d old`;
    if (days < 730) return `${Math.round(days / 30)} mo old`;
    return `${Math.floor(days / 365)} y old`;
}

// Короткая подпись к каждому признаку, который прислал сервер.
function chip(signal) {
    switch (signal.id) {
        case "fastgram": return "Official Fastgram domain";
        case "phishing_list": return "In phishing lists";
        case "malware_list": return "In malware lists";
        case "dns_blocked": return `Blocked by ${(signal.by || []).length || 1} DNS filter${(signal.by || []).length > 1 ? "s" : ""}`;
        case "dns_clean": return "DNS filters clean";
        case "threat_lists": return "Not in threat lists";
        case "not_resolving": return "Does not resolve";
        case "popular": return `Top ${Number(signal.rank).toLocaleString("en-US")} site`;
        case "not_in_top": return "Not a popular site";
        case "age": return `Domain ${ago(signal.days)}`;
        case "safe_browsing": return signal.good ? "Google Safe Browsing clean" : "Flagged by Google";
        case "virustotal": return signal.good ? "VirusTotal clean" : `${signal.engines} engine${signal.engines === 1 ? "" : "s"} flag it`;
        case "company": return "Owned by a known company";
        case "ip_address": return "Bare IP address";
        case "userinfo": return "Hides the real site behind “@”";
        case "lookalike_letters": return "Look-alike letters";
        case "imitates": return `Imitates “${signal.brand}”`;
        case "risky_zone": return "Risky domain zone";
        case "odd_structure": return "Tangled name";
        case "no_https": return "Not encrypted (http)";
        default: return null;
    }
}

function Gauge({score, tone, scanning}) {
    const [fraction, setFraction] = useState(0);
    useEffect(() => {
        if (score == null) return undefined;
        const frame = requestAnimationFrame(() => setFraction(score / 100));
        return () => cancelAnimationFrame(frame);
    }, [score]);
    const knob = arcPoint(fraction);
    return (
        <div className={`lc-gauge is-${tone}${scanning ? " is-scanning" : ""}`}
             role="meter" aria-label="Reputation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score ?? undefined}>
            <svg viewBox="0 0 220 124" aria-hidden="true">
                <defs>
                    <linearGradient id="lc-grad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#ff5d5d"/>
                        <stop offset="30%" stopColor="#ff9c4d"/>
                        <stop offset="55%" stopColor="#ffd24d"/>
                        <stop offset="78%" stopColor="#9bdc5a"/>
                        <stop offset="100%" stopColor="#3ed68c"/>
                    </linearGradient>
                </defs>
                <path className="lc-arc-bg" d={`M ${110 - R} 104 A ${R} ${R} 0 0 1 ${110 + R} 104`}/>
                <path className="lc-arc" d={`M ${110 - R} 104 A ${R} ${R} 0 0 1 ${110 + R} 104`} stroke="url(#lc-grad)"
                      strokeDasharray={ARC} strokeDashoffset={scanning ? undefined : ARC * (1 - fraction)}/>
                {!scanning && <circle className="lc-knob" cx={knob.x} cy={knob.y} r="9"/>}
            </svg>
            <div className="lc-gauge-center">
                <b>{score == null ? "…" : score}</b>
                <span>{score == null ? "checking" : "of 100"}</span>
            </div>
        </div>
    );
}

function Brand({result}) {
    const {brand} = result;
    if (result.reason) {
        return (
            <div className="lc-block is-flag">
                <span className="lc-block-label">Reason</span>
                <q>{result.reason}</q>
            </div>
        );
    }
    if (brand?.kind === "company") {
        return (
            <div className="lc-block is-brand">
                {brand.logo
                    ? <img src={brand.logo} alt="" width="44" height="44"/>
                    : <span className="lc-letter" aria-hidden="true">{brand.name.slice(0, 1)}</span>}
                <span className="lc-block-text">
                    <span className="lc-block-label">Verified domain</span>
                    <b>{brand.name}</b>
                </span>
                <VerifiedIcon className="lc-block-tick"/>
            </div>
        );
    }
    return null;
}

function LinkCheck({href, onClose}) {
    const host = hostOf(href);
    const [state, setState] = useState({phase: "checking"});
    const [leaving, setLeaving] = useState(false);
    useEffect(() => {
        let alive = true;
        checkLink(href)
            .then((result) => alive && setState({phase: "done", result}))
            .catch(() => alive && setState({phase: "failed"}));
        return () => {
            alive = false;
        };
    }, [href]);
    const close = () => {
        if (leaving) return;
        setLeaving(true);
        setTimeout(onClose, 160);
    };
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && close();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const open = () => {
        window.open(href, "_blank", "noopener,noreferrer");
        close();
    };
    const result = state.phase === "done" ? state.result : null;
    const verdict = result ? VERDICTS[result.verdict] || VERDICTS.unknown : null;
    const tone = verdict?.tone || (state.phase === "failed" ? "unknown" : "checking");
    const fastgram = result?.brand?.kind === "fastgram";
    const verifiedByFastgram = fastgram || result?.verified_by === "fastgram";
    const chips = (result?.signals || []).map((signal) => ({signal, text: chip(signal)})).filter((c) => c.text);
    const secure = href.startsWith("https://");

    return (
        <div className={`lc-backdrop${leaving ? " is-leaving" : ""}`} role="dialog" aria-modal="true" aria-label="Open link" onClick={close}>
            <div className={`lc-sheet is-${tone}`} onClick={(e) => e.stopPropagation()}>
                <button type="button" className="lc-x" aria-label="Close" onClick={close}><CloseIcon/></button>

                <Gauge score={result?.score ?? null} tone={tone} scanning={state.phase === "checking"}/>

                <div className="lc-verdict">
                    {state.phase === "checking" && <b>Checking…</b>}
                    {state.phase === "failed" && <b>Could not check</b>}
                    {verdict && <b>{verdict.word}</b>}
                </div>
                <div className="lc-url" title={href}>
                    {secure ? <LockIcon/> : <LockOpenIcon/>}
                    <span>{host}</span>
                </div>

                {state.phase === "failed" && (
                    <p className="lc-hint">The reputation of this domain could not be checked right now. Open it only if you trust the sender.</p>
                )}

                {result && (
                    <>
                        {fastgram && (
                            <div className="lc-block is-fastgram">
                                <img src={`${process.env.PUBLIC_URL || ""}/logo.ico?v=1`} alt="" width="44" height="44"/>
                                <span className="lc-block-text">
                                    <b>Fastgram</b>
                                    <span className="lc-block-label">Official domain</span>
                                </span>
                            </div>
                        )}
                        <Brand result={result}/>
                        {chips.length > 0 && (
                            <ul className="lc-chips">
                                {chips.map(({signal, text}, i) => (
                                    <li key={signal.id} className={signal.good === true ? "is-good" : signal.good === false ? "is-bad" : "is-mid"}
                                        style={{animationDelay: `${i * 45}ms`}}>
                                        {signal.good === true ? <CheckIcon/> : signal.good === false ? <CloseIcon/> : <RemoveIcon/>}
                                        {text}
                                    </li>
                                ))}
                            </ul>
                        )}
                        {verifiedByFastgram ? (
                            <div className="lc-verified">
                                <img src={`${process.env.PUBLIC_URL || ""}/logo.ico?v=1`} alt="" width="22" height="22"/>
                                Verified by Fastgram representatives
                            </div>
                        ) : (
                            <p className="lc-foot">Checked against {result.checked} of {result.total} sources</p>
                        )}
                    </>
                )}

                <div className="lc-actions">
                    {result?.verdict === "danger" ? (
                        <>
                            <button type="button" className="lc-btn is-solid" onClick={close} autoFocus>Stay safe</button>
                            <button type="button" className="lc-btn is-quiet" onClick={open}>Open anyway</button>
                        </>
                    ) : (
                        <>
                            <button type="button" className="lc-btn" onClick={close}>Cancel</button>
                            <button type="button" className="lc-btn is-solid" onClick={open} autoFocus>
                                Open <OpenIcon/>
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
    root.render(<LinkCheck href={href} onClose={() => {
        root.unmount();
        holder.remove();
    }}/>);
}
