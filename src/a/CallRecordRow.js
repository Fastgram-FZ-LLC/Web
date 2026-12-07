import CallMadeIcon from "@mui/icons-material/CallMadeRounded";
import CallReceivedIcon from "@mui/icons-material/CallReceivedRounded";
import CallIcon from "@mui/icons-material/CallRounded";
import {callDuration, callTitle, isCallUnanswered} from "../utils/CallRecord";

// Пузырь звонка в ленте; нажатие — перезвонить.
export default function CallRecordRow({call, own, onCall, timeSpace}) {
    const Arrow = own ? CallMadeIcon : CallReceivedIcon;
    return (
        <button type="button" className={`call-record${isCallUnanswered(call) ? " is-unanswered" : ""}`}
                onClick={onCall} title="Call back">
            <span className="call-record-icon"><CallIcon/></span>
            <span className="call-record-text">
                <span className="call-record-title">{callTitle(call, own)}</span>
                <span className="call-record-meta">
                    <Arrow/>
                    {call.status === "completed" ? callDuration(call.duration_s) : "Tap to call"}
                    {timeSpace}
                </span>
            </span>
        </button>
    );
}
