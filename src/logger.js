export function createLogger(prefix = 'untis-sync') {
    const stamp = () => new Date().toISOString();
    return {
        info: (...args) => console.log(`[${stamp()}] [${prefix}]`, ...args),
        warn: (...args) => console.warn(`[${stamp()}] [${prefix}] WARN`, ...args),
        error: (...args) => console.error(`[${stamp()}] [${prefix}] ERROR`, ...args)
    };
}
