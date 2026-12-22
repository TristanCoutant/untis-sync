// Homework -> one Todoist task each.
import { createMissing, markerOf, dayOf, openHomework, requestJson } from './shared.js';

const API = 'https://api.todoist.com/api/v1';
// Todoist answers for at most three months of completed tasks per request.
const COMPLETED_DAYS = 85;

export default {
    name: 'todoist',

    missing({ todoist }) {
        return [!todoist.token && 'TODOIST_TOKEN'].filter(Boolean);
    },

    async sync({ homework }, { config, log, dryRun, offline }) {
        if (!homework) return;
        const { todoist } = config;
        const { timezone } = config.behavior;
        const open = openHomework(homework, { timezone, ignoreSubjects: todoist.ignoreSubjects });

        let entries = [];
        if (!offline && open.length) {
            const project = todoist.projectId ? { project_id: todoist.projectId } : {};
            // Ticked-off tasks are not part of /tasks; without them, homework you
            // already finished would be created again.
            const day = 86400000;
            const [active, completed] = await Promise.all([
                all(todoist, '/tasks', project),
                all(todoist, '/tasks/completed/by_completion_date', {
                    ...project,
                    since: new Date(Date.now() - COMPLETED_DAYS * day).toISOString(),
                    until: new Date(Date.now() + day).toISOString()
                })
            ]);
            const toEntry = (isOpen) => (task) => ({
                title: task.content,
                text: task.description,
                day: task.due?.date?.slice(0, 10) ?? null,
                open: isOpen
            });
            entries = [...active.map(toEntry(true)), ...completed.map(toEntry(false))];
        }

        const create = (event) =>
            request(todoist, 'POST', '/tasks', {
                content: event.title,
                description: `${event.description}\n\n${markerOf(event)}`,
                due_date: dayOf(event),
                ...(todoist.projectId ? { project_id: todoist.projectId } : {})
            });
        const r = await createMissing(open, entries, create, { label: 'Todoist', dryRun, log });
        log.info(`Todoist: ${r.open} open homework -> ${r.created} new tasks, ${r.skipped} skipped`);
    },

    async list({ config, log }) {
        for (const project of await all(config.todoist, '/projects', {})) {
            log.info(`TODOIST_PROJECT_ID=${project.id}   ${project.name}`);
        }
    }
};

async function all(todoist, path, params) {
    const items = [];
    let cursor = null;
    do {
        const query = new URLSearchParams({ ...params, limit: '200', ...(cursor ? { cursor } : {}) });
        const page = await request(todoist, 'GET', `${path}?${query}`);
        items.push(...(page.results || page.items || []));
        cursor = page.next_cursor;
    } while (cursor);
    return items;
}

function request(todoist, method, path, body) {
    return requestJson(`${API}${path}`, {
        label: 'Todoist',
        method,
        headers: { Authorization: `Bearer ${todoist.token}` },
        body
    });
}
