// Обработка кадров камеры на видеокарте: отражение, подсветка, сглаживание кожи,
// замена фона (хромакей или нейросеть). Вход — дорожка камеры, выход — дорожка
// с холста; её и видит собеседник.
import {loadBackground} from "./Backgrounds";
import {saveEffects, setEffectsStatus} from "./CallEffects";

const MAX_SIDE = 1280;
const FRAME_MS = 33;

// flip = -1 — на холст (первая строка картинки сверху), 1 — в промежуточную текстуру
const VERTEX = `
attribute vec2 position;
uniform float flip;
varying vec2 uv;
void main() {
    uv = vec2(position.x * 0.5 + 0.5, 0.5 + flip * position.y * 0.5);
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

// Хромакей сравнивает оттенок (цвет без яркости), поэтому складки и тени на экране
// не мешают. Тёмное и серое оттенка почти не имеет — это не экран.
float keyed(vec3 c) {
    vec2 key = chroma(keyColor);
    float strength = length(key);
    if (strength < 0.05) {
        // «экран» без цвета (белый, серый, чёрный) — только по цвету целиком
        return smoothstep(tolerance, tolerance + 0.12, distance(c, keyColor));
    }
    float y = dot(c, vec3(0.299, 0.587, 0.114));
    vec2 own = chroma(c) / max(y, 0.12);
    vec2 target = key / max(dot(keyColor, vec3(0.299, 0.587, 0.114)), 0.12);
    float size = length(target);
    float along = dot(own, target) / (size * size);          // насколько насыщено цветом экрана
    float across = length(own - target * along) / size;      // насколько оттенок другой
    // пороги не опускаем к нулю, иначе вырежется и серое
    float match = smoothstep(max(0.4 - tolerance * 2.0, 0.12), max(0.66 - tolerance * 2.0, 0.34), along)
        * (1.0 - smoothstep(tolerance * 1.8, tolerance * 3.4, across));
    match *= smoothstep(0.04, 0.16, y);
    return 1.0 - match;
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
        // усредняем по соседям (гасим шум камеры) и чуть поджимаем край внутрь,
        // чтобы вокруг человека не оставалось цветной каймы
        float centre = keyed(texture2D(frame, at).rgb);
        float sum = centre * 2.0;
        float lowest = centre;
        for (int i = 0; i < 8; i++) {
            float angle = float(i) * 0.7853982;
            float v = keyed(texture2D(frame, at + vec2(cos(angle), sin(angle)) * texel * 1.6).rgb);
            sum += v;
            lowest = min(lowest, v);
        }
        person = smoothstep(0.1, 0.9, mix(sum / 10.0, lowest, 0.4));
        // отсвет экрана на волосах и коже: не даём цвету экрана быть ярче остальных
        if (keyColor.g > keyColor.r && keyColor.g > keyColor.b) {
            // по краю строже, внутри мягче (жёлтые вещи не перекрашиваем)
            float limit = mix((color.r + color.b) * 0.5, max(color.r, color.b), person);
            float over = max(color.g - limit, 0.0);
            color.g -= over;
            color += over * 0.35;
        } else if (keyColor.b > keyColor.r && keyColor.b > keyColor.g) {
            float over = max(color.b - max(color.g, color.r), 0.0) * (1.0 - person);
            color.b -= over;
            color += over * 0.35;
        }
    } else if (mode > 2.5) {
        person = 0.0;
    }

    // подсветка: поднимаем тени, света почти не трогаем
    color = pow(color, vec3(1.0 / (1.0 + light * 0.9)));
    color = min(color * (1.0 + light * 0.08), 1.0);

    if (person < 0.999) {
        vec3 behind = blurred > 0.5 ? texture2D(backdrop, at).rgb : texture2D(backdrop, uv).rgb;
        // дрожащий шум, чтобы на плавных переходах размытия не было полос
        if (blurred > 0.5) behind += (fract(sin(dot(uv, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
        color = mix(behind, color, person);
    }
    gl_FragColor = vec4(color, 1.0);
}`;

// Размытие фона — отдельными проходами по уменьшенному кадру. Человека из него
// исключаем (по маске), иначе вокруг силуэта остаётся светящийся ореол его цвета.
// В прозрачности хранится вес: где был человек, цвет берётся у соседнего фона.
const PREPARE = `
precision mediump float;
varying vec2 uv;
uniform sampler2D frame;
uniform sampler2D personMask;
uniform vec2 offset;
void main() {
    vec3 sum = vec3(0.0);
    float total = 0.0;
    for (int x = 0; x < 2; x++) {
        for (int y = 0; y < 2; y++) {
            vec2 at = uv + (vec2(float(x), float(y)) - 0.5) * offset;
            float weight = 1.0 - smoothstep(0.1, 0.55, texture2D(personMask, at).r) * 0.998;
            sum += texture2D(frame, at).rgb * weight;
            total += weight;
        }
    }
    gl_FragColor = vec4(sum / 4.0, total / 4.0);
}`;

