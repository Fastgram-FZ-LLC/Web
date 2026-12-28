// Отступ между чатами в списке: можно убрать в Настройки → Appearance.
// Запоминается на этом устройстве; CSS читает атрибут data-fg-chat-gap у <html>.
const KEY = "fg-chat-list-gap";

export function getChatListGap() {
    try {
        return localStorage.getItem(KEY) !== "off";
    } catch {
        return true;
    }
}

function apply(on) {
    if (on) delete document.documentElement.dataset.fgChatGap;
    else document.documentElement.dataset.fgChatGap = "none";
}

export function setChatListGap(on) {
    try {
        localStorage.setItem(KEY, on ? "on" : "off");
    } catch {
        // без хранилища настройка живёт до перезагрузки
    }
    apply(on);
}

apply(getChatListGap());

// Крутящиеся обложки треков: как пластинка, пока трек играет, и стоят на паузе.
const VINYL_KEY = "fg-spinning-covers";

export function getSpinningCovers() {
    try {
        return localStorage.getItem(VINYL_KEY) === "on";
    } catch {
        return false;
    }
}

function applyVinyl(on) {
    if (on) document.documentElement.dataset.fgVinyl = "on";
    else delete document.documentElement.dataset.fgVinyl;
}

export function setSpinningCovers(on) {
    try {
        localStorage.setItem(VINYL_KEY, on ? "on" : "off");
    } catch {
        // без хранилища настройка живёт до перезагрузки
    }
    applyVinyl(on);
}

applyVinyl(getSpinningCovers());
