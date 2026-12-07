// Нейросеть, отделяющая человека от фона (MediaPipe). Всё считается на этом
// устройстве; библиотека и модель раздаются с нашего сайта.
// Модуль загружается только когда включают виртуальный фон (это ~15 МБ).
import {ImageSegmenter} from "@mediapipe/tasks-vision";

const fileset = {
    wasmLoaderPath: new URL("@mediapipe/tasks-vision/vision_wasm_internal.js", import.meta.url).toString(),
    wasmBinaryPath: new URL("@mediapipe/tasks-vision/vision_wasm_internal.wasm", import.meta.url).toString(),
};

let loading = null;

function create(delegate) {
    return ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {modelAssetPath: `${process.env.PUBLIC_URL || ""}/mediapipe/selfie_segmenter.tflite`, delegate},
        runningMode: "VIDEO",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
    });
}

export function loadSegmenter() {
    if (!loading) {
        loading = create("GPU").catch(() => create("CPU")).catch((e) => {
            loading = null; // в следующий раз попробуем снова
            throw e;
        });
    }
    return loading;
}
