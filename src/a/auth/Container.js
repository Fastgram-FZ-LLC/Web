import {Img} from "../../utils/ImageMgr";
import {Button, IconButton, InputAdornment, MenuItem, Paper, Select, TextField} from '@mui/material';
import SimCardIcon from '@mui/icons-material/SimCard';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import {countryCodes} from "../../utils/CountryCodes";
import * as Flags from 'country-flag-icons/string/3x2';
import {useRef, useState, useEffect, useLayoutEffect} from "react";
import {formatPhoneNumber, checkNumberValidity} from "../../utils/PhoneNumber";
import {
    handlePhoneChange,
    handleVerificationCodeChange,
    handleSubmitLogin,
    handleSubmitVerifyCode,
    handleSubmitPassword,
    validateEmail,
    isValidName,
    handleSubmitProfileData,
    handleSubmitVerifyEmailCode
} from "./workers";
import {encrypt, loadKey, decrypt} from '../FGProto';
import {sendWS, subscribeWS, hasWSListener, pushMessage} from "../../utils/Websocket";
import Swal from 'sweetalert2';

export const BANNED_EMOJIS = [
    "ðŸ’£", "ðŸ§¨", "ðŸ”ª", "ðŸª“", "âš”ï¸", "ðŸ”«", "ðŸ©¸", "â˜ ï¸", "ðŸ•±", "âš°ï¸", "ðŸª¦",
    "ðŸ–•", "ðŸ‘Š", "ðŸ«µ",
    "ðŸ†", "ðŸ‘", "ðŸ’¦", "ðŸ‘…", "ðŸ‘‰", "ðŸ‘Œ", "ðŸ”ž", "ðŸ‘™", "ðŸ‘ ",
    "ðŸ’", "ðŸ¦", "ðŸ—",
    "ðŸ¤¡", "ðŸ˜ˆ", "ðŸ‘¿", "ðŸ‘¹", "ðŸ‘º", "ðŸ¤¬",
    "ðŸ´", "ðŸ´â€â˜ ï¸"
];


// Ошибки проверки кода, которые старый fastcore присылает без типа запроса.
const CODE_ERRORS = new Set(["#INVALID_CODE", "#CODE_EXPIRED", "#AUTH_CODE_EMPTY"]);

// Нейтральные состояния кнопки; всё остальное — код ошибки.
const SUBMIT_NEUTRAL_STATES = new Set(["SUBMIT", "PLEASE WAIT...", "SENDING_EMAIL..."]);

function isSubmitError(value) {
    return !SUBMIT_NEUTRAL_STATES.has(value);
}

