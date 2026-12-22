import { config } from '../config.js';
import { isoDay, ymd } from '../utils/dates.js';
import { describeHomework, indexLessons, withSpace } from '../utils/homework.js';
import { withRetry } from './retry.js';

// `api` is a Google Tasks API client; it is not used in a dry run.
export async function syncTasks(api, { homeworks, lessons }, { dryRun = false, log = console } = {}) {
    const tasklist = config.google.tasksListId;
    const items = mapHomeworkToTasks(homeworks, lessons);
    const result = { inserted: 0, updated: 0, deleted: 0, total: items.size };
    log.info(`Tasks: ${homeworks.length} homework entries -> ${items.size} tasks`);

    if (dryRun) {
        for (const item of [...items.values()].slice(0, 5)) log.info(`  [dry-run] ${item.due} | ${item.title}`);
        return { ...result, dryRun: true };
    }

    const existing = await listOwnTasks(api, log);
    for (const [marker, item] of items) {
        const old = existing.get(marker);
        if (!old) {
            await withRetry(() => api.tasks.insert({ tasklist, requestBody: item }), `insert ${marker}`, log);
            result.inserted++;
            continue;
        }
        // A task you ticked off stays ticked off, whatever WebUntis says.
        const requestBody = old.status === 'completed' ? { ...item, status: 'completed' } : item;
        if (!isSameTask(old, requestBody)) {
            await withRetry(() => api.tasks.patch({ tasklist, task: old.id, requestBody }), `update ${marker}`, log);
            result.updated++;
        }
    }

    // An empty answer is usually a failed fetch, so don't delete anything then.
    if (!homeworks.length) {
        log.warn('Tasks: WebUntis returned 0 entries; nothing deleted.');
        return result;
    }

    const today = ymd(new Date());
    for (const [marker, old] of existing) {
        if (items.has(marker) || old.status === 'completed') continue;
        if (config.behavior.keepPastTasks && dayOf(old) < today) continue;
        await withRetry(() => api.tasks.delete({ tasklist, task: old.id }), `delete ${marker}`, log);
        result.deleted++;
    }
    return result;
}

function mapHomeworkToTasks(homeworks, lessons) {
    const lessonById = indexLessons(lessons);
    const items = new Map();
    for (const hw of homeworks) {
        if (!hw.text && !hw.remark) continue;
        const { title, notes, due } = describeHomework(hw, lessonById, 80);
        items.set(`#${hw.id}`, {
            title: (withSpace(config.behavior.tasksPrefix) + title).slice(0, 1024),
            notes: `${notes}\n\n#${hw.id}`.slice(0, 8000),
            due: `${isoDay(due)}T00:00:00.000Z`,
            status: hw.completed ? 'completed' : 'needsAction'
        });
    }
    return items;
}

// Our tasks end with "#<homework id>" and have an "Ausgeteilt:" line. Check both,
// or a task of your own that ends with "#12" would be deleted.
// "[[untis-hw:<id>]]" is the old format.
export function extractMarker(notes = '') {
    const id =
        /\[\[untis-hw:(\d+)\]\]/.exec(notes)?.[1] ??
        (/^Ausgeteilt: /m.test(notes) ? /#(\d+)\s*$/.exec(notes)?.[1] : null);
    return id ? `#${id}` : null;
}

async function listOwnTasks(api, log) {
    const byMarker = new Map();
    let pageToken;
    do {
        const request = {
            tasklist: config.google.tasksListId,
            showCompleted: true,
            showHidden: true,
            maxResults: 100,
            pageToken
        };
        const { data } = await withRetry(() => api.tasks.list(request), 'list tasks', log);
        for (const task of data.items || []) {
            const marker = extractMarker(task.notes);
            if (marker) byMarker.set(marker, task);
        }
        pageToken = data.nextPageToken;
    } while (pageToken);
    return byMarker;
}

const dayOf = (task) => (task.due || '').slice(0, 10);

function isSameTask(a, b) {
    return (
        a.title === b.title &&
        (a.notes || '') === b.notes &&
        dayOf(a) === dayOf(b) &&
        (a.status || 'needsAction') === b.status
    );
}
