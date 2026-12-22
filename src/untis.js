import { WebUntis } from 'webuntis';
import { config, requireUntisConfig } from './config.js';

function midnight(value, addDays = 0) {
    const date = new Date(value);
    date.setDate(date.getDate() + addDays);
    date.setHours(0, 0, 0, 0);
    return date;
}

const toSchoolYear = ({ name, startDate, endDate }) => ({ name, start: midnight(startDate), end: midnight(endDate) });

export function syncRange(now = new Date()) {
    return { start: midnight(now, -config.behavior.daysBack), end: midnight(now, config.behavior.daysAhead) };
}

export async function getSchoolYear(untis) {
    return toSchoolYear(await untis.getCurrentSchoolyear());
}

// WebUntis rejects a range that spans two school years, so ask for each one separately.
async function splitBySchoolYear(untis, start, end) {
    let years = [];
    try {
        years = ((await untis.getSchoolyears()) || []).map(toSchoolYear).sort((a, b) => a.start - b.start);
    } catch {
        // some schools don't allow this, then just try the whole range
    }
    const ranges = years
        .map((year) => ({
            start: new Date(Math.max(start, year.start)),
            end: new Date(Math.min(end, year.end))
        }))
        .filter((range) => range.start <= range.end);
    return ranges.length ? ranges : [{ start, end }];
}

export async function withUntis(fn) {
    requireUntisConfig();
    const { school, username, password, server } = config.webuntis;
    const untis = new WebUntis(school, username, password, server);
    await untis.login();
    try {
        return await fn(untis);
    } finally {
        await untis.logout().catch(() => {});
    }
}

export async function fetchTimetable(untis, start, end) {
    const lessons = [];
    for (const range of await splitBySchoolYear(untis, start, end)) {
        lessons.push(...((await untis.getOwnTimetableForRange(range.start, range.end)) || []));
    }
    return lessons.filter((lesson) => lesson.code !== 'cancelled');
}

export async function fetchHomework(untis, start, end) {
    const homeworks = [];
    const lessons = [];
    for (const range of await splitBySchoolYear(untis, start, end)) {
        const data = await untis.getHomeWorksFor(range.start, range.end);
        homeworks.push(...(data.homeworks || []));
        lessons.push(...(data.lessons || []));
    }
    return { homeworks, lessons };
}
