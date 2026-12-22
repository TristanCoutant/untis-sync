// Turns WebUntis lessons into blocks: one event for several lessons in a row.
// A break longer than MERGE_MAX_GAP_MINUTES starts a new block.
import { nextDay, pad, parseUntisDate, parseUntisTime } from './dates.js';
import { roomsOf, subjectOf, teachersOf } from './lesson.js';

const minutes = (hhmm) => Math.floor(hhmm / 100) * 60 + (hhmm % 100);
const unique = (values) => [...new Set(values)];

export const clock = (hhmm) => parseUntisTime(hhmm).map(pad).join(':');

export function buildBlocks(lessons, { maxGapMinutes = 20 } = {}) {
    const sorted = lessons
        .filter((lesson) => lesson.startTime > 0 && lesson.endTime > 0)
        .sort((a, b) => a.date - b.date || a.startTime - b.startTime || a.endTime - b.endTime);

    const blocks = [];
    for (const lesson of sorted) {
        const block = blocks.at(-1);
        const date = String(lesson.date);
        if (block?.date === date && minutes(lesson.startTime) - minutes(block.endTime) <= maxGapMinutes) {
            block.lessons.push(lesson);
            block.endTime = Math.max(block.endTime, lesson.endTime);
        } else {
            blocks.push({ date, startTime: lesson.startTime, endTime: lesson.endTime, lessons: [lesson] });
        }
    }
    return blocks;
}

export function mapBlockToEvent(block, { titleMode = 'subjects' } = {}) {
    const day = parseUntisDate(block.date);
    const subjects = unique(block.lessons.map(subjectOf).filter(Boolean));
    const rooms = unique(block.lessons.map((lesson) => roomsOf(lesson).join('-')).filter(Boolean));

    return {
        start: [...day, ...parseUntisTime(block.startTime)],
        end: block.endTime < 2400 ? [...day, ...parseUntisTime(block.endTime)] : [...nextDay(day), 0, 0],
        title: blockTitle(subjects, titleMode),
        location: rooms.join(', '),
        description: blockDescription(block),
        uid: `block-${block.date}-${block.startTime}@untis-sync`
    };
}

function blockTitle(subjects, titleMode) {
    if (titleMode === 'schule' || !subjects.length) return 'Schule';
    if (subjects.length <= 3) return subjects.join(' · ');
    return `${subjects.slice(0, 2).join(' · ')} +${subjects.length - 2}`;
}

function blockDescription({ lessons }) {
    const lines = lessons.map((lesson) =>
        [
            `${clock(lesson.startTime)}–${clock(lesson.endTime)}`,
            subjectOf(lesson) || 'Stunde',
            roomsOf(lesson).join('-'),
            teachersOf(lesson)[0]
        ]
            .filter(Boolean)
            .join(' · ')
    );

    const teachers = unique(lessons.flatMap(teachersOf));
    const notes = [
        teachers.length && `Lehrer: ${teachers.join(', ')}`,
        `${lessons.length} ${lessons.length === 1 ? 'Stunde' : 'Stunden'}`,
        ...lessons.map((lesson) => lesson.substText && `${subjectOf(lesson) || 'Stunde'}: ${lesson.substText}`)
    ].filter(Boolean);

    return `${lines.join('\n')}\n\n${notes.join('\n')}`;
}
