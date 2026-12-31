import React, {memo, useEffect, useRef, useState} from "react";
import lottie from "lottie-web/build/player/lottie_light";
import {loadStickerFile} from "../utils/Stickers";

// Один стикер: неподвижный или анимированный WebP — картинкой, Lottie — рисуется
// lottie_light (без выражений). Пока файл не пришёл, место занимает пустой квадрат.
function StickerView({sticker, size = 160, loop = true, className = ""}) {
    const packId = String(sticker?.pack_id || "");
    const stickerId = Number(sticker?.sticker_id) || 0;
    const [file, setFile] = useState(null);
    const holder = useRef(null);

    useEffect(() => {
        let alive = true;
        setFile(null);
        loadStickerFile(packId, stickerId, sticker?.format).then((value) => alive && setFile(value)).catch(() => {});
        return () => {
            alive = false;
        };
    }, [packId, stickerId, sticker?.format]);

    useEffect(() => {
        if (!file?.data || !holder.current) return undefined;
        const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const animation = lottie.loadAnimation({
            container: holder.current,
            renderer: "svg",
            loop: loop && !reduce,
            autoplay: !reduce,
            animationData: JSON.parse(JSON.stringify(file.data)), // lottie меняет данные — берём копию
        });
        return () => animation.destroy();
    }, [file, loop]);

    return (
        <div className={`fg-sticker ${className}`} style={{width: size, height: size}}>
            {file?.url && <img src={file.url} alt={sticker?.emoji || ""} width={size} height={size} draggable={false}/>}
            {file?.data && <div ref={holder} style={{width: "100%", height: "100%"}}/>}
        </div>
    );
}

export default memo(StickerView);
