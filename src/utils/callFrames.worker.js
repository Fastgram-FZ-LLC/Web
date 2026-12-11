/* eslint-disable no-restricted-globals */
// Шифрует и расшифровывает кадры звонка в отдельном потоке (см. CallShield).
import {decryptFrame, encryptFrame, headerBytes} from "./CallFrames";

let keys = null; // {send: {audio, video}, receive: {audio, video}}

function pipe(readable, writable, {op, kind}) {
    readable.pipeThrough(new TransformStream({
        async transform(frame, controller) {
            // пока ключей нет, кадр не уходит и не проигрывается: открытым — никогда
            if (!keys) return;
            const data = op === "encrypt"
                ? await encryptFrame(frame.data, keys.send[kind], headerBytes(kind, frame.type))
                : await decryptFrame(frame.data, keys.receive[kind], headerBytes(kind, frame.type));
            if (!data) return;
            frame.data = data;
            controller.enqueue(frame);
        },
    })).pipeTo(writable).catch(() => {}); // звонок закончился
}

self.onmessage = ({data}) => {
    if (data.type === "keys") keys = data.keys;
    else if (data.type === "pipe") pipe(data.readable, data.writable, data);
};

// Safari, Firefox и новые Chrome
self.onrtctransform = ({transformer}) => pipe(transformer.readable, transformer.writable, transformer.options);
