// Микрофон и камера для звонка с учётом настроек (CallEffects). Настройки можно
// менять на ходу: если из-за этого меняется сама дорожка, зовём onTrack(новая).
import {openDevice} from "./CallDevices";
import {getEffects, needsVideoProcessing, setEffectsStatus, subscribeEffects} from "./CallEffects";
import {createVideoPipeline} from "./VideoEffects";

// усиление громкости микрофона; null — браузер не дал запустить обработку звука
async function createGain(rawTrack, volume) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    const context = new Context();
    await Promise.race([context.resume().catch(() => {}), new Promise((r) => setTimeout(r, 500))]);
    if (context.state !== "running") {
        context.close().catch(() => {});
        return null;
    }
    const gain = context.createGain();
    const output = context.createMediaStreamDestination();
    gain.gain.value = volume / 100;
    context.createMediaStreamSource(new MediaStream([rawTrack])).connect(gain);
    gain.connect(output);
    const track = output.stream.getAudioTracks()[0];
    return {
        track,
        set: (next) => { gain.gain.value = next / 100; },
        stop: () => {
            track.stop();
            context.close().catch(() => {});
        },
    };
}

// → {track, stop()}; deviceId не задан — тот, что выбран в настройках
export async function createMicrophone(onTrack, deviceId) {
    let raw = (await openDevice("audio", deviceId)).getAudioTracks()[0];
    let settings = getEffects();
    let gain = null;
    let stopped = false;
    let queue = Promise.resolve();
    const microphone = {track: raw};

    const connectGain = async () => {
        gain = settings.micVolume !== 100 && raw ? await createGain(raw, settings.micVolume) : null;
        microphone.track = gain?.track || raw;
    };
    await connectGain();

    const apply = async (next) => {
        const previous = settings;
        settings = next;
        if (stopped) return;
        const before = microphone.track;
        if (next.noiseSuppression !== previous.noiseSuppression) {
            // на открытом микрофоне браузер это не переключает — открываем заново
            const fresh = (await openDevice("audio", deviceId)).getAudioTracks()[0];
            if (stopped) {
                fresh?.stop();
                return;
            }
            gain?.stop();
            raw?.stop();
            raw = fresh;
            await connectGain();
        } else if (next.micVolume !== previous.micVolume) {
            if (gain) gain.set(next.micVolume);
            else await connectGain();
        }
        if (stopped) gain?.stop();
        else if (microphone.track !== before) onTrack?.(microphone.track);
    };

    const unsubscribe = subscribeEffects((next) => {
        queue = queue.then(() => apply(next)).catch((e) => console.warn("[call] microphone settings", e));
    });
    microphone.stop = () => {
        stopped = true;
        unsubscribe();
        gain?.stop();
        raw?.stop();
    };
    return microphone;
}

// → {track, stop()}
export async function createCamera(onTrack, deviceId) {
    const raw = (await openDevice("video", deviceId)).getVideoTracks()[0];
    let pipeline = null;
    const camera = {track: raw};

    const apply = (settings) => {
        const before = camera.track;
        if (!needsVideoProcessing(settings)) {
            pipeline?.stop();
            pipeline = null;
            camera.track = raw;
        } else if (pipeline) {
            pipeline.update(settings);
        } else {
            try {
                pipeline = createVideoPipeline(raw, settings);
                camera.track = pipeline.track;
            } catch (e) {
                console.warn("[call] video effects", e);
                setEffectsStatus("failed");
                // просили спрятать фон, а не вышло — лучше без видео, чем с комнатой
                if (settings.background !== "none") camera.track = null;
                else camera.track = raw;
            }
        }
        if (camera.track !== before) onTrack?.(camera.track);
    };

    const settings = getEffects();
    if (needsVideoProcessing(settings)) {
        try {
            pipeline = createVideoPipeline(raw, settings);
            camera.track = pipeline.track;
        } catch (e) {
            console.warn("[call] video effects", e);
            if (settings.background !== "none") {
                raw.stop();
                throw e;
            }
        }
    }
    const unsubscribe = subscribeEffects(apply);
    camera.stop = () => {
        unsubscribe();
        pipeline?.stop();
        pipeline = null;
        raw.stop();
    };
    return camera;
}
