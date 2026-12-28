import {useEffect, useMemo, useState} from "react";
import AddIcon from "@mui/icons-material/AddRounded";
import {request, InlineError} from "./settingsCommon";
import {PersonRow, usePeopleWithAvatars} from "./PrivacyPeople";

// Подстраницы «Privacy and security» — те же, что на Android.

export const RULES = [
    {category: "phone_number", title: "Phone number"},
    {category: "last_seen", title: "Last seen and online"},
    {category: "profile_photo", title: "Profile photo"},
    {category: "calls", title: "Calls"},
    {category: "groups", title: "Groups and channels"},
];

export const AUDIENCES = [
    {value: "Everybody", title: "Everybody"},
    {value: "My contacts", title: "My contacts"},
    {value: "Nobody", title: "Nobody"},
];

const RULE_HINT = "Choose who can see or use this part of your profile.";

function Radio({on}) {
    return <span className={`priv-radio${on ? " is-on" : ""}`}><i/></span>;
}

function Loading({error}) {
    return <div className="devices-menu">{error ? <InlineError message={error}/> : <div className="priv-note">Loading…</div>}</div>;
}

// Кто видит часть профиля: «Everybody / My contacts / Nobody».
export function RulePage({category}) {
    const [value, setValue] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => {
        let alive = true;
        request("get-privacy-settings")
            .then((res) => alive && setValue(res.settings?.[category] || "Everybody"))
            .catch((e) => alive && setError(e.message));
        return () => {
            alive = false;
        };
    }, [category]);
    if (value === null) return <Loading error={error}/>;
    const choose = async (next) => {
        if (next === value) return;
        const before = value;
        setValue(next);
        setError(null);
        try {
            await request("set-privacy-settings", {settings: {category, value: next}});
        } catch (e) {
            setValue(before);
            setError(e.message);
        }
    };
    return (
        <div className="devices-menu priv-menu">
            <div className="priv-note">{RULE_HINT}</div>
            <div className="profile-menu-group" role="radiogroup">
                {AUDIENCES.map((item) => (
                    <button key={item.value} type="button" role="radio" aria-checked={value === item.value}
                            className="priv-option" onClick={() => choose(item.value)}>
                        <Radio on={value === item.value}/>
                        <span className="priv-option-text"><b>{item.title}</b></span>
                    </button>
                ))}
            </div>
            {error && <InlineError message={error} onClose={() => setError(null)}/>}
        </div>
    );
}

