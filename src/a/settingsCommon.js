import {useEffect, useRef, useState} from "react";
import ErrorIcon from '@mui/icons-material/ErrorOutlineRounded';
import {requestWS} from "./auth/workers";

// Общие кусочки экранов настроек (Devices, Account).

const CONFIRM_WINDOW_MS = 3000;

export const getToken = () => localStorage.getItem("DC1-DEVICE-TOKEN");

// Запрос к серверу от имени текущего сеанса. Сервер шлёт ошибки с тем же
// type, что и запрос, поэтому ответ всегда один. Ошибка — Error с текстом
// для пользователя; в error.field — поле формы, к которому она относится.
export async function request(type, payload = {}, timeoutMs) {
    let response;
    try {
        response = await requestWS(type, {type, token: getToken(), ...payload}, timeoutMs);
    } catch {
        throw new Error("No connection to the server. Check your internet and try again.");
    }
    if (!response?.is_ok) {
        const error = new Error(response?.error || "Something went wrong. Try again later.");
        error.field = response?.field;
        error.code = response?.error_code;
        throw error;
    }
    return response;
}

// Опасное действие — по второму нажатию в течение нескольких секунд.
export function useTwoStepConfirm() {
    const [armed, setArmed] = useState(false);
    const timerRef = useRef(null);
    useEffect(() => () => clearTimeout(timerRef.current), []);
    const arm = () => {
        setArmed(true);
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setArmed(false), CONFIRM_WINDOW_MS);
    };
    const reset = () => {
        clearTimeout(timerRef.current);
        setArmed(false);
    };
    return [armed, arm, reset];
}

// Ошибка прямо под действием, которое её вызвало: в верхней подсказке
// длинный текст сервера не помещался и обрезался.
export function InlineError({message, onClose}) {
    return (
        <div className="devices-error" role="alert">
            <ErrorIcon className="devices-error-icon"/>
            <span className="devices-error-text">{message}</span>
            {onClose && (
                <button type="button" className="devices-error-close" aria-label="Dismiss" onClick={onClose}>×</button>
            )}
        </div>
    );
}
