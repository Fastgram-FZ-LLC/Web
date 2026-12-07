// ===== Запись о звонке в переписке =====
// Это обычное сообщение: contents.media.call = {status, duration_s}. Отправляет его
// только звонящий, когда звонок закончился, поэтому у него оно «исходящее», а у
// собеседника — «входящее».
// status: completed — поговорили; declined — собеседник сбросил; cancelled —
// звонящий отменил; missed — не ответили за отведённое время или не в сети;
// busy — занят; failed — ответили, но связь не установилась.

const TITLES = {
    //          [у звонящего,        у собеседника]
    completed: ["Outgoing call", "Incoming call"],
    declined: ["Call declined", "Declined call"],
    cancelled: ["Cancelled call", "Missed call"],
    missed: ["No answer", "Missed call"],
    busy: ["Line busy", "Missed call"],
    failed: ["Call failed", "Call failed"],
};

export function callRecord(message) {
    const call = message?.contents?.media?.call;
    return call && TITLES[call.status] ? call : null;
}

export function callDuration(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    if (s < 60) return `${s} sec`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min ${s % 60} sec`;
    return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function callTitle(call, own) {
    return TITLES[call.status][own ? 0 : 1];
}

// не дозвонились (в ленте выделяется красным)
export function isCallUnanswered(call) {
    return call.status !== "completed";
}

// участвовал сам — звук и счётчик непрочитанных собеседнику не нужны
export function isCallSeenByCallee(call) {
    return call.status === "completed" || call.status === "declined";
}

// текст самого сообщения: для пушей и клиентов, которые не знают о звонках
export function callMessageText(call) {
    if (call.status === "completed") return `Call, ${callDuration(call.duration_s)}`;
    return TITLES[call.status][1];
}
