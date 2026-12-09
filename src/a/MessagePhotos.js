import {useEffect, useRef, useState, useCallback} from "react";
import {createPortal} from "react-dom";
import CloseIcon from "@mui/icons-material/CloseRounded";
import PrevIcon from "@mui/icons-material/ChevronLeftRounded";
import NextIcon from "@mui/icons-material/ChevronRightRounded";
import DownloadIcon from "@mui/icons-material/DownloadRounded";
import ShowInChatIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import {cachedPhotoSrc, loadPhoto} from "../utils/Photos";
import {photoBlobUrl} from "../utils/PhotoBlobs";
import {getUploadProgress, subscribeUploadProgress, markRevealed, isInstantUpload} from "../utils/UploadProgress";

// Фото в пузыре сообщения. Содержимое есть сразу (только что отправленное или
// пришедшее событием) — показываем; иначе — размытое превью (thumb), а само
// фото догружаем, когда пузырь появляется на экране. Нажатие — на весь экран.

// variant "small" — лёгкая версия для сетки в чате (нет её — берём само фото)
function dataSrc(photo, variant = "full") {
    // base64 из сообщения показываем как Blob (blob: URL), а не огромной строкой
    if (variant === "small" && photo?.small) return photoBlobUrl(photo, "small", "image/jpeg");
    return photo?.data ? photoBlobUrl(photo, "data", photo.mime || "image/jpeg") : null;
}
const thumbSrc = (photo) => (photo?.thumb ? `data:image/jpeg;base64,${photo.thumb}` : null);

function usePhotoSrc(photo, chatId, messageId, index, visible, variant = "full") {
    const direct = dataSrc(photo, variant);
    const canFetch = !direct && Number(messageId) > 0 && chatId != null;
    const [src, setSrc] = useState(() => direct || (canFetch ? cachedPhotoSrc(chatId, Number(messageId), index, variant, photo?.hash) : null));
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (direct) {
            setSrc(direct);
            return undefined;
        }
        if (!canFetch || !visible || src || failed) return undefined;
        let alive = true;
        loadPhoto(Number(chatId), Number(messageId), index, variant, photo?.hash)
            .then((url) => alive && setSrc(url))
            .catch(() => alive && setFailed(true));
        return () => {
            alive = false;
        };
    }, [direct, canFetch, visible, src, failed, attempt, chatId, messageId, index, variant, photo?.hash]);
    // не загрузилось — по нажатию пробуем снова
    const retry = useCallback(() => {
        setFailed(false);
        setAttempt((n) => n + 1);
    }, []);
    return {src, failed, retry};
}

// Отправляется: фото размыто, и чёткое «натекает» волной слева направо по мере
// того, как оно уходит на сервер; по краю волны — светящаяся кромка, по центру —
// проценты. Рисуем сами, по кадрам (без перерисовок React). Волна идёт не
// быстрее REVEAL_MIN_MS на всё фото и плавно догоняет настоящий процент —
// даже мгновенная отправка видна как неторопливое проявление.
const REVEAL_MIN_MS = 2600;
const REVEAL_INSTANT_MS = 700; // фото уже на сервере — грузить нечего
const WAVE_STEPS = 40;
const WAVE_A1 = 3.2; // % ширины — основная волна
const WAVE_A2 = 1.3; // мелкая рябь поверх

function waveEdge(shown, t) {
    // Волна поднимается снизу вверх: граница — линия, по которой идёт рябь.
    // У самого начала и конца она стихает: не торчит за край и не оставляет уголков.
    const calm = Math.max(0, Math.min(1, shown * 6, (1 - shown) * 6));
    const reach = WAVE_A1 + WAVE_A2;
    const base = shown * (100 + 2 * reach) - reach; // сколько % высоты уже открыто
    const pts = [];
    for (let i = 0; i <= WAVE_STEPS; i++) {
        const x = i / WAVE_STEPS;
        const rise = base + calm * (
            WAVE_A1 * Math.sin(Math.PI * 2 * (1.1 * x) + t * 1.4)
            + WAVE_A2 * Math.sin(Math.PI * 2 * (2.6 * x) - t * 2.1)
        );
        pts.push([x * 100, 100 - rise]);
    }
    return pts;
}