export default function AuthContainer(props) {
    const FastgramLogo = useRef(null);
    const [loginSubmitValue, setLoginSubmitValueRaw] = useState("SUBMIT");
    // Счётчик ошибок: растёт при каждой установке кода ошибки — даже такого же,
    // как уже показан, — чтобы кнопка покачивалась на каждую неудачную попытку.
    const [submitErrorTick, setSubmitErrorTick] = useState(0);
    const setLoginSubmitValue = (value) => {
        setLoginSubmitValueRaw(value);
        if (typeof value === "string" && isSubmitError(value)) {
            setSubmitErrorTick((t) => t + 1);
        }
    };
    // ISO выбранной страны (а не телефонный код: у России и Казахстана он
    // общий, +7) или "Select Country", пока страна не выбрана.
    const [countryCode, setCountryCode] = useState("Select Country");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [countryData, setCountryData] = useState(undefined);
    const [EnterVerifyCode, setEnterVerifyCode] = useState(null);
    const [VerificationCode, setVerificationCode] = useState("");
    const [VerificationCodeMaxLen, setVerificationCodeMaxLen] = useState(0);
    const [verificationEmailAddr, setVerificationEmailAddr] = useState("");
    const phoneInputRef = useRef(null);
    const [emailErr, setEmailErr] = useState("");
    const [firstnameErr, setFirstnameErr] = useState(undefined);
    const [EnterProfileData, setEnterProfileData] = useState(false);
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState(undefined);
    const [lastnameErr, setLastnameErr] = useState(undefined);
    const [isEmailRequiredByCfg, setIsEmailRequiredByCfg] = useState(false);
    const [isRegVerifyEmail, setIsRegVerifyEmail] = useState(false);
    const [RegVerifyEmailCodeLength, setRegVerifyEmailCodeLength] = useState(0);
    const [RegEmailCode, setRegEmailCode] = useState("");
    const [RegEmailCodeErr, setRegEmailCodeErr] = useState(undefined);
    // Двухэтапная проверка: {hint}, когда после кода сервер ждёт ещё и пароль.
    const [passwordStep, setPasswordStep] = useState(null);
    const [password, setPassword] = useState("");
    // ISO-коды стран, заблокированных на сервере (BLOCKED_COUNTRIES в fastcore).
    const [blockedCountries, setBlockedCountries] = useState(() => new Set());

    useEffect(() => {
        const unsub = subscribeWS("get_blocked_countries", (payload) => {
            if (payload?.is_ok && Array.isArray(payload.countries)) {
                setBlockedCountries(new Set(payload.countries.map((c) => String(c).toUpperCase())));
            }
        });
        sendWS({type: "get_blocked_countries"}).catch((e) => console.error(e));
        return unsub;
    }, []);

    // Заблокированную страну определили по введённому коду — сразу сообщаем
    // на кнопке, не дожидаясь отправки.
    const selectedIso = countryCode !== "Select Country" ? countryCode : undefined;
    const isSelectedBlocked = Boolean(selectedIso && blockedCountries.has(selectedIso));
    useEffect(() => {
        if (isSelectedBlocked) {
            setLoginSubmitValue("COUNTRY_BANNED");
        } else {
            setLoginSubmitValue((prev) => (prev === "COUNTRY_BANNED" ? "SUBMIT" : prev));
        }
    }, [isSelectedBlocked]);

    // Пользователь исправляет ввод — убираем код ошибки с кнопки, она плавно
    // возвращается к обычному цвету. Заблокированную страну не сбрасываем:
    // пока она выбрана, ошибка остаётся актуальной.
    useEffect(() => {
        if (isSelectedBlocked) return;
        setLoginSubmitValueRaw((prev) => (isSubmitError(prev) ? "SUBMIT" : prev));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phoneNumber, countryCode, VerificationCode, firstName, lastName, email, RegEmailCode, password]);

    // Ð¿Ñ€Ð¸ Ð¿ÐµÑ€ÐµÑ…Ð¾Ð´Ðµ Ð½Ð° ÑÐ»ÐµÐ´ÑƒÑŽÑ‰Ð¸Ð¹ ÑˆÐ°Ð³ ÑÐ±Ñ€Ð°ÑÑ‹Ð²Ð°ÐµÐ¼ Ñ‚ÐµÐºÑÑ‚ ÐºÐ½Ð¾Ð¿ÐºÐ¸,
    // Ñ‡Ñ‚Ð¾Ð±Ñ‹ ÑÑ‚Ð°Ñ€Ð¾Ðµ ÑÐ¾Ð¾Ð±Ñ‰ÐµÐ½Ð¸Ðµ Ð¾Ð± Ð¾ÑˆÐ¸Ð±ÐºÐµ Ð½Ðµ Ð¾ÑÑ‚Ð°Ð²Ð°Ð»Ð¾ÑÑŒ Ð½Ð° ÑÐºÑ€Ð°Ð½Ðµ
    useEffect(() => {
        setLoginSubmitValue("SUBMIT");
    }, [EnterVerifyCode, EnterProfileData, isRegVerifyEmail, passwordStep]);

    // Сервер перестал ждать пароль — возвращаемся к номеру (он остаётся в поле).
    const handleLoginLost = () => {
        setPasswordStep(null);
        setPassword("");
        setEnterVerifyCode(null);
        setVerificationCode("");
        Swal.fire({
            title: 'Fastgram',
            text: 'Time is up. Please sign in again.',
            icon: 'info',
            confirmButtonText: 'OK',
        });
    };

    // Ошибки без типа запроса (type "null").
    useEffect(() => {
        let unsub = () => {};
        let active = true;

        const handle = (payload) => {
            // subscribeWS одноразовый — сразу подписываемся снова, иначе
            // всплывашка показывалась бы только для первой такой ошибки.
            if (active) unsub = subscribeWS("null", handle);

            if (payload.is_ok) return;

            // Сервер ещё не знает метода (например, get_blocked_countries на старой
            // версии fastcore) — это не ошибка пользователя, всплывашку не показываем.
            if (payload.err_code === "#UNKNOWN_METHOD") return;

            // Старый fastcore присылает «неверный/просроченный код» без типа.
            // Отдаём ошибку тому шагу, который ждёт ответа, — он покажет её
            // на кнопке, а не зависнет на «PLEASE WAIT...».
            if (CODE_ERRORS.has(payload.err_code)) {
                const waiting = ["auth2", "reg_verify_email"].find(hasWSListener);
                if (waiting) {
                    pushMessage({...payload, type: waiting});
                    return;
                }
            }

            Swal.fire({
                title: 'Fastgram',
                text: payload['error'],
                icon: 'error',
                showCancelButton: false,
                confirmButtonText: 'OK',
                allowOutsideClick: false,
                allowEscapeKey: false,
                allowEnterKey: true,
                backdrop: true,
            });
        };

        unsub = subscribeWS("null", handle);
        return () => {
            active = false;
            unsub();
        };
    }, []);

    const submitBtnRef = useRef(null);

    // Enter в любом поле шага = нажатие кнопки SUBMIT.
    // Выпадающий список стран не трогаем: там Enter выбирает пункт.
    const handleEnterKey = (e) => {
        if (e.key !== "Enter" || e.nativeEvent?.isComposing) return;
        if (e.target?.tagName !== "INPUT") return;
        e.preventDefault();
        submitBtnRef.current?.click();
    };

    return (
        <>
            <div id="auth-container" onKeyDown={handleEnterKey}>
                <AuthHat hint={passwordStep ? "Two-step verification is on for this account" : undefined}/>
                {
                    passwordStep ? (
                        <PasswordInput
                            password={password}
                            setPassword={setPassword}
                            hint={passwordStep.hint}
                            isWrong={loginSubmitValue === "INVALID_PASSWORD"}
                        />
                    ) : !isRegVerifyEmail ? (
                        !EnterProfileData ? (
                            <AuthForm
                                EnterVerifyCode={EnterVerifyCode}
                                countryCode={countryCode}
                                setCountryCode={setCountryCode}
                                phoneNumber={phoneNumber}
                                setPhoneNumber={setPhoneNumber}
                                formatPhoneNumber={formatPhoneNumber}
                                setCountryData={setCountryData}
                                countryCodes={countryCodes}
                                countryData={countryData}
                                blockedCountries={blockedCountries}
                                VerificationCode={VerificationCode}
                                verificationEmailAddr={verificationEmailAddr}
                                VerificationCodeMaxLen={VerificationCodeMaxLen}
                                setVerificationCode={setVerificationCode}
                                phoneInputRef={phoneInputRef}
                                setLoginSubmitValue={setLoginSubmitValue}
                                setEnterVerifyCode={setEnterVerifyCode}
                                setVerificationEmailAddr={setVerificationEmailAddr}
                                setVerificationCodeMaxLen={setVerificationCodeMaxLen}
                            />
                        ) : (
                            <FinishReg
                                firstName={firstName}
                                setFirstName={setFirstName}
                                lastName={lastName}
                                setLastName={setLastName}
                                email={email}
                                setEmail={setEmail}
                                emailErr={emailErr}
                                setEmailErr={setEmailErr}
                                firstnameErr={firstnameErr}
                                setFirstnameErr={setFirstnameErr}
                                lastnameErr={lastnameErr}
                                setLastnameErr={setLastnameErr}
                                isEmailRequiredByCfg={isEmailRequiredByCfg}
                            />
                        )
                    ) : (
                        <FinishRegVerifyEmail
                            RegEmailCode={RegEmailCode}
                            setRegEmailCode={setRegEmailCode}
                            RegEmailCodeErr={RegEmailCodeErr}
                            setRegEmailCodeErr={setRegEmailCodeErr}
                            RegVerifyEmailCodeLength={RegVerifyEmailCodeLength}
                        />
                    )
                }


                <SubmitBtn
                    buttonRef={submitBtnRef}
                    submitErrorTick={submitErrorTick}
                    blockedCountries={blockedCountries}
                    EnterVerifyCode={EnterVerifyCode}
                    loginSubmitValue={loginSubmitValue}
                    countryData={countryData}
                    phoneNumber={phoneNumber}
                    checkNumberValidity={checkNumberValidity}
                    encrypt={encrypt}
                    loadKey={loadKey}
                    decrypt={decrypt}
                    setEnterVerifyCode={setEnterVerifyCode}
                    setVerificationEmailAddr={setVerificationEmailAddr}
                    setVerificationCodeMaxLen={setVerificationCodeMaxLen}
                    VerificationCode={VerificationCode}
                    VerificationCodeMaxLen={VerificationCodeMaxLen}
                    setLoginSubmitValue={setLoginSubmitValue}
                    countryCode={countryCode}
                    setCountryData={setCountryData}
                    countryCodes={countryCodes}
                    EnterProfileData={EnterProfileData}
                    setEnterProfileData={setEnterProfileData}
                    firstName={firstName}
                    lastName={lastName}
                    email={email}
                    setIsEmailRequiredByCfg={setIsEmailRequiredByCfg}
                    isEmailRequiredByCfg={isEmailRequiredByCfg}
                    setRegVerifyEmailCodeLength={setRegVerifyEmailCodeLength}
                    setIsRegVerifyEmail={setIsRegVerifyEmail}
                    isRegVerifyEmail={isRegVerifyEmail}
                    RegEmailCode={RegEmailCode}
                    RegVerifyEmailCodeLength={RegVerifyEmailCodeLength}
                    setRegEmailCodeErr={setRegEmailCodeErr}
                    passwordStep={passwordStep}
                    setPasswordStep={setPasswordStep}
                    password={password}
                    onLoginLost={handleLoginLost}


                />
            </div>
        </>
    );
}


