// One calendar event per time block instead of one per 45-minute period.
import { hhmmToClock } from './eventMerger.js';

export function mapBlockToEvent(block, { titleMode = 'subjects' } = {}) {
    const [year, month, day] = parseUntisDate(block.date);
    const start = [year, month, day, Math.floor(block.startTime / 100), block.startTime % 100];
    const end = blockEnd(block, year, month, day);

    const subjects = unique(block.lessons.map(subjectLabel).filter(Boolean));
    const rooms = unique(block.lessons.map((l) => pick(l.ro, 'name')).filter(Boolean));
    const teachers = unique(block.lessons.flatMap((l) => (l.te || []).map((t) => t.longname || t.name).filter(Boolean)));

    return {
        start,
        end,
        title: blockTitle(subjects, titleMode),
        location: rooms.join(', '),
        description: blockDescription(block, teachers),
        uid: `block-${block.date}-${block.startTime}@untis-sync`
    };
}

export function subjectLabel(lesson) {
    const subjects = extractSubjects(lesson);
    return subjects ? shortenTitle(subjects) : '';
}

function blockTitle(subjects, titleMode) {
    if (titleMode === 'schule' || subjects.length === 0) return 'Schule';
    if (subjects.length <= 3) return subjects.join(' · ');
    return `${subjects.slice(0, 2).join(' · ')} +${subjects.length - 2}`;
}

function blockDescription(block, teachers) {
    const lines = block.lessons.map((lesson) => {
        const parts = [
            `${hhmmToClock(lesson.startTime)}–${hhmmToClock(lesson.endTime)}`,
            subjectLabel(lesson) || 'Stunde'
        ];
        const room = pick(lesson.ro, 'name');
        if (room) parts.push(room);
        const teacher = (lesson.te || []).map((t) => t.longname || t.name).find(Boolean);
        if (teacher) parts.push(teacher);
        return parts.join(' · ');
    });

    const notes = [];
    if (teachers.length) notes.push(`Lehrer: ${teachers.join(', ')}`);
    const count = `${block.lessons.length} ${block.lessons.length === 1 ? 'Stunde' : 'Stunden'}`;
    notes.push(count);

    const substitutions = block.lessons
        .map((lesson) => (lesson.substText ? `${subjectLabel(lesson) || 'Stunde'}: ${lesson.substText}` : null))
        .filter(Boolean);
    if (substitutions.length) notes.push(...substitutions);

    return `${lines.join('\n')}\n\n${notes.join('\n')}`;
}

function blockEnd(block, year, month, day) {
    const hour = Math.floor(block.endTime / 100);
    const minute = block.endTime % 100;
    if (hour < 24) return [year, month, day, hour, minute];
    const next = new Date(year, month - 1, day + 1);
    return [next.getFullYear(), next.getMonth() + 1, next.getDate(), 0, 0];
}

function parseUntisDate(value) {
    const s = String(value).padStart(8, '0');
    return [Number(s.slice(0, 4)), Number(s.slice(4, 6)), Number(s.slice(6, 8))];
}

function unique(values) {
    return [...new Set(values)];
}

export function mapLessonToEvent(lesson) {
    const dateStr = String(lesson.date);
    const year = parseInt(dateStr.slice(0, 4), 10);
    const month = parseInt(dateStr.slice(4, 6), 10);
    const day = parseInt(dateStr.slice(6, 8), 10);

    const startHour = Math.floor(lesson.startTime / 100);
    const startMinute = lesson.startTime % 100;
    const endHour = Math.floor(lesson.endTime / 100);
    const endMinute = lesson.endTime % 100;

    const subjects = extractSubjects(lesson);
    const rooms = extractRooms(lesson);
    const teachers = extractTeachers(lesson);
    const classes = extractClasses(lesson);

    return {
        start: [year, month, day, startHour, startMinute],
        end: [year, month, day, endHour, endMinute],
        title: buildTitle(subjects, teachers, rooms),
        location: rooms || 'Kein Raum angegeben',
        description: buildDescription(lesson, teachers, classes),
        uid: generateEventUID(lesson, dateStr, startHour, startMinute)
    };
}

