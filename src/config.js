import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseDotEnv(content) {
    const out = {};
    for (const line of content.split('\n')) {
        const match = /^\s*([^#=\s][^=]*?)\s*=\s*(.*?)\s*$/.exec(line);
        if (match) out[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
    }
    return out;
}

const loadEnvFile = (path) => (existsSync(path) ? parseDotEnv(readFileSync(path, 'utf8')) : {});

// Order: environment variables, .env in this folder, ~/.config/untis-sync/.env
const homeDir = process.env.HOME || process.env.USERPROFILE || '';
const xdgConfig = process.env.XDG_CONFIG_HOME || resolve(homeDir, '.config');
const fileEnv = {
    ...loadEnvFile(resolve(xdgConfig, 'untis-sync', '.env')),
    ...loadEnvFile(resolve(projectRoot, '.env'))
};

function get(name, fallback) {
    return process.env[name] ?? fileEnv[name] ?? fallback;
}

// .env is not read by a shell, so expand "~" here. Relative paths are relative to
// the project folder, no matter where the script is started from.
export function resolvePath(value, fallback) {
    const path = value || fallback;
    if (path === '~' || /^~[\\/]/.test(path)) return join(homeDir, path.slice(1));
    return resolve(projectRoot, path);
}

const isOn = (name) => get(name, 'true') !== 'false';
const list = (name) =>
    get(name, '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

export const config = {
    projectRoot,
    target: get('TARGET') || 'ics',
    webuntis: {
        server: get('WEBUNTIS_SERVER'),
        school: get('WEBUNTIS_SCHOOL'),
        username: get('WEBUNTIS_USERNAME'),
        password: get('WEBUNTIS_PASSWORD')
    },
    ics: {
        outDir: resolvePath(get('ICS_OUT_DIR'), 'out'),
        lessonFile: get('ICS_LESSON_FILE', 'stundenplan.ics'),
        homeworkFile: get('ICS_HOMEWORK_FILE', 'hausaufgaben.ics'),
        lessonCalendarName: get('ICS_CALENDAR_NAME', 'Stundenplan'),
        homeworkCalendarName: get('ICS_HOMEWORK_CALENDAR_NAME', 'Hausaufgaben'),
        // Only used to print the links in the log.
        publicBaseUrl: get('ICS_PUBLIC_BASE_URL', ''),
        // Runs in ICS_OUT_DIR after writing the files.
        publishCmd: get('ICS_PUBLISH_CMD', ''),
        refreshHours: Number(get('ICS_REFRESH_HOURS', '6'))
    },
    // Only used by scripts/publish-gist.mjs.
    gist: {
        id: get('GIST_ID', ''),
        token: get('GIST_TOKEN', ''),
        tokenFile: resolvePath(get('GIST_TOKEN_FILE'), '.gist-token')
    },
    trello: {
        key: get('TRELLO_KEY', ''),
        token: get('TRELLO_TOKEN', ''),
        listId: get('TRELLO_LIST_ID', ''),
        labelId: get('TRELLO_LABEL_ID', ''),
        dueTime: get('TRELLO_DUE_TIME', '07:55'),
        ignoreSubjects: list('TRELLO_IGNORE_SUBJECTS')
    },
    todoist: {
        token: get('TODOIST_TOKEN', ''),
        projectId: get('TODOIST_PROJECT_ID', ''),
        ignoreSubjects: list('TODOIST_IGNORE_SUBJECTS')
    },
    caldav: {
        url: get('CALDAV_URL', ''),
        username: get('CALDAV_USERNAME', ''),
        password: get('CALDAV_PASSWORD', ''),
        // Name or URL of the calendar.
        calendar: get('CALDAV_CALENDAR', ''),
        homeworkCalendar: get('CALDAV_HOMEWORK_CALENDAR', ''),
        // 'events' = all-day events, 'tasks' = real to-dos (VTODO).
        homeworkAs: get('CALDAV_HOMEWORK_AS', 'events')
    },
    google: {
        calendarId: get('GOOGLE_CALENDAR_ID'),
        tasksListId: get('GOOGLE_TASKS_LIST_ID', '@default'),
        clientId: get('GOOGLE_CLIENT_ID'),
        clientSecret: get('GOOGLE_CLIENT_SECRET'),
        tokenFile: resolvePath(get('GOOGLE_TOKEN_FILE'), resolve(xdgConfig, 'untis-sync', 'token.json')),
        credentialsFile: resolvePath(get('GOOGLE_CREDENTIALS_FILE'), 'credentials.json')
    },
    behavior: {
        timezone: get('CALENDAR_TIMEZONE', 'Europe/Berlin'),
        // 'year' = the whole school year, 'window' = daysBack/daysAhead around today.
        scope: get('SYNC_SCOPE', 'year'),
        daysBack: Number(get('SYNC_DAYS_BACK', '0')),
        daysAhead: Number(get('SYNC_DAYS_AHEAD', '14')),
        keepPastLessons: isOn('KEEP_PAST_LESSONS'),
        keepPastTasks: isOn('KEEP_PAST_TASKS'),
        syncCalendar: isOn('SYNC_CALENDAR'),
        syncHomework: get('SYNC_HOMEWORK', get('SYNC_TASKS', 'true')) !== 'false', // SYNC_TASKS is the old name
        // Longer breaks start a new event.
        mergeMaxGapMinutes: Number(get('MERGE_MAX_GAP_MINUTES', '20')),
        // 'subjects' = list the subjects, 'schule' = just "Schule".
        blockTitle: get('BLOCK_TITLE', 'subjects'),
        tasksPrefix: get('TASKS_TITLE_PREFIX', 'HA: '),
        updateIntervalMinutes: Number(get('SYNC_INTERVAL_MINUTES', '60'))
    }
};

export function requireUntisConfig() {
    const missing = ['server', 'school', 'username', 'password'].filter((key) => !config.webuntis[key]);
    if (missing.length) {
        throw new Error(`Missing WebUntis settings: ${missing.join(', ')}. Fill them in your .env file.`);
    }
}
