// Creates one Trello card per open homework entry (due today or later).
//
// A card is only ever created, never changed or deleted afterwards, so manual
// edits always win. The marker in the description identifies cards from earlier
// runs; archived cards count too, so an archived homework does not come back.

import { localToUtc } from './ics.js';

const API = 'https://api.trello.com/1';
const MARKER = /untis-sync: (hw-\d+)/;

export async function syncHomeworkToTrello(events, { trello, timezone, dryRun, log, now = new Date() }) {
    const today = localDay(now, timezone);
    const ignored = new Set(trello.ignoreSubjects.map(normalize));
    const open = events.filter((e) => dayOf(e) >= today && !ignored.has(normalize(e.subject)));
    if (!open.length) return { open: 0, created: 0, skipped: 0 };

    const list = await request(trello, 'GET', `/lists/${trello.listId}`, { fields: 'idBoard' });
    const cards = await request(trello, 'GET', `/boards/${list.idBoard}/cards`, {
        filter: 'all',
        fields: 'name,desc,due,closed'
    });
    const known = new Set(cards.map((c) => c.desc?.match(MARKER)?.[1]).filter(Boolean));
    const manual = cards.filter((c) => !c.closed && !MARKER.test(c.desc || ''));

    let created = 0;
    let skipped = 0;
    for (const event of open) {
        const id = event.uid.split('@')[0];
        if (known.has(id)) continue;
        if (manual.some((card) => isSameTask(card, event, timezone))) {
            log.info(`Trello: skipped "${event.title}" (a card you made already covers it)`);
            skipped++;
            continue;
        }
        if (dryRun) {
            log.info(`  [dry-run] Trello: ${dayOf(event)} ${event.title}`);
        } else {
            await request(trello, 'POST', '/cards', {
                idList: trello.listId,
                ...(trello.labelId ? { idLabels: trello.labelId } : {}),
                name: event.title,
                desc: `${event.description}\n\nuntis-sync: ${id}`,
                due: dueAt(event.start, trello.dueTime, timezone).toISOString()
            });
        }
        created++;
    }
    return { open: open.length, created, skipped };
}

// Same due day, and either the subject or the task text appears in the card name.
function isSameTask(card, event, timezone) {
    if (!card.due || localDay(new Date(card.due), timezone) !== dayOf(event)) return false;
    const name = normalize(card.name);
    const subject = normalize(event.subject);
    return (subject && name.includes(subject)) || name.includes(normalize(event.title));
}

export function dueAt([y, m, d], time, timezone) {
    const [hour, minute] = time.split(':').map(Number);
    return localToUtc([y, m, d, hour, minute], timezone);
}

const localDay = (date, timezone) => new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(date);
const dayOf = ({ start: [y, m, d] }) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const normalize = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function request(trello, method, path, params) {
    const auth = `OAuth oauth_consumer_key="${trello.key}", oauth_token="${trello.token}"`;
    const query = method === 'GET' ? `?${new URLSearchParams(params)}` : '';
    const response = await fetch(`${API}${path}${query}`, {
        method,
        headers: { Authorization: auth, 'Content-Type': 'application/json' },
        body: method === 'GET' ? undefined : JSON.stringify(params),
        signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error(`Trello ${method} ${path.split('/')[1]}: HTTP ${response.status}`);
    return response.json();
}
