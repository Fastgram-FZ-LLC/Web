// Нейросеть, отделяющая человека от фона (MediaPipe). Всё считается на этом
// устройстве; библиотека и модель раздаются с нашего сайта.
// Модуль загружается только когда включают виртуальный фон (это ~15 МБ).
// Библиотека и её wasm лежат в public/mediapipe как есть (копии из
// node_modules/@mediapipe/tasks-vision): через сборщик она давала предупреждения,
// из-за которых падает сборка на CI, а загрузчик wasm ломался.
// Обновили пакет — скопируйте файлы заново.
const BASE = `${process.env.PUBLIC_URL || ""}/mediapipe`;
const fileset = {
    wasmLoaderPath: `${BASE}/wasm/vision_wasm_internal.js`,
    wasmBinaryPath: `${BASE}/wasm/vision_wasm_internal.wasm`,
};

let loading = null;

async function create(delegate) {
    const {ImageSegmenter} = await import(/* webpackIgnore: true */ `${BASE}/vision_bundle.mjs`);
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
