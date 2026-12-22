// Turns WebUntis homework into all-day events. Google Tasks uses the same texts.
import { compareDates, germanDay, nextDay, parseUntisDate } from './dates.js';
import { subjectFromCode } from './subjects.js';

const cleanText = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// .env values are trimmed, so "HA: " arrives as "HA:"
export const withSpace = (prefix) => (prefix && !prefix.endsWith(' ') ? `${prefix} ` : prefix);

export function mapHomeworkToEvents(homeworks, lessons, { prefix = 'HA: ' } = {}) {
    const lessonById = indexLessons(lessons);
    const seen = new Set();
    const events = [];

    for (const hw of homeworks) {
        if (hw.completed || seen.has(hw.id) || !cleanText(hw.text || hw.remark)) continue;
        seen.add(hw.id);

        const { subject, title, notes, due } = describeHomework(hw, lessonById, 70);
        events.push({
            uid: `hw-${hw.id}@untis-sync`,
            subject,
            title,
            allDay: true,
            start: due,
            end: nextDay(due),
            summary: withSpace(prefix) + title,
            description: notes,
            location: ''
        });
    }
    return events.sort((a, b) => compareDates(a.start, b.start));
}

export function describeHomework(hw, lessonById, maxLength) {
    const { subject = '', teacher } = lessonById.get(String(hw.lessonId)) || {};
    const due = parseUntisDate(hw.dueDate);
    const text = cleanText(hw.text || hw.remark);
    const remark = cleanText(hw.remark);
    const short = text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;

    const notes = [
        subject && `Fach: ${subject}`,
        teacher && `Lehrer: ${teacher}`,
        `Ausgeteilt: ${germanDay(parseUntisDate(hw.date))}`,
        `Fällig: ${germanDay(due)}`,
        short !== text && `\nAufgabe: ${text}`,
        remark && remark !== text && `Hinweis: ${remark}`
    ];
    return {
        due,
        subject,
        title: subject ? `${subject}: ${short}` : short,
        notes: notes.filter(Boolean).join('\n')
    };
}

export function indexLessons(lessons) {
    return new Map(
        (lessons || []).map((lesson) => [
            String(lesson.id),
            {
                subject: subjectFromCode(
                    lesson.subjectName || lesson.subjectLongName || lesson.subject || lesson.su?.[0]?.longname
                ),
                teacher: lesson.teacherName || lesson.te?.[0]?.longname
            }
        ])
    );
}
