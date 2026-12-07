// Обработка кадров камеры на видеокарте: отражение, подсветка, сглаживание кожи,
// замена фона (хромакей или нейросеть). Вход — дорожка камеры, выход — дорожка
// с холста; её и видит собеседник.
import {loadBackground} from "./Backgrounds";
import {setEffectsStatus} from "./CallEffects";

const MAX_SIDE = 1280;
const FRAME_MS = 33;

const VERTEX = `
attribute vec2 position;
varying vec2 uv;
void main() {
    uv = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
    gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D frame;
uniform sampler2D backdrop;
uniform sampler2D personMask;
uniform vec2 texel;
uniform vec2 maskTexel;
uniform float mirror;
uniform float light;
uniform float smoothing;
uniform float mode;      // 0 — фон не трогаем, 1 — по маске нейросети, 2 — хромакей, 3 — скрыть всё
uniform float blurred;   // фоном служит размытый кадр камеры
uniform vec3 keyColor;
uniform float tolerance;

vec2 chroma(vec3 c) {
    float y = dot(c, vec3(0.299, 0.587, 0.114));
    return vec2((c.b - y) * 0.564, (c.r - y) * 0.713);
}

// мягкое размытие уменьшенной копии кадра
vec3 soft(vec2 at) {
    vec3 sum = vec3(0.0);
    for (int x = -2; x <= 2; x++) {
        for (int y = -2; y <= 2; y++) {
            sum += texture2D(backdrop, at + vec2(float(x), float(y)) * 0.011).rgb;
        }
    }
    return sum / 25.0;
}

// Маска нейросети грубая (256 точек): уточняем край по самому кадру — берём соседние
// точки маски тем охотнее, чем ближе там цвет к цвету этой точки.
float refinedMask(vec2 at, vec3 color) {
    float sum = 0.0;
    float total = 0.0;
    for (int x = -2; x <= 2; x++) {
        for (int y = -2; y <= 2; y++) {
            vec2 offset = vec2(float(x), float(y));
            vec2 near = at + offset * maskTexel * 1.3;
            vec3 diff = texture2D(frame, near).rgb - color;
            float weight = exp(-dot(diff, diff) * 28.0 - dot(offset, offset) * 0.18);
            sum += texture2D(personMask, near).r * weight;
            total += weight;
        }
    }
    return sum / total;
}

void main() {
    vec2 at = vec2(mix(uv.x, 1.0 - uv.x, mirror), uv.y);
    vec3 color = texture2D(frame, at).rgb;

    if (smoothing > 0.0) {
        // сглаживаем только близкие по цвету точки (края остаются резкими) и только кожу
        vec3 sum = color;
        float total = 1.0;
        for (int x = -2; x <= 2; x++) {
            for (int y = -2; y <= 2; y++) {
                vec3 near = texture2D(frame, at + vec2(float(x), float(y)) * texel * 2.5).rgb;
                vec3 diff = near - color;
                float weight = exp(-dot(diff, diff) * 90.0);
                sum += near * weight;
                total += weight;
            }
        }
        vec2 c = chroma(color);
        float skin = smoothstep(0.01, 0.05, c.y) * (1.0 - smoothstep(0.02, 0.07, c.x));
        color = mix(color, sum / total, smoothing * skin);
    }

    float person = 1.0;
    if (mode > 0.5 && mode < 1.5) {
        person = smoothstep(0.38, 0.72, refinedMask(at, texture2D(frame, at).rgb));
    } else if (mode > 1.5 && mode < 2.5) {
        float distance = length(chroma(color) - chroma(keyColor));
        person = smoothstep(tolerance, tolerance + 0.08, distance);
        // убираем цветной отсвет экрана по краям
        float spill = 1.0 - smoothstep(tolerance + 0.08, tolerance + 0.22, distance);
        float grey = dot(color, vec3(0.299, 0.587, 0.114));
        color = mix(color, vec3(grey), spill * 0.6);
    } else if (mode > 2.5) {
        person = 0.0;
    }

    // подсветка: поднимаем тени, света почти не трогаем
    color = pow(color, vec3(1.0 / (1.0 + light * 0.9)));
    color = min(color * (1.0 + light * 0.08), 1.0);

    if (person < 0.999) {
        vec3 behind = blurred > 0.5 ? soft(at) : texture2D(backdrop, uv).rgb;
        color = mix(behind, color, person);
    }
    gl_FragColor = vec4(color, 1.0);
}`;