export function AuthHat({hint = "Please authorize to continue"}) {
    // Пока логотип не загрузился (первый визит, пустой кеш) — на его месте
    // крутится анимация ожидания; после загрузки логотип плавно проявляется.
    const [logoLoaded, setLogoLoaded] = useState(false);
    const handleLogoReady = () => setLogoLoaded(true);
    return (
        <>
            <div className={`auth-logo${logoLoaded ? " is-loaded" : ""}`}>
                <Img
                    src={`${document.location.origin}/logo.ico?v=1`}
                    alt='FastgramLogo' id='fastgram-logo'
                    style={{width: "200px", height: "200px"}}
                    onLoad={handleLogoReady}
                    onError={handleLogoReady}/>
                <span className="auth-logo-loader" aria-hidden="true"/>
            </div>
            <span id='auth-title'>Fastgram</span>
            <br/>
            <span id='auth-action-hint'>{hint}</span>
            <br/>
        </>
    );
}


export function AuthForm(
    {
        EnterVerifyCode,
        countryCode,
        setCountryCode,
        VerificationCodeMaxLen,
        verificationEmailAddr,
        VerificationCode,
        phoneNumber,
        setPhoneNumber,
        countryData,
        setCountryData,
        countryCodes,
        formatPhoneNumber,
        setVerificationCode,
        phoneInputRef,
        setLoginSubmitValue,
        setEnterVerifyCode,
        setVerificationEmailAddr,
        setVerificationCodeMaxLen,
        blockedCountries
    }
) {
    return (
        <>

            <Paper
                component="form"
                elevation={0}
                // Не даём браузеру отправить форму и перезагрузить страницу по Enter.
                onSubmit={(e) => e.preventDefault()}
                sx={!EnterVerifyCode ? {
                    p: '2px 4px',
                    display: 'flex',
                    alignItems: 'center',
                    width: "150% !important",
                    background: "none",
                    maxWidth: "95vw"
                } : {
                    p: '2px 4px',
                    display: 'flex',
                    alignItems: 'center',
                    width: "100% !important",
                    background: "none",
                    maxWidth: "95vw"
                }}
            >
                {!EnterVerifyCode ? <>
                        <CountryList
                            countryCode={countryCode}
                            setCountryCode={setCountryCode}
                            setCountryData={setCountryData}
                            setPhoneNumber={setPhoneNumber}
                            phoneInputRef={phoneInputRef}
                            blockedCountries={blockedCountries}
                        />
                        <PhoneInput
                            phoneNumber={phoneNumber}
                            countryCode={countryCode}
                            setPhoneNumber={setPhoneNumber}
                            setCountryCode={setCountryCode}
                            countryData={countryData}
                            setCountryData={setCountryData}
                            countryCodes={countryCodes}
                            formatPhoneNumber={formatPhoneNumber}
                            phoneInputRef={phoneInputRef}
                            VerificationCode={VerificationCode}
                            VerificationCodeMaxLen={VerificationCodeMaxLen}
                            setLoginSubmitValue={setLoginSubmitValue}
                            setEnterVerifyCode={setEnterVerifyCode}
                            setVerificationEmailAddr={setVerificationEmailAddr}
                            setVerificationCodeMaxLen={setVerificationCodeMaxLen}
                        />
                    </> :
                    <VerificationCodeInput
                        EnterVerifyCode={EnterVerifyCode}
                        VerificationCodeMaxLen={VerificationCodeMaxLen}
                        verificationEmailAddr={verificationEmailAddr}
                        VerificationCode={VerificationCode}
                        setVerificationCode={setVerificationCode}
                    />

                }
            </Paper>

        </>
    );
}


