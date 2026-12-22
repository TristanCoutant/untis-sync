// Google gets one event per subject. Double periods are joined.
import { compareDates, parseUntisDate, parseUntisTime } from '../utils/dates.js';
import { classesOf, roomsOf, subjectOf, teachersOf } from '../utils/lesson.js';

const MAX_GAP_MINUTES = 15;

export function mapLessonsToEvents(lessons) {
    const events = [];
    for (const event of lessons.map(mapLesson).sort((a, b) => compareDates(a.start, b.start))) {
        const last = events.at(-1);
        if (last && belongsTogether(last, event)) last.end = event.end;
        else events.push(event);
    }
    return events;
}

function mapLesson(lesson) {
    const day = parseUntisDate(lesson.date);
    const teachers = teachersOf(lesson).join(', ');
    const rooms = roomsOf(lesson).join(', ');
    const extra = teachers || rooms;

    const description = [
        teachers && `Lehrer: ${teachers}`,
        classesOf(lesson).length && `Klasse: ${classesOf(lesson).join(', ')}`,
        lesson.code && lesson.code !== 'regular' && `Status: ${lesson.code}`,
        lesson.substText && `Vertretung: ${lesson.substText}`,
        lesson.info && `Info: ${lesson.info}`,
        lesson.activityType && `Typ: ${lesson.activityType}`
    ];
    return {
        start: [...day, ...parseUntisTime(lesson.startTime)],
        end: [...day, ...parseUntisTime(lesson.endTime)],
        title: subjectOf(lesson) || (extra ? `Stunde (${extra})` : 'Stunde'),
        location: rooms || 'Kein Raum angegeben',
        description: description.filter(Boolean).join('\n'),
        uid: uidOf(lesson)
    };
}

// Don't change this: it is how events from earlier runs are found again.
function uidOf(lesson) {
    const subjects = (lesson.su || []).map((s) => s.longname || s.subject).filter(Boolean);
    const parts = [
        lesson.date,
        parseUntisTime(lesson.startTime).join(''),
        subjects.join('-') || 'lesson',
        roomsOf(lesson).join('-') || 'no-room',
        teachersOf(lesson).join('-') || 'no-teacher'
    ];
    return `${parts.join('-')}@untis-sync`;
}

function belongsTogether(a, b) {
    const gap = b.start[3] * 60 + b.start[4] - (a.end[3] * 60 + a.end[4]);
    return (
        a.title === b.title &&
        a.location === b.location &&
        compareDates(a.start.slice(0, 3), b.start) === 0 &&
        gap >= 0 &&
        gap <= MAX_GAP_MINUTES
    );
}
