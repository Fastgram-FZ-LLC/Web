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
        foundCountry = countryCodes.find(({ code }) => value.startsWith(code));
        if (foundCountry) {
            setCountryCode(foundCountry.code);
            setCountryData(foundCountry);
            value = value.slice(foundCountry.code.length);
        }
    } else {
        // Страна выбрана вручную
        if (!countryData) {
            foundCountry = countryCodes.find(
                ({ code, country }) => countryCode === code || countryCode.startsWith(country)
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


