import {Img} from "../../utils/ImageMgr";
import {Button, MenuItem, Paper, Select, TextField} from '@mui/material';
import SimCardIcon from '@mui/icons-material/SimCard';
import {countryCodes} from "../../utils/CountryCodes";
import * as Flags from 'country-flag-icons/string/3x2';
import {forwardRef, useRef, useState} from "react";
import {formatPhoneNumber, checkNumberValidity} from "../../utils/PhoneNumber";
import {
    handlePhoneChange,
    handleVerificationCodeChange,
    handleSubmitLogin,
    handleSubmitVerifyCode,
    validateEmail,
    isValidName,
    handleSubmitProfileData,
    handleSubmitVerifyEmailCode
} from "./workers";
import {encrypt, loadKey, decrypt} from '../FGProto';

export const BANNED_EMOJIS = [
    "💣", "🧨", "🔪", "🪓", "⚔️", "🔫", "🩸", "☠️", "🕱", "⚰️", "🪦",
    "🖕", "👊", "🫵",
    "🍆", "🍑", "💦", "👅", "👉", "👌", "🔞", "👙", "👠",
    "🐒", "🦍", "🐗",
    "🤡", "😈", "👿", "👹", "👺", "🤬",
    "🏴", "🏴‍☠️"
];


export default function AuthContainer(props, ref) {
    const FastgramLogo = useRef(null);
    const [loginSubmitValue, setLoginSubmitValue] = useState("SUBMIT");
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
    const KEYS = props.KEYS;

    return (
        <>
            <div id="auth-container">
                <AuthHat/>
                {
                    !isRegVerifyEmail ? (
                        !EnterProfileData ? (
                            <ForwardedAuthForm
                                EnterVerifyCode={EnterVerifyCode}
                                countryCode={countryCode}
                                setCountryCode={setCountryCode}
                                phoneNumber={phoneNumber}
                                setPhoneNumber={setPhoneNumber}
                                formatPhoneNumber={formatPhoneNumber}
                                setCountryData={setCountryData}
                                countryCodes={countryCodes}
                                countryData={countryData}
                                VerificationCode={VerificationCode}
                                verificationEmailAddr={verificationEmailAddr}
                                VerificationCodeMaxLen={VerificationCodeMaxLen}
                                setVerificationCode={setVerificationCode}
                                phoneInputRef={phoneInputRef}
                                KEYS={KEYS}
                                setLoginSubmitValue={setLoginSubmitValue}
                                setEnterVerifyCode={setEnterVerifyCode}
                                setVerificationEmailAddr={setVerificationEmailAddr}
                                setVerificationCodeMaxLen={setVerificationCodeMaxLen}
                                ref={ref}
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


                <ForwardedSubmitBtn
                    ref={ref}
                    EnterVerifyCode={EnterVerifyCode}
                    loginSubmitValue={loginSubmitValue}
                    countryData={countryData}
                    phoneNumber={phoneNumber}
                    checkNumberValidity={checkNumberValidity}
                    encrypt={encrypt}
                    loadKey={loadKey}
                    decrypt={decrypt}
                    KEYS={KEYS}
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


                />
            </div>
        </>
    );
}


export function AuthHat() {
    return (
        <>
            <Img
                src={
                    document.location.protocol + "//" + document.location.hostname + ":" + document.location.port + "/logo.ico"}
                alt='FastgramLogo' id='fastgram-logo'
                style={{width: "200px", height: "200px"}}/>
            <span id='auth-title'>Fastgram</span>
            <br/>
            <span id='auth-action-hint'>Please, authorize to continue</span>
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
        KEYS,
        setLoginSubmitValue,
        setEnterVerifyCode,
        setVerificationEmailAddr,
        setVerificationCodeMaxLen
    }, ref
) {
    return (
        <>

            <Paper
                component="form"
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
                            phoneInputRef={phoneInputRef}
                        />
                        <ForwardedPhoneInput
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
                            KEYS={KEYS}
                            setLoginSubmitValue={setLoginSubmitValue}
                            setEnterVerifyCode={setEnterVerifyCode}
                            setVerificationEmailAddr={setVerificationEmailAddr}
                            setVerificationCodeMaxLen={setVerificationCodeMaxLen}
                            ref={ref}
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
        EnterVerifyCode,
        loginSubmitValue,
        countryData,
        phoneNumber,
        checkNumberValidity,
        encrypt,
        loadKey,
        decrypt,
        KEYS,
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
        setRegEmailCodeErr
    },
    ref
) {
    return (
        <>
            <br/>
            <Button
                size="large"
                loadingPosition="start"
                variant="contained"
                disableElevation

                onClick={!isRegVerifyEmail ? !EnterProfileData ? !EnterVerifyCode
                    ? (event) => {
                        handleSubmitLogin({
                            event,
                            VerificationCode,
                            VerificationCodeMaxLen,
                            encrypt,
                            loadKey,
                            decrypt,
                            KEYS,
                            setLoginSubmitValue,
                            countryData,
                            phoneNumber,
                            checkNumberValidity,
                            setEnterVerifyCode,
                            setVerificationEmailAddr,
                            setVerificationCodeMaxLen,
                            countryCode,
                            setCountryData,
                            countryCodes
                        }, ref)
                    }
                    : (event) => {
                        handleSubmitVerifyCode({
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
                        }, ref)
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
                        KEYS,
                    }, ref)
                } : (event) => {
                    handleSubmitVerifyEmailCode(
                        {
                            RegEmailCode,
                            RegVerifyEmailCodeLength,
                            setRegEmailCodeErr, encrypt,
                            loadKey,
                            decrypt,
                            KEYS,
                            setLoginSubmitValue
                        }, ref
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


export function CountryList(
    {
        countryCode,
        setCountryCode,
        phoneInputRef,
    }
) {
    return (
        <>
            <Select
                labelId="country-code"
                id="country-code"
                value={countryCode}
                onChange={(event) => {
                    setCountryCode(event.target.value);
                    setTimeout(() => {
                        phoneInputRef?.current?.focus();
                    }, 0);
                }}
                label="Country code"

                style={{
                    minWidth: 'fit-width',
                    display: 'inline-block',
                    width: 'fit-width',
                    background: "#4b4b4b",
                    color: "#B0CFFF",
                    borderRadius: 15,
                }}
            >
                <MenuItem value="Select Country" disabled>
                    Select country
                </MenuItem>
                {countryCodes.map((country) => {
                    return (<MenuItem value={country['code']}>
                        {country['iso'] !== "FV" ? <span
                            style={{width: 24, height: 16, display: 'inline-block'}}
                            dangerouslySetInnerHTML={{__html: Flags[country['iso']]}}
                        /> : <SimCardIcon/>}


                        <span style={{marginLeft: "5%"}}>{country['country']} ({country['code']})</span>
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
                id="verify-code"
                label={EnterVerifyCode === "sms" ? `Code from SMS (${VerificationCodeMaxLen} digits)` : `Code from [${verificationEmailAddr}] (${VerificationCodeMaxLen} digits)`}
                variant="outlined"
                autoComplete="off"
                value={VerificationCode}
                onChange={(event) => handleVerificationCodeChange(event, VerificationCodeMaxLen, setVerificationCode)}

                onKeyDown={(e) => {
                    const allowedKeys = [
                        'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Ctrl&V'
                    ];
                    if (
                        !/[0-9]/.test(e.key) &&      // не цифра
                        !allowedKeys.includes(e.key)
                    ) {
                        e.preventDefault();
                    }
                }}
                InputLabelProps={{
                    style: {color: '#B0CFFF'}, // Цвет лейбла
                }}
                inputProps={{
                    inputMode: 'numeric',     // Мобильные клавиатуры показывают только цифры
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Цвет текста
                        borderColor: '#66B2FF',   // Это для кастомных бордеров, см. ниже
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
                    // background: "#d8d9d8",
                    background: "#4b4b4b",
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
                               KEYS,
                               setLoginSubmitValue,
                               setEnterVerifyCode,
                               setVerificationEmailAddr,
                               setVerificationCodeMaxLen
                           }, ref) {
    return (
        <>
            <TextField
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
                        !/[0-9]/.test(e.key) &&      // не цифра
                        !allowedKeys.includes(e.key)
                    ) {
                        e.preventDefault();
                    }
                    if (e.key === 'Enter') {
                        handleSubmitLogin({
                            VerificationCode,
                            VerificationCodeMaxLen,
                            encrypt,
                            loadKey,
                            decrypt,
                            KEYS,
                            setLoginSubmitValue,
                            countryData,
                            phoneNumber,
                            checkNumberValidity,
                            setEnterVerifyCode,
                            setVerificationEmailAddr,
                            setVerificationCodeMaxLen,
                            countryCode,
                            setCountryData,
                            countryCodes
                        }, ref)

                    }
                }}
                InputLabelProps={{
                    style: {color: '#B0CFFF'}, // Цвет лейбла
                }}
                inputProps={{
                    inputMode: 'numeric',     // Мобильные клавиатуры показывают только цифры
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Цвет текста
                        borderColor: '#66B2FF',   // Это для кастомных бордеров, см. ниже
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
                    // background: "#d8d9d8",
                    background: "#4b4b4b",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>
        </>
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
                id="first-name"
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
                    style: {color: 'yellow', fontWeight: "bold"}, // Цвет лейбла
                } : {
                    style: {color: '#B0CFFF'}, // Цвет лейбла
                }}
                inputProps={{
                    inputMode: 'numeric',     // Мобильные клавиатуры показывают только цифры
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Цвет текста
                        borderColor: '#66B2FF',   // Это для кастомных бордеров, см. ниже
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
                    // background: "#d8d9d8",
                    background: "#4b4b4b",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>
            <br/>
            <TextField
                id="last-name"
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
                    style: {color: '#B0CFFF'}, // Цвет лейбла
                }}
                inputProps={{
                    inputMode: 'numeric',     // Мобильные клавиатуры показывают только цифры
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Цвет текста
                        borderColor: '#66B2FF',   // Это для кастомных бордеров, см. ниже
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
                    // background: "#d8d9d8",
                    background: "#4b4b4b",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>


            <br/>
            <TextField
                id="email"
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
                    style: {color: 'yellow', fontWeight: "bold"}, // Цвет лейбла
                } : {
                    style: {color: '#B0CFFF'}, // Цвет лейбла
                }}
                inputProps={{
                    inputMode: 'numeric',     // Мобильные клавиатуры показывают только цифры
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Цвет текста
                        borderColor: '#66B2FF',   // Это для кастомных бордеров, см. ниже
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
                    // background: "#d8d9d8",
                    background: "#4b4b4b",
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
                id="email-code"
                label={RegEmailCodeErr ? RegEmailCodeErr : 'Code from email'}
                variant="outlined"
                autoComplete="off"
                value={RegEmailCode}
                onChange={(event) => {
                    setRegEmailCode(event.target.value);
                    if (event.target.value.length > RegVerifyEmailCodeLength) {
                        setRegEmailCodeErr(`Code is too long (${event.target.value.length} of ${RegVerifyEmailCodeLength})`)
                    }
                    if (event.target.value.length < RegVerifyEmailCodeLength + 1) {
                        setRegEmailCodeErr(undefined)
                    }
                }}
                onKeyDown={(e) => {
                    const allowedKeys = [
                        'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Ctrl&V'
                    ];
                    if (
                        !/[0-9]/.test(e.key) &&      // не цифра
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
                    style: {color: 'yellow', fontWeight: "bold"}, // Цвет лейбла
                } : {
                    style: {color: '#B0CFFF'}, // Цвет лейбла
                }}
                inputProps={{
                    inputMode: 'numeric',     // Мобильные клавиатуры показывают только цифры
                    pattern: '[0-9]*',        // HTML pattern
                }}
                InputProps={{
                    style: {
                        color: '#FFFFFF',         // Цвет текста
                        borderColor: '#66B2FF',   // Это для кастомных бордеров, см. ниже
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
                    // background: "#d8d9d8",
                    background: "#4b4b4b",
                    borderRadius: 15,
                    marginLeft: "2%",
                    marginRight: "0"
                }}
            ></TextField>
        </>
    )
}


export const ForwardedAuthContainer = forwardRef(AuthContainer);
export const ForwardedSubmitBtn = forwardRef(SubmitBtn);
export const ForwardedPhoneInput = forwardRef(PhoneInput);
export const ForwardedAuthForm = forwardRef(AuthForm);