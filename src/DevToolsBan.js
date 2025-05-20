import devtools from 'devtools-detect';
import { log } from "./Loggers";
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