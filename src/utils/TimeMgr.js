export function getTimeOfDay() {
    const hours = new Date().getHours();

    if (hours >= 5 && hours < 12) {
        return "morning";
    } else if (hours >= 12 && hours < 17) {
        return "afternoon";
    } else if (hours >= 17 && hours < 21) {
        return "evening";
    } else if (hours >= 21 && hours <= 23) {
        return "night";
    }
    else if (hours >= 0 && hours < 5) {
        return "night";
    }
    else {
        return "time of day";
    }
}
