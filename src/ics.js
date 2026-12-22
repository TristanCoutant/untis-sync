// Minimal iCalendar (RFC 5545) writer.
//
// Used for the .ics files and for the single entries stored on a CalDAV server.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { localToUtc, pad } from './utils/dates.js';

const CRLF = '\r\n';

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
        lines.push(...eventLines(event, { timezone, useTzid, stamp }));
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
    const type = event.todo ? 'VTODO' : 'VEVENT';
    const time = (name, date) =>
        useTzid ? `${name};TZID=${timezone}:${formatTime(date)}` : `${name}:${toUtcStamp(localToUtc(date, timezone))}`;

    let when;
    let status = ['STATUS:CONFIRMED', 'TRANSP:OPAQUE'];
    if (event.todo) {
        when = [`DUE;VALUE=DATE:${formatDate(event.start)}`];
        status = ['STATUS:NEEDS-ACTION'];
    } else if (event.allDay) {
        when = [`DTSTART;VALUE=DATE:${formatDate(event.start)}`, `DTEND;VALUE=DATE:${formatDate(event.end)}`];
        status = ['TRANSP:TRANSPARENT', 'STATUS:CONFIRMED'];
    } else {
        if (formatTime(event.start) >= formatTime(event.end)) return [];
        when = [time('DTSTART', event.start), time('DTEND', event.end)];
    }

    return [
        `BEGIN:${type}`,
        `UID:${event.uid}`,
        `DTSTAMP:${stamp}`,
        ...when,
        `SUMMARY:${escapeText(event.summary ?? event.title)}`,
        ...optional('DESCRIPTION', event.description),
        ...optional('LOCATION', event.location),
        ...optional('X-UNTIS-SYNC-HASH', event.hash),
        ...status,
        `END:${type}`
    ];
}

const optional = (name, value) => (value ? [`${name}:${escapeText(value)}`] : []);

const formatDate = ([y, m, d]) => `${y}${pad(m)}${pad(d)}`;
const formatTime = ([y, m, d, hh, mm]) => `${formatDate([y, m, d])}T${pad(hh)}${pad(mm)}00`;
const toUtcStamp = (date) => `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;

function escapeText(value) {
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