export function SubmitBtn(
    {
        buttonRef,
        submitErrorTick,
        blockedCountries,
        EnterVerifyCode,
        loginSubmitValue,
        countryData,
        phoneNumber,
        checkNumberValidity,
        encrypt,
        loadKey,
        decrypt,
        setEnterVerifyCode,
        setVerificationEmailAddr,
        setVerificationCodeMaxLen,
        VerificationCode,
        VerificationCodeMaxLen,
        setLoginSubmitValue,
        countryCode,
        setCountryData,
        countryCodes,
        EnterProfileData,
        setEnterProfileData,
        firstName,
        lastName,
        email,
        setIsEmailRequiredByCfg,
        isEmailRequiredByCfg,
        setRegVerifyEmailCodeLength,
        setIsRegVerifyEmail,
        isRegVerifyEmail,
        RegEmailCode,
        RegVerifyEmailCodeLength,
        setRegEmailCodeErr,
        passwordStep,
        setPasswordStep,
        password,
        onLoginLost
    }
) {
    // Покачивание кнопки при каждой ошибке (submitErrorTick растёт на каждую).
    useEffect(() => {
        if (!submitErrorTick) return;
        const btn = buttonRef?.current;
        if (!btn || typeof btn.animate !== "function") return;
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        btn.animate(
            [
                {transform: "translateX(0)"},
                {transform: "translateX(-9px)"},
                {transform: "translateX(8px)"},
                {transform: "translateX(-6px)"},
                {transform: "translateX(4px)"},
                {transform: "translateX(-2px)"},
                {transform: "translateX(0)"},
            ],
            {duration: 450, easing: "ease-out"}
        );
    }, [submitErrorTick, buttonRef]);

    return (
        <>
            <br/>
            <Button
                ref={buttonRef}
                className={isSubmitError(loginSubmitValue) ? "fg-submit-error" : undefined}
                type="button"
                size="large"
                loadingPosition="start"
                variant="contained"
                disableElevation

                onClick={passwordStep ? (event) => {
                    handleSubmitPassword({event, password, setLoginSubmitValue, onLoginLost})
                } : !isRegVerifyEmail ? !EnterProfileData ? !EnterVerifyCode
                    ? (event) => {
                        handleSubmitLogin({
                            event,
                            VerificationCode,
                            VerificationCodeMaxLen,
                            encrypt,
                            loadKey,
                            decrypt,
                            setLoginSubmitValue,
                            countryData,
                            phoneNumber,
                            checkNumberValidity,
                            setEnterVerifyCode,
                            setVerificationEmailAddr,
                            setVerificationCodeMaxLen,
                            countryCode,
                            setCountryData,
                            countryCodes,
                            blockedCountries
                        })
                    }
                    : (event) => {
                        handleSubmitVerifyCode({
                            event,
                            VerificationCode,
                            VerificationCodeMaxLen,
                            encrypt,
                            loadKey,
                            decrypt,
                            setLoginSubmitValue,
                            setEnterProfileData,
                            setIsEmailRequiredByCfg,
                            setPasswordStep
                        })
                    } : (event) => {
                    handleSubmitProfileData({
                        event,
                        firstName,
                        lastName,
                        email,
                        setLoginSubmitValue,
                        isEmailRequiredByCfg,
                        setRegVerifyEmailCodeLength,
                        setIsRegVerifyEmail,
                        encrypt,
                        loadKey,
                        decrypt,
                    })
                } : (event) => {
                    handleSubmitVerifyEmailCode(
                        {
                            event,
                            RegEmailCode,
                            RegVerifyEmailCodeLength,
                            setRegEmailCodeErr,
                            setLoginSubmitValue
                        }
                    )
                }
                }
                sx={{
                    width: '100%',
                    backgroundColor: '',
                    color: 'white',
                    borderRadius: '12px',
                    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
                    textTransform: 'none',
                    fontSize: '20px',
                    fontWeight: 500,
                    transition: 'all 0.3s ease',
                    '&:hover': {
                        backgroundColor: '#B2DFDB',
                        boxShadow: '0px 4px 8px rgba(0, 0, 0, 0.15)',
                    },
                }}
            >
                {loginSubmitValue}
            </Button>
        </>
    )
}


// Отступ между концом названия и его копией в бегущей строке.
const MARQUEE_GAP = 32;

/**
 * Текст в одну строку. Если он не помещается — бежит по кругу в одну
 * сторону (как классическая бегущая строка): за текстом идёт его копия,
 * поэтому возврат в начало бесшовный. Если помещается — стоит на месте.
 */
function MarqueeText({text, className = ""}) {
    const outerRef = useRef(null);
    const textRef = useRef(null);
    const [shift, setShift] = useState(0);

    useLayoutEffect(() => {
        const outer = outerRef.current;
        const textEl = textRef.current;
        if (!outer || !textEl) return;

        const measure = () => {
            const textWidth = textEl.offsetWidth;
            const overflows = textWidth - outer.clientWidth > 1;
            // Сдвиг на ширину текста + отступ: копия встаёт ровно на место оригинала.
            setShift(overflows ? Math.ceil(textWidth) + MARQUEE_GAP : 0);
        };
        measure();

        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(measure);
        ro.observe(outer);
        return () => ro.disconnect();
    }, [text]);

    const scrolling = shift > 0;
    // Сам проезд занимает 85% цикла (см. @keyframes fg-marquee), скорость ~30px/с;
    // оставшиеся 15% — пауза в начале, чтобы название успели прочитать.
    const duration = Math.max(4, shift / 30 / 0.85);

    return (
        <span
            ref={outerRef}
            className={`fg-marquee ${scrolling ? "is-scrolling" : ""} ${className}`.trim()}
        >
            <span
                className="fg-marquee-inner"
                style={scrolling ? {
                    "--fg-marquee-shift": `-${shift}px`,
                    "--fg-marquee-gap": `${MARQUEE_GAP}px`,
                    animationDuration: `${duration}s`,
                } : undefined}
            >
                <span ref={textRef} className="fg-marquee-text">{text}</span>
                {scrolling && <span className="fg-marquee-text fg-marquee-copy" aria-hidden="true">{text}</span>}
            </span>
        </span>
    );
}


// В списке страны идут по алфавиту. Сам countryCodes не переставляем: по его
// порядку страна определяется по набранному коду.
const countriesByName = [...countryCodes].sort((a, b) => a.country.localeCompare(b.country, "en"));