const BLUR = `
precision mediump float;
varying vec2 uv;
uniform sampler2D source;
uniform vec2 offset;
void main() {
    vec4 sum = texture2D(source, uv) * 0.1964825501511404;
    sum += (texture2D(source, uv + offset * 1.411764705882353) + texture2D(source, uv - offset * 1.411764705882353)) * 0.2969069646728344;
    sum += (texture2D(source, uv + offset * 3.2941176470588234) + texture2D(source, uv - offset * 3.2941176470588234)) * 0.09447039785044732;
    sum += (texture2D(source, uv + offset * 5.176470588235294) + texture2D(source, uv - offset * 5.176470588235294)) * 0.010381362401148057;
    gl_FragColor = sum;
}`;

// делим на вес — получаем цвет фона, в том числе там, где его закрывал человек
const RESOLVE = `
precision mediump float;
varying vec2 uv;
uniform sampler2D source;
uniform sampler2D wide;
void main() {
    vec4 near = texture2D(source, uv);
    vec4 far = texture2D(wide, uv);
    vec3 fallback = far.rgb / max(far.a, 0.004);
    vec3 color = near.rgb / max(near.a, 0.004);
    gl_FragColor = vec4(mix(fallback, color, smoothstep(0.02, 0.25, near.a)), 1.0);
}`;

const BLUR_SIDE = 320;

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
    const vertex = compile(gl.VERTEX_SHADER, VERTEX);
    const build = (source, names, samplers) => {
        const program = gl.createProgram();
        gl.attachShader(program, vertex);
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, source));
        gl.bindAttribLocation(program, 0, "position");
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        Object.entries(samplers).forEach(([name, unit]) => gl.uniform1i(gl.getUniformLocation(program, name), unit));
        const uniforms = {};
        ["flip", ...names].forEach((name) => { uniforms[name] = gl.getUniformLocation(program, name); });
        return {program, uniforms};
    };
    // блоки текстур: 0 — кадр, 1 — фон, 2 — маска, 3 и 4 — для проходов размытия
    const main = build(FRAGMENT,
        ["texel", "maskTexel", "mirror", "light", "smoothing", "mode", "blurred", "keyColor", "tolerance"],
        {frame: 0, backdrop: 1, personMask: 2});
    const prepare = build(PREPARE, ["offset"], {frame: 0, personMask: 2});
    const blur = build(BLUR, ["offset"], {source: 3});
    const resolve = build(RESOLVE, [], {source: 3, wide: 4});

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const createTexture = (unit) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
            [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
            .forEach(([key, value]) => gl.texParameteri(gl.TEXTURE_2D, key, value));
        return texture;
    };
    const textures = [0, 1, 2].map(createTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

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

    // промежуточные картинки размытия: основная пара и вчетверо меньшая
    const targets = [0, 1, 2, 3].map(() => ({texture: createTexture(3), buffer: gl.createFramebuffer()}));
    let blurWidth = 0;
    let blurHeight = 0;
    const resize = (width, height) => {
        if (width === blurWidth && height === blurHeight) return;
        blurWidth = width;
        blurHeight = height;
        targets.forEach((target, i) => {
            target.width = i < 2 ? width : Math.max(1, width >> 2);
            target.height = i < 2 ? height : Math.max(1, height >> 2);
            gl.activeTexture(gl.TEXTURE3);
            gl.bindTexture(gl.TEXTURE_2D, target.texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
        });
    };
    const bind = (unit, texture) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
    };
    const pass = (pipeline, target) => {
        gl.useProgram(pipeline.program);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
        gl.viewport(0, 0, target.width, target.height);
        gl.uniform1f(pipeline.uniforms.flip, 1);
    };
    const quad = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const gaussian = (from, to, x, y) => {
        pass(blur, to);
        bind(3, from.texture);
        gl.uniform2f(blur.uniforms.offset, x / to.width, y / to.height);
        quad();
    };

    // кадр из блока 0 → размытый фон в блоке 1 (результат — targets[1])
    const blurBackdrop = (frameWidth, frameHeight) => {
        const scale = BLUR_SIDE / Math.max(frameWidth, frameHeight);
        resize(Math.max(1, Math.round(frameWidth * scale)), Math.max(1, Math.round(frameHeight * scale)));
        const [a, b, c, d] = targets;
        bind(1, null); // нельзя читать картинку, в которую рисуем
        pass(prepare, a);
        gl.uniform2f(prepare.uniforms.offset, 0.5 / a.width, 0.5 / a.height);
        quad();
        gaussian(a, b, 1, 0);
        gaussian(b, a, 0, 1);
        gaussian(a, b, 1, 0);
        gaussian(b, a, 0, 1);
        // совсем широкое — чем закрыть середину силуэта
        gaussian(a, c, 1, 0);
        gaussian(c, d, 0, 1);
        gaussian(d, c, 1.5, 0);
        gaussian(c, d, 0, 1.5);
        pass(resolve, b);
        bind(3, a.texture);
        bind(4, d.texture);
        quad();
        bind(4, null);
        bind(3, null);
        bind(1, b.texture);
    };

    // итоговый кадр на холст; backdrop — своя картинка или уже размытый кадр
    const present = (width, height) => {
        gl.useProgram(main.program);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, width, height);
        gl.uniform1f(main.uniforms.flip, -1);
        quad();
    };
    const showImage = () => bind(1, textures[1]);
    gl.useProgram(main.program);
    return {gl, uniforms: main.uniforms, upload, uploadMask, showImage, blurBackdrop, present, mainProgram: main.program};
}