function UploadReveal({src, uploadId}) {
    const imgRef = useRef(null);
    const labelRef = useRef(null);
    const edgeRef = useRef(null);
    const glowRef = useRef(null);
    useEffect(() => {
        let target = getUploadProgress(uploadId);
        let shown = 0;
        let frame = 0;
        let last = 0;
        const started = performance.now();
        const off = subscribeUploadProgress(uploadId, (v) => {
            target = v;
            if (!frame) frame = requestAnimationFrame(tick);
        });
        function draw(now) {
            const img = imgRef.current;
            const label = labelRef.current;
            if (!img || !label) return;
            const done = shown >= 0.999;
            label.textContent = `${Math.round(shown * 100)}%`;
            label.classList.toggle("is-done", done);
            edgeRef.current?.parentNode?.classList.toggle("is-done", done);
            if (done) {
                markRevealed(uploadId);
                img.style.clipPath = "none";
                return;
            }
            const pts = waveEdge(shown, (now - started) / 1000);
            img.style.clipPath = `polygon(0% 100%, ${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(", ")}, 100% 100%)`;
            const d = `M ${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(" L ")}`;
            edgeRef.current?.setAttribute("d", d);
            glowRef.current?.setAttribute("d", d);
        }
        function tick(now) {
            frame = 0;
            const dt = last ? Math.min(250, now - last) : 16;
            last = now;
            const gap = target - shown;
            if (gap > 0) {
                // к цели — плавно (у самой цели медленнее), но не быстрее REVEAL_MIN_MS
                const speed = (dt / (isInstantUpload(uploadId) ? REVEAL_INSTANT_MS : REVEAL_MIN_MS)) * (0.35 + 0.65 * Math.min(1, gap * 5));
                shown = Math.min(target, shown + speed);
            }
            draw(now);
            if (shown < 0.999) frame = requestAnimationFrame(tick);
        }
        draw(performance.now());
        frame = requestAnimationFrame(tick);
        return () => {
            off();
            cancelAnimationFrame(frame);
        };
    }, [uploadId]);
    return (
        <>
            <img className="msg-photo-img is-blurred" src={src} alt="" aria-hidden="true" draggable={false}/>
            <img ref={imgRef} className="msg-photo-img msg-photo-sharp" src={src} alt="" draggable={false}/>
            <svg className="msg-photo-wave" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path ref={glowRef} className="msg-photo-wave-glow"/>
                <path ref={edgeRef} className="msg-photo-wave-edge"/>
            </svg>
            <span ref={labelRef} className="msg-photo-progress" aria-live="polite">0%</span>
        </>
    );
}

function PhotoTile({photo, chatId, messageId, index, single, onOpen, uploadId}) {
    const ref = useRef(null);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || visible) return undefined;
        if (typeof IntersectionObserver !== "function") {
            setVisible(true);
            return undefined;
        }
        const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) {
                setVisible(true);
                io.disconnect();
            }
        }, {rootMargin: "700px 0px"});
        io.observe(el);
        return () => io.disconnect();
    }, [visible]);
    const {src, failed, retry} = usePhotoSrc(photo, chatId, messageId, index, visible, "small");
    const thumb = thumbSrc(photo);
    const w = Number(photo?.width) || 0;
    const h = Number(photo?.height) || 0;
    const style = single && w && h ? {aspectRatio: `${w} / ${h}`} : undefined;
    return (
        <button
            type="button"
            ref={ref}
            className={`msg-photo${src ? " is-loaded" : ""}`}
            style={style}
            onClick={(e) => {
                e.stopPropagation();
                if (failed && !src) retry();
                else onOpen(index);
            }}
            aria-label={failed && !src ? "Retry loading photo" : "Open photo"}
        >
            {thumb && !src && <img className="msg-photo-thumb" src={thumb} alt="" aria-hidden="true"/>}
            {src && uploadId && <UploadReveal src={src} uploadId={uploadId}/>}
            {src && !uploadId && <img className="msg-photo-img" src={src} alt="" draggable={false}/>}
            {!src && !failed && <span className="msg-photo-spinner" aria-hidden="true"/>}
            {!src && failed && <span className="msg-photo-failed">Photo unavailable<br/>Tap to retry</span>}
        </button>
    );
}

export default function MessagePhotos({photos, chatId, messageId, uploadId}) {
    const [viewer, setViewer] = useState(null); // индекс открытого фото
    if (!photos?.length) return null;
    const count = photos.length;
    return (
        <>
            <div className={`msg-photos count-${Math.min(count, 4)}${count > 4 ? " is-many" : ""}`}>
                {photos.map((photo, i) => (
                    <PhotoTile
                        key={i}
                        photo={photo}
                        chatId={chatId}
                        messageId={messageId}
                        index={i}
                        single={count === 1}
                        onOpen={setViewer}
                        uploadId={uploadId}
                    />
                ))}
            </div>
            {viewer != null && (
                <PhotoViewer
                    photos={photos}
                    chatId={chatId}
                    messageId={messageId}
                    index={viewer}
                    onIndex={setViewer}
                    onClose={() => setViewer(null)}
                />
            )}
        </>
    );
}

