import React, {forwardRef} from 'react';
import MainContainer from "../MainContainer";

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
    if (rawValue.length === 0) {
        setCountryCode("Select Country");
        setCountryData(undefined);
        setPhoneNumber("+ ");
    }

    // Если страна не выбрана — ищем по коду
    if (countryCode === "Select Country") {
        foundCountry = countryCodes.find(({code}) => value.startsWith(code));
        if (foundCountry) {
            setCountryCode(foundCountry.code);
            setCountryData(foundCountry);
            value = value.slice(foundCountry.code.length);
        }
    } else {
        // Страна выбрана вручную
        if (!countryData) {
            foundCountry = countryCodes.find(
                ({code, country}) => countryCode === code || countryCode.startsWith(country)
            );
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


export function handleVerificationCodeChange(event, VerificationCodeMaxLen, setVerificationCode) {
    if (event.target.value.length <= VerificationCodeMaxLen) {
        setVerificationCode(event.target.value);
    }
}


export async function handleSubmitLogin({
                                            event,
                                            countryData,
                                            setLoginSubmitValue,
                                            phoneNumber,
                                            checkNumberValidity,
                                            encrypt,
                                            loadKey,
                                            decrypt,
                                            KEYS,
                                            setEnterVerifyCode,
                                            setVerificationEmailAddr,
                                            setVerificationCodeMaxLen,
                                            countryCode,
                                            setCountryData,
                                            countryCodes
                                        }, socketRef) {
    event.target.loading = true;
    event.preventDefault();
    let C_DATA = undefined;
    if (!countryData) {
        if (countryCode !== "Select Country") {
            console.log(countryCode)
            let foundCountry = countryCodes.find(({code}) => countryCode.startsWith(code));
            console.warn(foundCountry)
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
    if (C_DATA) {
        if (C_DATA['iso'] !== 'FV' && !checkNumberValidity(C_DATA['code'] + phoneNumber, C_DATA['country'])) {

            setLoginSubmitValue("INVALID_PHONE");
            return;
        }
        socketRef.current.send(await encrypt(
            JSON.stringify({type: "server_auth", phone_number: C_DATA['code'] + phoneNumber.replace(" ", ""), device_platform: "web", device_desc: localStorage.getItem("DEVICE_DESC"), device_model: localStorage.getItem("DEVICE_VERSION")}),
            await loadKey()
        ));
    } else {
        if (countryData['iso'] !== 'FV' && !checkNumberValidity(countryData['code'] + phoneNumber, countryData['country'])) {
            setLoginSubmitValue("INVALID_PHONE");
            return;
        }
        socketRef.current.send(await encrypt(
            JSON.stringify({type: "server_auth", phone_number: countryData['code'] + phoneNumber.replace(" ", ""), device_platform: "web", device_desc: localStorage.getItem("DEVICE_DESC"), device_model: localStorage.getItem("DEVICE_VERSION")}),
            await loadKey()
        ));
    }


    socketRef.current.onmessage = async (event) => {
        const arrayBuffer = await event.data.arrayBuffer();
        const encryptedData = new Uint8Array(arrayBuffer);
        let decrypted = await decrypt(encryptedData, KEYS['key']);
        try {
            decrypted = JSON.parse(decrypted);
            if (decrypted['is_ok']) {
                console.log(decrypted);
                localStorage.setItem("DC1-DEVICE-TOKEN", decrypted['token']);
                localStorage.setItem("DC1-AUTH-MODE", decrypted['auth_mode'])
                socketRef.current.send(await encrypt(
                    JSON.stringify({type: "auth", token: localStorage.getItem("DC1-DEVICE-TOKEN")}),
                    await loadKey()
                ));


                socketRef.current.onmessage = async (event) => {
                    const arrayBuffer = await event.data.arrayBuffer();
                    const encryptedData = new Uint8Array(arrayBuffer);
                    let decrypted = await decrypt(encryptedData, KEYS['key']);
                    console.warn(decrypted)
                    try {
                        decrypted = JSON.parse(decrypted);
                        if (decrypted['is_ok']) {
                            if (decrypted['code_type'] === "sms") {
                                setEnterVerifyCode("sms");
                            } else if (decrypted['code_type'] === "email") {
                                setEnterVerifyCode("email");
                                setVerificationEmailAddr(decrypted['email_addr']);
                            }
                            setVerificationCodeMaxLen(decrypted['digits_length']);
                        }

                    } catch (e) {
                        console.error(e);
                        socketRef.current.close();
                    }


                };
            }

        } catch (e) {
            console.error(e);
            socketRef.current.close();
        }
    };
}


export async function handleSubmitVerifyCode({
                                                 event,
                                                 VerificationCode,
                                                 VerificationCodeMaxLen,
                                                 encrypt,
                                                 loadKey,
                                                 decrypt,
                                                 KEYS,
                                                 setLoginSubmitValue,
                                                 setEnterProfileData,
                                                 setIsEmailRequiredByCfg
                                             }, socketRef) {
    event.preventDefault();
    if (VerificationCode.length === VerificationCodeMaxLen) {


        socketRef.current.send(await encrypt(
            JSON.stringify({
                type: "auth2",
                code: VerificationCode,
                token: localStorage.getItem("DC1-DEVICE-TOKEN")
            }),
            await loadKey()
        ));


        socketRef.current.onmessage = async (event) => {
            const arrayBuffer = await event.data.arrayBuffer();
            const encryptedData = new Uint8Array(arrayBuffer);
            let decrypted = await decrypt(encryptedData, KEYS['key']);
            console.error(decrypted)
            try {
                decrypted = JSON.parse(decrypted);
                if (decrypted['is_ok']) {
                    if (localStorage.getItem("DC1-AUTH-MODE") === "login") {
                        localStorage.setItem("DC1-USR-ACC", JSON.stringify(decrypted['user']));
                        localStorage.removeItem("DC1-AUTH-MODE");
                        document.location.reload();
                    } else if (localStorage.getItem("DC1-AUTH-MODE") === "registration") {
                        if (decrypted['data_needed']) {
                            setEnterProfileData(true);
                            setIsEmailRequiredByCfg(decrypted['email_required']);
                        }
                    } else {
                        alert("Error. Config mismatch");
                    }
                } else {
                    setLoginSubmitValue("CODE_IS_INVALID");
                }

            } catch (e) {
                console.error(e);
                socketRef.current.close();
            }


        };

    } else {
        setLoginSubmitValue("CODE_TOO_SHORT");

    }
}


export async function handleSubmitProfileData({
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
                                                  KEYS
                                              }, ref) {
    if (isEmailRequiredByCfg && email === "") {
        setLoginSubmitValue("EMAIL_REQUIRED");
        return;
    }

    if (firstName === "") {
        setLoginSubmitValue("FIRST_NAME_REQUIRED");
        return;
    }

    ref.current.send(await encrypt(
        JSON.stringify({
            type: "reg_complete",
            first_name: firstName,
            last_name: lastName,
            email: email,
            token: localStorage.getItem("DC1-DEVICE-TOKEN")
        }),
        await loadKey()
    ));


    ref.current.onmessage = async (event) => {
        const arrayBuffer = await event.data.arrayBuffer();
        const encryptedData = new Uint8Array(arrayBuffer);
        let decrypted = await decrypt(encryptedData, KEYS['key']);
        console.error(decrypted)
        try {
            decrypted = JSON.parse(decrypted);
            if (decrypted['is_ok']) {
                if (decrypted['action'] === "verify_email") {
                    setRegVerifyEmailCodeLength(decrypted['digits_length']);
                    setIsRegVerifyEmail(true);
                }
            } else {
                setLoginSubmitValue("UNKNOWN_ERROR");
            }

        } catch (e) {
            console.error(e);
            ref.current.close();
        }


    };

}


export async function handleSubmitVerifyEmailCode({
                                                      RegEmailCode,
                                                      RegVerifyEmailCodeLength,
                                                      setRegEmailCodeErr,
                                                      encrypt,
                                                      loadKey,
                                                      decrypt,
                                                      KEYS,
                                                      setLoginSubmitValue
                                                  }, ref) {
    if (RegEmailCode.length !== RegVerifyEmailCodeLength) {
        setRegEmailCodeErr("INVALID_CODE_LENGTH");
        return;
    }
    ref.current.send(await encrypt(
        JSON.stringify({
            type: "reg_verify_email",
            code: parseInt(RegEmailCode),
            token: localStorage.getItem("DC1-DEVICE-TOKEN")
        }),
        await loadKey()
    ));

    ref.current.onmessage = async (event) => {
        const arrayBuffer = await event.data.arrayBuffer();
        const encryptedData = new Uint8Array(arrayBuffer);
        let decrypted = await decrypt(encryptedData, KEYS['key']);
        console.error(decrypted)
        try {
            decrypted = JSON.parse(decrypted);
            if (decrypted['is_ok']) {
                localStorage.setItem("DC1-USR-ACC", JSON.stringify(decrypted['user']));
                localStorage.removeItem("DC1-AUTH-MODE");
                return <MainContainer/>;

            } else {
                setLoginSubmitValue("CODE_IS_INVALID");
            }

        } catch (e) {
            console.error(e);
            ref.current.close();
        }


    };

}