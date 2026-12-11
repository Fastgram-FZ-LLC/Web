import {sendWS, subscribeWS, resetWSChannel} from "../../utils/Websocket"

// Защита от повторной отправки одного и того же шага (двойной клик по «Продолжить»).
// Через несколько секунд блокировка сама снимается, чтобы можно было повторить попытку.
const pendingRequests = new Map();
const REQUEST_TIMEOUT_MS = 15000;

function tryBeginRequest(type) {
    const startedAt = pendingRequests.get(type);
    if (startedAt && Date.now() - startedAt < REQUEST_TIMEOUT_MS) {
        return false;
    }
    pendingRequests.set(type, Date.now());
    return true;
}

function endRequest(type) {
    pendingRequests.delete(type);
}

// Отправляет запрос и ждёт один ответ нужного типа.
// Подписка оформляется ДО отправки, поэтому ответ не потеряется.
export function requestWS(type, payload, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
        resetWSChannel(type);

        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            resetWSChannel(type);
            reject(new Error(`WS request "${type}" timed out`));
        }, timeoutMs);

        subscribeWS(type, (response) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(response);
        });

        sendWS(payload).catch((e) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resetWSChannel(type);
            reject(e);
        });
    });
}

// Переводит приложение в авторизованное состояние без перезагрузки страницы.
// Перезагрузка закрывала WebSocket — из-за этого на мгновение показывался
// экран «связь потеряна», пока шёл новый handshake.
// Если экран не смог переключиться (нет обработчика) — откатываемся на reload.
function finishAuthentication(user) {
    if (user) {
        localStorage.setItem("DC1-USR-ACC", JSON.stringify(user));
        localStorage.removeItem("DC1-AUTH-MODE");

        window.__fgAuthHandled = false;
        window.dispatchEvent(new Event("fg:authenticated"));
        if (window.__fgAuthHandled) return;
    }

    localStorage.removeItem("DC1-AUTH-MODE");
    document.location.reload();
}

// Короткий код ошибки сервера для кнопки: «#SPAM_WAIT_300» → «SPAM_WAIT_300»
// (вместо длинного текста «Too many login attempts. Please, try again in…»).
function serverErrorCode(payload, fallback) {
    const code = String(payload?.err_code || "").replace(/^#/, "").trim();
    return code || fallback;
}

export function isValidName(name) {
    const NAME_REGEX = /^[\p{L}\p{M}]['\-.\s\p{L}\p{M}]{1,29}$/u;

    const trimmed = name.trim();

    // Простейшие анти-мусор фильтры
    const isJunk = /^([a-zA-Z]{1,2}|\d+|[^\p{L}]+)$/u.test(trimmed) ||
        /[\u{1F300}-\u{1FAFF}]/u.test(trimmed); // блок эмодзи

    return NAME_REGEX.test(trimmed) && !isJunk;
}

export function validateEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

// Определяет страну по началу ввода. Если у страны задан detect (строка или
// список префиксов) — только по нему: так +38 (Украина) не перехватывает
// +381 (Сербия), а общий +7 делится на Россию и Казахстан.
function matchesCountryPrefix({code, detect}, value) {
    if (detect) {
        return (Array.isArray(detect) ? detect : [detect]).some((p) => value.startsWith(p));
    }
    return value.startsWith(code);
}

// 0681111111 → «068 111 11 11», по мере ввода. Если ведущий 0 не набрали
// (сразу 68...), подставляем его сами.
function formatUkrainianNational(input) {
    let digits = input.replace(/\D/g, "");
    if (digits.length > 0 && digits[0] !== "0") digits = "0" + digits;
    digits = digits.slice(0, 10);
    const parts = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)];
    return parts.filter(Boolean).join(" ");
}