// Кто может звонить; исключения: «Never allow» для Everybody и My contacts, «Always allow» для Nobody.
export function CallsPage() {
    const [state, setState] = useState(null);
    const [error, setError] = useState(null);
    const [adding, setAdding] = useState(false);
    const [query, setQuery] = useState("");

    useEffect(() => {
        let alive = true;
        request("get-call-privacy")
            .then((res) => alive && setState(res))
            .catch((e) => alive && setError(e.message));
        return () => {
            alive = false;
        };
    }, []);

    const mode = state?.calls || "Everybody";
    const listKey = mode === "Nobody" ? "always" : "never";
    const ids = useMemo(() => (state ? state[listKey] || [] : []), [state, listKey]);
    const byId = useMemo(() => {
        const map = new Map();
        [...(state?.people || []), ...(state?.candidates || [])].forEach((p) => map.set(Number(p.id), p));
        return map;
    }, [state]);
    const listed = usePeopleWithAvatars(ids.map((id) => byId.get(id) || {id, name: `User ${id}`, username: ""}));
    const candidates = useMemo(() => {
        const taken = new Set(ids);
        const q = query.trim().toLowerCase();
        return (state?.candidates || [])
            .filter((p) => !taken.has(Number(p.id)))
            .filter((p) => !q || `${p.name} ${p.username}`.toLowerCase().includes(q));
    }, [state, ids, query]);
    const shown = usePeopleWithAvatars(adding ? candidates.slice(0, 40) : []);

    if (!state) return <Loading error={error}/>;

    const save = async (patch, optimistic) => {
        const before = state;
        setError(null);
        setState((s) => ({...s, ...optimistic}));
        try {
            const res = await request("set-call-privacy", patch);
            setState((s) => ({...s, calls: res.calls, never: res.never, always: res.always, people: res.people}));
        } catch (e) {
            setState(before);
            setError(e.message);
        }
    };
    const chooseMode = (value) => {
        if (value === mode) return;
        setAdding(false);
        save({mode: value}, {calls: value});
    };
    const add = (person) => {
        const next = [...ids, Number(person.id)];
        save({[listKey]: next}, {[listKey]: next, people: [...(state.people || []), person]});
    };
    const remove = (id) => {
        const next = ids.filter((x) => x !== id);
        save({[listKey]: next}, {[listKey]: next});
    };
    const nobody = mode === "Nobody";

    return (
        <div className="devices-menu priv-menu">
            <div className="dev-section-title">Who can call me</div>
            <div className="profile-menu-group" role="radiogroup" aria-label="Who can call me">
                {AUDIENCES.map((item) => (
                    <button key={item.value} type="button" role="radio" aria-checked={mode === item.value}
                            className="priv-option" onClick={() => chooseMode(item.value)}>
                        <Radio on={mode === item.value}/>
                        <span className="priv-option-text"><b>{item.title}</b></span>
                    </button>
                ))}
            </div>

            <div className="dev-section-title">{nobody ? "Always allow" : "Never allow"}</div>
            <div className="profile-menu-group priv-exceptions">
                <div className="priv-note">
                    {nobody ? "These people can call you even though calls are off." : "These people cannot call you."}
                </div>
                {listed.map((person) => (
                    <PersonRow key={person.id} person={person} onRemove={() => remove(Number(person.id))}/>
                ))}
                <button type="button" className="priv-add" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
                    <AddIcon fontSize="small"/>
                    <span>{adding ? "Done" : "Add people"}</span>
                </button>
                {adding && (
                    <div className="priv-picker">
                        <input type="search" className="priv-search" placeholder="Search your chats" value={query}
                               onChange={(e) => setQuery(e.target.value)} autoFocus/>
                        <div className="priv-candidates">
                            {shown.length === 0 && <div className="priv-note">No one to add</div>}
                            {shown.map((person) => (
                                <button key={person.id} type="button" className="priv-candidate" onClick={() => add(person)}>
                                    <PersonRow person={person}/>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
            {error && <InlineError message={error} onClose={() => setError(null)}/>}
        </div>
    );
}

// Заблокированные: со снятием блокировки.
export function BlockedPage() {
    const [users, setUsers] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => {
        let alive = true;
        request("get-blocked-users")
            .then((res) => alive && setUsers(res.users || []))
            .catch((e) => alive && setError(e.message));
        return () => {
            alive = false;
        };
    }, []);
    const list = usePeopleWithAvatars(users || []);
    if (users === null) return <Loading error={error}/>;
    const unblock = async (person) => {
        setError(null);
        try {
            await request("set-chat-block-state", {chat_id: Number(person.chat_id), is_blocked: false});
            setUsers((prev) => prev.filter((u) => u.chat_id !== person.chat_id));
        } catch (e) {
            setError(e.message);
        }
    };
    return (
        <div className="devices-menu priv-menu">
            {list.length === 0 ? (
                <div className="profile-menu-group">
                    <div className="priv-note"><b>No blocked users</b><br/>People you block will appear here.</div>
                </div>
            ) : (
                <div className="profile-menu-group">
                    {list.map((person) => (
                        <PersonRow key={person.chat_id} person={person} action="Unblock" onAction={() => unblock(person)}/>
                    ))}
                </div>
            )}
            {error && <InlineError message={error} onClose={() => setError(null)}/>}
        </div>
    );
}

const PASSWORD_MIN = 6;

function PasswordField({label, value, onChange, autoFocus}) {
    const [shown, setShown] = useState(false);
    return (
        <label className="priv-field">
            <span>{label}</span>
            <span className="priv-field-box">
                <input type={shown ? "text" : "password"} value={value} autoFocus={autoFocus}
                       autoComplete="off" onChange={(e) => onChange(e.target.value)}/>
                <button type="button" className="priv-eye" onClick={() => setShown((v) => !v)}
                        aria-label={shown ? "Hide password" : "Show password"}>{shown ? "Hide" : "Show"}</button>
            </span>
        </label>
    );
}

// Двухэтапная проверка: включить, сменить пароль, выключить.
export function TwoStepPage({setSelectedMenu, selectedMenu}) {
    const [status, setStatus] = useState(null);
    const [mode, setMode] = useState(null); // "set" | "change" | "off"
    const [current, setCurrent] = useState("");
    const [password, setPassword] = useState("");
    const [repeat, setRepeat] = useState("");
    const [hint, setHint] = useState("");
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        let alive = true;
        request("get-two-step")
            .then((res) => alive && setStatus({enabled: Boolean(res.enabled), hint: res.hint || ""}))
            .catch((e) => alive && setError(e.message));
        return () => {
            alive = false;
        };
    }, []);
    if (!status) return <Loading error={error}/>;

    const open = (next) => {
        setMode(next);
        setCurrent("");
        setPassword("");
        setRepeat("");
        setHint("");
        setError(null);
    };
    const submit = async () => {
        setError(null);
        if (mode !== "off") {
            if (password.length < PASSWORD_MIN) return setError(`At least ${PASSWORD_MIN} characters`);
            if (password !== repeat) return setError("The passwords do not match");
            if (hint && password.trim().toLowerCase() && hint.toLowerCase().includes(password.trim().toLowerCase())) {
                return setError("The hint must not contain the password");
            }
        }
        setBusy(true);
        try {
            const res = mode === "off"
                ? await request("disable-two-step", {password: current})
                : await request("set-two-step", {password: current, new_password: password, hint});
            setStatus({enabled: Boolean(res.enabled), hint: res.hint || ""});
            setMode(null);
        } catch (e) {
            setError(e.message);
        } finally {
            setBusy(false);
        }
    };
    // чтобы «назад» из подстраницы не терял введённое — сброс только при смене режима
    void setSelectedMenu;
    void selectedMenu;

    return (
        <div className="devices-menu priv-menu">
            <div className="profile-menu-group">
                <div className="priv-note">
                    With a password, the code from the e-mail is not enough to sign in on a new device.
                </div>
                <div className="priv-status">
                    <b>{status.enabled ? "On" : "Off"}</b>
                    {status.enabled && status.hint && <small>Hint: {status.hint}</small>}
                </div>
            </div>

            {mode === null && (
                <div className="profile-menu-group">
                    {!status.enabled && <button type="button" className="priv-add" onClick={() => open("set")}>Turn on</button>}
                    {status.enabled && (
                        <>
                            <button type="button" className="priv-add" onClick={() => open("change")}>Change password</button>
                            <button type="button" className="priv-add is-danger" onClick={() => open("off")}>Turn off</button>
                        </>
                    )}
                </div>
            )}

            {mode !== null && (
                <form className="profile-menu-group priv-form" onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                }}>
                    {(mode === "change" || mode === "off") && (
                        <PasswordField label="Current password" value={current} onChange={setCurrent} autoFocus/>
                    )}
                    {mode !== "off" && (
                        <>
                            <PasswordField label="New password" value={password} onChange={setPassword}
                                           autoFocus={mode === "set"}/>
                            <PasswordField label="Repeat the password" value={repeat} onChange={setRepeat}/>
                            <label className="priv-field">
                                <span>Hint (optional)</span>
                                <span className="priv-field-box">
                                    <input type="text" value={hint} maxLength={64} onChange={(e) => setHint(e.target.value)}/>
                                </span>
                            </label>
                            <div className="priv-note">
                                Remember the password: without it you will not be able to sign in on a new device,
                                and it cannot be recovered by e-mail.
                            </div>
                        </>
                    )}
                    <div className="priv-form-actions">
                        <button type="button" className="priv-action" onClick={() => setMode(null)} disabled={busy}>Cancel</button>
                        <button type="submit" className="priv-action is-primary" disabled={busy}>
                            {mode === "off" ? "Turn off" : mode === "change" ? "Change password" : "Turn on"}
                        </button>
                    </div>
                </form>
            )}
            {error && <InlineError message={error} onClose={() => setError(null)}/>}
        </div>
    );
}
