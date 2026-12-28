import {useEffect, useMemo, useState} from "react";
import CloseIcon from "@mui/icons-material/CloseRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import {request, InlineError} from "./settingsCommon";
import "./css/privacy-menu.css";

// Приватность звонков: кто может звонить и исключения.
// «Everybody» и «My contacts» — исключения те, кому звонить нельзя; «Nobody» — те, кому можно.

const MODES = [
    {value: "Everybody", title: "Everybody", hint: "Anyone can call you"},
    {value: "My contacts", title: "My contacts", hint: "Only people you added to your contacts"},
    {value: "Nobody", title: "Nobody", hint: "No one can call you"},
];

function Person({person, onRemove}) {
    const letter = (person.name || "?").trim().slice(0, 1).toUpperCase();
    return (
        <div className="priv-person">
            <span className="priv-avatar">{letter}</span>
            <span className="priv-person-text">
                <b>{person.name}</b>
                {person.username && <small>@{person.username}</small>}
            </span>
            {onRemove && (
                <button type="button" className="priv-remove" aria-label={`Remove ${person.name}`} onClick={onRemove}>
                    <CloseIcon fontSize="small"/>
                </button>
            )}
        </div>
    );
}

export default function PrivacyMenu() {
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

    const known = useMemo(() => {
        const map = new Map();
        [...(state?.people || []), ...(state?.candidates || [])].forEach((p) => map.set(Number(p.id), p));
        return map;
    }, [state]);

    // Что отправлять и что показать сразу: при сбое возвращаем прежнее.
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

    const candidates = useMemo(() => {
        const taken = new Set(ids);
        const q = query.trim().toLowerCase();
        return (state?.candidates || [])
            .filter((p) => !taken.has(Number(p.id)))
            .filter((p) => !q || `${p.name} ${p.username}`.toLowerCase().includes(q));
    }, [state, ids, query]);

    if (!state) {
        return (
            <div className="devices-menu">
                {error ? <InlineError message={error}/> : <div className="priv-note">Loading…</div>}
            </div>
        );
    }

    const exceptionTitle = mode === "Nobody" ? "Always allow" : "Never allow";
    const exceptionHint = mode === "Nobody"
        ? "These people can call you even though calls are off."
        : "These people cannot call you.";

    return (
        <div className="devices-menu priv-menu">
            <div className="dev-section-title">Who can call me</div>
            <div className="profile-menu-group" role="radiogroup" aria-label="Who can call me">
                {MODES.map((item) => (
                    <button key={item.value} type="button" role="radio" aria-checked={mode === item.value}
                            className="priv-option" onClick={() => chooseMode(item.value)}>
                        <span className={`priv-radio${mode === item.value ? " is-on" : ""}`}><i/></span>
                        <span className="priv-option-text">
                            <b>{item.title}</b>
                            <small>{item.hint}</small>
                        </span>
                    </button>
                ))}
            </div>

            <div className="dev-section-title">{exceptionTitle}</div>
            <div className="profile-menu-group priv-exceptions">
                <div className="priv-note">{exceptionHint}</div>
                {ids.map((id) => {
                    const person = known.get(id) || {id, name: `User ${id}`, username: ""};
                    return <Person key={id} person={person} onRemove={() => remove(id)}/>;
                })}
                <button type="button" className="priv-add" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
                    <AddIcon fontSize="small"/>
                    <span>{adding ? "Done" : "Add people"}</span>
                </button>
                {adding && (
                    <div className="priv-picker">
                        <input type="search" className="priv-search" placeholder="Search your chats" value={query}
                               onChange={(e) => setQuery(e.target.value)} autoFocus/>
                        <div className="priv-candidates">
                            {candidates.length === 0 && <div className="priv-note">No one to add</div>}
                            {candidates.map((person) => (
                                <button key={person.id} type="button" className="priv-candidate" onClick={() => add(person)}>
                                    <Person person={person}/>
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
