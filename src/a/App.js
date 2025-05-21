import {decrypt, encrypt, handshake} from "./FGProto";
import {useEffect, useRef, useState} from "react";
import ServerError from "../system-pages/ServerError";
import {log} from "../utils/Loggers";
import {Img} from "../utils/ImageMgr";
import "./css/auth.css";
import {Button, MenuItem, Paper, Select, TextField} from '@mui/material';
import {countryCodes} from "../utils/CountryCodes";
import * as Flags from 'country-flag-icons/string/3x2';
import {PhoneNumberFormat, PhoneNumberUtil} from 'google-libphonenumber';
import SimCardIcon from '@mui/icons-material/SimCard';

const phoneUtil = PhoneNumberUtil.getInstance();

const formatPhoneNumber = (input, region) => {
    if (region !== "FV") {
        try {
            const number = phoneUtil.parseAndKeepRawInput(input, region);
            // if (!phoneUtil.isValidNumber(number)) return 'Неверный номер';

            return phoneUtil.format(number, PhoneNumberFormat.INTERNATIONAL);
        } catch (e) {
            return undefined;
            // return 'Ошибка: ' + e.message;
        }
    } else {
        const digits = input.replace(/\D/g, "");
        if (digits.length === 8) {
            return digits.replace(/(\d{4})(\d{4})/, "$1 $2"); // 12345678 → 1234 5678
        } else if (digits.length === 7) {
            return digits.replace(/(\d{3})(\d{4})/, "$1 $2"); // 1234567 → 123 4567
        } else {
            return digits; // Возвращает как есть, ничего не теряет
        }
    }

};

