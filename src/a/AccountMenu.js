import {useEffect, useRef, useState} from "react";
import PhotoCameraIcon from '@mui/icons-material/PhotoCameraRounded';
import LockIcon from '@mui/icons-material/LockOutlined';
import CheckIcon from '@mui/icons-material/CheckCircleRounded';
import {avatarSrc} from "../utils/Avatars";
import {request, useTwoStepConfirm, InlineError} from "./settingsCommon";

export const ACCOUNT_UPDATED_EVENT = "fg:account-updated";

const NAME_MAX_LENGTH = 64;
const USERNAME_MIN_LENGTH = 5;
const USERNAME_MAX_LENGTH = 32;
// Те же правила, что и на сервере (profile_helpers.normalize_username).
const USERNAME_RE = /^[A-Za-z](?:[A-Za-z0-9]|_(?!_))*[A-Za-z0-9]$/;
const AVATAR_SIZE = 512;
const AVATAR_MAX_FILE_BYTES = 15 * 1024 * 1024;

function readStoredAccount() {
    try {
        return JSON.parse(localStorage.getItem("DC1-USR-ACC")) || {};
    } catch {
        return {};
    }
}

// Сохраняем профиль локально и сообщаем остальному приложению (аватарка в шапке и т.п.).
function storeAccount(user) {
    if (!user || typeof user !== "object") return;
    const merged = {...readStoredAccount(), ...user};
    try {
        localStorage.setItem("DC1-USR-ACC", JSON.stringify(merged));
    } catch {
        // переполнен localStorage — профиль всё равно обновится после перезагрузки
    }
    window.dispatchEvent(new Event(ACCOUNT_UPDATED_EVENT));
}

function cleanUsername(value) {
    return String(value || "").trim().replace(/^@+/, "");
}

function usernameProblem(value) {
    const username = cleanUsername(value);
    if (!username) return null;
    if (username.length < USERNAME_MIN_LENGTH) return `At least ${USERNAME_MIN_LENGTH} characters.`;
    if (username.length > USERNAME_MAX_LENGTH) return `At most ${USERNAME_MAX_LENGTH} characters.`;
    if (!USERNAME_RE.test(username)) {
        return "Latin letters, digits and single underscores. Start with a letter, don't end with an underscore.";
    }
    return null;
}

function formatPhone(phone) {
    const value = String(phone || "").trim();
    if (!value) return "";
    return value.startsWith("+") ? value : `+${value}`;
}

// Картинку обрезаем по центру до квадрата и уменьшаем до 512×512 JPEG:
// так аватарка всегда влезает в лимит сервера (2 МБ) и быстро грузится.
async function imageFileToAvatarBase64(file) {
    if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
    if (file.size > AVATAR_MAX_FILE_BYTES) throw new Error("This image is too large. Choose one under 15 MB.");

    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error("Couldn't read this image. Try another one."));
            image.src = url;
        });
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        if (!side) throw new Error("Couldn't read this image. Try another one.");
        const size = Math.min(AVATAR_SIZE, side);
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#0c2c25"; // фон для прозрачных PNG
        ctx.fillRect(0, 0, size, size);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(
            img,
            (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side,
            0, 0, size, size,
        );
        const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
        return dataUrl.slice(dataUrl.indexOf(",") + 1);
    } finally {
        URL.revokeObjectURL(url);
    }
}

