import {useEffect, useState} from "react";
import FileIcon from "@mui/icons-material/InsertDriveFileOutlined";
import DownloadIcon from "@mui/icons-material/FileDownloadOutlined";
import {getUploadProgress, subscribeUploadProgress} from "../utils/UploadProgress";
import {downloadMessageFile, fileSizeLabel} from "../utils/Files";
import {AudioPlayer, VideoPlayer} from "./MediaPlayers";

// Файл в пузыре сообщения: значок, имя, размер. Пока файл уходит на сервер —
// полоса загрузки (uploadId — client_message_id), потом нажатие скачивает его.
export default function FileAttachment(props) {
    const {file, voice} = props;
    // звук и видео — в своих проигрывателях; всё остальное — скачиванием
    if (voice) return <AudioPlayer {...props}/>;
    if (file?.kind === "audio") return <AudioPlayer {...props}/>;
    if (file?.kind === "video") return <VideoPlayer {...props}/>;
    return <GenericFile {...props}/>;
}

function GenericFile({file, chatId, messageId, uploadId, failed, onError}) {
    const [sent, setSent] = useState(() => (uploadId ? getUploadProgress(uploadId) : 0));
    const [down, setDown] = useState(null); // 0…1, пока скачивается
    useEffect(() => {
        if (!uploadId) return undefined;
        setSent(getUploadProgress(uploadId));
        return subscribeUploadProgress(uploadId, setSent);
    }, [uploadId]);
    const uploading = Boolean(uploadId) && !failed;
    const busy = down !== null;
    const start = async () => {
        if (uploading || busy || !(Number(messageId) > 0)) return;
        setDown(0);
        try {
            await downloadMessageFile(chatId, messageId, file, setDown);
        } catch (e) {
            onError?.(e);
        } finally {
            setDown(null);
        }
    };
    const fraction = uploading ? sent : busy ? down : null;
    return (
        <div
            className={`message-file${uploading || busy ? " is-busy" : ""}`}
            role="button"
            tabIndex={0}
            title={uploading ? "Uploading…" : "Download"}
            onClick={start}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    start();
                }
            }}
        >
            <span className="message-file-icon" aria-hidden="true">
                {uploading || busy ? <span className="message-file-ring" style={{"--p": Math.round((fraction || 0) * 100)}}/> : <DownloadIcon/>}
                {!(uploading || busy) ? null : <FileIcon className="message-file-glyph"/>}
            </span>
            <span className="message-file-info">
                <span className="message-file-name">{file?.name || "File"}</span>
                <span className="message-file-size">
                    {uploading ? `${fileSizeLabel(file?.size * (sent || 0))} of ${fileSizeLabel(file?.size)}`
                        : busy ? `${Math.round((down || 0) * 100)}%`
                            : fileSizeLabel(file?.size)}
                </span>
            </span>
        </div>
    );
}
