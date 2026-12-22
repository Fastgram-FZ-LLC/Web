import {useCallback, useEffect, useMemo, useState} from "react";
import ChatIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import ImageIcon from "@mui/icons-material/ImageOutlined";
import AddPersonIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import RemovePersonIcon from "@mui/icons-material/PersonRemoveOutlined";
import EditIcon from "@mui/icons-material/EditOutlined";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import BlockIcon from "@mui/icons-material/BlockOutlined";
import LinkIcon from "@mui/icons-material/LinkRounded";
import ShieldIcon from "@mui/icons-material/ShieldOutlined";
import LockIcon from "@mui/icons-material/LockOutlined";
import ShareIcon from "@mui/icons-material/ShareOutlined";
import CopyIcon from "@mui/icons-material/ContentCopyRounded";
import CheckIcon from "@mui/icons-material/CheckRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import {avatarSrc} from "../utils/Avatars";
import {request, InlineError} from "./settingsCommon";

// Настройки группы и канала: разрешения, администраторы, ссылки и недавние действия.

const VIOLET = "182, 156, 255";
const AMBER = "255, 198, 107";
const SKY = "124, 196, 255";
const RED = "255, 123, 123";
const MINT = "var(--fg-accent2-rgb)";

const RIGHTS = [
    ["change_info", "Change info", <EditIcon key="i"/>, SKY],
    ["delete_messages", "Delete messages", <DeleteIcon key="i"/>, RED],
    ["ban_users", "Remove members and set permissions", <BlockIcon key="i"/>, AMBER],
    ["add_members", "Add members", <AddPersonIcon key="i"/>, MINT],
    ["manage_links", "Manage invite links", <LinkIcon key="i"/>, VIOLET],
    ["add_admins", "Add new administrators", <ShieldIcon key="i"/>, AMBER],
];

const PERMISSIONS = [
    ["send_messages", "Send messages", <ChatIcon key="i"/>, SKY],
    ["send_media", "Send photos, files and voice", <ImageIcon key="i"/>, VIOLET],
    ["add_members", "Add members", <AddPersonIcon key="i"/>, MINT],
    ["change_info", "Change group info", <EditIcon key="i"/>, AMBER],
];

const ACTIONS = {
    add: "added members", remove: "removed a member", join: "joined", join_link: "joined via link", leave: "left",
    promote: "appointed an administrator", demote: "dismissed an administrator", rights: "changed administrator rights",
    permissions: "changed permissions", delete_message: "deleted a message", title: "changed the name",
    description: "changed the description", username: "changed the username", photo: "changed the photo",
    link_create: "created an invite link", link_revoke: "revoked an invite link",
};

const ACTION_LOOK = {
    add: [<AddPersonIcon key="i"/>, MINT], join: [<AddPersonIcon key="i"/>, MINT], join_link: [<AddPersonIcon key="i"/>, MINT],
    remove: [<RemovePersonIcon key="i"/>, RED], leave: [<RemovePersonIcon key="i"/>, RED],
    promote: [<ShieldIcon key="i"/>, AMBER], demote: [<ShieldIcon key="i"/>, AMBER], rights: [<ShieldIcon key="i"/>, AMBER],
    permissions: [<LockIcon key="i"/>, VIOLET], delete_message: [<DeleteIcon key="i"/>, RED],
    title: [<EditIcon key="i"/>, SKY], description: [<EditIcon key="i"/>, SKY], username: [<EditIcon key="i"/>, SKY], photo: [<EditIcon key="i"/>, SKY],
    link_create: [<LinkIcon key="i"/>, VIOLET], link_revoke: [<LinkIcon key="i"/>, VIOLET],
};

const LOG_FILTERS = [
    ["All", null],
    ["Members", ["add", "remove", "join", "join_link", "leave"]],
    ["Administrators", ["promote", "demote", "rights"]],
    ["Settings", ["permissions", "title", "description", "username", "photo", "delete_message"]],
    ["Links", ["link_create", "link_revoke"]],
];

