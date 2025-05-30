import {PhoneNumberFormat, PhoneNumberUtil} from 'google-libphonenumber';
import {log} from "../utils/Loggers";

export const formatPhoneNumber = (input, region) => {
    const phoneUtil = PhoneNumberUtil.getInstance();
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

        const digits = (input.replace(/\D/g, "")).split("50")[1];
        if (digits.length === 8) {
            return digits.replace(/(\d{4})(\d{4})/, "$1 $2"); // 12345678 → 1234 5678
        } else if (digits.length === 7) {
            return digits.replace(/(\d{3})(\d{4})/, "$1 $2"); // 1234567 → 123 4567
        } else {
            return digits; // Возвращает как есть, ничего не теряет
        }
    }
};

export function checkNumberValidity(number, region) {
    const phoneUtil = PhoneNumberUtil.getInstance();
    console.warn(number, region);
    try {
        const number_parsed = phoneUtil.parseAndKeepRawInput(number, region);

        if (phoneUtil.isValidNumber(number_parsed)) {
            log('Number is valid');
            return true;
        } else {
            log('Number is invalid');
            return false;
        }
    } catch (e) {
        log('Number parsing err:', e.message);
        return false;
    }
}