export function CountryList(
    {
        countryCode,
        setCountryCode,
        setCountryData,
        setPhoneNumber,
        phoneInputRef,
        blockedCountries,
    }
) {
    return (
        <>
            <Select
                // Пока страна не выбрана, «Select country» — заглушка:
                // красим её как подпись поля, а не как введённое значение.
                className={`auth-plain-field${countryCode === "Select Country" ? " is-placeholder" : ""}`}
                labelId="country-code"
                id="country-code"
                value={countryCode}
                onChange={(event) => {
                    setCountryCode(event.target.value);
                    // Сразу запоминаем саму страну: по коду её не восстановить
                    // (+7 — и Россия, и Казахстан).
                    setCountryData(countryCodes.find((c) => c['iso'] === event.target.value));
                    // Новая страна — номер набираем заново, иначе старые цифры
                    // склеиваются с новыми.
                    setPhoneNumber("");
                    setTimeout(() => {
                        phoneInputRef?.current?.focus();
                    }, 0);
                }}
                // label не задаём: без InputLabel он оставлял пустой вырез
                // («дырку») в рамке поля.
                // Флаг, название и код. Длинное название обрезается
                // многоточием, код виден всегда; полное — в подсказке.
                renderValue={(value) => {
                    if (value === "Select Country") return "Select country";
                    const country = countryCodes.find((c) => c['iso'] === value);
                    if (!country) return value;
                    return (
                        <span className="fg-country-value" title={`${country['country']} (${country['code']})`}>
                            {country['iso'] !== "FV" ? <span
                                style={{width: 24, height: 16, display: 'inline-block', flexShrink: 0}}
                                dangerouslySetInnerHTML={{__html: Flags[country['iso']]}}
                            /> : <SimCardIcon/>}
                            <MarqueeText className="fg-country-name" text={country['country']}/>
                            <span className="fg-country-code">{country['code']}</span>
                        </span>
                    );
                }}

                style={{
                    minWidth: 'fit-width',
                    display: 'inline-block',
                    width: 'fit-width',
                    background: "transparent",
                    color: "#B0CFFF",
                    borderRadius: 15,
                }}
            >
                <MenuItem value="Select Country" disabled>
                    Select country
                </MenuItem>
                {countriesByName.map((country) => {
                    // Заблокированные на сервере страны видны, но выбрать их нельзя.
                    const blocked = Boolean(blockedCountries?.has(country['iso']));
                    return (<MenuItem key={`${country['iso']}-${country['code']}`} value={country['iso']} disabled={blocked}>
                        {country['iso'] !== "FV" ? <span
                            style={{width: 24, height: 16, display: 'inline-block'}}
                            dangerouslySetInnerHTML={{__html: Flags[country['iso']]}}
                        /> : <SimCardIcon/>}


                        <span style={{marginLeft: "5%"}}>{country['country']} ({country['code']})</span>
                        {blocked && <span className="fg-country-blocked">not available</span>}
                    </MenuItem>)

                })}
            </Select>
        </>
    );
}


export function VerificationCodeInput({
                                          EnterVerifyCode,
                                          VerificationCodeMaxLen,
                                          verificationEmailAddr,
                                          VerificationCode,
                                          setVerificationCode
                                      }) {
    return (
        <>
            <TextField
                className="auth-plain-field"
                id="verify-code"
                autoFocus
                label={EnterVerifyCode === "sms" ? `Code from SMS (${VerificationCodeMaxLen} digits)` : `Code from [${verificationEmailAddr}] (${VerificationCodeMaxLen} digits)`}
                variant="outlined"
                autoComplete="off"
                value={VerificationCode}
                onChange={(event) => handleVerificationCodeChange(event, VerificationCodeMaxLen, setVerificationCode)}

                onKeyDown={(e) => {
                    const allowedKeys = [
                        'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Ctrl&V', 'Enter'
                    ];
                    if (
                        // Сочетания (Ctrl/Cmd+A, C, V, X, Z) не трогаем.
                        !e.ctrlKey && !e.metaKey &&
                        !/[0-9]/.test(e.key) &&      // Ð½Ðµ Ñ†Ð¸Ñ„Ñ€Ð°
                        !allowedKeys.includes(e.key)
                    ) {
                        e.preventDefault();
                    }
                }}
                InputLabelProps={{
                    style: {color: '#B0CFFF'}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                }}
                inputProps={{
                    inputMode: 'numeric',     // ÐœÐ¾Ð±Ð¸Ð»ÑŒÐ½Ñ‹Ðµ ÐºÐ»Ð°Ð²Ð¸Ð°Ñ‚ÑƒÑ€Ñ‹ Ð¿Ð¾ÐºÐ°Ð·Ñ‹Ð²Ð°ÑŽÑ‚ Ñ‚Ð¾Ð»ÑŒÐºÐ¾ Ñ†Ð¸Ñ„Ñ€Ñ‹
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Ð¦Ð²ÐµÑ‚ Ñ‚ÐµÐºÑÑ‚Ð°
                        borderColor: '#66B2FF',   // Ð­Ñ‚Ð¾ Ð´Ð»Ñ ÐºÐ°ÑÑ‚Ð¾Ð¼Ð½Ñ‹Ñ… Ð±Ð¾Ñ€Ð´ÐµÑ€Ð¾Ð², ÑÐ¼. Ð½Ð¸Ð¶Ðµ
                        borderRadius: 15

                    },
                }}
                sx={{
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: '#3399FF',

                        },
                        '&:hover fieldset': {
                            borderColor: '#66B2FF',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#00BFFF',

                        },
                    },
                }}
                style={{
                    width: "120%",
                    background: "transparent",
                    borderRadius: 15,
                    // marginLeft: "20%",
                    marginRight: "0"
                }}
            ></TextField>
        </>
    );
}


