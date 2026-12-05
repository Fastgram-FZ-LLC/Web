import {useEffect, useRef, useState, useCallback} from "react";
import {createPortal} from "react-dom";
import CloseIcon from "@mui/icons-material/CloseRounded";
import PrevIcon from "@mui/icons-material/ChevronLeftRounded";
import NextIcon from "@mui/icons-material/ChevronRightRounded";
import {cachedPhotoSrc, loadPhoto} from "../utils/Photos";
import {getUploadProgress, subscribeUploadProgress} from "../utils/UploadProgress";

// Фото в пузыре сообщения. Содержимое есть сразу (только что отправленное или
// пришедшее событием) — показываем; иначе — размытое превью (thumb), а само
// фото догружаем, когда пузырь появляется на экране. Нажатие — на весь экран.

const dataSrc = (photo) => (photo?.data ? `data:${photo.mime || "image/jpeg"};base64,${photo.data}` : null);
const thumbSrc = (photo) => (photo?.thumb ? `data:image/jpeg;base64,${photo.thumb}` : null);

function usePhotoSrc(photo, chatId, messageId, index, visible) {
    const direct = dataSrc(photo);
    const canFetch = !direct && Number(messageId) > 0 && chatId != null;
    const [src, setSrc] = useState(() => direct || (canFetch ? cachedPhotoSrc(chatId, Number(messageId), index) : null));
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (direct) {
            setSrc(direct);
            return undefined;
        }
        if (!canFetch || !visible || src || failed) return undefined;
        let alive = true;
        loadPhoto(Number(chatId), Number(messageId), index)
            .then((url) => alive && setSrc(url))
            .catch(() => alive && setFailed(true));
        return () => {
            alive = false;
        };
    }, [direct, canFetch, visible, src, failed, attempt, chatId, messageId, index]);
    // не загрузилось — по нажатию пробуем снова
    const retry = useCallback(() => {
        setFailed(false);
        setAttempt((n) => n + 1);
    }, []);
    return {src, failed, retry};
}

// Отправляется: фото размыто, и чёткое «натекает» волной слева направо по мере
// того, как оно уходит на сервер; по центру — проценты. Рисуем сами, кадрами
// (без перерисовок React): граница волны колышется, а показанный процент
// плавно догоняет настоящий — даже мгновенная отправка видна как проявление.
const WAVE_AMP = 4; // % ширины
const WAVE_STEPS = 24;

function UploadReveal({src, uploadId}) {
    const imgRef = useRef(null);
    const labelRef = useRef(null);
    useEffect(() => {
        let target = getUploadProgress(uploadId);
        let shown = 0;
        let phase = 0;
        let frame = 0;
        const off = subscribeUploadProgress(uploadId, (v) => {
            target = v;
            if (!frame) frame = requestAnimationFrame(tick);
        });
        function draw() {
            const img = imgRef.current;
            const label = labelRef.current;
            if (!img || !label) return;
            const done = shown >= 0.999;
            label.textContent = `${Math.round(shown * 100)}%`;
            label.classList.toggle("is-done", done);
            if (done) {
                img.style.clipPath = "none";
                return;
            }
            // край волны: от -A до 100+A, чтобы в начале не было видно ничего,
            // а в конце — ни одного размытого уголка
            const edge = shown * (100 + 2 * WAVE_AMP) - WAVE_AMP;
            const pts = ["0% 0%"];
            for (let i = 0; i <= WAVE_STEPS; i++) {
                const y = (i / WAVE_STEPS) * 100;
                const x = edge + WAVE_AMP * Math.sin((y / 100) * Math.PI * 3 + phase);
                pts.push(`${x.toFixed(2)}% ${y.toFixed(2)}%`);
            }
            pts.push("0% 100%");
            img.style.clipPath = `polygon(${pts.join(", ")})`;
        }
        function tick() {
            frame = 0;
            const gap = target - shown;
            if (gap > 0) shown = Math.min(target, shown + Math.max(gap * 0.08, 0.006));
            phase += 0.09;
            draw();
            if (shown < 0.999) frame = requestAnimationFrame(tick);
        }
        draw();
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
        }, {rootMargin: "300px 0px"});
        io.observe(el);
        return () => io.disconnect();
    }, [visible]);
    const {src, failed, retry} = usePhotoSrc(photo, chatId, messageId, index, visible);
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
function PhotoViewer({photos, chatId, messageId, index, onIndex, onClose}) {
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
                <button type="button" className="photo-viewer-btn" onClick={onClose} aria-label="Close">
                    <CloseIcon/>
                </button>
            </div>
            <ViewerStage key={index} photo={photos[index]} chatId={chatId} messageId={messageId} index={index}/>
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
    const {src, failed} = usePhotoSrc(photo, chatId, messageId, index, true);
    const thumb = thumbSrc(photo);
    return (
        <div className="photo-viewer-stage">
            {src ? (
                <img className="photo-viewer-img" src={src} alt="" onClick={(e) => e.stopPropagation()} draggable={false}/>
            ) : thumb ? (
                <img className="photo-viewer-img is-thumb" src={thumb} alt="" onClick={(e) => e.stopPropagation()}/>
            ) : null}
            {!src && !failed && <span className="msg-photo-spinner is-big" aria-hidden="true"/>}
            {!src && failed && <span className="msg-photo-failed">Photo unavailable</span>}
        </div>
    );
}