const LIFETIMES = [["Never", 0], ["1 day", 86400], ["1 week", 604800], ["30 days", 2592000]];
const LIMITS = [["No limit", 0], ["1", 1], ["10", 10], ["100", 100]];

export const SETTINGS_TITLES = {
    permissions: "Permissions", admins: "Administrators", links: "Invite links", log: "Recent actions",
};

const inviteUrl = (code) => `https://fast.pp.ua/join/${code}`;

function Tile({icon, tint}) {
    return <span className="gs-tile" style={{"--tint": tint}}>{icon}</span>;
}

function Switch({label, icon, tint, checked, disabled, onChange}) {
    return (
        <label className={`gs-switch${disabled ? " is-disabled" : ""}`}>
            <Tile icon={icon} tint={tint}/>
            <span className="gs-switch-label">{label}</span>
            <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)}/>
            <span className="gs-toggle" aria-hidden="true"/>
        </label>
    );
}

function Chip({label, active, onClick}) {
    return <button type="button" className={`gs-chip${active ? " is-active" : ""}`} onClick={onClick}>{label}</button>;
}

function Skeletons({count}) {
    return Array.from({length: count}, (_, i) => (
        <div className="gs-skeleton" key={i}><span/><div><i/><i/></div></div>
    ));
}

function Person({member, note, onClick, action}) {
    return (
        <div className="gs-person-wrap">
            <button type="button" className="profile-card-row gs-person" onClick={onClick} disabled={!onClick}>
                <img className="gs-face" src={avatarSrc({avatar_base64: member.avatar_base64 || null, name: member.name})} alt=""/>
                <span className="profile-card-row-text">
                    <span className="profile-card-row-value">{member.name}</span>
                    <span className={`profile-card-row-label${member.role === "admin" || member.role === "owner" ? " gs-role" : ""}`}>{note}</span>
                </span>
            </button>
            {action}
        </div>
    );
}

