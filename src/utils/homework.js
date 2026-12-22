// Tuta has no task list, so homework becomes all-day events in its own
// calendar ("Hausaufgaben"), one event per due date.

const SUBJECT_NAMES = {
    f: 'Französisch',
    m: 'Mathe',
    ph: 'Physik',
    d: 'Deutsch',
    e: 'Englisch',
    g: 'Geschichte',
    gk: 'GMK',
    eth: 'Ethik',
    rel: 'Religion',
    s: 'Sport',
    bk: 'Kunst',
    mu: 'Musik',
    ch: 'Chemie',
    bio: 'Biologie',
    inf: 'Informatik',
    ast: 'Astronomie',
    geo: 'Geografie',
    psy: 'Psychologie',
    bll: 'Seminarkurs'
};

export function mapHomeworkToEvents(homeworks, lessons, { prefix = 'HA: ' } = {}) {
    const lessonById = indexLessons(lessons);
    // .env values are trimmed, so "HA: " arrives as "HA:".
    const label = prefix && !prefix.endsWith(' ') ? `${prefix} ` : prefix;
    const seen = new Set();
    const events = [];

    for (const hw of homeworks) {
        const full = cleanText(hw.text || hw.remark);
        if (!full) continue;
        if (hw.completed) continue;
        if (seen.has(hw.id)) continue;
        seen.add(hw.id);

        const lesson = lessonById.get(String(hw.lessonId)) || {};
        const subject = friendlySubject(lesson.subject);
        const due = untisNumberToDate(hw.dueDate);
        const short = full.length > 70 ? full.slice(0, 69).trimEnd() + '…' : full;
        const head = subject ? `${subject}: ` : '';

        const notes = [];
        if (subject) notes.push(`Fach: ${subject}`);
        if (lesson.teacher) notes.push(`Lehrer: ${lesson.teacher}`);
        notes.push(`Ausgeteilt: ${deDate(untisNumberToDate(hw.date))}`);
        notes.push(`Fällig: ${deDate(due)}`);
        if (full !== short) notes.push(`\nAufgabe: ${full}`);
        if (hw.remark && cleanText(hw.remark) !== full) notes.push(`Hinweis: ${cleanText(hw.remark)}`);

        const next = new Date(due.getFullYear(), due.getMonth(), due.getDate() + 1);
        events.push({
            uid: `hw-${hw.id}@untis-sync`,
            subject,
            title: `${head}${short}`.trim(),
            allDay: true,
            start: [due.getFullYear(), due.getMonth() + 1, due.getDate()],
            end: [next.getFullYear(), next.getMonth() + 1, next.getDate()],
            summary: `${label}${head}${short}`.trim(),
            description: notes.join('\n'),
            location: ''
        });
    }

    return events.sort((a, b) => a.start[0] - b.start[0] || a.start[1] - b.start[1] || a.start[2] - b.start[2]);
}

function indexLessons(lessons) {
    const map = new Map();
    for (const lesson of lessons || []) {
        const subject =
            lesson.subjectName || lesson.subjectLongName || lesson.subject || lesson.su?.[0]?.longname || null;
        const teacher = lesson.teacherName || lesson.te?.[0]?.longname || null;
        map.set(String(lesson.id), { subject, teacher, startTime: lesson.startTime, endTime: lesson.endTime });
    }
    return map;
}

export function friendlySubject(code) {
    if (!code) return '';
    const raw = String(code).trim();
    const key = raw.replace(/\d+$/, '').toLowerCase();
    return SUBJECT_NAMES[key] || raw;
}

function untisNumberToDate(value) {
    const s = String(value).padStart(8, '0');
    return new Date(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)));
}

const cleanText = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const pad = (n) => String(n).padStart(2, '0');
const deDate = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
