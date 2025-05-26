import React, {forwardRef} from 'react';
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
    const value = event.target.value.replace(/\s+/g, '');
    let foundCountry = null;

    // Если не выбрана страна — пробуем найти по номеру
    if (countryCode === "Select Country") {
        foundCountry = countryCodes.find(({ code }) => value.startsWith(code));
    } else {
        // Иначе ищем по названию страны
        foundCountry = countryCodes.find(({ country }) => countryCode.startsWith(country));
    }

    // Устанавливаем countryData, если еще не установлено
    if (!countryData && countryCode !== "Select Country") {
        const codeMatch = countryCodes.find(({ code }) => countryCode.startsWith(code));
        if (codeMatch) {
            setCountryData(codeMatch);
            countryData = codeMatch;
        }
    }

    // Обработка номера телефона
    try {
        if (countryData) {
            if (countryData.iso === "FV") {
                setPhoneNumber(formatPhoneNumber(value, countryData.iso));
            } else {
                setPhoneNumber(
                    formatPhoneNumber(value, countryData.iso)?.slice(countryData.code.length) || value
                );
            }
        } else if (foundCountry) {
            if (foundCountry.iso === "FV") {
                setPhoneNumber(formatPhoneNumber(value, foundCountry.iso));
            } else {
                setPhoneNumber(
                    formatPhoneNumber(value, foundCountry.iso)?.slice(foundCountry.code.length) || value
                );
            }
        } else {
            if (value.startsWith('+')) {
                setPhoneNumber('+ ' + value.replace('+', ''));
            } else {
                setPhoneNumber(value);
            }
        }
    } catch (e) {
        setPhoneNumber(value);
    }

    // Обработка установки кода страны, если найдена
    if (foundCountry && value.length > foundCountry.code.length) {
        if (countryCode === "Select Country") {
            setCountryCode(foundCountry.code);
            setCountryData(foundCountry);
            try {
                setPhoneNumber(formatPhoneNumber(value.slice(foundCountry.code.length), foundCountry.iso));
            } catch (e) {
                setPhoneNumber(value.slice(foundCountry.code.length));
            }
        } else {
            // Страна выбрана вручную — сбрасываем, если код не соответствует
            setCountryCode("Select Country");
            setCountryData(undefined);
        }
    } else if (value.length === 0) {
        // Очистка
        setCountryData(undefined);
        setCountryCode("Select Country");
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
            JSON.stringify({type: "server_auth", phone_number: C_DATA['code'] + phoneNumber.replace(" ", "")}),
            await loadKey()
        ));
    } else {
        if (countryData['iso'] !== 'FV' && !checkNumberValidity(countryData['code'] + phoneNumber, countryData['country'])) {
            setLoginSubmitValue("INVALID_PHONE");
            return;
        }
        socketRef.current.send(await encrypt(
            JSON.stringify({type: "server_auth", phone_number: countryData['code'] + phoneNumber.replace(" ", "")}),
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
                                                 setLoginSubmitValue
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
            console.warn(decrypted)
            try {
                decrypted = JSON.parse(decrypted);
                if (decrypted['is_ok']) {
                    alert("logged in");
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


