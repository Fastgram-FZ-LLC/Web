import {useEffect, useRef, useState} from "react";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import EmojiIcon from "@mui/icons-material/SentimentSatisfiedAltRounded";
import SendIcon from "@mui/icons-material/SendRounded";
import MicIcon from "@mui/icons-material/MicRounded";
import AttachIcon from "@mui/icons-material/AttachFileRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import DeleteIcon from "@mui/icons-material/DeleteOutlineRounded";
import EmojiPicker, {preloadEmojiPicker} from "./EmojiPicker";
import {FILE_MAX_BYTES, FILE_MAX_COUNT, newUploadId, uploadFileParts} from "../utils/Files";
import {PHOTO_MAX_COUNT, isImageFile, preparePhoto, photoForUpload} from "../utils/Photos";

// Поле ввода канала и группы: то же, что в личном чате (та же разметка и те же
// стили) — смайлики, фото и файлы, голосовые.

async function uploaded(file) {
    const id = newUploadId();
    const parts = Math.max(1, Math.ceil(file.size / (512 * 1024)));
    await uploadFileParts(file, id);
    return {id, name: file.name, mime: file.type || "application/octet-stream", size: file.size, parts};
}

export default function ChannelComposer({text, setText, strip, onSend, onError, onCancel}) {
    const [emojiAnchor, setEmojiAnchor] = useState(null);
    const [busy, setBusy] = useState("");
    const [recording, setRecording] = useState(null); // секунды записи
    const inputRef = useRef(null);
    const fileRef = useRef(null);
    const recorderRef = useRef(null);
    const textRef = useRef(text);
    textRef.current = text;
    const sendRef = useRef(onSend);
    sendRef.current = onSend;
    const hasText = Boolean(text.trim());

    // ушли из чата — запись отменяется
    useEffect(() => () => {
        const state = recorderRef.current;
        if (state) {
            state.send = false;
            state.recorder.stop();
        }
    }, []);

    const insertEmoji = (emoji) => {
        const input = inputRef.current;
        const value = textRef.current;
        const start = input?.selectionStart ?? value.length;
        const end = input?.selectionEnd ?? start;
        textRef.current = value.slice(0, start) + emoji + value.slice(end);
        setText(textRef.current);
        requestAnimationFrame(() => input?.setSelectionRange(start + emoji.length, start + emoji.length));
    };

    const sendText = () => {
        const value = textRef.current.trim();
        if (value) onSend({text: value});
    };

    const addFiles = async (list) => {
        const picked = Array.from(list || []);
        if (!picked.length || busy) return;
        const images = picked.filter(isImageFile).slice(0, PHOTO_MAX_COUNT);
        const files = picked.filter((f) => !isImageFile(f)).slice(0, FILE_MAX_COUNT);
        const caption = textRef.current.trim();
        let captionUsed = false;
        try {
            if (images.length) {
                setBusy("Sending photos…");
                const photos = [];
                for (const image of images) photos.push(await preparePhoto(image));
                captionUsed = true;
                await sendRef.current({text: caption, media: {photos: photos.map(photoForUpload)}, content_type: "photo"});
            }
            for (const file of files) {
                if (!file.size || file.size > FILE_MAX_BYTES) {
                    onError(`${file.name}: up to 50 MB per file`);
                    continue;
                }
                setBusy(`Uploading ${file.name}…`);
                const meta = await uploaded(file);
                const words = captionUsed ? "" : caption;
                captionUsed = true;
                await sendRef.current({text: words, media: {file: meta}, content_type: "file"});
            }
        } catch (e) {
            onError(e.message || "Upload failed");
        } finally {
            setBusy("");
        }
    };

    const stopRecording = (send) => {
        const state = recorderRef.current;
        if (!state) return;
        state.send = send;
        state.recorder.stop();
    };

    const toggleRecording = async () => {
        if (recorderRef.current) return stopRecording(true);
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
            return onError("Voice messages aren't supported in this browser");
        }
        let stream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({audio: true});
        } catch {
            return onError("Allow microphone access to record voice messages");
        }
        const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
            .find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
        const recorder = new MediaRecorder(stream, mime ? {mimeType: mime} : undefined);
        const state = {recorder, chunks: [], startedAt: Date.now(), send: false, timer: null};
        recorder.ondataavailable = (e) => e.data?.size && state.chunks.push(e.data);
        recorder.onstop = async () => {
            clearInterval(state.timer);
            stream.getTracks().forEach((t) => t.stop());
            recorderRef.current = null;
            setRecording(null);
            const duration = Date.now() - state.startedAt;
            if (!state.send || duration < 700 || !state.chunks.length) return;
            const type = recorder.mimeType || mime || "audio/webm";
            const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
            const file = new File([new Blob(state.chunks, {type})], `voice-${Date.now()}.${ext}`, {type});
            if (file.size > FILE_MAX_BYTES) return onError("The voice message is too long");
            try {
                const meta = await uploaded(file);
                await sendRef.current({text: "", media: {voice: {duration_ms: duration, file: meta}}, content_type: "voice"});
            } catch (e) {
                onError(e.message || "Upload failed");
            }
        };
        recorderRef.current = state;
        setRecording(0);
        state.timer = setInterval(() => setRecording(Math.floor((Date.now() - state.startedAt) / 1000)), 250);
        recorder.start(1000);
    };

    const isRecording = recording !== null;

    return (
        <div className="ch-composer-host">
            {busy && <div className="ch-busy" role="status">{busy}</div>}
            {strip && (
                <div className="ch-editing">
                    {strip.icon}
                    <span>{strip.title && <b>{strip.title} </b>}{strip.text}</span>
                    <button type="button" aria-label="Cancel" onClick={onCancel}><CloseIcon/></button>
                </div>
            )}
            <div id="ChatComposer">
                <div id="ChatFooter" className={isRecording ? "is-recording" : undefined}>
                    {isRecording && (
                        <div className="voice-rec" role="status" aria-label="Recording a voice message">
                            <button type="button" className="voice-rec-cancel" aria-label="Cancel recording" onClick={() => stopRecording(false)}>
                                <DeleteIcon/>
                            </button>
                            <span className="voice-rec-dot" aria-hidden="true"/>
                            <span className="voice-rec-time">{Math.floor(recording / 60)}:{String(recording % 60).padStart(2, "0")}</span>
                            <span className="voice-rec-wave" aria-hidden="true"/>
                        </div>
                    )}
                    <IconButton
                        className={`composer-emoji${emojiAnchor ? " is-open" : ""}`}
                        aria-label="Emoji"
                        tabIndex={-1}
                        onPointerEnter={preloadEmojiPicker}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={(event) => {
                            const button = event.currentTarget;
                            setEmojiAnchor((prev) => (prev ? null : button));
                        }}
                    >
                        <EmojiIcon/>
                    </IconButton>
                    <EmojiPicker anchorEl={emojiAnchor} open={Boolean(emojiAnchor)} onClose={() => setEmojiAnchor(null)} onSelect={insertEmoji}/>
                    <div className="composer-input">
                        <TextField
                            variant="outlined"
                            placeholder="Message"
                            multiline
                            maxRows={6}
                            autoComplete="off"
                            value={text}
                            inputRef={inputRef}
                            onChange={(event) => setText(event.target.value.slice(0, 4096))}
                            onPaste={(event) => {
                                const files = event.clipboardData?.files;
                                if (files?.length) {
                                    event.preventDefault();
                                    addFiles(files);
                                }
                            }}
                            onKeyDown={(event) => {
                                if (event.key === "Escape" && strip) {
                                    event.preventDefault();
                                    onCancel();
                                } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                                    event.preventDefault();
                                    sendText();
                                }
                            }}
                            sx={{
                                flex: 1,
                                '& .MuiOutlinedInput-root': {
                                    padding: '13px 4px',
                                    borderRadius: '20px',
                                    backgroundColor: 'transparent',
                                    color: 'rgba(255,255,255,0.92)',
                                    '& fieldset': {border: 'none'},
                                    '&:hover fieldset': {border: 'none'},
                                    '&.Mui-focused fieldset': {border: 'none'},
                                },
                                '& .MuiInputBase-input': {fontSize: '1rem', lineHeight: '24px', padding: 0},
                                '& .MuiInputBase-input::placeholder': {color: 'var(--fg-ink)', opacity: 1},
                            }}
                        />
                    </div>
                    <IconButton
                        className="composer-attach"
                        aria-label="Attach photos or files"
                        title="Attach photos or files (up to 50 MB each, 200 MB per day)"
                        tabIndex={-1}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => fileRef.current?.click()}
                    >
                        <AttachIcon/>
                    </IconButton>
                    <input ref={fileRef} type="file" multiple hidden onChange={(event) => {
                        addFiles(event.target.files);
                        event.target.value = "";
                    }}/>
                </div>
                <button
                    type="button"
                    className={`composer-action ${hasText || isRecording ? "is-send" : "is-mic"}`}
                    aria-label={isRecording ? "Send voice message" : hasText ? "Send message" : "Voice message"}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={hasText ? sendText : toggleRecording}
                >
                    <MicIcon className="composer-icon composer-icon-mic"/>
                    <SendIcon className="composer-icon composer-icon-send"/>
                </button>
            </div>
        </div>
    );
}