// Просмотр на весь экран: стрелки и ←/→ — соседние фото, Esc или клик мимо — закрыть.
export function PhotoViewer({photos, chatId, messageId, refs, index, onIndex, onClose, onShowMessage}) {
    const count = photos.length;
    const go = useCallback((step) => onIndex((i) => (i + step + count) % count), [onIndex, count]);
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowLeft" && count > 1) go(-1);
            else if (e.key === "ArrowRight" && count > 1) go(1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, go, count]);
    return createPortal(
        <div className="photo-viewer" role="dialog" aria-modal="true" aria-label="Photo" onClick={onClose}>
            <div className="photo-viewer-bar" onClick={(e) => e.stopPropagation()}>
                <span className="photo-viewer-count">{count > 1 ? `${index + 1} / ${count}` : ""}</span>
                <span className="photo-viewer-actions">
                    <button type="button" className="photo-viewer-btn" aria-label="Download" title="Download"
                            onClick={() => downloadPhoto(photos[index], refs ? refs[index] : {chatId, messageId, index})}>
                        <DownloadIcon/>
                    </button>
                    {onShowMessage && refs && (
                        <button type="button" className="photo-viewer-btn" aria-label="Show in chat" title="Show in chat"
                                onClick={() => onShowMessage(refs[index])}>
                            <ShowInChatIcon/>
                        </button>
                    )}
                    <button type="button" className="photo-viewer-btn" onClick={onClose} aria-label="Close">
                        <CloseIcon/>
                    </button>
                </span>
            </div>
            {/* refs — когда фото из разных сообщений (галерея в карточке профиля) */}
            <ViewerStage key={index} photo={photos[index]}
                         chatId={refs ? refs[index].chatId : chatId}
                         messageId={refs ? refs[index].messageId : messageId}
                         index={refs ? refs[index].index : index}/>
            {count > 1 && (
                <>
                    <button type="button" className="photo-viewer-nav is-prev" aria-label="Previous photo"
                            onClick={(e) => { e.stopPropagation(); go(-1); }}>
                        <PrevIcon/>
                    </button>
                    <button type="button" className="photo-viewer-nav is-next" aria-label="Next photo"
                            onClick={(e) => { e.stopPropagation(); go(1); }}>
                        <NextIcon/>
                    </button>
                </>
            )}
        </div>,
        document.body
    );
}

// своё состояние у каждого фото (key = индекс): при листании не мелькает прежнее
function ViewerStage({photo, chatId, messageId, index}) {
    const {src, failed} = usePhotoSrc(photo, chatId, messageId, index, true, "full");
    // пока грузится полное — уже виденная в чате лёгкая версия, а не пустота
    const small = !src ? (dataSrc(photo, "small") || cachedPhotoSrc(chatId, Number(messageId), index, "small", photo?.hash)) : null;
    const thumb = small || thumbSrc(photo);
    return (
        <div className="photo-viewer-stage">
            {src ? (
                <img className="photo-viewer-img" src={src} alt="" onClick={(e) => e.stopPropagation()} draggable={false}/>
            ) : thumb ? (
                <img className={`photo-viewer-img ${small ? "is-small" : "is-thumb"}`} src={thumb} alt="" onClick={(e) => e.stopPropagation()}/>
            ) : null}
            {!src && !failed && <span className="msg-photo-spinner is-big" aria-hidden="true"/>}
            {!src && failed && <span className="msg-photo-failed">Photo unavailable</span>}
        </div>
    );
}

// Квадратная плитка в галерее (карточка профиля): лёгкая версия фото, догружается
// по мере прокрутки.
export function GalleryTile({photo, chatId, messageId, index, onOpen}) {
    const ref = useRef(null);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || visible) return undefined;
        if (typeof IntersectionObserver !== "function") {
            setVisible(true);
            return undefined;
        }
        const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) {
                setVisible(true);
                io.disconnect();
            }
        }, {rootMargin: "300px 0px"});
        io.observe(el);
        return () => io.disconnect();
    }, [visible]);
    const {src, failed, retry} = usePhotoSrc(photo, chatId, messageId, index, visible, "small");
    const thumb = thumbSrc(photo);
    return (
        <button type="button" ref={ref} className={`gallery-tile${src ? " is-loaded" : ""}`}
                onClick={() => (failed && !src ? retry() : onOpen())}
                aria-label={failed && !src ? "Retry loading photo" : "Open photo"}>
            {thumb && !src && <img className="msg-photo-thumb" src={thumb} alt="" aria-hidden="true"/>}
            {src && <img className="msg-photo-img" src={src} alt="" draggable={false}/>}
            {!src && !failed && <span className="msg-photo-spinner" aria-hidden="true"/>}
            {!src && failed && <span className="msg-photo-failed">Tap to retry</span>}
        </button>
    );
}

// Сохранить фото на устройство (полная версия).
export async function downloadPhoto(photo, {chatId, messageId, index}) {
    try {
        const src = dataSrc(photo, "full")
            || await loadPhoto(Number(chatId), Number(messageId), index, "full", photo?.hash);
        const type = /^image\/(\w+)/.exec(photo?.mime || (await (await fetch(src)).blob()).type)?.[1];
        const link = document.createElement("a");
        link.href = src;
        link.download = `fastgram-${messageId}-${index + 1}.${type === "jpeg" || !type ? "jpg" : type}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        return true;
    } catch {
        return false;
    }
}
