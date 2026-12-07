// Нейросеть, отделяющая человека от фона (MediaPipe). Всё считается на этом
// устройстве; библиотека и модель раздаются с нашего сайта.
// Модуль загружается только когда включают виртуальный фон (это ~15 МБ).
import {ImageSegmenter} from "@mediapipe/tasks-vision";

// файлы из node_modules/@mediapipe/tasks-vision/wasm лежат в public как есть: сборщик
// переписывал бы загрузчик и ломал его. Обновили пакет — скопируйте их заново.
const BASE = `${process.env.PUBLIC_URL || ""}/mediapipe`;
const fileset = {
    wasmLoaderPath: `${BASE}/wasm/vision_wasm_internal.js`,
    wasmBinaryPath: `${BASE}/wasm/vision_wasm_internal.wasm`,
};

let loading = null;

function create(delegate) {
    return ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {modelAssetPath: `${BASE}/selfie_segmenter.tflite`, delegate},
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