function dayLabel(seconds) {
    const date = new Date(seconds * 1000);
    const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((start(new Date()) - start(date)) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return date.toLocaleDateString([], {day: "numeric", month: "long", year: diff > 300 ? "numeric" : undefined});
}

function relative(seconds) {
    const left = seconds - Date.now() / 1000;
    const units = [["day", 86400], ["hour", 3600], ["minute", 60]];
    for (const [name, size] of units) {
        if (left >= size) {
            const n = Math.floor(left / size);
            return `in ${n} ${name}${n === 1 ? "" : "s"}`;
        }
    }
    return "in a moment";
}

export default function GroupSettings({channel, page, me}) {
    const id = channel.channel_id;
    const [error, setError] = useState(null);
    const [permissions, setPermissions] = useState(channel.permissions || {});
    const [members, setMembers] = useState(null);
    const [links, setLinks] = useState(null);
    const [log, setLog] = useState(null);
    const [filter, setFilter] = useState(0);
    const [name, setName] = useState("");
    const [lifetime, setLifetime] = useState(0);
    const [limit, setLimit] = useState(0);
    const [creating, setCreating] = useState(false);
    const [copied, setCopied] = useState(null);
    const [armed, setArmed] = useState(null);
    const [query, setQuery] = useState("");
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

    useEffect(() => {
        if (!copied) return undefined;
        const timer = setTimeout(() => setCopied(null), 1600);
        return () => clearTimeout(timer);
    }, [copied]);

    useEffect(() => {
        if (!armed) return undefined;
        const timer = setTimeout(() => setArmed(null), 3000);
        return () => clearTimeout(timer);
    }, [armed]);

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
        setQuery("");
    };

    const setRole = async (role) => {
        const res = await ask("channel-set-role", {user_id: editing.user_id, role, ...(role === "admin" ? {rights} : {})});
        if (res) {
            setEditing(null);
            loadMembers();
        }
    };

    const copy = (code, text) => {
        navigator.clipboard?.writeText(text).catch(() => {});
        setCopied(code);
    };

    const share = (key, text) => {
        if (navigator.share) navigator.share({text}).catch(() => {});
        else copy(key, text);
    };

    const mayEdit = (m) => can.add_admins && m.user_id !== me && m.role !== "owner" && (channel.role === "owner" || m.role !== "admin");

    const shownLog = useMemo(() => {
        const only = LOG_FILTERS[filter][1];
        return (log || []).filter((entry) => !only || only.includes(entry.action));
    }, [log, filter]);

    const view = editing ? "edit" : picking ? "pick" : "main";
    let body;
    if (editing) {
        const allOn = RIGHTS.every(([key]) => rights[key] || can[key] === false);
        const allOff = RIGHTS.every(([key]) => !rights[key]);
        body = (
            <>
                <Person member={editing} note="Administrator rights"/>
                <div className="gs-caption">What this administrator can do</div>
                <div className="gs-chips">
                    <Chip label="Everything" active={allOn} onClick={() => setRights(Object.fromEntries(RIGHTS.map(([key]) => [key, can[key] !== false])))}/>
                    <Chip label="Nothing" active={allOff} onClick={() => setRights(Object.fromEntries(RIGHTS.map(([key]) => [key, false])))}/>
                </div>
                <div className="gs-card">
                    {RIGHTS.map(([key, label, icon, tint]) => (
                        <Switch key={key} label={label} icon={icon} tint={tint} checked={Boolean(rights[key])} disabled={can[key] === false}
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
                <div className="gs-caption">What can members of this group do?</div>
                <div className="gs-card">
                    {PERMISSIONS.map(([key, label, icon, tint]) => (
                        <Switch key={key} label={label} icon={icon} tint={tint} checked={Boolean(permissions[key])} onChange={(value) => toggle(key, value)}/>
                    ))}
                </div>
            </>
        );
    } else if (page === "admins") {
        const q = query.trim().replace(/^@/, "").toLowerCase();
        const list = members && members
            .filter((m) => (picking ? m.role === "member" : m.role !== "member"))
            .filter((m) => !q || m.name.toLowerCase().includes(q) || String(m.username || "").toLowerCase().includes(q));
        body = (
            <>
                {can.add_admins && (
                    <div className="profile-card-buttons">
                        <button type="button" className="profile-card-btn is-primary" onClick={() => { setPicking((v) => !v); setQuery(""); }}>
                            {picking ? "Back to administrators" : "Add administrator"}
                        </button>
                    </div>
                )}
                {members && (members.length > 6 || query) && (
                    <label className="gs-search"><SearchIcon/><input value={query} maxLength={40} placeholder="Search" onChange={(e) => setQuery(e.target.value)}/></label>
                )}
                {!list && <Skeletons count={4}/>}
                {list && !list.length && <div className="ch-hint">{query ? "Nothing found" : "Nothing here yet"}</div>}
                {list && list.map((m) => (
                    <Person key={m.user_id} member={m} onClick={mayEdit(m) ? () => edit(m) : undefined}
                            note={m.role === "owner" ? "Owner" : m.role === "admin" ? "Admin" : m.username ? `@${m.username}` : ""}/>
                ))}
            </>
        );
    } else if (page === "links") {
        const create = async () => {
            if (creating) return;
            setCreating(true);
            const res = await ask("channel-link-create", {
                name: name.trim(), ...(lifetime ? {expires_in: lifetime} : {}), ...(limit ? {limit} : {}),
            });
            setCreating(false);
            if (res) {
                setLinks(res.links);
                setName("");
            }
        };
        const linkCard = (key, title, url, facts, extra, dim) => (
            <div className={`gs-card gs-link${dim ? " is-dim" : ""}`} key={key}>
                <small className="gs-link-title">{title}</small>
                <p className="gs-url">{url}</p>
                {facts.length > 0 && <small className="gs-facts">{facts.join("  ·  ")}</small>}
                <div className="gs-actions">
                    <button type="button" onClick={() => copy(key, url)}>{copied === key ? <CheckIcon/> : <CopyIcon/>}{copied === key ? "Copied" : "Copy"}</button>
                    <button type="button" onClick={() => share(key, url)}><ShareIcon/>Share</button>
                    {extra}
                </div>
            </div>
        );
        const now = Date.now() / 1000;
        body = (
            <>
                {linkCard("public", "Public link", `@${channel.username}`, [], null, false)}
                <div className="gs-caption">New link</div>
                <div className="gs-card gs-form">
                    <input className="gs-input" value={name} maxLength={32} placeholder="Link name (optional)" onChange={(e) => setName(e.target.value)}/>
                    <small>Expires</small>
                    <div className="gs-chips">{LIFETIMES.map(([label, value]) => <Chip key={label} label={label} active={lifetime === value} onClick={() => setLifetime(value)}/>)}</div>
                    <small>Limit of people</small>
                    <div className="gs-chips">{LIMITS.map(([label, value]) => <Chip key={label} label={label} active={limit === value} onClick={() => setLimit(value)}/>)}</div>
                    <button type="button" className="profile-card-btn is-primary" disabled={creating} onClick={create}>Create link</button>
                </div>
                {!links && <Skeletons count={2}/>}
                {(links || []).map((link) => {
                    const expired = link.expires_at > 0 && link.expires_at <= now;
                    const full = link.limit > 0 && link.uses >= link.limit;
                    const facts = [`Joined: ${link.uses}`];
                    if (link.limit > 0 && !full) facts.push(`Left: ${link.limit - link.uses}`);
                    if (full) facts.push("Limit reached");
                    if (expired) facts.push("Expired");
                    else if (link.expires_at > 0) facts.push(`Expires ${relative(link.expires_at)}`);
                    const revoke = (
                        <button type="button" className="is-danger gs-revoke" onClick={async () => {
                            if (armed !== link.code) return setArmed(link.code);
                            setArmed(null);
                            const res = await ask("channel-link-revoke", {code: link.code});
                            if (res) setLinks(res.links);
                        }}><DeleteIcon/>{armed === link.code ? "Tap again" : "Revoke"}</button>
                    );
                    return linkCard(link.code, link.name || "Invite link", inviteUrl(link.code), facts, revoke, expired || full);
                })}
            </>
        );
    } else {
        body = (
            <>
                {log && log.length > 0 && (
                    <div className="gs-chips gs-filters">
                        {LOG_FILTERS.map(([label], index) => <Chip key={label} label={label} active={filter === index} onClick={() => setFilter(index)}/>)}
                    </div>
                )}
                {!log && <Skeletons count={5}/>}
                {log && !shownLog.length && <div className="ch-hint">Nothing here yet</div>}
                {shownLog.map((entry, index) => {
                    const [icon, tint] = ACTION_LOOK[entry.action] || ACTION_LOOK.link_create;
                    const day = dayLabel(entry.at);
                    const header = index === 0 || dayLabel(shownLog[index - 1].at) !== day;
                    return (
                        <div key={`${entry.at}-${index}`}>
                            {header && <div className="gs-caption">{day}</div>}
                            <div className="gs-card gs-entry">
                                <Tile icon={icon} tint={tint}/>
                                <div className="gs-entry-text">
                                    <p><b>{entry.actor_name}</b> {ACTIONS[entry.action] || entry.action}</p>
                                    {(entry.target || entry.detail) && <small className="gs-url">{[entry.target, entry.detail].filter(Boolean).join(": ")}</small>}
                                </div>
                                <small className="gs-time">{new Date(entry.at * 1000).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"})}</small>
                            </div>
                        </div>
                    );
                })}
            </>
        );
    }

    return (
        <div className={`gs-page gs-${view}`} key={view}>
            {error && <InlineError message={error} onClose={() => setError(null)}/>}
            {body}
        </div>
    );
}
