import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseDotEnv(content) {
    const out = {};
    for (const rawLine of content.split('\n')) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq === -1) continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        out[key] = value;
    }
    return out;
}

function loadEnvFile(path) {
    if (!existsSync(path)) return {};
    return parseDotEnv(readFileSync(path, 'utf8'));
}

// Precedence: real environment vars > project .env > XDG config .env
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

// TARGET is a comma-separated list: "tuta", "google" or "tuta,google".
// "ics" is the older name for "tuta" and still works.
export function parseTargets(value) {
    const names = String(value)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .map((s) => (s === 'ics' ? 'tuta' : s));
    const unknown = names.filter((s) => s !== 'tuta' && s !== 'google');
    if (unknown.length || !names.length) {
        throw new Error(`Invalid TARGET "${value}". Use tuta, google or tuta,google.`);
    }
    return [...new Set(names)];
}

export const config = {
    projectRoot,
    targets: parseTargets(get('TARGET') || 'tuta'),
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
        // Optional public base URL (e.g. https://example.org/untis) that Tuta
        // subscribes to; only used to print the URLs in the log.
        publicBaseUrl: get('ICS_PUBLIC_BASE_URL', ''),
        // Optional shell command run inside ICS_OUT_DIR after writing, e.g.
        //   git add -A && git commit -m sync && git push
        publishCmd: get('ICS_PUBLISH_CMD', ''),
        refreshHours: Number(get('ICS_REFRESH_HOURS', '6'))
    },
    // Only used by scripts/publish-gist.mjs.
    gist: {
        id: get('GIST_ID', ''),
        token: get('GIST_TOKEN', ''),
        tokenFile: resolvePath(get('GIST_TOKEN_FILE'), '.gist-token')
    },
    // Optional: one Trello card per open homework entry. Off unless all three are set.
    trello: {
        key: get('TRELLO_KEY', ''),
        token: get('TRELLO_TOKEN', ''),
        listId: get('TRELLO_LIST_ID', ''),
        labelId: get('TRELLO_LABEL_ID', ''),
        dueTime: get('TRELLO_DUE_TIME', '07:55'),
        ignoreSubjects: get('TRELLO_IGNORE_SUBJECTS', '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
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
        // 'year' = sync everything WebUntis has for the current school year.
        // 'window' = only the rolling daysBack/daysAhead window.
        scope: get('SYNC_SCOPE', 'year'),
        daysBack: Number(get('SYNC_DAYS_BACK', '0')),
        daysAhead: Number(get('SYNC_DAYS_AHEAD', '14')),
        // When true, lessons that already happened are never pruned from the
        // calendar (keeps a history). Set KEEP_PAST_LESSONS=false to disable.
        keepPastLessons: get('KEEP_PAST_LESSONS', 'true') !== 'false',
        // When true, homework tasks whose due date already passed are kept too.
        keepPastTasks: get('KEEP_PAST_TASKS', 'true') !== 'false',
        syncCalendar: get('SYNC_CALENDAR', 'true') !== 'false',
        // Homework: all-day events for Tuta (it has no task list), Google Tasks for Google.
        syncHomework: get('SYNC_HOMEWORK', get('SYNC_TASKS', 'true')) !== 'false',
        // Breaks up to this length are swallowed into one block. Anything
        // longer (free period, lunch break) starts a new block.
        mergeMaxGapMinutes: Number(get('MERGE_MAX_GAP_MINUTES', '20')),
        // 'subjects' = block title lists the subjects, 'schule' = just "Schule".
        blockTitle: get('BLOCK_TITLE', 'subjects'),
        tasksPrefix: get('TASKS_TITLE_PREFIX', 'HA: '),
        updateIntervalMinutes: Number(get('SYNC_INTERVAL_MINUTES', '60'))
    }
};

export function requireUntisConfig() {
    const missing = ['server', 'school', 'username', 'password'].filter(
        (key) => !config.webuntis[key]
    );
    if (missing.length) {
        throw new Error(
            `Missing WebUntis settings: ${missing.join(', ')}. Fill them in your .env file.`
        );
    }
}

export function requireGoogleConfig(needs) {
    const missing = [];
    if (needs.calendar && !config.google.calendarId) missing.push('GOOGLE_CALENDAR_ID');
    if (!existsSync(config.google.tokenFile)) {
        missing.push(`OAuth token file (${config.google.tokenFile}) - run "npm run auth"`);
    }
    if (missing.length) {
        throw new Error(`Missing Google settings: ${missing.join(', ')}`);
    }
}