const hexColor = (hex) => [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16) / 255 || 0);

// Цвет экрана по самому кадру: средний (по медиане) цвет верхних углов, где за
// спиной почти наверняка экран, а не человек.
export function screenColor(pixels, width, height) {
    const channels = [[], [], []];
    for (let y = 0; y < Math.round(height / 3); y += 1) {
        for (let x = 0; x < width; x += 1) {
            if (x >= width / 5 && x < width - width / 5) continue;
            const i = (y * width + x) * 4;
            channels.forEach((values, c) => values.push(pixels[i + c]));
        }
    }
    return "#" + channels.map((values) => {
        values.sort((a, b) => a - b);
        return values[values.length >> 1].toString(16).padStart(2, "0");
    }).join("");
}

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
    const {gl, uniforms, upload, uploadMask, showImage, blurBackdrop, present, mainProgram} = setupGL(canvas);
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

        if (current.keyColor === "auto") {
            const probe = document.createElement("canvas");
            probe.width = 64;
            probe.height = 36;
            const context = probe.getContext("2d", {willReadFrequently: true});
            context.drawImage(video, 0, 0, 64, 36);
            const keyColor = screenColor(context.getImageData(0, 0, 64, 36).data, 64, 36);
            current = {...current, keyColor};
            saveEffects({keyColor});
        }

        const wanted = current.background;
        let mode = 0;
        let blurred = wanted === "blur";
        if (wanted !== "none") {
            // размывать сам зелёный экран незачем — для размытия всегда нейросеть
            if (current.greenScreen && !blurred) {
                mode = 2;
            } else {
                askSegmenter();
                if (segmenter) segment();
                mode = hasMask && segmenter ? 1 : 3;
            }
            // пока фон не готов, прячем комнату за размытием, а не показываем как есть
            if (mode === 3 || (!blurred && !image)) blurred = true;
        }
        // порядок важен: размытию нужны уже загруженные кадр и маска
        if (mode === 1) uploadMask(mask, maskWidth, maskHeight);
        else uploadMask(new Uint8Array([0]), 1, 1);
        upload(0, video);
        if (blurred) {
            blurBackdrop(width, height);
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
            showImage();
            upload(1, cover);
        } else {
            showImage();
        }

        gl.useProgram(mainProgram);
        gl.uniform2f(uniforms.texel, 1 / width, 1 / height);
        gl.uniform2f(uniforms.maskTexel, 1 / (maskWidth || 256), 1 / (maskHeight || 256));
        gl.uniform1f(uniforms.mirror, current.mirror ? 1 : 0);
        gl.uniform1f(uniforms.light, current.light / 100);
        gl.uniform1f(uniforms.smoothing, current.touchUp / 100);
        gl.uniform1f(uniforms.mode, mode);
        gl.uniform1f(uniforms.blurred, blurred ? 1 : 0);
        gl.uniform3fv(uniforms.keyColor, hexColor(current.keyColor));
        gl.uniform1f(uniforms.tolerance, 0.03 + (current.keyTolerance / 100) * 0.22);
        present(width, height);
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
