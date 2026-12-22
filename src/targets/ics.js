// Writes .ics files: works with every calendar app that can import or subscribe
// (Tuta, Apple, Outlook, Proton, Thunderbird, ...).
import { exec } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { buildCalendar, writeCalendarFile } from '../ics.js';
import { buildBlocks, clock, mapBlockToEvent } from '../utils/blocks.js';
import { isoDay, ymd } from '../utils/dates.js';
import { mapHomeworkToEvents } from '../utils/homework.js';

const run = promisify(exec);

export default {
    name: 'ics',

    missing: () => [],

    async sync({ lessons, homework }, context) {
        const files = [lessons && writeLessons(lessons, context), homework && writeHomework(homework, context)];
        const written = files.filter(Boolean);
        if (written.length) {
            await publish(context);
            printLinks(written, context);
        }
    }
};

function writeLessons(lessons, context) {
    const { config, log, dryRun } = context;
    const blocks = buildBlocks(lessons, { maxGapMinutes: config.behavior.mergeMaxGapMinutes });
    const events = blocks.map((block) => mapBlockToEvent(block, { titleMode: config.behavior.blockTitle }));
    log.info(`Stundenplan: ${lessons.length} lessons -> ${blocks.length} blocks`);

    if (dryRun) {
        const today = ymd(new Date()).replaceAll('-', '');
        const upcoming = blocks.map((block, i) => ({ ...block, title: events[i].title })).filter((b) => b.date >= today);
        for (const { date, startTime, endTime, title } of upcoming.slice(0, 10)) {
            log.info(`  [dry-run] ${date} ${clock(startTime)}-${clock(endTime)} ${title}`);
        }
        if (!upcoming.length) log.info('  [dry-run] no lessons left in the school year');
        return null;
    }
    return writeFile(lessons, events, config.ics.lessonFile, config.ics.lessonCalendarName, context);
}

function writeHomework({ homeworks, lessons }, context) {
    const { config, log, dryRun } = context;
    const events = mapHomeworkToEvents(homeworks, lessons, { prefix: config.behavior.tasksPrefix });
    log.info(`Hausaufgaben: ${homeworks.length} entries -> ${events.length} events`);

    if (dryRun) {
        for (const event of events.slice(0, 5)) log.info(`  [dry-run] ${isoDay(event.start)} ${event.summary}`);
        return null;
    }
    return writeFile(homeworks, events, config.ics.homeworkFile, config.ics.homeworkCalendarName, context);
}

function writeFile(received, events, name, calendarName, { config, log }) {
    // An empty answer is usually a failed fetch, so keep the old file.
    if (!received.length) {
        log.warn(`WebUntis returned nothing; ${name} was not changed.`);
        return null;
    }
    const { timezone } = config.behavior;
    const calendar = buildCalendar({ calendarName, timezone, events, refreshHours: config.ics.refreshHours });
    const file = writeCalendarFile(join(config.ics.outDir, name), calendar);
    log.info(`Saved ${file}`);
    return name;
}

async function publish({ config, log }) {
    const cmd = config.ics.publishCmd;
    if (!cmd) return;
    try {
        const { stdout, stderr } = await run(cmd, { cwd: config.ics.outDir, timeout: 120000 });
        if (stdout?.trim()) log.info(`Publish: ${stdout.trim().split('\n').pop()}`);
        if (stderr?.trim()) log.warn(`Publish: ${stderr.trim()}`);
    } catch (error) {
        log.error(`Publish command failed: ${error.message}`);
        process.exitCode = 1;
    }
}

function printLinks(names, { config, log }) {
    const base = config.ics.publicBaseUrl.replace(/\/+$/, '');
    if (!base) {
        log.info('Import the .ics files into your calendar app, or put them online and subscribe (see docs/tutorial.md#ics).');
        return;
    }
    for (const name of names) log.info(`Subscription URL: ${base}/${name}`);
}
