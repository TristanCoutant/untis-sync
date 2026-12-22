import { config } from '../config.js';
import { ymd } from '../untis.js';
import { friendlySubject } from '../utils/homework.js';

// Every managed task ends with "#<homework id>". Tasks without the "Ausgeteilt:"
// line are not ours, even if their notes happen to end with "#12": treating them
// as managed would delete the user's own tasks. The old "[[untis-hw:<id>]]" form
// is still recognised.
export function extractMarker(notes) {
    const s = String(notes || '');
    let m = /\[\[untis-hw:(\d+)\]\]/.exec(s);
    if (m) return `#${m[1]}`;
    m = /#(\d+)\s*$/.exec(s);
    if (m && /^Ausgeteilt: /m.test(s)) return `#${m[1]}`;
    return null;
}

// `tasksApi` is a Google Tasks API client; it is not used in a dry run.
export async function syncTasks(tasksApi, { homeworks, lessons }, { dryRun = false, log = console } = {}) {
    const lessonById = indexLessons(lessons);
    // Deduplicate by marker so a repeated WebUntis entry can never create a
    // second Google Task for the same homework.
    const items = [
        ...new Map(
            homeworks
                .filter((hw) => hw.text || hw.remark)
                .map((hw) => mapHomeworkToTask(hw, lessonById))
                .map((item) => [item.marker, item])
        ).values()
    ];

    log.info(`Tasks: ${homeworks.length} homework entries -> ${items.length} tasks`);

    if (dryRun) {
        for (const item of items.slice(0, 5)) {
            log.info(`  [dry-run] ${item.due} | ${item.title}`);
        }
        return { inserted: 0, updated: 0, deleted: 0, total: items.length, dryRun: true };
    }

    const existing = await listManagedTasks(tasksApi, log);

    let inserted = 0;
    let updated = 0;
    let deleted = 0;
    const targetMarkers = new Set();

    for (const item of items) {
        const marker = item.marker;
        targetMarkers.add(marker);
        const existingTask = existing.get(marker);

        if (!existingTask) {
            const { data: created } = await withRetry(() => tasksApi.tasks.insert({
                tasklist: config.google.tasksListId,
                requestBody: { title: item.title, notes: item.notes, due: item.due, status: item.status }
            }), `insert ${marker}`, log);
            // Register it so a second item with the same marker in this run
            // updates instead of inserting a duplicate.
            if (created) existing.set(marker, created);
            inserted++;
        } else {
            // Never un-complete a task the user has ticked off. WebUntis's
            // "completed" flag can only turn a task ON, never OFF: homework is
            // finished in Google Tasks, not in WebUntis, so a completed task
            // must stay completed instead of being reset to needsAction.
            const status = existingTask.status === 'completed' ? 'completed' : item.status;
            if (needsUpdate(existingTask, item, status)) {
                await withRetry(() => tasksApi.tasks.patch({
                    tasklist: config.google.tasksListId,
                    task: existingTask.id,
                    requestBody: {
                        title: item.title,
                        notes: item.notes,
                        due: item.due,
                        status
                    }
                }), `update ${marker}`, log);
                updated++;
            }
        }
    }

    // Same guard as for the calendar: an empty answer is usually a failed fetch.
    if (homeworks.length === 0) {
        log.warn('Tasks: WebUntis returned 0 entries; skipping deletions to protect the task list.');
        return { inserted, updated, deleted, keptPast: 0, total: 0 };
    }

    // Optionally keep homework whose due date is already in the past.
    const today = ymd(new Date());
    let keptPast = 0;

    for (const [marker, task] of existing.entries()) {
        if (targetMarkers.has(marker)) continue;
        // Leave tasks the user already completed alone; deleting (and later
        // re-inserting) them is what made finished homework come back.
        if (task.status === 'completed') continue;
        if (config.behavior.keepPastTasks && taskDue(task) < today) {
            keptPast++;
            continue;
        }
        await withRetry(() => tasksApi.tasks.delete({
            tasklist: config.google.tasksListId,
            task: task.id
        }), `delete ${marker}`, log);
        deleted++;
    }

    if (keptPast > 0) {
        log.info(`Tasks: kept ${keptPast} past homework task(s) (KEEP_PAST_TASKS).`);
    }

    return { inserted, updated, deleted, keptPast, total: items.length };
}

