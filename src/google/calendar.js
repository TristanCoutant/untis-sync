import { config } from '../config.js';
import { isoDay, pad, ymd } from '../utils/dates.js';
import { mapLessonsToEvents } from './lessons.js';
import { withRetry } from './retry.js';

const SOURCE_TAG = 'untis-sync';

// `calendar` is a Google Calendar API client; it is not used in a dry run.
export async function syncCalendar(calendar, lessons, { dryRun = false, log = console } = {}) {
    const { calendarId } = config.google;
    const today = ymd(new Date());
    const events = mapLessonsToEvents(lessons).map(toGoogleEvent);
    const result = { inserted: 0, updated: 0, deleted: 0, total: events.length };
    log.info(`Calendar: ${lessons.length} lessons -> ${events.length} events`);

    if (dryRun) {
        for (const event of events.filter((e) => dayOf(e) >= today).slice(0, 5)) {
            log.info(`  [dry-run] ${event.start.dateTime} | ${event.summary}`);
        }
        return { ...result, dryRun: true };
    }

    const existing = await listOwnEvents(calendar, log);
    for (const event of events) {
        const uid = uidOf(event);
        const old = existing.get(uid);
        if (!old) {
            await withRetry(() => calendar.events.insert({ calendarId, requestBody: event }), `insert ${uid}`, log);
            result.inserted++;
        } else if (!isSameEvent(old, event)) {
            const request = { calendarId, eventId: old.id, requestBody: event };
            await withRetry(() => calendar.events.patch(request), `update ${uid}`, log);
            result.updated++;
        }
    }

    // An empty timetable is usually a failed fetch, so don't delete anything then.
    if (!lessons.length) {
        log.warn('Calendar: WebUntis returned 0 lessons; nothing deleted.');
        return result;
    }

    const wanted = new Set(events.map(uidOf));
    for (const [uid, old] of existing) {
        if (wanted.has(uid)) continue;
        if (config.behavior.keepPastLessons && dayOf(old) < today) continue;
        await withRetry(() => calendar.events.delete({ calendarId, eventId: old.id }), `delete ${uid}`, log);
        result.deleted++;
    }
    return result;
}

async function listOwnEvents(calendar, log) {
    const byUid = new Map();
    let pageToken;
    do {
        const request = {
            calendarId: config.google.calendarId,
            privateExtendedProperty: [`source=${SOURCE_TAG}`],
            showDeleted: false,
            singleEvents: true,
            timeZone: config.behavior.timezone, // so that times can be compared with ours
            maxResults: 2500,
            pageToken
        };
        const { data } = await withRetry(() => calendar.events.list(request), 'list events', log);
        for (const event of data.items || []) {
            if (uidOf(event)) byUid.set(uidOf(event), event);
        }
        pageToken = data.nextPageToken;
    } while (pageToken);
    return byUid;
}

function toGoogleEvent(event) {
    const time = (date) => ({
        dateTime: `${isoDay(date)}T${pad(date[3])}:${pad(date[4])}:00`,
        timeZone: config.behavior.timezone
    });
    return {
        summary: event.title,
        location: event.location,
        description: event.description,
        start: time(event.start),
        end: time(event.end),
        extendedProperties: { private: { source: SOURCE_TAG, sourceUid: event.uid } }
    };
}

const uidOf = (event) => event.extendedProperties?.private?.sourceUid;
const dayOf = (event) => (event.start?.dateTime || event.start?.date || '').slice(0, 10);

function isSameEvent(a, b) {
    // Google adds an offset to the time (…T07:55:00+02:00), we don't send one.
    const time = (value) => String(value?.dateTime || '').slice(0, 19);
    return (
        a.summary === b.summary &&
        (a.location || '') === b.location &&
        (a.description || '') === b.description &&
        time(a.start) === time(b.start) &&
        time(a.end) === time(b.end)
    );
}