function generateEventUID(lesson, dateStr, startHour, startMinute) {
    const subjects = pick(lesson.su, 'longname', 'subject') || 'lesson';
    const rooms = pick(lesson.ro, 'name') || 'no-room';
    const teachers = pick(lesson.te, 'longname', 'name') || 'no-teacher';
    return `${dateStr}-${startHour}${startMinute}-${subjects}-${rooms}-${teachers}@untis-sync`;
}

function pick(list, ...keys) {
    if (!list || list.length === 0) return null;
    return list
        .map((item) => keys.map((k) => item[k]).find(Boolean))
        .filter(Boolean)
        .join('-');
}

function joinList(list, ...keys) {
    if (!list || list.length === 0) return null;
    const values = list
        .map((item) => keys.map((k) => item[k]).find(Boolean))
        .filter(Boolean);
    return values.length ? values.join(', ') : null;
}

function extractSubjects(lesson) {
    return joinList(lesson.su, 'longname', 'name');
}

function extractRooms(lesson) {
    return joinList(lesson.ro, 'name');
}

function extractTeachers(lesson) {
    return joinList(lesson.te, 'longname', 'name');
}

function extractClasses(lesson) {
    return joinList(lesson.kl, 'longname', 'name');
}

function buildTitle(subjects, teachers, rooms) {
    if (subjects) return shortenTitle(subjects);
    if (teachers) return `Stunde (${teachers})`;
    if (rooms) return `Stunde (${rooms})`;
    return 'Stunde';
}

const SUBJECT_ABBREV = {
    Mathematik: 'Mathe',
    Informatik: 'Info',
    Französisch: 'Franz.',
    FRANZÖSISCH: 'Franz.',
    Geschichte: 'Gesch.',
    Deutsch: 'Deutsch',
    Physik: 'Physik',
    Ethik: 'Ethik',
    Sport: 'Sport',
    Kunst: 'Kunst',
    Astronomie: 'Astronomie',
    Seminarkurs: 'Seminar'
};

// WebUntis is fed by the school and contains misspellings / casing drift.
// Normalise to a canonical spelling before abbreviating so the calendar stays
// consistent and a later sync corrects events that were already written.
const SUBJECT_ALIASES = {
    phisik: 'Physik',
    physick: 'Physik',
    fysik: 'Physik',
    'französich': 'Französisch',
    franzoesisch: 'Französisch',
    franzosisch: 'Französisch',
    mathematik: 'Mathematik',
    math: 'Mathematik'
};

function canonicalSubject(subject) {
    const cleaned = String(subject ?? '').replace(/\s+/g, ' ').trim();
    return SUBJECT_ALIASES[cleaned.toLowerCase()] || cleaned;
}

function abbreviate(subject) {
    const canonical = canonicalSubject(subject);
    if (SUBJECT_ABBREV[canonical]) return SUBJECT_ABBREV[canonical];
    const lower = canonical.toLowerCase();
    for (const [full, short] of Object.entries(SUBJECT_ABBREV)) {
        if (full.toLowerCase() === lower) return short;
    }
    return canonical;
}

function shortenTitle(subjects) {
    const prefix = subjects.match(/^(Leistungsfach|Basisfach|Wahlfach)\s+(.*)$/);
    if (prefix) {
        const tag = prefix[1] === 'Leistungsfach' ? 'LF ' : '';
        return tag + abbreviate(prefix[2]);
    }
    return abbreviate(subjects);
}

function buildDescription(lesson, teachers, classes) {
    const parts = [];
    if (teachers) parts.push(`Lehrer: ${teachers}`);
    if (classes) parts.push(`Klasse: ${classes}`);
    if (lesson.code && lesson.code !== 'regular') parts.push(`Status: ${lesson.code}`);
    if (lesson.substText) parts.push(`Vertretung: ${lesson.substText}`);
    if (lesson.info) parts.push(`Info: ${lesson.info}`);
    if (lesson.activityType) parts.push(`Typ: ${lesson.activityType}`);
    return parts.join('\n');
}
