import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { config, requireGoogleConfig } from './config.js';
import { withUntis, syncRange, getSchoolYear, ymd, fetchTimetable, fetchHomework } from './untis.js';
import { buildBlocks, hhmmToClock } from './utils/eventMerger.js';
import { mapBlockToEvent } from './utils/eventMapper.js';
import { mapHomeworkToEvents } from './utils/homework.js';
import { buildCalendar, writeCalendarFile } from './ics.js';
import { syncHomeworkToTrello } from './trello.js';
import { createLogger } from './logger.js';

const log = createLogger('sync');
const run = promisify(exec);

async function main() {
    const args = new Set(process.argv.slice(2));
    const onlyCalendar = args.has('--calendar-only');
    const onlyHomework = args.has('--tasks-only') || args.has('--homework-only');
    const checkLogin = args.has('--check-login');
    const dryRun = args.has('--dry-run');

    if (checkLogin) {
        return withUntis(async () => {
            log.info('WebUntis login OK.');
        });
    }

    const wantLessons = config.behavior.syncCalendar && !onlyHomework;
    const wantHomework = config.behavior.syncHomework && !onlyCalendar;
    const toTuta = config.targets.includes('tuta');
    const toGoogle = config.targets.includes('google');

    // Fail before logging in anywhere. A dry run never talks to Google.
    if (toGoogle && !dryRun) requireGoogleConfig({ calendar: wantLessons });

    await withUntis(async (untis) => {
        const schoolYear = await getSchoolYear(untis);
        const range =
            config.behavior.scope === 'year'
                ? { start: schoolYear.start, end: schoolYear.end }
                : syncRange(new Date());

        log.info(
            `School year ${schoolYear.name}; scope ${config.behavior.scope}; ` +
                `range ${ymd(range.start)} .. ${ymd(range.end)}; target ${config.targets.join(' + ')}${dryRun ? ' (dry-run)' : ''}`
        );

        if (range.start > range.end) {
            log.warn('Computed range is empty (outside the school year); nothing to do.');
            return;
        }

        const lessons = wantLessons ? await fetchTimetable(untis, range.start, range.end) : null;
        const homework = wantHomework ? await loadHomework(untis, range) : null;

        if (toTuta) await syncTuta({ lessons, homework, dryRun });
        if (homework) await pushToTrello(homework, { dryRun });
        if (toGoogle) await syncGoogle({ lessons, homework, dryRun });
    });

    log.info('Sync finished.');
}

// Some schools do not use the homework module; the timetable must still sync.
async function loadHomework(untis, range) {
    try {
        return await fetchHomework(untis, range.start, range.end);
    } catch (error) {
        log.error(`Homework could not be read (${error.message}). Set SYNC_HOMEWORK=false if your school does not use it.`);
        process.exitCode = 1;
        return null;
    }
}

async function syncTuta({ lessons, homework, dryRun }) {
    const written = [];
    if (lessons) {
        const result = writeLessons(lessons, { dryRun });
        if (result.file) written.push(result.file);
        log.info(
            `Stundenplan: ${lessons.length} lessons -> ${result.blocks} blocks` + (result.file ? ` -> ${result.file}` : '')
        );
    }
    if (homework) {
        const result = writeHomework(homework, { dryRun });
        if (result.file) written.push(result.file);
        log.info(
            `Hausaufgaben: ${homework.homeworks.length} entries -> ${result.events} events` +
                (result.file ? ` -> ${result.file}` : '')
        );
    }
    if (written.length) {
        await publish();
        printSubscribeHint(written);
    }
}

function writeLessons(lessons, { dryRun }) {
    const blocks = buildBlocks(lessons, { maxGapMinutes: config.behavior.mergeMaxGapMinutes });
    const events = blocks.map((block) => mapBlockToEvent(block, { titleMode: config.behavior.blockTitle }));

    if (dryRun) {
        const today = ymd(new Date()).replace(/-/g, '');
        const upcoming = blocks.filter((block) => block.date >= today).slice(0, 10);
        for (const block of upcoming) {
            const title = mapBlockToEvent(block, { titleMode: config.behavior.blockTitle }).title;
            log.info(
                `  [dry-run] ${block.date} ${hhmmToClock(block.startTime)}-${hhmmToClock(block.endTime)} ` +
                    `(${block.lessons.length}x) ${title}`
            );
        }
        if (!upcoming.length) log.info('  [dry-run] no lessons left in the school year');
        return { blocks: blocks.length, file: null };
    }

    // Safety guard: an empty timetable is usually a failed fetch, so keep the
    // last good .ics instead of publishing an empty calendar.
    if (lessons.length === 0) {
        log.warn('Stundenplan: WebUntis returned 0 lessons; keeping the previous .ics untouched.');
        return { blocks: 0, file: null };
    }

    const calendar = buildCalendar({
        calendarName: config.ics.lessonCalendarName,
        timezone: config.behavior.timezone,
        events,
        refreshHours: config.ics.refreshHours
    });
    const file = writeCalendarFile(join(config.ics.outDir, config.ics.lessonFile), calendar);
    return { blocks: blocks.length, file };
}

