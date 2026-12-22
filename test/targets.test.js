// Every target except ics and google, against invented answers of the services.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { buildCalendar } from '../src/ics.js';
import { syncCollection } from '../src/targets/caldav.js';
import { parseTargets, targets } from '../src/targets/index.js';
import { openHomework } from '../src/targets/shared.js';
import todoist from '../src/targets/todoist.js';
import trello, { dueAt } from '../src/targets/trello.js';
import { mapHomeworkToEvents } from '../src/utils/homework.js';
import { homework, lessons, quiet } from './fixtures.js';

const realFetch = globalThis.fetch;
afterEach(() => {
    globalThis.fetch = realFetch;
});

// Answers requests with routes["METHOD /path"] and records everything that was written.
function fakeApi(routes) {
    const writes = [];
    globalThis.fetch = async (url, { method, body }) => {
        const key = `${method} ${new URL(url).pathname}`;
        assert.ok(key in routes, `unexpected request: ${key}`);
        if (method !== 'GET') writes.push(JSON.parse(body));
        return Response.json(routes[key]);
    };
    return writes;
}

const config = {
    behavior: { timezone: 'Europe/Berlin' },
    trello: { key: 'k', token: 't', listId: 'L', labelId: '', dueTime: '07:55', ignoreSubjects: [] },
    todoist: { token: 't', projectId: '', ignoreSubjects: [] },
    caldav: {},
    google: { tokenFile: 'does-not-exist' }
};
const context = { config, log: quiet, dryRun: false, offline: false };

test('TARGET: one, several, the alias tuta, and typos', () => {
    const names = (value) => parseTargets(value).map((t) => t.name);
    assert.deepEqual(names('ics'), ['ics']);
    assert.deepEqual(names(' Google , tuta, trello, ics '), ['google', 'ics', 'trello']);
    assert.throws(() => parseTargets('outlook'), /Invalid TARGET "outlook"/);
    assert.throws(() => parseTargets(' , '), /Invalid TARGET/);
});

test('every target reports missing settings and has a working offline dry run', async () => {
    const empty = {
        ...config,
        behavior: { ...config.behavior, mergeMaxGapMinutes: 20, tasksPrefix: 'HA:' },
        trello: { ...config.trello, key: '', token: '', listId: '' },
        todoist: { ...config.todoist, token: '' },
        ics: {}
    };
    globalThis.fetch = () => assert.fail('an offline dry run must not connect');
    for (const target of targets) {
        const missing = target.missing(empty, { lessons: true, homework: true });
        assert.equal(missing.length > 0, target.name !== 'ics', target.name);
        await target.sync({ lessons, homework }, { config: empty, log: quiet, dryRun: true, offline: true });
        await target.sync({ lessons: null, homework: null }, { config: empty, log: quiet, dryRun: true, offline: true });
    }
});

test('open homework: due today or later, without ignored subjects', () => {
    const open = (day, ignoreSubjects) =>
        openHomework(homework, { timezone: 'Europe/Berlin', ignoreSubjects, now: new Date(day) }).length;
    assert.equal(open('2030-01-21T20:00:00Z'), 2);
    assert.equal(open('2030-01-22T20:00:00Z'), 1);
    assert.equal(open('2030-01-21T20:00:00Z', ['mathe']), 0);
});

test('trello: creates only what is missing, archived cards count as known', async () => {
    const routes = {
        'GET /1/lists/L': { idBoard: 'B' },
        'GET /1/boards/B/cards': [{ name: 'x', desc: 'untis-sync: hw-11', due: null, closed: true }],
        'POST /1/cards': {}
    };
    const writes = fakeApi(routes);
    await trello.sync({ homework }, context);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].name, 'Mathe: S. 12, Nr. 3; a) und b)');
    assert.equal(writes[0].due, '2030-12-01T06:55:00.000Z');
    assert.match(writes[0].desc, /untis-sync: hw-12$/);

    // a card made by hand for the same day and subject
    routes['GET /1/boards/B/cards'].push({ name: 'Mathe lernen', desc: '', due: '2030-12-01T06:00:00.000Z', closed: false });
    await trello.sync({ homework }, context);
    assert.equal(writes.length, 1);
});

