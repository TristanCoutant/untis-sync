import { config } from '../config.js';
import { ymd } from '../untis.js';
import { mapLessonToEvent } from '../utils/eventMapper.js';
import { mergeConsecutiveEvents } from '../utils/eventMerger.js';

const SOURCE_TAG = 'untis-sync';
const MAX_RETRIES = 5;

// `calendar` is a Google Calendar API client; it is not used in a dry run.
export async function syncCalendar(calendar, lessons, { dryRun = false, log = console } = {}) {
    const events = mergeConsecutiveEvents(lessons.map(mapLessonToEvent));
    const googleEvents = events.map(mapToGoogleEvent);
    log.info(`Calendar: ${lessons.length} lessons -> ${googleEvents.length} events`);

    if (dryRun) {
        const today = ymd(new Date());
        for (const event of googleEvents.filter((e) => eventDate(e) >= today).slice(0, 5)) {
            log.info(`  [dry-run] ${event.start.dateTime} | ${event.summary}`);
        }
        return { inserted: 0, updated: 0, deleted: 0, total: googleEvents.length, dryRun: true };
    }

    const existing = await listManagedEvents(calendar);

    let inserted = 0;
    let updated = 0;
    let deleted = 0;
    const targetUids = new Set();

    for (const event of googleEvents) {
        const uid = event.extendedProperties.private.sourceUid;
        targetUids.add(uid);
        const existingEvent = existing.get(uid);

        if (!existingEvent) {
            await withRetry(() => calendar.events.insert({
                calendarId: config.google.calendarId,
                requestBody: event
            }), `insert ${uid}`, log);
            inserted++;
        } else if (!isSameEvent(existingEvent, event)) {
            await withRetry(() => calendar.events.patch({
                calendarId: config.google.calendarId,
                eventId: existingEvent.id,
                requestBody: event
            }), `update ${uid}`, log);
            updated++;
        }
    }

    // Safety guard: if the timetable came back empty, don't wipe the calendar.
    // A genuinely removed lesson should still be deleted when the fetch succeeds.
    const prune = lessons.length > 0;
    if (!prune) {
        log.warn('Calendar: timetable returned 0 lessons; skipping deletions to protect the calendar.');
    }

    // Optionally preserve lessons that are already in the past so the calendar
    // keeps a history instead of being pruned down to the sync window.
    const today = ymd(new Date());
    let keptPast = 0;

    for (const [uid, existingEvent] of existing.entries()) {
        if (targetUids.has(uid)) continue;
        if (!prune) break;
        if (config.behavior.keepPastLessons && eventDate(existingEvent) < today) {
            keptPast++;
            continue;
        }
        await withRetry(() => calendar.events.delete({
            calendarId: config.google.calendarId,
            eventId: existingEvent.id
        }), `delete ${uid}`, log);
        deleted++;
    }

    if (keptPast > 0) {
        log.info(`Calendar: kept ${keptPast} past lesson(s) (KEEP_PAST_LESSONS).`);
    }

    return { inserted, updated, deleted, keptPast, total: googleEvents.length };
}

function eventDate(event) {
    const dt = event.start?.dateTime || event.start?.date;
    return dt ? String(dt).slice(0, 10) : '';
}

async function listManagedEvents(calendar) {
    const byUid = new Map();
    let pageToken;
    do {
        const { data } = await withRetry(() => calendar.events.list({
            calendarId: config.google.calendarId,
            privateExtendedProperty: [`source=${SOURCE_TAG}`],
            showDeleted: false,
            singleEvents: true,
            // Same zone as the events we compare with, whatever the calendar is set to.
            timeZone: config.behavior.timezone,
            maxResults: 2500,
            pageToken
        }), 'list events', console);
        for (const event of data.items || []) {
            const uid = event.extendedProperties?.private?.sourceUid;
            if (uid) byUid.set(uid, event);
        }
        pageToken = data.nextPageToken;
    } while (pageToken);
    return byUid;
}

function mapToGoogleEvent(event) {
    return {
        summary: event.title,
        location: event.location,
        description: event.description,
        start: { dateTime: toLocal(event.start), timeZone: config.behavior.timezone },
        end: { dateTime: toLocal(event.end), timeZone: config.behavior.timezone },
        extendedProperties: { private: { source: SOURCE_TAG, sourceUid: event.uid } }
    };
}

function toLocal([year, month, day, hours, minutes]) {
    const p = (n) => String(n).padStart(2, '0');
    return `${year}-${p(month)}-${p(day)}T${p(hours)}:${p(minutes)}:00`;
}

function isSameEvent(existing, expected) {
    return (
        existing.summary === expected.summary &&
        (existing.location || '') === (expected.location || '') &&
        (existing.description || '') === (expected.description || '') &&
        sameDateTime(existing.start?.dateTime, expected.start.dateTime) &&
        sameDateTime(existing.end?.dateTime, expected.end.dateTime)
    );
}

function sameDateTime(a, b) {
    // Google returns RFC3339 with an offset (…T07:55:00+02:00) while we send
    // wall-clock local time (…T07:55:00); compare the local date/time part only.
    return String(a || '').slice(0, 19) === String(b || '').slice(0, 19);
}

async function withRetry(operation, label, log) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await operation();
        } catch (error) {
            if (!isRetryable(error) || attempt >= MAX_RETRIES) throw error;
            const delay = Math.min(1000 * 2 ** attempt, 10000) + Math.floor(Math.random() * 300);
            log.warn(`Calendar: rate limited during ${label}; retrying in ${delay}ms`);
            await new Promise((r) => setTimeout(r, delay));
        }
    }
}

function isRetryable(error) {
    if (!error || (error.code !== 403 && error.code !== 429)) return false;
    const reasons = error.errors?.map((e) => e.reason) || [];
    if (!reasons.length) {
        const msg = String(error.message || '').toLowerCase();
        return msg.includes('rate limit') || msg.includes('quota');
    }
    return reasons.some((r) =>
        ['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded'].includes(r)
    );
}
