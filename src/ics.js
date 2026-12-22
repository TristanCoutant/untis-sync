// Minimal iCalendar (RFC 5545) writer.
//
// Used for the .ics files and for the single entries stored on a CalDAV server.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const CRLF = '\r\n';

// Europe/Berlin, no DST table lookup needed beyond this rule set.
const BERLIN_VTIMEZONE = [
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Berlin',
    'X-LIC-LOCATION:Europe/Berlin',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'DTSTART:19700329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'DTSTART:19701025T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'END:STANDARD',
    'END:VTIMEZONE'
];

// stored: one entry for a CalDAV server, which must not contain METHOD (RFC 4791).
export function buildCalendar({ calendarName, timezone = 'Europe/Berlin', events, refreshHours = 6, stored = false }) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//untis-sync//untis-sync//DE',
        'CALSCALE:GREGORIAN'
    ];
    if (!stored) {
        lines.push(
            'METHOD:PUBLISH',
            `X-WR-CALNAME:${escapeText(calendarName)}`,
            `X-WR-TIMEZONE:${timezone}`,
            `REFRESH-INTERVAL;VALUE=DURATION:PT${refreshHours}H`,
            `X-PUBLISHED-TTL:PT${refreshHours}H`
        );
    }

    const useTzid = timezone === 'Europe/Berlin';
    if (useTzid) lines.push(...BERLIN_VTIMEZONE);

    const stamp = toUtcStamp(new Date());
    for (const event of events) {
        const body = eventLines(event, { timezone, useTzid, stamp });
        if (body) lines.push(...body);
    }

    lines.push('END:VCALENDAR');
    return lines.map(foldLine).join(CRLF) + CRLF;
}

export function writeCalendarFile(path, calendar) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, calendar, 'utf8');
    return path;
}

function eventLines(event, { timezone, useTzid, stamp }) {
    const summary = escapeText(event.summary ?? event.title ?? '');
    if (event.todo) {
        return [
            'BEGIN:VTODO',
            `UID:${event.uid}`,
            `DTSTAMP:${stamp}`,
            `DUE;VALUE=DATE:${formatDate(event.start)}`,
            `SUMMARY:${summary}`,
            ...optional('DESCRIPTION', event.description),
            ...optional('X-UNTIS-SYNC-HASH', event.hash),
            'STATUS:NEEDS-ACTION',
            'END:VTODO'
        ];
    }
    if (event.allDay) {
        const start = formatDate(event.start);
        const end = formatDate(event.end);
        return [
            'BEGIN:VEVENT',
            `UID:${event.uid}`,
            `DTSTAMP:${stamp}`,
            `DTSTART;VALUE=DATE:${start}`,
            `DTEND;VALUE=DATE:${end}`,
            `SUMMARY:${summary}`,
            ...optional('DESCRIPTION', event.description),
            ...optional('LOCATION', event.location),
            ...optional('X-UNTIS-SYNC-HASH', event.hash),
            'TRANSP:TRANSPARENT',
            'STATUS:CONFIRMED',
            'END:VEVENT'
        ];
    }

    const start = formatLocal(event.start);
    const end = formatLocal(event.end);
    if (start >= end) return null;

    const dtStart = useTzid
        ? `DTSTART;TZID=${timezone}:${start}`
        : `DTSTART:${toUtcStamp(localToUtc(event.start, timezone))}`;
    const dtEnd = useTzid
        ? `DTEND;TZID=${timezone}:${end}`
        : `DTEND:${toUtcStamp(localToUtc(event.end, timezone))}`;

    return [
        'BEGIN:VEVENT',
        `UID:${event.uid}`,
        `DTSTAMP:${stamp}`,
        dtStart,
        dtEnd,
        `SUMMARY:${summary}`,
        ...optional('DESCRIPTION', event.description),
        ...optional('LOCATION', event.location),
        ...optional('X-UNTIS-SYNC-HASH', event.hash),
        'STATUS:CONFIRMED',
        'TRANSP:OPAQUE',
        'END:VEVENT'
    ];
}

function optional(name, value) {
    if (!value) return [];
    return [`${name}:${escapeText(value)}`];
}

// [year, month, day, hour, minute] -> 20261026T075500
function formatLocal([y, m, d, hh, mm]) {
    return `${y}${pad(m)}${pad(d)}T${pad(hh)}${pad(mm)}00`;
}

function formatDate([y, m, d]) {
    return `${y}${pad(m)}${pad(d)}`;
}

function toUtcStamp(date) {
    return (
        `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
        `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
    );
}

const pad = (n) => String(n).padStart(2, '0');

export function localToUtc([y, m, d, hh, mm], timezone) {
    const guess = Date.UTC(y, m - 1, d, hh, mm);
    const offset = tzOffsetMs(new Date(guess), timezone);
    return new Date(guess - offset);
}

function tzOffsetMs(date, timezone) {
    const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    const parts = Object.fromEntries(dtf.formatToParts(date).map((p) => [p.type, p.value]));
    const asUtc = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour === '24' ? '00' : parts.hour),
        Number(parts.minute),
        Number(parts.second)
    );
    return asUtc - date.getTime();
}

export function escapeText(value) {
    return String(value ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
}

// RFC 5545: fold at 75 octets, continuation lines start with a space.
function foldLine(line) {
    const bytes = Buffer.from(line, 'utf8');
    if (bytes.length <= 75) return line;

    const out = [];
    let offset = 0;
    let limit = 75;
    while (offset < bytes.length) {
        let end = Math.min(offset + limit, bytes.length);
        // don't split a multi-byte character
        while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
        const chunk = bytes.subarray(offset, end).toString('utf8');
        out.push(offset === 0 ? chunk : ` ${chunk}`);
        offset = end;
        limit = 74;
    }
    return out.join(CRLF);
}
