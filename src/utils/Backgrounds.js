// Фоны для звонков: готовые (public/backgrounds, CC0) и свои фото.
// Свои фото лежат только в этом браузере (IndexedDB).
const BASE = `${process.env.PUBLIC_URL || ""}/backgrounds`;

export const PRESETS = [
    ["living-room", "Living room"],
    ["library", "Library"],
    ["cafe", "Cafe"],
    ["mountains", "Mountains"],
    ["forest", "Forest"],
    ["night-city", "Night city"],
].map(([name, title]) => ({
    value: `preset:${name}`,
    title,
    url: `${BASE}/${name}.jpg`,
    thumb: `${BASE}/${name}.thumb.jpg`,
}));

const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1080;

function store(mode, run) {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open("fg-call-backgrounds", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("images", {keyPath: "id"});
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction("images", mode);
            const request = run(tx.objectStore("images"));
            tx.oncomplete = () => {
                db.close();
                resolve(request.result);
            };
            tx.onerror = tx.onabort = () => {
                db.close();
                reject(tx.error);
            };
        };
    });
}

// → [{id, blob}] в порядке добавления
export function listCustomBackgrounds() {
    return store("readonly", (images) => images.getAll()).catch(() => []);
}

// фото уменьшаем: кадр всё равно не больше 1920×1080
export async function addCustomBackground(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_WIDTH / bitmap.width, MAX_HEIGHT / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read the image"))), "image/jpeg", 0.86);
    });
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    await store("readwrite", (images) => images.put({id, blob}));
    return `custom:${id}`;
}

export function removeCustomBackground(id) {
    return store("readwrite", (images) => images.delete(id));
}

function loadImage(url) {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Could not load the background"));
        image.src = url;
    });
}

// картинка выбранного фона
export async function loadBackground(value) {
    const preset = PRESETS.find((p) => p.value === value);
    if (preset) return loadImage(preset.url);
    const id = String(value).replace(/^custom:/, "");
    const found = await store("readonly", (images) => images.get(id));
    if (!found) throw new Error("The background was removed");
    const url = URL.createObjectURL(found.blob);
    try {
        return await loadImage(url);
    } finally {
        URL.revokeObjectURL(url);
    }
}
