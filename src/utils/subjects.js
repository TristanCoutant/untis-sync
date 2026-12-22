// Short codes used by the homework module
const NAMES = {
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

// Full names from the timetable (lower case), including common typos
const SHORT = {
    mathematik: 'Mathe',
    math: 'Mathe',
    informatik: 'Info',
    französisch: 'Franz.',
    französich: 'Franz.',
    franzoesisch: 'Franz.',
    franzosisch: 'Franz.',
    geschichte: 'Gesch.',
    deutsch: 'Deutsch',
    physik: 'Physik',
    phisik: 'Physik',
    physick: 'Physik',
    fysik: 'Physik',
    ethik: 'Ethik',
    sport: 'Sport',
    kunst: 'Kunst',
    astronomie: 'Astronomie',
    seminarkurs: 'Seminar'
};

// "M2" -> "Mathe"
export function subjectFromCode(code) {
    const raw = String(code || '').trim();
    return NAMES[raw.replace(/\d+$/, '').toLowerCase()] || raw;
}

// "Leistungsfach Mathematik" -> "LF Mathe"
export function shortSubject(name) {
    const [, course, rest] = /^(Leistungsfach|Basisfach|Wahlfach)\s+(.*)$/.exec(name) || [null, '', name];
    const cleaned = rest.replace(/\s+/g, ' ').trim();
    return (course === 'Leistungsfach' ? 'LF ' : '') + (SHORT[cleaned.toLowerCase()] || cleaned);
}
