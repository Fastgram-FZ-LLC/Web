import {useCallback, useEffect, useState} from "react";
import {avatarSrc} from "../utils/Avatars";
import {request, InlineError} from "./settingsCommon";

// Настройки группы и канала: разрешения, участники, администраторы, ссылки и недавние действия.

const RIGHTS = [
    ["change_info", "Change info"],
    ["delete_messages", "Delete messages"],
    ["ban_users", "Remove members and set permissions"],
    ["add_members", "Add members"],
    ["manage_links", "Manage invite links"],
    ["add_admins", "Add new administrators"],
];

const PERMISSIONS = [
    ["send_messages", "Send messages"],
    ["send_media", "Send photos, files and voice"],
    ["add_members", "Add members"],
    ["change_info", "Change group info"],
];

const ACTIONS = {
    add: "added members", remove: "removed a member", join: "joined", join_link: "joined via link", leave: "left",
    promote: "appointed an administrator", demote: "dismissed an administrator", rights: "changed administrator rights",
    permissions: "changed permissions", delete_message: "deleted a message", title: "changed the name",
    description: "changed the description", username: "changed the username", photo: "changed the photo",
    link_create: "created an invite link", link_revoke: "revoked an invite link",
};

export const SETTINGS_TITLES = {
    permissions: "Permissions", admins: "Administrators", links: "Invite links", log: "Recent actions",
};

const inviteUrl = (code) => `https://fast.pp.ua/?join=${code}`;

function Switch({label, checked, disabled, onChange}) {
    return (
        <label className="gs-switch">
            <span>{label}</span>
            <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)}/>
        </label>
    );
}

function Person({member, note, onClick}) {
    return (
        <button type="button" className="profile-card-row" onClick={onClick} disabled={!onClick}>
            <img className="gs-face" src={avatarSrc({avatar_base64: member.avatar_base64 || null, name: member.name})} alt=""/>
            <span className="profile-card-row-text"><span className="profile-card-row-value">{member.name}</span><span className="profile-card-row-label">{note}</span></span>
        </button>
    );
}

