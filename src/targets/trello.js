// Homework -> one Trello card each. Archived cards count as known, so homework
// you archived does not come back.
import { localDay, localToUtc } from '../utils/dates.js';
import { createMissing, markerOf, openHomework, requestJson } from './shared.js';

const API = 'https://api.trello.com/1';

export default {
    name: 'trello',

    missing({ trello }) {
        return [
            !trello.key && 'TRELLO_KEY',
            !trello.token && 'TRELLO_TOKEN',
            !trello.listId && 'TRELLO_LIST_ID (see: npm run list -- trello)'
        ].filter(Boolean);
    },

    async sync({ homework }, { config, log, dryRun, offline }) {
        if (!homework) return;
        const { trello } = config;
        const { timezone } = config.behavior;
        const open = openHomework(homework, { timezone, ignoreSubjects: trello.ignoreSubjects });

        let entries = [];
        if (!offline && open.length) {
            const list = await request(trello, 'GET', `/lists/${trello.listId}`, { fields: 'idBoard' });
            const cards = await request(trello, 'GET', `/boards/${list.idBoard}/cards`, {
                filter: 'all',
                fields: 'name,desc,due,closed'
            });
            entries = cards.map((card) => ({
                title: card.name,
                text: card.desc,
                day: card.due ? localDay(new Date(card.due), timezone) : null,
                open: !card.closed
            }));
        }

        const create = (event) =>
            request(trello, 'POST', '/cards', {
                idList: trello.listId,
                ...(trello.labelId ? { idLabels: trello.labelId } : {}),
                name: event.title,
                desc: `${event.description}\n\n${markerOf(event)}`,
                due: dueAt(event.start, trello.dueTime, timezone).toISOString()
            });
        const r = await createMissing(open, entries, create, { label: 'Trello', dryRun, log });
        log.info(`Trello: ${r.open} open homework -> ${r.created} new cards, ${r.skipped} skipped`);
    },

    // Only needs the key and the token; that is how you find the list id.
    async list({ config, log }) {
        const boards = await request(config.trello, 'GET', '/members/me/boards', {
            filter: 'open',
            fields: 'name',
            lists: 'open'
        });
        for (const board of boards) {
            log.info(`Board "${board.name}"`);
            for (const list of board.lists || []) log.info(`    TRELLO_LIST_ID=${list.id}   ${list.name}`);
            const labels = await request(config.trello, 'GET', `/boards/${board.id}/labels`, { fields: 'name,color' });
            for (const label of labels) {
                log.info(`    TRELLO_LABEL_ID=${label.id}   ${label.name || '(no name)'} [${label.color}]`);
            }
        }
    }
};

export function dueAt([y, m, d], time, timezone) {
    const [hour, minute] = time.split(':').map(Number);
    return localToUtc([y, m, d, hour, minute], timezone);
}

function request(trello, method, path, params) {
    const query = method === 'GET' ? `?${new URLSearchParams(params)}` : '';
    return requestJson(`${API}${path}${query}`, {
        label: 'Trello',
        method,
        headers: { Authorization: `OAuth oauth_consumer_key="${trello.key}", oauth_token="${trello.token}"` },
        body: method === 'GET' ? undefined : params
    });
}
