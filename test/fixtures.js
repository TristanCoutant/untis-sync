// Invented data in the shape WebUntis returns.
const lesson = (id, date, startTime, endTime, subject, room = 'R1', extra = {}) => ({
    id,
    date,
    startTime,
    endTime,
    su: [{ longname: subject, name: subject.slice(0, 2) }],
    ro: [{ name: room }],
    te: [{ longname: 'Muster', name: 'Mus' }],
    ...extra
});

export const lessons = [
    lesson(1, 20300107, 755, 840, 'Mathematik'),
    lesson(2, 20300107, 845, 930, 'Mathematik'),
    lesson(3, 20300107, 950, 1035, 'Physik', 'R2, Labor; groß'),
    lesson(4, 20300107, 1135, 1220, 'Deutsch'),
    lesson(5, 20300701, 755, 840, 'Kunst', 'R3', { substText: 'Vertretung\nzweite Zeile mit Umlauten äöü und vielen weiteren Wörtern' })
];

export const homework = {
    homeworks: [
        { id: 12, lessonId: 1, date: 20300107, dueDate: 20301201, text: 'S. 12, Nr. 3; a) und b)', completed: false },
        { id: 11, lessonId: 1, date: 20300107, dueDate: 20300121, text: 'Lesen', completed: false },
        { id: 13, lessonId: 1, date: 20300107, dueDate: 20300122, text: 'Fertig', completed: true },
        { id: 11, lessonId: 1, date: 20300107, dueDate: 20300121, text: 'Lesen', completed: false }
    ],
    lessons: [{ id: 1, subject: 'M' }]
};

export const quiet = { info() {}, warn() {}, error() {} };
