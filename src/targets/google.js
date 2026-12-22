// Timetable -> Google Calendar, homework -> Google Tasks.
import { existsSync } from 'node:fs';
import { syncCalendar } from '../google/calendar.js';
import { syncTasks } from '../google/tasks.js';

export default {
    name: 'google',

    missing({ google }, { lessons }) {
        return [
            lessons && !google.calendarId && 'GOOGLE_CALENDAR_ID (see: npm run list -- google)',
            !existsSync(google.tokenFile) && `the login token ${google.tokenFile} (run: npm run auth)`
        ].filter(Boolean);
    },

    // A dry run never talks to Google.
    async sync({ lessons, homework }, { config, log, dryRun }) {
        const api = dryRun ? {} : await connect(config);
        if (lessons) {
            const result = await syncCalendar(api.calendar, lessons, { dryRun, log });
            log.info(`Google Calendar: ${JSON.stringify(result)}`);
        }
        if (homework) {
            const result = await syncTasks(api.tasks, homework, { dryRun, log });
            log.info(`Google Tasks: ${JSON.stringify(result)}`);
        }
    },

    async list({ config, log }) {
        const { calendar, tasks } = await connect(config);
        const calendars = await calendar.calendarList.list({ minAccessRole: 'writer', maxResults: 250 });
        for (const item of calendars.data.items || []) log.info(`GOOGLE_CALENDAR_ID=${item.id}   ${item.summary}`);
        const lists = await tasks.tasklists.list({ maxResults: 100 });
        for (const item of lists.data.items || []) log.info(`GOOGLE_TASKS_LIST_ID=${item.id}   ${item.title}`);
    }
};

// googleapis is large and optional, so it is only loaded when it is needed.
async function connect(config) {
    const { google, loadAuthorizedClient } = await import('../google/client.js');
    const auth = loadAuthorizedClient(config.google.tokenFile);
    return { calendar: google.calendar({ version: 'v3', auth }), tasks: google.tasks({ version: 'v1', auth }) };
}