export default function App_a() {
    const socketRef = useRef(null);
    const [isConnected, setIsConnected] = useState(true);
    const [newMessageFromServer, setNewMessageFromServer] = useState(undefined);
    const [hasTriedConnecting, setHasTriedConnecting] = useState(false);
    const FastgramLogo = useRef(null);
    const [countryCode, setCountryCode] = useState("Select Country");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [countryData, setCountryData] = useState(undefined);


    const handlePhoneChange = (event) => {
        const value = event.target.value.replace(/\s+/g, '');
        let foundCountry;
        if (countryCode === "Select Country") {
            foundCountry = countryCodes.find(({code}) => value.startsWith(code));

        } else {
            foundCountry = countryCodes.find(({country}) => countryCode.startsWith(country));

        }
        console.log(foundCountry);
        try {
            if (countryData) {
                if (countryData.iso === "FV") {
                    setPhoneNumber(formatPhoneNumber(value, countryData.iso))
                }
                else {
                    setPhoneNumber(formatPhoneNumber(value, countryData.iso).slice(countryData.code.length));

                }
            } else {
                if (value.split("+").length === 2) {
                    setPhoneNumber("+ " + value.replace("+", ''))

                } else {
                    setPhoneNumber(value)
                }
            }
        } catch (e) {
            setPhoneNumber(value);
            console.log(e)
        }

        // Проверяем, начинается ли ввод с какого-то из кодов
        if (foundCountry && value.length - foundCountry.code.length > 0) {
            if (foundCountry && countryCode === "Select Country") {
                setCountryCode(foundCountry.code);
                // Можно убрать код из поля номера, если хочешь
                console.log(value.slice(foundCountry.code.length))
                setCountryData(foundCountry);
                try {
                    setPhoneNumber(formatPhoneNumber(value.slice(foundCountry.code.length), foundCountry.iso));

                } catch (e) {
                    setPhoneNumber(value.slice(foundCountry.code.length));
                    console.log(e)
                }
            } else {
                // Можно сбрасывать код, если не найден или оставить как есть
                setCountryCode("Select Country");
                setCountryData(undefined);

            }
        } else if (value.length === 0) {
            setCountryData(undefined);
            setCountryCode("Select Country");
            setPhoneNumber("+ ");

        }


    };

    if (!navigator.onLine) {
        setIsConnected(false);
    }

    const connect = async (isUnmounted) => {
        if (isUnmounted) return;

        log("Attempting to connect to DC1...");
        socketRef.current = new WebSocket('wss://192.168.0.203:8000/apiws');

        socketRef.current.onopen = async () => {
            log('Connected to DC1. Doing handshake.');
            try {
                const KEYS = await handshake(socketRef.current);
                localStorage.setItem("DC1_SRV_KEYS", KEYS);
                log('Handshake done.');

                const encryptedBytes = await encrypt(
                    JSON.stringify({type: "echo", message: "TEST_MSG_FGPROTO_WORKS"}),
                    KEYS['key']
                );

                socketRef.current.send(encryptedBytes);
                socketRef.current.onmessage = async (event) => {
                    const arrayBuffer = await event.data.arrayBuffer();
                    const encryptedData = new Uint8Array(arrayBuffer);
                    const decrypted = await decrypt(encryptedData, KEYS['key']);
                    try {
                        setNewMessageFromServer(JSON.parse(decrypted));
                    } catch (e) {
                        console.error(e);
                        socketRef.current.close();
                    }
                };

                setIsConnected(true);
            } catch (err) {
                console.error('Handshake failed:', err);
                socketRef.current.close(); // закрываем соединение при неудаче
            }
        };

        socketRef.current.onerror = (error) => {
            console.error('WebSocket error:', error);
        };

        socketRef.current.onclose = () => {
            log('Connection closed. Retrying in 3 seconds...');
            setIsConnected(false);
            if (!isUnmounted) {
                setTimeout(connect, 3000); // попытка переподключения через 3 секунды
            }
        };
    };

    useEffect(() => {
        // setInterval(engine, 1000); // to ban devtools

        let isUnmounted = false;

        connect(isUnmounted);
        setHasTriedConnecting(true);

        return () => {
            isUnmounted = true;
            if (socketRef.current) {
                socketRef.current.close();
            }
        };
    }, []);


    if (!isConnected && hasTriedConnecting) {
        return <ServerError c={connect}/>; // показываем ошибку до тех пор, пока не соединится
    }

    if (localStorage.getItem("DC1_AUTH_KEY")) {
        return <>{newMessageFromServer ? newMessageFromServer['message'] : "null"}</>;
    } else {
        document.body.style.background = "#002743"
        return (
            <>
                <div className="background-layer"></div>


                <div id="auth-container">
                    <Img
                        src={document.location.protocol + "//" + document.location.hostname + ":" + document.location.port + "/logo.ico"}
                        alt='FastgramLogo' id='fastgram-logo'
                        style={{width: "200px", height: "200px"}}/>
                    <span id='auth-title'>Fastgram</span>
                    <br/>
                    <span id='auth-action-hint'>Please, authorize to continue</span>
                    <br/>

                    <Paper
                        component="form"
                        sx={{
                            p: '2px 4px',
                            display: 'flex',
                            alignItems: 'center',
                            width: "150% !important",
                            background: "none",
                            maxWidth: "95vw"
                        }}
                    >
                        <Select
                            labelId="country-code"
                            id="country-code"
                            value={countryCode}
                            onChange={(event) => {
                                setCountryCode(event.target.value)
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
                                    {/*{Flags[country['iso']]}*/}
                                    {country['iso'] !== "FV" ? <span
                                        style={{width: 24, height: 16, display: 'inline-block'}}
                                        dangerouslySetInnerHTML={{__html: Flags[country['iso']]}}
                                    /> : <SimCardIcon/>}


                                    <span style={{marginLeft: "5%"}}>{country['country']} ({country['code']})</span>
                                </MenuItem>)

                            })}
                        </Select>
                        <TextField
                            id="phone-number"
                            label="Phone number"
                            variant="outlined"
                            value={phoneNumber}
                            onChange={handlePhoneChange}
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
                                    'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab',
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
                                width: "100%",
                                // background: "#d8d9d8",
                                background: "#4b4b4b",
                                borderRadius: 15,
                                marginLeft: "2%",
                                marginRight: "0"
                            }}
                        ></TextField>
                    </Paper>
                    <br/>
                    <Button
                        size="large"
                        variant="contained"
                        disableElevation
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
                        SUBMIT
                    </Button>
                </div>
            </>
        )
    }
}
