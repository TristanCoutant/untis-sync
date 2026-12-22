import { WebUntis } from 'webuntis';
import { config, requireUntisConfig } from './config.js';

export function untisDateToDate(value) {
    const s = String(value).padStart(8, '0');
    return new Date(
        Number(s.slice(0, 4)),
        Number(s.slice(4, 6)) - 1,
        Number(s.slice(6, 8))
    );
}

export function formatUntisDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
}

export function ymd(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function syncRange(now = new Date()) {
    const start = new Date(now);
    start.setDate(start.getDate() - config.behavior.daysBack);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setDate(end.getDate() + config.behavior.daysAhead);
    end.setHours(0, 0, 0, 0);
    return { start, end };
}

export async function getSchoolYear(untis) {
    const sy = await untis.getCurrentSchoolyear();
    const start = new Date(sy.startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(sy.endDate);
    end.setHours(0, 0, 0, 0);
    return { name: sy.name, start, end };
}

export async function getSchoolYears(untis) {
    try {
        const years = await untis.getSchoolyears();
        return (years || [])
            .map((sy) => {
                const start = new Date(sy.startDate);
                start.setHours(0, 0, 0, 0);
                const end = new Date(sy.endDate);
                end.setHours(0, 0, 0, 0);
                return { name: sy.name, start, end };
            })
            .sort((a, b) => a.start - b.start);
    } catch {
        return [];
    }
}

// WebUntis rejects a single range that spans two school years, so split the
// requested window per school year. This keeps the window at a full 4 weeks
// even right before the summer holidays.
export async function splitBySchoolYear(untis, start, end) {
    const years = await getSchoolYears(untis);
    if (!years.length) return [{ start, end }];
    const ranges = [];
    for (const year of years) {
        const s = new Date(Math.max(start.getTime(), year.start.getTime()));
        const e = new Date(Math.min(end.getTime(), year.end.getTime()));
        if (s <= e) ranges.push({ start: s, end: e, year: year.name });
    }
    return ranges.length ? ranges : [{ start, end }];
}

export async function withUntis(fn) {
    requireUntisConfig();
    const untis = new WebUntis(
        config.webuntis.school,
        config.webuntis.username,
        config.webuntis.password,
        config.webuntis.server
    );
    await untis.login();
    try {
        return await fn(untis);
    } finally {
        try {
            await untis.logout();
        } catch {
            /* ignore logout errors */
        }
    }
}

export async function fetchTimetable(untis, start, end) {
    const ranges = await splitBySchoolYear(untis, start, end);
    const lessons = [];
    for (const r of ranges) {
        const part = await untis.getOwnTimetableForRange(r.start, r.end);
        if (part) lessons.push(...part);
    }
    return lessons.filter((lesson) => lesson.code !== 'cancelled');
}

export async function fetchHomework(untis, start, end) {
    const ranges = await splitBySchoolYear(untis, start, end);
    const homeworks = [];
    const lessons = [];
    for (const r of ranges) {
        const data = await untis.getHomeWorksFor(r.start, r.end);
        homeworks.push(...(data.homeworks || []));
        lessons.push(...(data.lessons || []));
    }
    return { homeworks, lessons };
}
