import {useEffect, useState} from "react";
import {request} from "./settingsCommon";
import {avatarSrc} from "../utils/Avatars";

// Люди в настройках приватности: аватарка (если человек не скрыл её от меня) или инициалы.
// Фото приходят пачками по запросу и запоминаются, чтобы не просить их заново.

const known = new Map(); // id → base64 или "" (скрыто / нет фото)
const listeners = new Set();
const asked = new Set();
let queue = [];
let timer = null;

function flush() {
    timer = null;
    while (queue.length) {
        const ids = queue.splice(0, 24);
        request("get-people-avatars", {ids})
            .then((res) => {
                ids.forEach((id) => known.set(id, res.avatars?.[String(id)] || ""));
            })
            .catch(() => {
                // нет ответа — покажем инициалы; спросим снова при следующем открытии
                ids.forEach((id) => asked.delete(id));
            })
            .finally(() => listeners.forEach((fn) => fn()));
    }
}

function want(ids) {
    let added = false;
    ids.forEach((raw) => {
        const id = Number(raw);
        if (!id || asked.has(id)) return;
        asked.add(id);
        queue.push(id);
        added = true;
    });
    if (added && !timer) timer = setTimeout(flush, 30);
}

// Хук: список людей [{id, name, username}] → тот же список с avatar_base64 там, где фото видно.
export function usePeopleWithAvatars(people) {
    const [, tick] = useState(0);
    useEffect(() => {
        const fn = () => tick((n) => n + 1);
        listeners.add(fn);
        return () => listeners.delete(fn);
    }, []);
    const key = people.map((p) => p.id).join(",");
    useEffect(() => {
        want(people.map((p) => p.id));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return people.map((p) => ({...p, avatar_base64: known.get(Number(p.id)) || null}));
}

export function PersonAvatar({person, size = 36}) {
    return <img className="priv-avatar" width={size} height={size} alt="" src={avatarSrc({
        id: person.id, name: person.name, username: person.username, avatar_base64: person.avatar_base64,
    })}/>;
}

export function PersonRow({person, onRemove, action, onAction}) {
    return (
        <div className="priv-person">
            <PersonAvatar person={person}/>
            <span className="priv-person-text">
                <b>{person.name}</b>
                {person.username && <small>@{person.username}</small>}
            </span>
            {onRemove && (
                <button type="button" className="priv-remove" aria-label={`Remove ${person.name}`} onClick={onRemove}>×</button>
            )}
            {action && (
                <button type="button" className="priv-action" onClick={onAction}>{action}</button>
            )}
        </div>
    );
}
