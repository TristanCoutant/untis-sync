// Writes .ics files: works with every calendar app that can import or subscribe
// (Tuta, Apple, Outlook, Proton, Thunderbird, ...).
import { exec } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { buildCalendar, writeCalendarFile } from '../ics.js';
import { ymd } from '../untis.js';
import { mapBlockToEvent } from '../utils/eventMapper.js';
import { buildBlocks, hhmmToClock } from '../utils/eventMerger.js';
import { mapHomeworkToEvents } from '../utils/homework.js';

const run = promisify(exec);

export default {
    name: 'ics',

    missing: () => [],

    async sync({ lessons, homework }, context) {
        const { log } = context;
        const written = [];
        if (lessons) {
            const result = writeLessons(lessons, context);
            if (result.file) written.push(result.file);
            log.info(
                `Stundenplan: ${lessons.length} lessons -> ${result.blocks} blocks` +
                    (result.file ? ` -> ${result.file}` : '')
            );
        }
        if (homework) {
            const result = writeHomework(homework, context);
            if (result.file) written.push(result.file);
            log.info(
                `Hausaufgaben: ${homework.homeworks.length} entries -> ${result.events} events` +
                    (result.file ? ` -> ${result.file}` : '')
            );
        }
        if (written.length) {
            await publish(context);
            printSubscribeHint(written, context);
        }
    }
};

function writeLessons(lessons, { config, log, dryRun }) {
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

function writeHomework({ homeworks, lessons }, { config, log, dryRun }) {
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

async function publish({ config, log }) {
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

function printSubscribeHint(files, { config, log }) {
    const base = config.ics.publicBaseUrl.replace(/\/+$/, '');
    if (!base) {
        log.info('Import the .ics files into your calendar app, or put them online and subscribe (see docs/tutorial.md#ics).');
        return;
    }
    for (const file of files) {
        log.info(`Subscription URL: ${base}/${file.split(/[\\/]/).pop()}`);
    }
}
