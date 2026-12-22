import { config } from './config.js';
import { createLogger } from './logger.js';
import { parseTargets } from './targets/index.js';
import { fetchHomework, fetchTimetable, getSchoolYear, syncRange, withUntis } from './untis.js';
import { ymd } from './utils/dates.js';

const log = createLogger('sync');

async function main() {
    const args = new Set(process.argv.slice(2));
    if (args.has('--check-login')) {
        return withUntis(async () => {
            log.info('WebUntis login OK.');
        });
    }

    const dryRun = args.has('--dry-run');
    const onlyCalendar = args.has('--calendar-only');
    const onlyHomework = args.has('--tasks-only') || args.has('--homework-only');
    const wants = {
        lessons: config.behavior.syncCalendar && !onlyHomework,
        homework: config.behavior.syncHomework && !onlyCalendar
    };

    // Check all settings before logging in anywhere. A dry run works without them.
    const jobs = parseTargets(config.target).map((target) => ({ target, missing: target.missing(config, wants) }));
    for (const { target, missing } of jobs.filter((job) => job.missing.length)) {
        const message = `Settings missing for ${target.name}: ${missing.join(', ')}`;
        if (!dryRun) throw new Error(message);
        log.warn(message);
    }

    const data = await withUntis((untis) => readWebUntis(untis, wants, { dryRun, names: jobs.map((j) => j.target.name) }));
    if (!data) return;

    // One target failing must not stop the others.
    for (const { target, missing } of jobs) {
        try {
            await target.sync(data, { config, log, dryRun, offline: missing.length > 0 });
        } catch (error) {
            log.error(`${target.name} failed: ${error.message}`);
            process.exitCode = 1;
        }
    }
    log.info(process.exitCode ? 'Sync finished with errors.' : 'Sync finished.');
}

async function readWebUntis(untis, wants, { dryRun, names }) {
    const schoolYear = await getSchoolYear(untis);
    const range = config.behavior.scope === 'year' ? schoolYear : syncRange(new Date());
    log.info(
        `School year ${schoolYear.name}; scope ${config.behavior.scope}; range ${ymd(range.start)} .. ${ymd(range.end)}; ` +
            `target ${names.join(' + ')}${dryRun ? ' (dry-run)' : ''}`
    );
    if (range.start > range.end) {
        log.warn('Computed range is empty (outside the school year); nothing to do.');
        return null;
    }
    return {
        lessons: wants.lessons ? await fetchTimetable(untis, range.start, range.end) : null,
        homework: wants.homework ? await loadHomework(untis, range) : null
    };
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

main().catch((error) => {
    log.error(error.stack || error.message);
    process.exit(1);
});
