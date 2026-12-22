// Dates are passed around as [year, month, day] or [year, month, day, hour, minute].

export const pad = (n) => String(n).padStart(2, '0');

// 20300107 -> [2030, 1, 7]
export function parseUntisDate(value) {
    const s = String(value);
    return [Number(s.slice(0, 4)), Number(s.slice(4, 6)), Number(s.slice(6, 8))];
}

// 755 -> [7, 55]
export const parseUntisTime = (hhmm) => [Math.floor(hhmm / 100), hhmm % 100];

export function nextDay([y, m, d]) {
    const next = new Date(y, m - 1, d + 1);
    return [next.getFullYear(), next.getMonth() + 1, next.getDate()];
}

export const isoDay = ([y, m, d]) => `${y}-${pad(m)}-${pad(d)}`;
export const germanDay = ([y, m, d]) => `${pad(d)}.${pad(m)}.${y}`;
export const ymd = (date) => isoDay([date.getFullYear(), date.getMonth() + 1, date.getDate()]);
export const localDay = (date, timezone) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(date);

export function compareDates(a, b) {
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
}

export function localToUtc([y, m, d, hh, mm], timezone) {
    const guess = Date.UTC(y, m - 1, d, hh, mm);
    return new Date(guess - tzOffsetMs(new Date(guess), timezone));
}

function tzOffsetMs(date, timezone) {
    const format = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric'
    });
    const p = Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, Number(value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - date.getTime();
}