export const handlePhoneChange = (
    event,
    countryCode,
    countryCodes,
    countryData,
    setPhoneNumber,
    formatPhoneNumber,
    setCountryCode,
    setCountryData
) => {
    const rawValue = event.target.value.replace(/\s+/g, '');
    let value = rawValue;
    let foundCountry = null;
    // Поле стёрто полностью — сбрасываем страну и сразу ставим «+ ».
    // Выходим сразу: иначе ниже срабатывало форматирование по ещё старой
    // стране (countryCode из замыкания), затирало «+ » пустой строкой,
    // и «+» появлялся только со второй попытки.
    if (rawValue.length === 0 || rawValue === "+") {
        setCountryCode("Select Country");
        setCountryData(undefined);
        setPhoneNumber("+ ");
        return;
    }

    // Если страна не выбрана — ищем по коду
    if (countryCode === "Select Country") {
        foundCountry = countryCodes.find((c) => matchesCountryPrefix(c, value));
        if (foundCountry) {
            setCountryCode(foundCountry.iso);
            setCountryData(foundCountry);
            value = value.slice(foundCountry.code.length);
        }
    } else {
        // Страна выбрана вручную
        if (!countryData) {
            foundCountry = countryCodes.find(({iso}) => iso === countryCode);
            if (foundCountry) {
                setCountryData(foundCountry);
                countryData = foundCountry;
            }
        } else {
            foundCountry = countryData;
        }

        // Убираем дублирующийся код из ввода, даже если страна виртуальная (iso === "FV")
        if (foundCountry && value.startsWith(foundCountry.code)) {
            value = value.slice(foundCountry.code.length);
        }
    }

    // Форматирование номера
    try {
        const targetCountry = foundCountry;

        // Украина: национальный формат 0XX XXX XX XX.
        if (targetCountry && targetCountry.iso === "UA") {
            setPhoneNumber(formatUkrainianNational(value));
            return;
        }

        if (targetCountry) {
            const fullNumber = targetCountry.code + value;
            const formatted = formatPhoneNumber(fullNumber, targetCountry.iso);

            if (!formatted) {
                setPhoneNumber(value);
                return;
            }

            // Удаляем код страны в начале — даже если виртуальная
            const withoutCountryCode = formatted.replace(
                new RegExp(`^\\+?${targetCountry.code.replace('+', '')}\\s*`),
                ''
            );

            setPhoneNumber(withoutCountryCode);
        } else {
            if (rawValue.startsWith('+')) {
                setPhoneNumber('+ ' + rawValue.replace('+', ''));
            } else {
                setPhoneNumber(rawValue);
            }
        }
    } catch (e) {
        setPhoneNumber(value);
    }


    // Очистка
    if (value.length === 0 && rawValue.length === 0) {
        setCountryCode("Select Country");
        setCountryData(undefined);
        setPhoneNumber("+ ");
    }

};


// Поле кода (из СМС и с почты): только цифры и не длиннее кода. Вставленный
// текст («Code: 123 456») очищается от лишнего, а не отбрасывается целиком.
export function handleVerificationCodeChange(event, VerificationCodeMaxLen, setVerificationCode) {
    const digits = String(event.target.value || "").replace(/\D/g, "");
    const max = Number(VerificationCodeMaxLen) > 0 ? Number(VerificationCodeMaxLen) : digits.length;
    setVerificationCode(digits.slice(0, max));
}


export async function handleSubmitLogin({
                                            event,
                                            countryData,
                                            setLoginSubmitValue,
                                            phoneNumber,
                                            checkNumberValidity,
                                            setEnterVerifyCode,
                                            setVerificationEmailAddr,
                                            setVerificationCodeMaxLen,
                                            countryCode,
                                            setCountryData,
                                            countryCodes,
                                            blockedCountries
                                        }) {
    if (event && event.preventDefault) event.preventDefault();

    let C_DATA = undefined;
    if (!countryData) {
        if (countryCode !== "Select Country") {
            let foundCountry = countryCodes.find(({iso}) => iso === countryCode);
            setCountryData(foundCountry);
            C_DATA = foundCountry;
        } else {
            setLoginSubmitValue("UNKNOWN_COUNTRY");
            return;
        }
    }

    if (phoneNumber.length < 5) {
        setLoginSubmitValue("PHONE_NUM_TOO_SHORT");
        return;
    }

    const targetCountry = C_DATA || countryData;
    if (!targetCountry) {
        setLoginSubmitValue("UNKNOWN_COUNTRY");
        return;
    }
    // Страна заблокирована на сервере — не отправляем запрос вовсе.
    // (Сервер всё равно проверяет сам и ответит COUNTRY_BLOCKED.)
    if (blockedCountries && blockedCountries.has(String(targetCountry['iso']).toUpperCase())) {
        setLoginSubmitValue("COUNTRY_BANNED");
        return;
    }
    if (targetCountry['iso'] !== 'FV' && !checkNumberValidity(targetCountry['code'] + phoneNumber, targetCountry['country'])) {
        setLoginSubmitValue("INVALID_PHONE");
        return;
    }

    if (!tryBeginRequest("server_auth")) return;

    // ответы на предыдущие попытки не должны попасть в текущую
    resetWSChannel("server_auth");
    resetWSChannel("auth");
    setLoginSubmitValue("PLEASE WAIT...");

    try {
        await sendWS({
            type: "server_auth",
            // Убираем все пробелы, а не только первый.
            phone_number: targetCountry['code'] + phoneNumber.replace(/\s+/g, ""),
            device_platform: "web",
            device_desc: localStorage.getItem("DEVICE_DESC"),
            device_model: localStorage.getItem("DEVICE_VERSION")
        });
    } catch (e) {
        console.error(e);
        endRequest("server_auth");
        setLoginSubmitValue("CONNECTION_ERROR");
        return;
    }

    subscribeWS("server_auth", async (payload) => {
        endRequest("server_auth");
        if (!payload['is_ok']) {
            console.error(payload);
            setLoginSubmitValue(serverErrorCode(payload, "UNKNOWN_ERROR"));
            return;
        }

        localStorage.setItem("DC1-DEVICE-TOKEN", payload['token']);
        localStorage.setItem("DC1-AUTH-MODE", payload['auth_mode']);

        try {
            await sendWS({type: "auth", token: localStorage.getItem("DC1-DEVICE-TOKEN")});
        } catch (e) {
            console.error(e);
            setLoginSubmitValue("CONNECTION_ERROR");
        }
    });

    subscribeWS("auth", async (payload) => {
        if (!payload['is_ok']) {
            console.error(payload);
            setLoginSubmitValue(serverErrorCode(payload, "UNKNOWN_ERROR"));
            return;
        }

        if (payload['code_type'] === "sms") {
            setEnterVerifyCode("sms");
        } else if (payload['code_type'] === "email") {
            setEnterVerifyCode("email");
            setVerificationEmailAddr(payload['email_addr']);
        }
        setVerificationCodeMaxLen(payload['digits_length']);
    });
}