export function PhoneInput({
                               phoneNumber,
                               countryCode,
                               setPhoneNumber,
                               countryCodes,
                               countryData,
                               formatPhoneNumber,
                               setCountryCode,
                               setCountryData,
                               phoneInputRef,
                               VerificationCode,
                               VerificationCodeMaxLen,
                               setLoginSubmitValue,
                               setEnterVerifyCode,
                               setVerificationEmailAddr,
                               setVerificationCodeMaxLen
                           }) {
    return (
        <>
            <TextField
                className="auth-plain-field"
                id="phone-number"
                label='Phone number'
                variant="outlined"
                autoComplete="off"
                value={phoneNumber}
                inputRef={phoneInputRef}

                onChange={(event) => handlePhoneChange(event, countryCode, countryCodes, countryData, setPhoneNumber, formatPhoneNumber, setCountryCode, setCountryData)}
                onFocus={(event) => {
                    if (event.target.value === "" && countryCode === "Select Country") {
                        setPhoneNumber("+ ")
                    }
                }}
                // Вставка номера. Браузер вставил бы текст как есть: «+ +380…»,
                // со скобками, дефисами и т. п. Поэтому разбираем сами:
                //  • «+380 68…» / «00380…» — полный номер: страна определяется
                //    по коду (даже если до этого была выбрана другая), в поле —
                //    только национальная часть;
                //  • только цифры — дописываем их на место выделения/курсора.
                onPaste={(event) => {
                    const pasted = event.clipboardData?.getData("text") ?? "";
                    if (!pasted.trim()) return;
                    event.preventDefault();

                    const trimmed = pasted.trim();
                    const digits = trimmed.replace(/\D/g, "");
                    if (!digits) return;

                    const isInternational = trimmed.startsWith("+") || trimmed.startsWith("00");
                    const noCountry = countryCode === "Select Country";

                    if (isInternational || noCountry) {
                        const international = "+" + (trimmed.startsWith("00") ? digits.slice(2) : digits);
                        // Как будто ввели номер с нуля: страна определится по коду.
                        handlePhoneChange(
                            {target: {value: international}},
                            "Select Country", countryCodes, undefined,
                            setPhoneNumber, formatPhoneNumber, setCountryCode, setCountryData
                        );
                        return;
                    }

                    // Страна выбрана, вставили национальную часть — встраиваем
                    // цифры на место выделения.
                    const input = event.target;
                    const value = input.value;
                    const start = input.selectionStart ?? value.length;
                    const end = input.selectionEnd ?? value.length;
                    const next = value.slice(0, start) + digits + value.slice(end);
                    handlePhoneChange(
                        {target: {value: next}},
                        countryCode, countryCodes, countryData,
                        setPhoneNumber, formatPhoneNumber, setCountryCode, setCountryData
                    );
                }}
                // «+ » в начале — служебный префикс, а не часть номера: не даём
                // поставить перед ним курсор, выделить или скопировать его.
                onSelect={(event) => {
                    const input = event.target;
                    if (!input.value.startsWith("+ ")) return;
                    const start = input.selectionStart ?? 0;
                    const end = input.selectionEnd ?? 0;
                    if (start < 2 || end < 2) {
                        input.setSelectionRange(Math.max(start, 2), Math.max(end, 2), input.selectionDirection || "none");
                    }
                }}
                onBlur={(event) => {
                    if (event.target.value === "+ " || event.target.value === "+") {
                        setPhoneNumber("")
                    }
                }}
                onKeyDown={(e) => {
                    const allowedKeys = [
                        'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Ctrl&V', 'Enter'
                    ];
                    if (
                        // Сочетания (Ctrl/Cmd+A, C, V, X, Z) не трогаем.
                        !e.ctrlKey && !e.metaKey &&
                        !/[0-9]/.test(e.key) &&      // Ð½Ðµ Ñ†Ð¸Ñ„Ñ€Ð°
                        !allowedKeys.includes(e.key)
                    ) {
                        e.preventDefault();
                    }
                    // Страна выбрана, а номер ещё пуст: Backspace в пустом поле
                    // не вызывает onChange, поэтому ловим его здесь — сбрасываем
                    // страну и возвращаем «+ », как при стирании номера.
                    if (
                        e.key === 'Backspace' &&
                        e.target.value === "" &&
                        countryCode !== "Select Country"
                    ) {
                        e.preventDefault();
                        setCountryCode("Select Country");
                        setCountryData(undefined);
                        setPhoneNumber("+ ");
                    }
                    // Enter обрабатывает общий обработчик в AuthContainer.
                }}
                InputLabelProps={{
                    style: {color: '#B0CFFF'}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                }}
                inputProps={{
                    inputMode: 'numeric',     // ÐœÐ¾Ð±Ð¸Ð»ÑŒÐ½Ñ‹Ðµ ÐºÐ»Ð°Ð²Ð¸Ð°Ñ‚ÑƒÑ€Ñ‹ Ð¿Ð¾ÐºÐ°Ð·Ñ‹Ð²Ð°ÑŽÑ‚ Ñ‚Ð¾Ð»ÑŒÐºÐ¾ Ñ†Ð¸Ñ„Ñ€Ñ‹
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Ð¦Ð²ÐµÑ‚ Ñ‚ÐµÐºÑÑ‚Ð°
                        borderColor: '#66B2FF',   // Ð­Ñ‚Ð¾ Ð´Ð»Ñ ÐºÐ°ÑÑ‚Ð¾Ð¼Ð½Ñ‹Ñ… Ð±Ð¾Ñ€Ð´ÐµÑ€Ð¾Ð², ÑÐ¼. Ð½Ð¸Ð¶Ðµ
                        borderRadius: 15

                    },
                }}
                sx={{
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: '#3399FF',

                        },
                        '&:hover fieldset': {
                            borderColor: '#66B2FF',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#00BFFF',

                        },
                    },
                }}
                style={{
                    width: "100%",
                    background: "transparent",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>
        </>
    );
}


