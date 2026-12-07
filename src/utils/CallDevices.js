// Выбор микрофона, камеры и динамика для звонков. Хранится на этом устройстве.
const KEY = "fg:call-devices";

export function getCallPrefs() {
    // camera: включать ли камеру в начале звонка (в окне перед звонком)
    const defaults = {micId: "", cameraId: "", speakerId: "", camera: true};
    try {
        return {...defaults, ...JSON.parse(localStorage.getItem(KEY) || "{}")};
    } catch (e) {
        return defaults;
    }
}

export function saveCallPrefs(patch) {
    try {
        localStorage.setItem(KEY, JSON.stringify({...getCallPrefs(), ...patch}));
    } catch (e) { /* не сохранилось — выбор действует только сейчас */ }
}

// ideal, а не exact: выбранное устройство могли отключить — тогда возьмётся другое
export function micConstraints(id = getCallPrefs().micId) {
    return {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(id ? {deviceId: {ideal: id}} : {}),
    };
}

export function cameraConstraints(id = getCallPrefs().cameraId) {
    return {
        width: {ideal: 1280},
        height: {ideal: 720},
        ...(id ? {deviceId: {ideal: id}} : {facingMode: "user"}),
    };
}

export function canChooseSpeaker() {
    return typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
}
