export function log(...args: unknown[]) {
    Function.prototype.apply.call(console.log, console, args);
}


export function err(...args: unknown[]) {
    Function.prototype.apply.call(console.error, console, args);
}

export function warn(...args: unknown[]) {
    Function.prototype.apply.call(console.warn, console, args);
}

export function info(...args: unknown[]) {
    Function.prototype.apply.call(console.info, console, args);
}