// Пароль двухэтапной проверки — последний шаг входа после кода.
export function PasswordInput({password, setPassword, hint, isWrong}) {
    const [isShown, setIsShown] = useState(false);
    return (
        <TextField
            className="auth-plain-field"
            id="two-step-password"
            name="password"
            type={isShown ? "text" : "password"}
            autoFocus
            error={isWrong}
            label="Password"
            variant="outlined"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            helperText={hint ? `Hint: ${hint}` : undefined}
            InputLabelProps={{
                style: {color: '#B0CFFF'},
            }}
            FormHelperTextProps={{
                style: {color: '#B0CFFF', overflowWrap: "anywhere"},
            }}
            inputProps={{
                maxLength: 128,
                autoCapitalize: 'none', spellCheck: false,
            }}
            InputProps={{
                endAdornment: (
                    <InputAdornment position="end">
                        <IconButton
                            edge="end"
                            aria-label={isShown ? "Hide password" : "Show password"}
                            // курсор остаётся в поле
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => setIsShown((shown) => !shown)}
                            style={{color: '#B0CFFF'}}
                        >
                            {isShown ? <VisibilityOffRoundedIcon/> : <VisibilityRoundedIcon/>}
                        </IconButton>
                    </InputAdornment>
                ),
            }}
        />
    );
}


export function FinishReg({
                              firstName,
                              setFirstName,
                              lastName,
                              setLastName,
                              email,
                              setEmail,
                              emailErr,
                              setEmailErr,
                              firstnameErr,
                              setFirstnameErr,
                              lastnameErr,
                              setLastnameErr,
                              isEmailRequiredByCfg
                          }) {
    return (
        <>
            <TextField
                className="auth-plain-field"
                id="first-name"
                error={Boolean(firstnameErr)}
                autoFocus
                label={!firstnameErr ? 'First name (required)' : firstnameErr}
                variant="outlined"
                autoComplete="off"
                value={firstName}
                onChange={(event) => {
                    // if (BANNED_EMOJIS.some(emoji => event.target.value.includes(emoji))) {
                    //     event.preventDefault();
                    // } else {
                    //     setFirstName(event.target.value);
                    // }
                    setFirstName(event.target.value);
                    if (event.target.value.length > 20) {
                        setFirstnameErr(`Your first name is too long (${event.target.value.length} of 20)`)
                    }
                    if (event.target.value.length > 2 && event.target.value.length < 21) {
                        setFirstnameErr(undefined)
                    }
                }}

                onBlur={(event) => {

                    if (event.target.value.length < 3) {
                        setFirstnameErr("Your first name is too short")
                    }
                    if (event.target.value.length > 2 && event.target.value.length < 21) {
                        setFirstnameErr(undefined)
                    }
                    if (event.target.value.length > 20) {
                        setFirstnameErr(`Your first name is too long (${event.target.value.length} of 20)`)
                    }
                    //
                    // if (!isValidName(event.target.value)) {
                    //     setFirstnameErr("You are not using real name")
                    // }
                    if (event.target.value === '') {
                        setFirstnameErr("First name field is mandatory")
                    }
                }}

                InputLabelProps={firstnameErr ? {
                    style: {color: 'yellow', fontWeight: "bold"}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                } : {
                    style: {color: '#B0CFFF'}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                }}
                inputProps={{
                    inputMode: 'text',
                    autoCapitalize: 'words', maxLength: 64,
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Ð¦Ð²ÐµÑ‚ Ñ‚ÐµÐºÑÑ‚Ð°
                        borderColor: '#66B2FF',   // Ð­Ñ‚Ð¾ Ð´Ð»Ñ ÐºÐ°ÑÑ‚Ð¾Ð¼Ð½Ñ‹Ñ… Ð±Ð¾Ñ€Ð´ÐµÑ€Ð¾Ð², ÑÐ¼. Ð½Ð¸Ð¶Ðµ
                        borderRadius: 15

                    },
                }}
                sx={firstnameErr ? {
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: 'red',

                        },
                        '&:hover fieldset': {
                            borderColor: 'red',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: 'red',

                        },
                    },
                } : {
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: '#3399FF',

                        },
                        '&:hover fieldset': {
                            borderColor: '#66B2FF',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#00BFFF',

                        },
                    },
                }}
                style={{
                    width: "100%",
                    background: "transparent",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>
            <br/>
            <TextField
                className="auth-plain-field"
                id="last-name"
                error={Boolean(lastnameErr)}
                label={!lastnameErr ? 'Last name' : lastnameErr}
                variant="outlined"
                autoComplete="off"
                value={lastName}
                onChange={(event) => {
                    // if (BANNED_EMOJIS.some(emoji => event.target.value.includes(emoji))) {
                    //     event.preventDefault();
                    // } else {
                    //     setLastName(event.target.value);
                    // }
                    setLastName(event.target.value);
                    if (event.target.value.length > 30) {
                        setLastnameErr(`Your last name is too long (${event.target.value.length} of 30)`)
                    }
                    if (event.target.value.length > 2 && event.target.value.length < 31) {
                        setLastnameErr(undefined)
                    }

                }}

                onBlur={(event) => {

                    if (event.target.value.length < 3) {
                        setLastnameErr("Your last name is too short")
                    }
                    if (event.target.value.length > 2 && event.target.value.length < 31) {
                        setLastnameErr(undefined)
                    }
                    if (event.target.value.length > 30) {
                        setLastnameErr(`Your last name is too long (${event.target.value.length} of 30)`)
                    }
                    if (event.target.value === '') {
                        setLastnameErr(undefined);
                        setLastName(undefined);
                    }
                    // if (!isValidName(event.target.value)) {
                    //     setLastnameErr("You are not using real surname")
                    // }
                }}


                InputLabelProps={{
                    style: {color: '#B0CFFF'}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                }}
                inputProps={{
                    inputMode: 'text',
                    autoCapitalize: 'words', maxLength: 64,
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Ð¦Ð²ÐµÑ‚ Ñ‚ÐµÐºÑÑ‚Ð°
                        borderColor: '#66B2FF',   // Ð­Ñ‚Ð¾ Ð´Ð»Ñ ÐºÐ°ÑÑ‚Ð¾Ð¼Ð½Ñ‹Ñ… Ð±Ð¾Ñ€Ð´ÐµÑ€Ð¾Ð², ÑÐ¼. Ð½Ð¸Ð¶Ðµ
                        borderRadius: 15

                    },
                }}
                sx={{
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: '#3399FF',

                        },
                        '&:hover fieldset': {
                            borderColor: '#66B2FF',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#00BFFF',

                        },
                    },
                }}
                style={{
                    width: "100%",
                    background: "transparent",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>


            <br/>
            <TextField
                className="auth-plain-field"
                id="email"
                error={Boolean(emailErr)}
                label={!emailErr ? isEmailRequiredByCfg ? 'Valid email (required)' : 'Valid email' : emailErr}
                variant="outlined"
                autoComplete="off"
                value={email}
                onChange={(event) => {
                    setEmail(event.target.value);
                }}
                onBlur={(event) => {
                    if (event.target.value === '' && isEmailRequiredByCfg) {
                        setEmailErr("Email field is mandatory");
                    }
                    if (!validateEmail(event.target.value) && event.target.value !== '') {
                        setEmailErr("Email is invalid");
                    }
                    if (validateEmail(event.target.value)) {
                        setEmailErr(undefined);
                    }
                }}


                InputLabelProps={emailErr ? {
                    style: {color: 'yellow', fontWeight: "bold"}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                } : {
                    style: {color: '#B0CFFF'}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                }}
                inputProps={{
                    inputMode: 'email',
                    type: 'email', autoCapitalize: 'none', spellCheck: false,
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Ð¦Ð²ÐµÑ‚ Ñ‚ÐµÐºÑÑ‚Ð°
                        borderColor: '#66B2FF',   // Ð­Ñ‚Ð¾ Ð´Ð»Ñ ÐºÐ°ÑÑ‚Ð¾Ð¼Ð½Ñ‹Ñ… Ð±Ð¾Ñ€Ð´ÐµÑ€Ð¾Ð², ÑÐ¼. Ð½Ð¸Ð¶Ðµ
                        borderRadius: 15

                    },
                }}
                sx={emailErr ? {
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: 'red',

                        },
                        '&:hover fieldset': {
                            borderColor: 'red',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: 'red',

                        },
                    },
                } : {
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: '#3399FF',

                        },
                        '&:hover fieldset': {
                            borderColor: '#66B2FF',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#00BFFF',

                        },
                    },
                }}
                style={{
                    width: "100%",
                    background: "transparent",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>
        </>
    )
}


