// Turns single WebUntis periods into calendar blocks.
//
// A "block" is one calendar event that spans several periods, e.g.
//   07:55 - 09:30  Mathe, Mathe, Physik
// The short 5/10 minute breaks between periods are swallowed, anything longer
// (free period, lunch break) starts a new block. That is what
// MERGE_MAX_GAP_MINUTES controls.

const DEFAULT_MAX_GAP_MINUTES = 20;

export function buildBlocks(lessons, { maxGapMinutes = DEFAULT_MAX_GAP_MINUTES } = {}) {
    const byDay = new Map();
    for (const lesson of lessons) {
        if (!hasTime(lesson.startTime) || !hasTime(lesson.endTime)) continue;
        const day = String(lesson.date);
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day).push(lesson);
    }

    const blocks = [];
    for (const [day, dayLessons] of byDay) {
        const sorted = dayLessons
            .slice()
            .sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);

        let block = null;
        for (const lesson of sorted) {
            if (block && gapMinutes(block.endTime, lesson.startTime) <= maxGapMinutes) {
                block.lessons.push(lesson);
                block.endTime = Math.max(block.endTime, lesson.endTime);
                continue;
            }
            block = {
                date: day,
                startTime: lesson.startTime,
                endTime: lesson.endTime,
                lessons: [lesson]
            };
            blocks.push(block);
        }
    }

    return blocks.sort((a, b) => a.date.localeCompare(b.date) || a.startTime - b.startTime);
}

function hasTime(value) {
    return Number.isFinite(value) && value > 0;
}

function gapMinutes(endTime, startTime) {
    return toMinutes(startTime) - toMinutes(endTime);
}

export function toMinutes(hhmm) {
    const h = Math.floor(hhmm / 100);
    const m = hhmm % 100;
    return h * 60 + m;
}

export function hhmmToClock(hhmm) {
    return `${String(Math.floor(hhmm / 100)).padStart(2, '0')}:${String(hhmm % 100).padStart(2, '0')}`;
}

// --- Google Calendar: only joins periods with the same subject and room ---

export function mergeConsecutiveEvents(events, { maxGapMinutes = 15 } = {}) {
    const merged = [];
    const sorted = [...events].sort(compareEvents);

    for (const event of sorted) {
        const last = merged[merged.length - 1];
        if (last && shouldMergeEvents(last, event, maxGapMinutes)) {
            last.end = event.end;
        } else {
            merged.push({ ...event });
        }
    }

    return merged;
}

function compareEvents(a, b) {
    for (let i = 0; i < 5; i++) {
        if (a.start[i] !== b.start[i]) return a.start[i] - b.start[i];
    }
    return 0;
}

function shouldMergeEvents(current, next, maxGapMinutes) {
    if (!next) return false;
    return (
        current.title === next.title &&
        current.location === next.location &&
        isSameDay(current, next) &&
        isDirectlyFollowing(current, next, maxGapMinutes)
    );
}

function isSameDay(current, next) {
    return (
        current.start[0] === next.start[0] &&
        current.start[1] === next.start[1] &&
        current.start[2] === next.start[2]
    );
}

function isDirectlyFollowing(current, next, maxGapMinutes) {
    const currentEndMinutes = current.end[3] * 60 + current.end[4];
    const nextStartMinutes = next.start[3] * 60 + next.start[4];
    const gap = nextStartMinutes - currentEndMinutes;
    return gap >= 0 && gap <= maxGapMinutes;
}
