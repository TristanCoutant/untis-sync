// Reads the names out of a WebUntis lesson. su, te, ro and kl are lists.
import { shortSubject } from './subjects.js';

const names = (list) => (list || []).map((item) => item.longname || item.name).filter(Boolean);

export const teachersOf = (lesson) => names(lesson.te);
export const classesOf = (lesson) => names(lesson.kl);
export const roomsOf = (lesson) => (lesson.ro || []).map((room) => room.name).filter(Boolean);

export function subjectOf(lesson) {
    const subjects = names(lesson.su);
    return subjects.length ? shortSubject(subjects.join(', ')) : '';
}
