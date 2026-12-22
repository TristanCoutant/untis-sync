// Timetable and homework -> any CalDAV server (Nextcloud, iCloud, Fastmail, ...).
import { createHash } from 'node:crypto';
import { buildCalendar } from '../ics.js';
import { buildBlocks } from '../utils/eventMerger.js';
import { mapBlockToEvent } from '../utils/eventMapper.js';
import { mapHomeworkToEvents } from '../utils/homework.js';
import { dayOf, localDay } from './shared.js';

export default {
    name: 'caldav',

    missing({ caldav }, { lessons, homework }) {
        return [
            !caldav.url && 'CALDAV_URL',
            !caldav.username && 'CALDAV_USERNAME',
            !caldav.password && 'CALDAV_PASSWORD',
            (lessons || homework) && !caldav.calendar && 'CALDAV_CALENDAR (see: npm run list -- caldav)'
        ].filter(Boolean);
    },

    async sync({ lessons, homework }, { config, log, dryRun, offline }) {
        const { behavior, caldav } = config;
        const jobs = [];
        if (lessons) {
            const blocks = buildBlocks(lessons, { maxGapMinutes: behavior.mergeMaxGapMinutes });
            jobs.push({
                label: 'CalDAV timetable',
                prefix: 'block-',
                calendar: caldav.calendar,
                component: 'VEVENT',
                received: lessons.length,
                keepPast: behavior.keepPastLessons,
                events: blocks.map((block) => mapBlockToEvent(block, { titleMode: behavior.blockTitle }))
            });
        }
        if (homework) {
            const todo = caldav.homeworkAs === 'tasks';
            jobs.push({
                label: 'CalDAV homework',
                prefix: 'hw-',
                calendar: caldav.homeworkCalendar || caldav.calendar,
                component: todo ? 'VTODO' : 'VEVENT',
                received: homework.homeworks.length,
                keepPast: behavior.keepPastTasks,
                events: mapHomeworkToEvents(homework.homeworks, homework.lessons, { prefix: behavior.tasksPrefix }).map(
                    (event) => ({ ...event, todo })
                )
            });
        }

        if (offline) {
            for (const job of jobs) log.info(`${job.label}: ${job.events.length} entries (not connected)`);
            return;
        }
        const client = await connect(caldav);
        const calendars = await client.fetchCalendars();
        for (const job of jobs) {
            const calendar = findCalendar(calendars, job.calendar);
            const result = await syncCollection(client, calendar, job, { timezone: behavior.timezone, dryRun, log });
            log.info(`${job.label}: ${JSON.stringify(result)}${dryRun ? ' (dry-run, nothing written)' : ''}`);
        }
    },

    async list({ config, log }) {
        const client = await connect(config.caldav);
        for (const calendar of await client.fetchCalendars()) {
            log.info(`CALDAV_CALENDAR=${nameOf(calendar)}   ${(calendar.components || []).join('+')}   ${calendar.url}`);
        }
    }
};

// Only touches entries whose UID is ours: "<prefix>...@untis-sync".
export async function syncCollection(client, calendar, job, { timezone, dryRun, log, now = new Date() }) {
    const found = await client.fetchCalendarObjects({
        calendar,
        filters: [
            { 'comp-filter': { _attributes: { name: 'VCALENDAR' }, 'comp-filter': { _attributes: { name: job.component } } } }
        ],
        urlFilter: () => true,
        useMultiGet: false
    });
    const existing = new Map();
    for (const object of found) {
        const uid = property(object.data, 'UID');
        if (uid?.startsWith(job.prefix) && uid.endsWith('@untis-sync')) existing.set(uid, object);
    }

    let inserted = 0;
    let updated = 0;
    let deleted = 0;
    for (const event of job.events) {
        const hash = hashOf(event);
        const iCalString = buildCalendar({ events: [{ ...event, hash }], timezone, stored: true });
        const object = existing.get(event.uid);
        if (!object) {
            const filename = `${event.uid.split('@')[0]}-untis-sync.ics`;
            if (!dryRun) await check(client.createCalendarObject({ calendar, iCalString, filename }), 'create');
            inserted++;
        } else if (property(object.data, 'X-UNTIS-SYNC-HASH') !== hash && !isCompleted(object)) {
            if (!dryRun) {
                const calendarObject = { url: object.url, etag: object.etag, data: iCalString };
                await check(client.updateCalendarObject({ calendarObject }), 'update');
            }
            updated++;
        }
    }

    // An empty answer is usually a failed fetch: never empty the calendar then.
    if (job.received === 0) {
        log.warn(`${job.label}: WebUntis returned nothing; skipping deletions to protect the calendar.`);
        return { inserted, updated, deleted, total: 0 };
    }
    const wanted = new Set(job.events.map((event) => event.uid));
    const today = localDay(now, timezone).replaceAll('-', '');
    for (const [uid, object] of existing) {
        if (wanted.has(uid) || isCompleted(object)) continue;
        const day = (property(object.data, 'DTSTART') || property(object.data, 'DUE') || '').slice(0, 8);
        if (job.keepPast && day < today) continue;
        if (!dryRun) {
            const calendarObject = { url: object.url, etag: object.etag };
            await check(client.deleteCalendarObject({ calendarObject }), 'delete');
        }
        deleted++;
    }
    return { inserted, updated, deleted, total: job.events.length };
}

// Tasks you ticked off are left alone.
const isCompleted = (object) => property(object.data, 'STATUS') === 'COMPLETED';

// Reads one property of the entry itself, not of the VTIMEZONE before it.
function property(data, name) {
    const text = String(data || '').replace(/\r?\n[ \t]/g, '');
    const entry = text.slice(Math.max(text.search(/BEGIN:(VEVENT|VTODO)/), 0));
    return new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*?)\\r?$`, 'm').exec(entry)?.[1] ?? null;
}

const hashOf = (event) => createHash('sha256').update(JSON.stringify(event)).digest('hex').slice(0, 16);
const nameOf = (calendar) => (typeof calendar.displayName === 'string' && calendar.displayName) || calendar.url;

function findCalendar(calendars, wanted) {
    const matches = calendars.filter((c) => nameOf(c) === wanted || c.url === wanted);
    if (matches.length === 1) return matches[0];
    const names = calendars.map(nameOf).join(', ');
    if (!matches.length) throw new Error(`CalDAV calendar "${wanted}" not found. Available: ${names}`);
    throw new Error(`Several CalDAV calendars are called "${wanted}". Use the URL from: npm run list -- caldav`);
}

async function check(pending, action) {
    const response = await pending;
    if (!response.ok) throw new Error(`CalDAV ${action} failed: HTTP ${response.status}`);
}

async function connect({ url, username, password }) {
    const { createDAVClient } = await import('tsdav');
    return createDAVClient({
        serverUrl: url,
        credentials: { username, password },
        authMethod: 'Basic',
        defaultAccountType: 'caldav'
    });
}