function taskDue(task) {
    return task?.due ? String(task.due).slice(0, 10) : '';
}

function indexLessons(lessons) {
    const map = new Map();
    for (const lesson of lessons || []) {
        const subject = lesson.subjectName || lesson.subjectLongName || lesson.subject || lesson.su?.[0]?.longname || null;
        const teacher = lesson.teacherName || lesson.te?.[0]?.longname || null;
        map.set(String(lesson.id), { subject, teacher, startTime: lesson.startTime, endTime: lesson.endTime });
    }
    return map;
}

const cleanText = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const pad = (n) => String(n).padStart(2, '0');
const deDate = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;

function mapHomeworkToTask(hw, lessonById) {
    const lesson = lessonById.get(String(hw.lessonId)) || {};
    const due = untisNumberToDate(hw.dueDate);
    const full = cleanText(hw.text || hw.remark || 'Hausaufgabe');
    const subject = friendlySubject(lesson.subject);

    const prefix = config.behavior.tasksPrefix || '';
    const sep = prefix && !prefix.endsWith(' ') ? ' ' : '';
    const head = subject ? `${subject}: ` : '';
    const short = full.length > 80 ? full.slice(0, 79).trimEnd() + '…' : full;
    const title = prefix + sep + head + short;

    const noteParts = [];
    if (subject) noteParts.push(`Fach: ${subject}`);
    if (lesson.teacher) noteParts.push(`Lehrer: ${lesson.teacher}`);
    noteParts.push(`Ausgeteilt: ${deDate(untisNumberToDate(hw.date))}`);
    noteParts.push(`Fällig: ${deDate(due)}`);
    if (full.length > 80) noteParts.push(`\nAufgabe: ${full}`);
    if (hw.remark && cleanText(hw.remark) !== full) noteParts.push(`Hinweis: ${cleanText(hw.remark)}`);
    noteParts.push(`\n#${hw.id}`);

    return {
        marker: `#${hw.id}`,
        title: title.slice(0, 1024),
        notes: noteParts.join('\n').slice(0, 8000),
        due: `${ymd(due)}T00:00:00.000Z`,
        status: hw.completed ? 'completed' : 'needsAction'
    };
}

function untisNumberToDate(value) {
    const s = String(value).padStart(8, '0');
    return new Date(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)));
}

async function listManagedTasks(tasksApi, log) {
    const byMarker = new Map();
    let pageToken;
    do {
        const { data } = await withRetry(() => tasksApi.tasks.list({
            tasklist: config.google.tasksListId,
            showCompleted: true,
            showHidden: true,
            maxResults: 100,
            pageToken
        }), 'list tasks', log);

        for (const task of data.items || []) {
            const marker = extractMarker(task.notes);
            if (marker) byMarker.set(marker, task);
        }
        pageToken = data.nextPageToken;
    } while (pageToken);
    return byMarker;
}

function needsUpdate(existing, expected, status) {
    return (
        existing.title !== expected.title ||
        (existing.notes || '') !== expected.notes ||
        normalizeDue(existing.due) !== normalizeDue(expected.due) ||
        (existing.status || 'needsAction') !== status
    );
}

function normalizeDue(value) {
    if (!value) return '';
    return String(value).slice(0, 10);
}

async function withRetry(operation, label, log) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await operation();
        } catch (error) {
            if (!isRetryable(error) || attempt >= 5) throw error;
            const delay = Math.min(1000 * 2 ** attempt, 10000) + Math.floor(Math.random() * 300);
            log.warn(`Tasks: rate limited during ${label}; retrying in ${delay}ms`);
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
