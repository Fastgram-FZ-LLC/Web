import devtools from 'devtools-detect';
import { log } from "../utils/Loggers";
export function detectDevTools() {
    let start = performance.now();
    debugger;
    let end = performance.now();

    return end - start > 100;
}
function stopSite() {
    log("This site was stopped, because DevTools were opened. To continue using this site, close DevTools & reload site.");
    document.body.innerHTML = "<div style=\"margin-top: 10%; text-align: center; user-select: none; pointer-events: none; font-family: monospace; font-size: 15px;\"><img alt=\"Stop sign\" src=\"/stop-sign.gif\"><h1>You cannot use DevTools here. Close them & reload site.</h1></div>";
}

export function engine() {
    if (devtools.isOpen || detectDevTools()) {
        stopSite();
        return
    }
}

// Консольное предупреждение
export function consoleWarn() {

    const titleStyle = [
        'background: yellow',
        'color: red',
        'font-size: 32px',
        'font-weight: bold',
        'padding: 10px',
        'font-family: sans-serif',
        'text-shadow: 1px 1px black'
    ].join(';');

    const textStyle = [
        'background: yellow',
        'color: black',
        'font-size: 25px',
        'padding: 10px',
        'font-family: sans-serif',
        'font-weight: bold;',
    ].join(';');

    log('%c⚠️️ ATTENTION! ⚠️ %cIf someone told you to paste a code here — THEY ARE SCAMMERS!\n' +
        'Do not paste any code here. This may lead to account theft, leakage of correspondence or loss of access.\n' +
        'If you are a developer — know that any actions here are recorded and can be checked by the security service.', titleStyle, textStyle);
}