function setupGL(canvas) {
    const gl = canvas.getContext("webgl", {alpha: false, antialias: false, preserveDrawingBuffer: true});
    if (!gl) throw new Error("WebGL is not available");
    const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const textures = ["frame", "backdrop", "personMask"].map((name, unit) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
            [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
            .forEach(([key, value]) => gl.texParameteri(gl.TEXTURE_2D, key, value));
        gl.uniform1i(gl.getUniformLocation(program, name), unit);
        return texture;
    });
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    const uniforms = {};
    ["texel", "maskTexel", "mirror", "light", "smoothing", "mode", "blurred", "keyColor", "tolerance"]
        .forEach((name) => { uniforms[name] = gl.getUniformLocation(program, name); });

    const upload = (unit, source) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    };
    const uploadMask = (data, width, height) => {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, textures[2]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, width, height, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, data);
    };
    return {gl, uniforms, upload, uploadMask};
}

const hexColor = (hex) => [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16) / 255 || 0);

// таймер в отдельном потоке: в свёрнутой вкладке обычный почти останавливается,
// и собеседник видел бы застывший кадр
function createTicker(onTick) {
    try {
        const url = URL.createObjectURL(new Blob(
            [`setInterval(() => postMessage(0), ${FRAME_MS});`], {type: "text/javascript"}));
        const worker = new Worker(url);
        URL.revokeObjectURL(url);
        worker.onmessage = onTick;
        return () => worker.terminate();
    } catch (e) {
        const timer = setInterval(onTick, FRAME_MS);
        return () => clearInterval(timer);
    }
}

