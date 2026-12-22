// Helpers for targets that create one card or task per homework entry.
//
// Those entries are only ever created, never changed or deleted afterwards, so
// your own edits always win. A marker in the description identifies entries from
// earlier runs.
import { mapHomeworkToEvents } from '../utils/homework.js';

const MARKER = /untis-sync: (hw-\d+)/;
const MAX_RETRIES = 4;

const pad = (n) => String(n).padStart(2, '0');
const normalize = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const localDay = (date, timezone) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(date);
export const dayOf = ({ start: [y, m, d] }) => `${y}-${pad(m)}-${pad(d)}`;
export const markerOf = (event) => `untis-sync: ${event.uid.split('@')[0]}`;
export const readMarker = (text) => MARKER.exec(text || '')?.[0] ?? null;

// Homework that is not done yet and due today or later.
export function openHomework({ homeworks, lessons }, { timezone, ignoreSubjects = [], now = new Date() }) {
    const today = localDay(now, timezone);
    const ignored = new Set(ignoreSubjects.map(normalize));
    return mapHomeworkToEvents(homeworks, lessons).filter(
        (event) => dayOf(event) >= today && !ignored.has(normalize(event.subject))
    );
}

// entries: [{ text, day, title, open }] - everything the service already has.
// create(event) adds one entry.
export async function createMissing(events, entries, create, { label, dryRun, log }) {
    const known = new Set(entries.map((e) => readMarker(e.text)).filter(Boolean));
    const manual = entries.filter((e) => e.open && !readMarker(e.text));
    let created = 0;
    let skipped = 0;
    for (const event of events) {
        if (known.has(markerOf(event))) continue;
        if (manual.some((entry) => isSameTask(entry, event))) {
            log.info(`${label}: skipped "${event.title}" (an entry you made already covers it)`);
            skipped++;
            continue;
        }
        if (dryRun) log.info(`  [dry-run] ${label}: ${dayOf(event)} ${event.title}`);
        else await create(event);
        created++;
    }
    return { open: events.length, created, skipped };
}

// Same due day, and either the subject or the task text appears in the title.
function isSameTask(entry, event) {
    if (entry.day !== dayOf(event)) return false;
    const title = normalize(entry.title);
    const subject = normalize(event.subject);
    return (subject && title.includes(subject)) || title.includes(normalize(event.title));
}

// JSON over HTTPS. Error messages never contain the URL parameters or headers,
// because those can hold keys.
export async function requestJson(url, { label, method = 'GET', headers = {}, body } = {}) {
    for (let attempt = 0; ; attempt++) {
        const response = await fetch(url, {
            method,
            headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(20000)
        });
        if (response.ok) return response.status === 204 ? null : response.json();
        if (response.status !== 429 || attempt >= MAX_RETRIES) {
            throw new Error(`${label} ${method} ${new URL(url).pathname.split('/').slice(1, 4).join('/')}: HTTP ${response.status}`);
        }
        const wait = Math.min(Number(response.headers.get('retry-after')) || 2 ** attempt, 30);
        await new Promise((r) => setTimeout(r, wait * 1000));
    }
}
