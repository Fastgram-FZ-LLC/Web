import { useRef, useEffect, useState } from "react";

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

export function Img({src, id, alt, style=undefined}) {
    const element = useRef(null);
    useEffect(() => {
        if (element.current) {
            getImgPath(src).then((img) => {
                try {
                    element.current.src = img;
                } catch (e) {
                    console.error(e);
                }
            });
        }
    }, []);

    return (
        <>
            <img
                style={style}
                ref={element}
                alt={alt}
                onLoad={(event) => {
                    setTimeout(() => delImgPath(src), 500); // даём время браузеру
                }}
                id={id}
            />
        </>
    );
}