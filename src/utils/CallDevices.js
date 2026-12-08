// Выбор микрофона, камеры и динамика для звонков. Хранится на этом устройстве.
import {getEffects} from "./CallEffects";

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

// exact: пожелание (ideal) браузеры пропускают и берут устройство по умолчанию
export function micConstraints(id = getCallPrefs().micId) {
    return {
        echoCancellation: true,
        noiseSuppression: getEffects().noiseSuppression,
        autoGainControl: true,
        ...(id ? {deviceId: {exact: id}} : {}),
    };
}

export function cameraConstraints(id = getCallPrefs().cameraId) {
    // на телефоне кодировать 1080p тяжело и греет — там 720p
    const phone = window.matchMedia?.("(pointer: coarse)").matches;
    return {
        width: {ideal: phone ? 1280 : 1920},
        height: {ideal: phone ? 720 : 1080},
        frameRate: {ideal: 30},
        ...(id ? {deviceId: {exact: id}} : {facingMode: "user"}),
    };
}

// Открыть микрофон ("audio") или камеру ("video"): выбранное устройство,
// а если его отключили — то, что есть
export async function openDevice(kind, id) {
    const [constraints, key] = kind === "audio" ? [micConstraints, "micId"] : [cameraConstraints, "cameraId"];
    const chosen = id ?? getCallPrefs()[key];
    try {
        return await navigator.mediaDevices.getUserMedia({[kind]: constraints(chosen)});
    } catch (e) {
        if (!chosen || !["OverconstrainedError", "NotFoundError"].includes(e?.name)) throw e;
        return navigator.mediaDevices.getUserMedia({[kind]: constraints("")});
    }
}

export function canChooseSpeaker() {
    return typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
}