export default function GroupSettings({channel, page, me}) {
    const id = channel.channel_id;
    const [error, setError] = useState(null);
    const [permissions, setPermissions] = useState(channel.permissions || {});
    const [members, setMembers] = useState(null);
    const [links, setLinks] = useState(null);
    const [log, setLog] = useState(null);
    const [name, setName] = useState("");
    const [picking, setPicking] = useState(false);
    const [editing, setEditing] = useState(null);
    const [rights, setRights] = useState({});
    const can = channel.can || {};

    const ask = useCallback(async (type, data = {}) => {
        setError(null);
        try {
            return await request(type, {channel_id: id, ...data});
        } catch (e) {
            setError(e.message);
            return null;
        }
    }, [id]);

    const loadMembers = useCallback(async () => {
        const res = await ask("channel-members");
        setMembers((prev) => res?.members || prev || []);
    }, [ask]);

    useEffect(() => {
        if (page === "admins") loadMembers();
        if (page === "links") ask("channel-links").then((res) => setLinks(res?.links || []));
        if (page === "log") ask("channel-log").then((res) => setLog(res?.entries || []));
    }, [page, ask, loadMembers]);

    const toggle = async (key, value) => {
        const next = {...permissions, [key]: value};
        setPermissions(next);
        const res = await ask("channel-set-permissions", {permissions: next});
        if (!res) setPermissions(permissions);
    };

    const edit = (member) => {
        setRights(Object.fromEntries(RIGHTS.map(([key]) => [key, member.rights ? Boolean(member.rights[key]) : key !== "add_admins" && can[key] !== false])));
        setEditing(member);
        setPicking(false);
    };

    const setRole = async (role) => {
        const res = await ask("channel-set-role", {user_id: editing.user_id, role, ...(role === "admin" ? {rights} : {})});
        if (res) {
            setEditing(null);
            loadMembers();
        }
    };

    const mayEdit = (m) => can.add_admins && m.user_id !== me && m.role !== "owner" && (channel.role === "owner" || m.role !== "admin");

    let body;
    if (editing) {
        body = (
            <>
                <Person member={editing} note="Administrator rights"/>
                <div className="profile-card-group gs-group">
                    {RIGHTS.map(([key, label]) => (
                        <Switch key={key} label={label} checked={Boolean(rights[key])} disabled={can[key] === false}
                                onChange={(value) => setRights((prev) => ({...prev, [key]: value}))}/>
                    ))}
                </div>
                <div className="profile-card-buttons">
                    <button type="button" className="profile-card-btn is-primary" onClick={() => setRole("admin")}>Save</button>
                    {editing.role === "admin" && <button type="button" className="profile-card-btn is-danger" onClick={() => setRole("member")}>Remove admin</button>}
                    <button type="button" className="profile-card-btn" onClick={() => setEditing(null)}>Cancel</button>
                </div>
            </>
        );
    } else if (page === "permissions") {
        body = (
            <>
                <div className="ch-hint">What can members of this group do?</div>
                <div className="profile-card-group gs-group">
                    {PERMISSIONS.map(([key, label]) => (
                        <Switch key={key} label={label} checked={Boolean(permissions[key])} onChange={(value) => toggle(key, value)}/>
                    ))}
                </div>
            </>
        );
    } else if (page === "admins") {
        const list = members && members.filter((m) => (picking ? m.role === "member" : m.role !== "member"));
        body = (
            <>
                {can.add_admins && (
                    <div className="profile-card-buttons">
                        <button type="button" className="profile-card-btn is-primary" onClick={() => setPicking((v) => !v)}>{picking ? "Back to administrators" : "Add administrator"}</button>
                    </div>
                )}
                {!list && <div className="ch-hint">Loading…</div>}
                {list && !list.length && <div className="ch-hint">Nothing here yet</div>}
                {list && list.map((m) => (
                    <Person key={m.user_id} member={m} onClick={mayEdit(m) ? () => edit(m) : undefined}
                            note={m.role === "owner" ? "Owner" : m.role === "admin" ? "Admin" : m.username ? `@${m.username}` : ""}/>
                ))}
            </>
        );
    } else if (page === "links") {
        const create = async () => {
            const res = await ask("channel-link-create", {name: name.trim()});
            if (res) {
                setLinks(res.links);
                setName("");
            }
        };
        body = (
            <>
                <div className="profile-card-group gs-group">
                    <input className="gs-input" value={name} maxLength={32} placeholder="Link name (optional)" onChange={(e) => setName(e.target.value)}/>
                    <div className="profile-card-buttons"><button type="button" className="profile-card-btn is-primary" onClick={create}>Create link</button></div>
                </div>
                {(links || []).map((link) => (
                    <div className="profile-card-group gs-group" key={link.code}>
                        <div><small>{link.name || "Invite link"} · joined: {link.uses}</small><p className="gs-url">{inviteUrl(link.code)}</p></div>
                        <div className="profile-card-buttons">
                            <button type="button" className="profile-card-btn" onClick={() => navigator.clipboard?.writeText(inviteUrl(link.code)).catch(() => {})}>Copy</button>
                            <button type="button" className="profile-card-btn is-danger" onClick={async () => {
                                const res = await ask("channel-link-revoke", {code: link.code});
                                if (res) setLinks(res.links);
                            }}>Revoke</button>
                        </div>
                    </div>
                ))}
            </>
        );
    } else {
        body = (
            <>
                {!log && <div className="ch-hint">Loading…</div>}
                {log && !log.length && <div className="ch-hint">Nothing here yet</div>}
                {(log || []).map((entry, index) => (
                    <div className="profile-card-group gs-group" key={index}>
                        <div>
                            <p><b>{entry.actor_name}</b> {ACTIONS[entry.action] || entry.action}</p>
                            {(entry.target || entry.detail) && <small className="gs-url">{[entry.target, entry.detail].filter(Boolean).join(": ")}</small>}
                            <small>{new Date(entry.at * 1000).toLocaleString([], {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"})}</small>
                        </div>
                    </div>
                ))}
            </>
        );
    }

    return (
        <>
            {error && <InlineError message={error} onClose={() => setError(null)}/>}
            {body}
        </>
    );
}
