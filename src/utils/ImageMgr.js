import {useEffect, useRef} from "react";

export async function imageUrlToBlob(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Ошибка при загрузке изображения");
    return await response.blob(); // Blob — объект изображения
}

export async function getImgPath(url) {
    const blob = await imageUrlToBlob(url);
    const objectUrl = URL.createObjectURL(blob);
    return objectUrl;
}

export async function delImgPath(objectUrl) {
    URL.revokeObjectURL(objectUrl);
}

/*
 * Картинки (в первую очередь логотип) кешируются в браузере.
 *
 * Первый раз файл скачивается, конвертируется в data URL и кладётся
 * в localStorage. При следующих загрузках страницы картинка берётся
 * из кеша и вообще не ходит в сеть. Если файл на сервере изменился,
 * достаточно поменять версию в URL (см. AuthHat) — кеш обновится.
 */
const IMG_CACHE_VERSION = "v1";
const CACHE_PREFIX = "fg-img-cache:";

// Кеш в памяти: несколько <Img> с одинаковым src не дублируют работу.
const memoryCache = new Map();

function cacheKey(src) {
    return `${CACHE_PREFIX}${IMG_CACHE_VERSION}:${src}`;
}

function readCache(key) {
    try {
        return window.localStorage.getItem(key);
    } catch (e) {
        return null;
    }
}

function writeCache(key, value) {
    try {
        window.localStorage.setItem(key, value);
    } catch (e) {
        // Приватный режим или переполненное хранилище — не критично,
        // картинка всё равно покажется из памяти.
    }
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

export function Img({src, id, alt, style = undefined, onLoad = undefined, onError = undefined}) {
    const element = useRef(null);

    useEffect(() => {
        let cancelled = false;
        const key = cacheKey(src);

        const show = (url) => {
            if (!cancelled && element.current) {
                element.current.src = url;
            }
        };

        const cached = memoryCache.get(key) || readCache(key);
        if (cached) {
            memoryCache.set(key, cached);
            show(cached);
            return () => {
                cancelled = true;
            };
        }

        // force-cache: если браузер уже держит файл, сеть не нужна.
        fetch(src, {cache: "force-cache"})
            .then((response) => {
                if (!response.ok) throw new Error(`Failed to load image: ${response.status}`);
                return response.blob();
            })
            .then(blobToDataUrl)
            .then((dataUrl) => {
                memoryCache.set(key, dataUrl);
                writeCache(key, dataUrl);
                show(dataUrl);
            })
            .catch((error) => {
                console.error("Failed to cache image:", error);
                // Фолбэк: показываем картинку напрямую, без кеша.
                show(src);
            });

        return () => {
            cancelled = true;
        };
    }, [src]);

    return (
        <img
            style={style}
            ref={element}
            alt={alt}
            id={id}
            onLoad={onLoad}
            onError={onError}
        />
    );
}