export default function AccountMenu({showTopHint}) {
    const [profile, setProfile] = useState(readStoredAccount);
    const [form, setForm] = useState(() => {
        const acc = readStoredAccount();
        return {first_name: acc.first_name || "", last_name: acc.last_name || "", username: acc.username || ""};
    });
    const [touched, setTouched] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState(null);
    const [fieldErrors, setFieldErrors] = useState({});
    const [avatarBusy, setAvatarBusy] = useState(false);
    const [avatarError, setAvatarError] = useState(null);
    const [usernameCheck, setUsernameCheck] = useState({state: "idle"});
    const [removeArmed, armRemove, resetRemove] = useTwoStepConfirm();
    const fileRef = useRef(null);
    const touchedRef = useRef(false);
    touchedRef.current = touched;

    // Свежий профиль с сервера; поля перезаписываем, только если их ещё не трогали.
    useEffect(() => {
        let alive = true;
        request("get-current-profile")
            .then((res) => {
                if (!alive || !res.user) return;
                setProfile(res.user);
                storeAccount(res.user);
                if (!touchedRef.current) {
                    setForm({
                        first_name: res.user.first_name || "",
                        last_name: res.user.last_name || "",
                        username: res.user.username || "",
                    });
                }
            })
            .catch(() => {
                // показываем сохранённый профиль; ошибка всплывёт при сохранении
            });
        return () => {
            alive = false;
        };
    }, []);

    const username = cleanUsername(form.username);
    const savedUsername = cleanUsername(profile.username);
    const usernameChanged = username !== savedUsername;
    const localUsernameProblem = usernameProblem(form.username);

    // Свободен ли ник — спрашиваем сервер, когда пользователь перестал печатать.
    useEffect(() => {
        if (!usernameChanged || !username || localUsernameProblem) {
            setUsernameCheck({state: "idle"});
            return undefined;
        }
        let alive = true;
        setUsernameCheck({state: "checking"});
        const timer = setTimeout(async () => {
            try {
                const res = await request("check-username", {username}, 5000);
                if (!alive) return;
                setUsernameCheck(res.available
                    ? {state: "available"}
                    : {state: "taken", reason: res.reason || "This username is already taken."});
            } catch {
                // старый сервер без check-username — проверит при сохранении
                if (alive) setUsernameCheck({state: "idle"});
            }
        }, 450);
        return () => {
            alive = false;
            clearTimeout(timer);
        };
    }, [username, usernameChanged, localUsernameProblem]);

    const firstName = form.first_name.trim();
    const lastName = form.last_name.trim();
    const dirty = firstName !== (profile.first_name || "")
        || lastName !== (profile.last_name || "")
        || usernameChanged;
    const firstNameProblem = !firstName ? "First name is required." : null;
    const usernameError = fieldErrors.username
        || localUsernameProblem
        || (usernameCheck.state === "taken" ? usernameCheck.reason : null);
    const canSave = dirty && !saving && !firstNameProblem && !usernameError && usernameCheck.state !== "checking";

    const setField = (name) => (event) => {
        const value = event.target.value;
        setTouched(true);
        setSaveError(null);
        setFieldErrors((prev) => ({...prev, [name]: undefined}));
        setForm((prev) => ({...prev, [name]: value}));
    };

    const handleSave = async (event) => {
        event.preventDefault();
        if (!canSave) return;
        setSaving(true);
        setSaveError(null);
        // Показываем изменения сразу (имя в приветствии и т.п.), не дожидаясь
        // сервера; если он откажет — возвращаем как было.
        const previous = profile;
        const optimistic = {...profile, first_name: firstName, last_name: lastName, username};
        setProfile(optimistic);
        storeAccount(optimistic);
        setTouched(false);
        try {
            const payload = {first_name: firstName, last_name: lastName};
            // ник отправляем, только если он изменился: иначе сервер зря проверяет занятость
            if (usernameChanged) payload.username = username;
            const res = await request("update-profile", payload);
            const user = res.user ? {...optimistic, ...res.user} : optimistic;
            setProfile(user);
            storeAccount(user);
            showTopHint?.("Profile saved", 2000);
        } catch (e) {
            setProfile(previous);
            storeAccount(previous);
            setTouched(true);
            if (e.field) {
                setFieldErrors((prev) => ({...prev, [e.field]: e.message}));
            } else {
                setSaveError(e.message);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleFile = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = ""; // тот же файл можно выбрать ещё раз
        if (!file) return;
        setAvatarError(null);
        setAvatarBusy(true);
        const previous = profile;
        try {
            const avatar_base64 = await imageFileToAvatarBase64(file);
            // новая фотография видна сразу, пока она загружается
            setProfile((p) => ({...p, avatar_base64}));
            const res = await request("upload-profile-avatar", {avatar_base64}, 30000);
            const user = {...previous, ...(res.user || {}), avatar_base64: res.user?.avatar_base64 ?? avatar_base64};
            setProfile(user);
            storeAccount(user);
            showTopHint?.("Photo updated", 2000);
        } catch (e) {
            setProfile(previous);
            setAvatarError(e.message);
        } finally {
            setAvatarBusy(false);
        }
    };

    const handleRemovePhoto = async () => {
        if (!removeArmed) {
            armRemove();
            return;
        }
        resetRemove();
        setAvatarError(null);
        setAvatarBusy(true);
        try {
            const res = await request("delete-profile-avatar");
            const user = res.user || {...profile, avatar_base64: null};
            setProfile(user);
            storeAccount({...user, avatar_base64: user.avatar_base64 ?? null});
            showTopHint?.("Photo removed", 2000);
        } catch (e) {
            setAvatarError(e.message);
        } finally {
            setAvatarBusy(false);
        }
    };

    const hasAvatar = Boolean(profile.avatar_base64);
    const phone = formatPhone(profile.phone_number);

    let usernameHint = "People can find you by this name. Leave empty to have none.";
    let usernameHintClass = "";
    if (usernameError) {
        usernameHint = usernameError;
        usernameHintClass = " is-error";
    } else if (usernameCheck.state === "checking") {
        usernameHint = "Checking…";
    } else if (usernameCheck.state === "available") {
        usernameHint = `@${username} is available.`;
        usernameHintClass = " is-ok";
    }

    return (
        <form className="account-menu" onSubmit={handleSave} noValidate>
            <div className="account-photo">
                <button
                    type="button"
                    className={`account-avatar${avatarBusy ? " is-busy" : ""}`}
                    onClick={() => fileRef.current?.click()}
                    disabled={avatarBusy}
                    aria-label="Change photo"
                >
                    <img src={avatarSrc(profile)} alt=""/>
                    <span className="account-avatar-overlay" aria-hidden="true">
                        {avatarBusy ? <span className="account-spinner"/> : <PhotoCameraIcon/>}
                    </span>
                </button>
                <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="account-file"
                    onChange={handleFile}
                    tabIndex={-1}
                />
                {hasAvatar && (
                    <button
                        type="button"
                        className={`account-link is-danger${removeArmed ? " is-armed" : ""}`}
                        onClick={handleRemovePhoto}
                        disabled={avatarBusy}
                    >
                        {removeArmed ? "Tap again to remove" : "Remove photo"}
                    </button>
                )}
                {avatarError && <InlineError message={avatarError} onClose={() => setAvatarError(null)}/>}
            </div>

            <div className="dev-section-title">Profile</div>
            <div className="profile-menu-group account-group">
                <label className="account-field">
                    <span className="account-label">First name</span>
                    <input
                        className="account-input"
                        value={form.first_name}
                        onChange={setField("first_name")}
                        maxLength={NAME_MAX_LENGTH}
                        autoComplete="given-name"
                        aria-invalid={Boolean(touched && firstNameProblem) || Boolean(fieldErrors.first_name)}
                    />
                    {((touched && firstNameProblem) || fieldErrors.first_name) && (
                        <span className="account-hint is-error">{fieldErrors.first_name || firstNameProblem}</span>
                    )}
                </label>
                <label className="account-field">
                    <span className="account-label">Last name</span>
                    <input
                        className="account-input"
                        value={form.last_name}
                        onChange={setField("last_name")}
                        maxLength={NAME_MAX_LENGTH}
                        autoComplete="family-name"
                        placeholder="Optional"
                    />
                    {fieldErrors.last_name && <span className="account-hint is-error">{fieldErrors.last_name}</span>}
                </label>
                <label className="account-field">
                    <span className="account-label">Username</span>
                    <span className="account-input-wrap">
                        <span className="account-input-prefix">@</span>
                        <input
                            className="account-input"
                            value={form.username}
                            onChange={setField("username")}
                            maxLength={USERNAME_MAX_LENGTH + 1}
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            placeholder="username"
                            aria-invalid={Boolean(usernameError)}
                        />
                        {usernameCheck.state === "available" && !usernameError && (
                            <CheckIcon className="account-input-ok"/>
                        )}
                    </span>
                    <span className={`account-hint${usernameHintClass}`}>{usernameHint}</span>
                </label>
            </div>

            <div className="dev-section-title">Phone number</div>
            <div className="profile-menu-group account-group">
                <label className="account-field is-disabled">
                    <span className="account-label">Phone</span>
                    <span className="account-input-wrap">
                        <input
                            className="account-input"
                            value={phone || "—"}
                            disabled
                            readOnly
                            aria-describedby="AccountPhoneNote"
                        />
                        <LockIcon className="account-input-lock"/>
                    </span>
                </label>
            </div>
            <p className="devices-note" id="AccountPhoneNote">
                Your phone number can only be changed in the Fastgram mobile app.
            </p>

            <button type="submit" className="logout-btn account-save" disabled={!canSave}>
                {saving ? "Saving…" : "Save changes"}
            </button>
            {saveError && <InlineError message={saveError} onClose={() => setSaveError(null)}/>}
        </form>
    );
}
