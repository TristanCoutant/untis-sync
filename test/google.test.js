// Runs the Google sync against an in-memory stand-in for the two Google APIs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCalendar } from '../src/google/calendar.js';
import { extractMarker, syncTasks } from '../src/google/tasks.js';
import { homework, lessons, quiet } from './fixtures.js';

function store(items = []) {
    let next = 1;
    const api = {
        items,
        list: async () => ({ data: { items: structuredClone(api.items) } }),
        insert: async ({ requestBody }) => {
            const item = { id: `id${next++}`, ...requestBody };
            api.items.push(item);
            return { data: structuredClone(item) };
        },
        patch: async ({ eventId, task, requestBody }) => {
            Object.assign(api.items.find((i) => i.id === (eventId ?? task)), requestBody);
            return { data: {} };
        },
        delete: async ({ eventId, task }) => {
            api.items = api.items.filter((i) => i.id !== (eventId ?? task));
            return {};
        }
    };
    return api;
}

const counts = ({ inserted, updated, deleted }) => [inserted, updated, deleted];

test('calendar: insert, no change, update, delete, and never delete on an empty answer', async () => {
    const events = store();
    const sync = (list) => syncCalendar({ events }, list, { log: quiet }).then(counts);

    assert.deepEqual(await sync(lessons), [4, 0, 0]); // the double Mathe period is one event
    assert.deepEqual(await sync(lessons), [0, 0, 0]);

    const longer = lessons.map((l) => (l.id === 4 ? { ...l, endTime: 1310 } : l));
    assert.deepEqual(await sync(longer), [0, 1, 0]);

    assert.deepEqual(await sync(longer.filter((l) => l.id !== 5)), [0, 0, 1]);
    assert.deepEqual(await sync([]), [0, 0, 0]);
    assert.equal(events.items.length, 3);
});

test('tasks: insert, no change, delete, and never delete on an empty answer', async () => {
    const tasks = store();
    const sync = (data) => syncTasks({ tasks }, data, { log: quiet }).then(counts);

    assert.deepEqual(await sync(homework), [3, 0, 0]);
    assert.deepEqual(await sync(homework), [0, 0, 0]);
    assert.deepEqual(await sync({ homeworks: [], lessons: [] }), [0, 0, 0]);
    assert.deepEqual(await sync({ ...homework, homeworks: homework.homeworks.filter((h) => h.id !== 12) }), [0, 0, 1]);
});

test('tasks: ticked-off homework stays ticked off, own tasks are never touched', async () => {
    const own = { id: 'own', title: 'Own task', notes: 'see issue #12', status: 'needsAction' };
    const tasks = store([own]);
    await syncTasks({ tasks }, homework, { log: quiet });
    const reading = tasks.items.find((t) => t.title.includes('Lesen'));
    reading.status = 'completed';

    await syncTasks({ tasks }, homework, { log: quiet });
    assert.equal(reading.status, 'completed');
    assert.deepEqual(tasks.items.find((t) => t.id === 'own'), own);
    assert.equal(extractMarker(own.notes), null);
});

test('a dry run needs no Google client', async () => {
    assert.equal((await syncCalendar(null, lessons, { dryRun: true, log: quiet })).total, 4);
    assert.equal((await syncTasks(null, homework, { dryRun: true, log: quiet })).total, 3);
});