export async function handleSubmitVerifyCode({
                                                 event,
                                                 VerificationCode,
                                                 VerificationCodeMaxLen,
                                                 setLoginSubmitValue,
                                                 setEnterProfileData,
                                                 setIsEmailRequiredByCfg,
                                                 setPasswordStep
                                             }) {
    if (event && event.preventDefault) event.preventDefault();

    if (VerificationCode.length !== VerificationCodeMaxLen) {
        setLoginSubmitValue("CODE_TOO_SHORT");
        return;
    }

    // защита от второго клика: код одноразовый, повторная отправка сделает его «неверным»
    if (!tryBeginRequest("auth2")) return;

    setLoginSubmitValue("PLEASE WAIT...");

    // requestWS — с таймаутом: раньше, если ответ не приходил (старый сервер
    // слал ошибку неверного кода с type "null"), кнопка навсегда оставалась
    // «PLEASE WAIT...», а повторная отправка была заблокирована.
    let payload;
    try {
        payload = await requestWS("auth2", {
            type: "auth2",
            code: VerificationCode,
            token: localStorage.getItem("DC1-DEVICE-TOKEN")
        });
    } catch (e) {
        console.error(e);
        setLoginSubmitValue("CONNECTION_ERROR");
        return;
    } finally {
        endRequest("auth2");
    }

    // Код верный, но у аккаунта включена двухэтапная проверка — нужен ещё пароль.
    if (payload['err_code'] === "#PASSWORD_NEEDED") {
        setPasswordStep({hint: String(payload['hint'] || "")});
        return;
    }

    if (!payload['is_ok']) {
        console.error(payload);
        setLoginSubmitValue(serverErrorCode(payload, "CODE_IS_INVALID"));
        return;
    }

    const authMode = localStorage.getItem("DC1-AUTH-MODE");
    if (authMode === "login") {
        finishAuthentication(payload['user']);
        return;
    }

    if (authMode !== "registration") {
        setLoginSubmitValue("CONFIG_MISMATCH");
        return;
    }

    if (payload['data_needed']) {
        setLoginSubmitValue("SUBMIT");
        setEnterProfileData(true);
        setIsEmailRequiredByCfg(!!payload['email_required']);
        return;
    }

    // данные уже есть — регистрация завершена, сразу входим
    finishAuthentication(payload['user']);
}


// Сервер больше не ждёт пароль (вышло время, переподключились) — вход заново.
const LOGIN_LOST_ERRORS = new Set(["CODE_EXPIRED", "AUTH_TOKEN_INCORRECT", "PROHIBITED_METHOD"]);

// Последний шаг входа в аккаунт с двухэтапной проверкой.
export async function handleSubmitPassword({
                                               event,
                                               password,
                                               setLoginSubmitValue,
                                               onLoginLost
                                           }) {
    if (event && event.preventDefault) event.preventDefault();

    if (password === "") {
        setLoginSubmitValue("PASSWORD_REQUIRED");
        return;
    }

    // защита от второго клика: неверные попытки сервер считает
    if (!tryBeginRequest("auth_password")) return;

    setLoginSubmitValue("PLEASE WAIT...");

    let payload;
    try {
        payload = await requestWS("auth_password", {
            type: "auth_password",
            password,
            token: localStorage.getItem("DC1-DEVICE-TOKEN")
        });
    } catch (e) {
        console.error(e);
        setLoginSubmitValue("CONNECTION_ERROR");
        return;
    } finally {
        endRequest("auth_password");
    }

    if (!payload['is_ok']) {
        console.error(payload);
        const errCode = serverErrorCode(payload, "UNKNOWN_ERROR");
        if (LOGIN_LOST_ERRORS.has(errCode)) {
            onLoginLost();
        } else {
            setLoginSubmitValue(errCode);
        }
        return;
    }

    finishAuthentication(payload['user']);
}