test('trello: a dry run writes nothing', async () => {
    const writes = fakeApi({ 'GET /1/lists/L': { idBoard: 'B' }, 'GET /1/boards/B/cards': [] });
    await trello.sync({ homework }, { ...context, dryRun: true });
    assert.equal(writes.length, 0);
});

test('trello: due time is local, also close to midnight', () => {
    assert.equal(dueAt([2030, 1, 7], '07:55', 'Europe/Berlin').toISOString(), '2030-01-07T06:55:00.000Z');
    assert.equal(dueAt([2030, 7, 7], '23:59', 'Europe/Berlin').toISOString(), '2030-07-07T21:59:00.000Z');
});

test('todoist: finished tasks are not created again', async () => {
    const writes = fakeApi({
        'GET /api/v1/tasks': { results: [], next_cursor: null },
        'GET /api/v1/tasks/completed/by_completion_date': { items: [{ content: 'x', description: 'untis-sync: hw-11' }] },
        'POST /api/v1/tasks': {}
    });
    await todoist.sync({ homework }, context);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].due_date, '2030-12-01');
});

test('errors never contain keys', async () => {
    globalThis.fetch = async () => new Response('', { status: 401 });
    const secret = { ...context, config: { ...config, trello: { ...config.trello, key: 'SECRET1', token: 'SECRET2' } } };
    await assert.rejects(trello.sync({ homework }, secret), (e) => /HTTP 401/.test(e.message) && !/SECRET/.test(e.message));
});

test('caldav: insert, no change, update, delete; foreign and ticked-off entries stay', async () => {
    const objects = new Map([['foreign', 'BEGIN:VEVENT\r\nUID:birthday\r\nDTSTART:20300101\r\nEND:VEVENT']]);
    const ok = { ok: true };
    const client = {
        fetchCalendarObjects: async () => [...objects].map(([url, data]) => ({ url, data })),
        createCalendarObject: async ({ filename, iCalString }) => (objects.set(filename, iCalString), ok),
        updateCalendarObject: async ({ calendarObject: o }) => (objects.set(o.url, o.data), ok),
        deleteCalendarObject: async ({ calendarObject: o }) => (objects.delete(o.url), ok)
    };
    const events = mapHomeworkToEvents(homework.homeworks, homework.lessons).map((e) => ({ ...e, todo: true }));
    const sync = async (list, received = list.length) => {
        const job = { label: 'x', prefix: 'hw-', component: 'VTODO', received, keepPast: true, events: list };
        const options = { timezone: 'Europe/Berlin', log: quiet, now: new Date('2030-01-10') };
        const r = await syncCollection(client, {}, job, options);
        return [r.inserted, r.updated, r.deleted];
    };

    assert.deepEqual(await sync(events), [2, 0, 0]);
    assert.deepEqual(await sync(events), [0, 0, 0]);
    assert.deepEqual(await sync([{ ...events[0], summary: 'new' }, events[1]]), [0, 1, 0]);
    assert.deepEqual(await sync([], 0), [0, 0, 0]);

    const url = 'hw-11-untis-sync.ics';
    objects.set(url, objects.get(url).replace('NEEDS-ACTION', 'COMPLETED'));
    assert.deepEqual(await sync([events[0]]), [0, 0, 1]); // hw-12 is gone, hw-11 stays ticked off
    assert.match(objects.get(url), /COMPLETED/);
    assert.ok(objects.has('foreign'));
});

test('caldav: stored entries have no METHOD', () => {
    const [event] = mapHomeworkToEvents(homework.homeworks, homework.lessons);
    assert.doesNotMatch(buildCalendar({ events: [event], stored: true }), /METHOD/);
});