export function FinishRegVerifyEmail(
    {    RegEmailCode,
    setRegEmailCode,
    RegEmailCodeErr,
    setRegEmailCodeErr,
    RegVerifyEmailCodeLength}
) {
    return (
        <>
            <TextField
                className="auth-plain-field"
                id="email-code"
                error={Boolean(RegEmailCodeErr)}
                autoFocus
                label={RegEmailCodeErr ? RegEmailCodeErr : 'Code from email'}
                variant="outlined"
                autoComplete="off"
                value={RegEmailCode}
                onChange={(event) => {
                    // как код из СМС: только цифры и не длиннее кода
                    handleVerificationCodeChange(event, RegVerifyEmailCodeLength, setRegEmailCode);
                    setRegEmailCodeErr(undefined);
                }}
                onKeyDown={(e) => {
                    const allowedKeys = [
                        'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Ctrl&V', 'Enter'
                    ];
                    if (
                        // Сочетания (Ctrl/Cmd+A, C, V, X, Z) не трогаем.
                        !e.ctrlKey && !e.metaKey &&
                        !/[0-9]/.test(e.key) &&      // Ð½Ðµ Ñ†Ð¸Ñ„Ñ€Ð°
                        !allowedKeys.includes(e.key)
                    ) {
                        e.preventDefault();
                    }
                }}
                onBlur={(event) => {

                    if (event.target.value.length < RegVerifyEmailCodeLength + 1) {
                        setRegEmailCodeErr(undefined)
                    }
                    if (event.target.value.length > RegVerifyEmailCodeLength + 1) {
                        setRegEmailCodeErr(`Code is too long (${event.target.value.length} of ${RegVerifyEmailCodeLength})`)
                    }
                    if (event.target.value === '') {
                        setRegEmailCodeErr("This field is mandatory")
                    }
                }}

                InputLabelProps={RegEmailCodeErr ? {
                    style: {color: 'yellow', fontWeight: "bold"}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                } : {
                    style: {color: '#B0CFFF'}, // Ð¦Ð²ÐµÑ‚ Ð»ÐµÐ¹Ð±Ð»Ð°
                }}
                inputProps={{
                    inputMode: 'numeric',     // ÐœÐ¾Ð±Ð¸Ð»ÑŒÐ½Ñ‹Ðµ ÐºÐ»Ð°Ð²Ð¸Ð°Ñ‚ÑƒÑ€Ñ‹ Ð¿Ð¾ÐºÐ°Ð·Ñ‹Ð²Ð°ÑŽÑ‚ Ñ‚Ð¾Ð»ÑŒÐºÐ¾ Ñ†Ð¸Ñ„Ñ€Ñ‹
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Ð¦Ð²ÐµÑ‚ Ñ‚ÐµÐºÑÑ‚Ð°
                        borderColor: '#66B2FF',   // Ð­Ñ‚Ð¾ Ð´Ð»Ñ ÐºÐ°ÑÑ‚Ð¾Ð¼Ð½Ñ‹Ñ… Ð±Ð¾Ñ€Ð´ÐµÑ€Ð¾Ð², ÑÐ¼. Ð½Ð¸Ð¶Ðµ
                        borderRadius: 15

                    },
                }}
                sx={RegEmailCodeErr ? {
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: 'red',

                        },
                        '&:hover fieldset': {
                            borderColor: 'red',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: 'red',

                        },
                    },
                } : {
                    '& .MuiOutlinedInput-root': {
                        '& fieldset': {
                            borderColor: '#3399FF',

                        },
                        '&:hover fieldset': {
                            borderColor: '#66B2FF',

                        },
                        '&.Mui-focused fieldset': {
                            borderColor: '#00BFFF',

                        },
                    },
                }}
                style={{
                    width: "100%",
                    background: "transparent",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>
        </>
    )
}
