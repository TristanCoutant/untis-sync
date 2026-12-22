import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { config, parseTargets, resolvePath } from '../src/config.js';
import { buildCalendar } from '../src/ics.js';
import { dueAt } from '../src/trello.js';
import { mapBlockToEvent } from '../src/utils/eventMapper.js';
import { buildBlocks } from '../src/utils/eventMerger.js';
import { mapHomeworkToEvents } from '../src/utils/homework.js';
import { homework, lessons } from './fixtures.js';

const unfold = (ics) => ics.replace(/\r\n /g, '');

test('TARGET accepts tuta, google, both and the old name ics', () => {
    assert.deepEqual(parseTargets('tuta'), ['tuta']);
    assert.deepEqual(parseTargets('ics'), ['tuta']);
    assert.deepEqual(parseTargets(' Google , tuta '), ['google', 'tuta']);
    assert.throws(() => parseTargets('outlook'), /Invalid TARGET/);
});

test('paths: ~ is the home folder, relative paths start at the project', () => {
    assert.equal(resolvePath('~/untis', 'out'), join(homedir(), 'untis'));
    assert.equal(resolvePath('', 'out'), join(config.projectRoot, 'out'));
});

test('periods become blocks; long gaps split them', () => {
    const spans = (gap) => buildBlocks(lessons, { maxGapMinutes: gap }).map((b) => [b.date, b.startTime, b.endTime]);
    assert.deepEqual(spans(20), [
        ['20300107', 755, 1035],
        ['20300107', 1135, 1220],
        ['20300701', 755, 840]
    ]);
    assert.equal(spans(5).length, 4);
});

test('homework: no duplicates, no finished entries, sorted by due date, spaced prefix', () => {
    const events = mapHomeworkToEvents(homework.homeworks, homework.lessons, { prefix: 'HA:' });
    assert.deepEqual(events.map((e) => e.uid), ['hw-11@untis-sync', 'hw-12@untis-sync']);
    assert.equal(events[0].summary, 'HA: Mathe: Lesen');
});

test('the calendar file follows RFC 5545', () => {
    const events = [
        ...buildBlocks(lessons).map((b) => mapBlockToEvent(b)),
        ...mapHomeworkToEvents(homework.homeworks, homework.lessons)
    ];
    const ics = buildCalendar({ calendarName: 'Test', events });

    assert.ok(!/[^\r]\n/.test(ics), 'every line ends with CRLF');
    for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, `too long: ${line}`);
    assert.equal(ics.match(/BEGIN:VEVENT/g).length, 5);
    assert.equal(ics.match(/END:VEVENT/g).length, 5);
    const uids = unfold(ics).match(/^UID:.*$/gm);
    assert.equal(new Set(uids).size, uids.length);
    assert.match(unfold(ics), /DTSTART;TZID=Europe\/Berlin:20300107T075500/);
    assert.match(unfold(ics), /DTSTART;VALUE=DATE:20301201\r\nDTEND;VALUE=DATE:20301202/);
    assert.match(unfold(ics), /LOCATION:R1\\, R2\\, Labor\\; groß/);
});

test('other time zones are written in UTC, summer and winter', () => {
    const at = (month) => ({ uid: `x${month}`, title: 'x', start: [2030, month, 7, 8, 0], end: [2030, month, 7, 9, 0] });
    const ics = buildCalendar({ calendarName: 'x', timezone: 'Europe/London', events: [at(1), at(7)] });
    assert.match(ics, /DTSTART:20300107T080000Z/);
    assert.match(ics, /DTSTART:20300707T070000Z/);
});

test('Trello due time is local, also close to midnight', () => {
    assert.equal(dueAt([2030, 1, 7], '07:55', 'Europe/Berlin').toISOString(), '2030-01-07T06:55:00.000Z');
    assert.equal(dueAt([2030, 7, 7], '23:59', 'Europe/Berlin').toISOString(), '2030-07-07T21:59:00.000Z');
});