export function createVideoPipeline(rawTrack, settings) {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const {gl, uniforms, upload, uploadMask} = setupGL(canvas);
    if (!canvas.captureStream) throw new Error("Video effects are not supported");

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([rawTrack]);
    video.play().catch(() => {});

    // 0 кадров/с + requestFrame: кадр уходит, даже когда страница не на экране
    let stream = canvas.captureStream(0);
    let track = stream.getVideoTracks()[0];
    let push = track.requestFrame ? () => track.requestFrame()
        : stream.requestFrame ? () => stream.requestFrame() : null;
    if (!push) {
        stream = canvas.captureStream(30);
        track = stream.getVideoTracks()[0];
        push = () => {};
    }

    const small = document.createElement("canvas"); // для размытого фона
    small.width = 160;
    small.height = 90;
    const smallContext = small.getContext("2d");
    const cover = document.createElement("canvas"); // фото фона под размер кадра
    let current = settings;
    let image = null;
    let imageFor = "";
    let coverDirty = false;
    let segmenter = null;
    let segmenterAsked = false;
    let mask = null; // где на кадре человек
    let maskWidth = 0;
    let maskHeight = 0;
    let hasMask = false;
    let skip = 0;
    let stopped = false;

    const loadImageFor = (value) => {
        imageFor = value;
        image = null;
        if (value === "none" || value === "blur") return;
        loadBackground(value).then((got) => {
            if (imageFor !== value) return;
            image = got;
            coverDirty = true;
        }).catch(() => imageFor === value && setEffectsStatus("failed"));
    };

    const askSegmenter = () => {
        if (segmenterAsked) return;
        segmenterAsked = true;
        setEffectsStatus("loading");
        import("./Segmenter").then((m) => m.loadSegmenter()).then((got) => {
            if (stopped) return;
            segmenter = got;
            setEffectsStatus("");
        }).catch((e) => {
            console.warn("[call] background effect failed", e);
            if (!stopped) setEffectsStatus("failed");
        });
    };

    const segment = () => {
        // слабый компьютер: после долгого кадра пропускаем следующий
        if (skip > 0) {
            skip -= 1;
            return;
        }
        const started = performance.now();
        try {
            segmenter.segmentForVideo(video, started, (result) => {
                const confidence = result.confidenceMasks?.[0];
                if (!confidence) return;
                const values = confidence.getAsFloat32Array();
                if (!mask || mask.length !== values.length) mask = new Uint8Array(values.length);
                // край не должен дрожать, а движение — тянуться шлейфом: мелкие
                // изменения сглаживаем сильно, крупные принимаем почти сразу
                for (let i = 0; i < values.length; i += 1) {
                    const next = values[i] * 255;
                    const keep = hasMask ? Math.max(0.1, 0.75 - Math.abs(next - mask[i]) / 110) : 0;
                    mask[i] = mask[i] * keep + next * (1 - keep);
                }
                maskWidth = confidence.width;
                maskHeight = confidence.height;
                hasMask = true;
            });
        } catch (e) {
            console.warn("[call] segmentation failed", e);
            segmenter = null;
            hasMask = false;
            setEffectsStatus("failed");
        }
        if (performance.now() - started > 28) skip = 1;
    };

    const draw = () => {
        if (stopped || video.readyState < 2 || !video.videoWidth) return;
        const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.round(video.videoWidth * scale);
        const height = Math.round(video.videoHeight * scale);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
            coverDirty = true;
        }
        gl.viewport(0, 0, width, height);

        const wanted = current.background;
        let mode = 0;
        let blurred = wanted === "blur";
        if (wanted !== "none") {
            if (current.greenScreen) {
                mode = 2;
            } else {
                askSegmenter();
                if (segmenter) segment();
                mode = hasMask && segmenter ? 1 : 3;
            }
            // пока фон не готов, прячем комнату за размытием, а не показываем как есть
            if (mode === 3 || (!blurred && !image)) blurred = true;
        }
        if (blurred) {
            smallContext.drawImage(video, 0, 0, small.width, small.height);
            upload(1, small);
        } else if (wanted !== "none") {
            if (coverDirty) {
                cover.width = width;
                cover.height = height;
                const fit = Math.max(width / image.width, height / image.height);
                const w = image.width * fit;
                const h = image.height * fit;
                cover.getContext("2d").drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
                coverDirty = false;
            }
            upload(1, cover);
        } else {
            upload(1, small); // не используется, но текстура должна быть
        }
        if (mode === 1) uploadMask(mask, maskWidth, maskHeight);
        else uploadMask(new Uint8Array([255]), 1, 1);
        upload(0, video);

        gl.uniform2f(uniforms.texel, 1 / width, 1 / height);
        gl.uniform2f(uniforms.maskTexel, 1 / (maskWidth || 256), 1 / (maskHeight || 256));
        gl.uniform1f(uniforms.mirror, current.mirror ? 1 : 0);
        gl.uniform1f(uniforms.light, current.light / 100);
        gl.uniform1f(uniforms.smoothing, current.touchUp / 100);
        gl.uniform1f(uniforms.mode, mode);
        gl.uniform1f(uniforms.blurred, blurred ? 1 : 0);
        gl.uniform3fv(uniforms.keyColor, hexColor(current.keyColor));
        gl.uniform1f(uniforms.tolerance, 0.03 + (current.keyTolerance / 100) * 0.22);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        push();
    };

    setEffectsStatus("");
    loadImageFor(settings.background);
    const stopTicker = createTicker(draw);

    return {
        track,
        update(next) {
            current = next;
            if (next.background !== imageFor) {
                setEffectsStatus("");
                loadImageFor(next.background);
            }
        },
        stop() {
            if (stopped) return;
            stopped = true;
            stopTicker();
            track.stop();
            video.srcObject = null;
            gl.getExtension("WEBGL_lose_context")?.loseContext();
            setEffectsStatus("");
        },
    };
}