export async function handleSubmitProfileData({
                                                  event,
                                                  firstName,
                                                  lastName,
                                                  email,
                                                  setLoginSubmitValue,
                                                  isEmailRequiredByCfg,
                                                  setRegVerifyEmailCodeLength,
                                                  setIsRegVerifyEmail
                                              }) {
    if (event && event.preventDefault) event.preventDefault();

    if (isEmailRequiredByCfg && email === "") {
        setLoginSubmitValue("EMAIL_REQUIRED");
        return;
    }

    if (firstName === "") {
        setLoginSubmitValue("FIRST_NAME_REQUIRED");
        return;
    }

    if (!tryBeginRequest("reg_complete")) return;

    const token = localStorage.getItem("DC1-DEVICE-TOKEN");

    try {
        // Шаг 1: имя/фамилия. Сервер сохраняет профиль и отвечает action: request_email.
        setLoginSubmitValue("PLEASE WAIT...");
        const profileResponse = await requestWS("reg_complete", {
            type: "reg_complete",
            first_name: firstName,
            last_name: lastName,
            token
        });

        if (!profileResponse['is_ok']) {
            console.error(profileResponse);
            setLoginSubmitValue(serverErrorCode(profileResponse, "UNKNOWN_ERROR"));
            return;
        }

        if (profileResponse['action'] !== "request_email") {
            // Сервер не просит email — регистрация уже завершена.
            finishAuthentication(profileResponse['user']);
            return;
        }

        // Шаг 2: email. Сервер отправляет письмо с кодом и отвечает action: verify_email.
        setLoginSubmitValue("SENDING_EMAIL...");
        const emailResponse = await requestWS("reg_complete", {
            type: "reg_complete",
            first_name: firstName,
            last_name: lastName,
            email,
            token
        });

        if (!emailResponse['is_ok']) {
            console.error(emailResponse);
            setLoginSubmitValue(serverErrorCode(emailResponse, "UNKNOWN_ERROR"));
            return;
        }

        if (emailResponse['action'] === "verify_email") {
            setRegVerifyEmailCodeLength(emailResponse['digits_length']);
            setIsRegVerifyEmail(true);
            setLoginSubmitValue("SUBMIT");
            return;
        }

        setLoginSubmitValue("UNKNOWN_ERROR");
    } catch (e) {
        console.error(e);
        setLoginSubmitValue("CONNECTION_ERROR");
    } finally {
        endRequest("reg_complete");
    }
}


export async function handleSubmitVerifyEmailCode({
                                                      event,
                                                      RegEmailCode,
                                                      RegVerifyEmailCodeLength,
                                                      setRegEmailCodeErr,
                                                      setLoginSubmitValue
                                                  }) {
    if (event && event.preventDefault) event.preventDefault();

    if (RegEmailCode.length !== RegVerifyEmailCodeLength) {
        setRegEmailCodeErr("INVALID_CODE_LENGTH");
        return;
    }

    // защита от второго клика: после успешной проверки код уже израсходован
    if (!tryBeginRequest("reg_verify_email")) return;

    setRegEmailCodeErr(undefined);
    setLoginSubmitValue("PLEASE WAIT...");

    try {
        const response = await requestWS("reg_verify_email", {
            type: "reg_verify_email",
            // сервер сравнивает код как строку — не превращаем в число,
            // иначе код с ведущими нулями перестанет совпадать
            code: String(RegEmailCode),
            token: localStorage.getItem("DC1-DEVICE-TOKEN")
        });

        if (!response['is_ok']) {
            console.error(response);
            const errCode = serverErrorCode(response, "CODE_IS_INVALID");
            setLoginSubmitValue(errCode);
            // Над полем — только ошибки самого кода (неверный, просрочен, пустой).
            // Ограничение частоты (SPAM_WAIT_…) и прочее — не про поле, только на кнопке.
            setRegEmailCodeErr(/^SPAM_WAIT_/.test(errCode) ? undefined : errCode);
            return;
        }

        // успех: переходим в приложение на этом же соединении
        setLoginSubmitValue("SUBMIT");
        setRegEmailCodeErr(undefined);
        finishAuthentication(response['user']);
    } catch (e) {
        console.error(e);
        setLoginSubmitValue("CONNECTION_ERROR");
    } finally {
        endRequest("reg_verify_email");
    }
}