function writeHomework({ homeworks, lessons }, { dryRun }) {
    const events = mapHomeworkToEvents(homeworks, lessons, { prefix: config.behavior.tasksPrefix });

    if (dryRun) {
        for (const event of events.slice(0, 5)) {
            const [y, m, d] = event.start;
            log.info(`  [dry-run] ${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')} ${event.summary}`);
        }
        return { events: events.length, file: null };
    }

    if (homeworks.length === 0) {
        log.warn('Hausaufgaben: WebUntis returned 0 entries; keeping the previous .ics untouched.');
        return { events: 0, file: null };
    }

    const calendar = buildCalendar({
        calendarName: config.ics.homeworkCalendarName,
        timezone: config.behavior.timezone,
        events,
        refreshHours: config.ics.refreshHours
    });
    const file = writeCalendarFile(join(config.ics.outDir, config.ics.homeworkFile), calendar);
    return { events: events.length, file };
}

// A Trello outage must not stop the calendar files from being written.
async function pushToTrello({ homeworks, lessons }, { dryRun }) {
    const { trello, behavior } = config;
    if (!trello.key || !trello.token || !trello.listId) return;
    const events = mapHomeworkToEvents(homeworks, lessons);
    try {
        const r = await syncHomeworkToTrello(events, { trello, timezone: behavior.timezone, dryRun, log });
        log.info(`Trello: ${r.open} open homework -> ${r.created} new cards, ${r.skipped} skipped`);
    } catch (error) {
        log.error(`Trello sync failed: ${error.message}`);
        process.exitCode = 1;
    }
}

async function publish() {
    const cmd = config.ics.publishCmd;
    if (!cmd) return;
    if (!existsSync(config.ics.outDir)) return;
    try {
        const { stdout, stderr } = await run(cmd, { cwd: config.ics.outDir, timeout: 120000 });
        if (stdout?.trim()) log.info(`Publish: ${stdout.trim().split('\n').pop()}`);
        if (stderr?.trim()) log.warn(`Publish: ${stderr.trim()}`);
    } catch (error) {
        log.error(`Publish command failed: ${error.message}`);
        process.exitCode = 1;
    }
}

function printSubscribeHint(files) {
    const base = config.ics.publicBaseUrl.replace(/\/+$/, '');
    if (!base) {
        log.info('Tuta: import the .ics via "+ -> Import", or set ICS_PUBLIC_BASE_URL and subscribe via "+ -> From URL".');
        return;
    }
    for (const file of files) {
        log.info(`Tuta subscription URL: ${base}/${file.split(/[\\/]/).pop()}`);
    }
}

// googleapis is only loaded when it is needed, so Tuta users can leave it out.
async function syncGoogle({ lessons, homework, dryRun }) {
    const { syncCalendar } = await import('./gcal.js');
    const { syncTasks } = await import('./gtasks.js');

    let calendarApi = null;
    let tasksApi = null;
    if (!dryRun) {
        const { google, loadAuthorizedClient } = await import('./google.js');
        const auth = loadAuthorizedClient(config.google.tokenFile);
        calendarApi = google.calendar({ version: 'v3', auth });
        tasksApi = google.tasks({ version: 'v1', auth });
    }

    if (lessons) {
        const result = await syncCalendar(calendarApi, lessons, { dryRun, log });
        log.info(`Google Calendar: ${JSON.stringify(result)}`);
    }
    if (homework) {
        const result = await syncTasks(tasksApi, homework, { dryRun, log });
        log.info(`Google Tasks: ${JSON.stringify(result)}`);
    }
}

main().catch((error) => {
    log.error(error.stack || error.message);
    process.exit(1);
});
