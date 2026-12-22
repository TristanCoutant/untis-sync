import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { google } from 'googleapis';
import { config } from '../src/config.js';
import { GOOGLE_SCOPES } from '../src/google/client.js';

function loadClientCredentials() {
    let clientId = config.google.clientId;
    let clientSecret = config.google.clientSecret;

    if ((!clientId || !clientSecret) && existsSync(config.google.credentialsFile)) {
        const raw = JSON.parse(readFileSync(config.google.credentialsFile, 'utf8'));
        const inner = raw.installed || raw.web || raw;
        clientId = clientId || inner.client_id;
        clientSecret = clientSecret || inner.client_secret;
    }

    if (!clientId || !clientSecret) {
        throw new Error(
            'No OAuth client credentials found. Set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env, ' +
            `or place a Desktop-app credentials.json at ${config.google.credentialsFile}`
        );
    }
    return { clientId, clientSecret };
}

async function main() {
    const { clientId, clientSecret } = loadClientCredentials();
    const port = Number(process.env.OAUTH_PORT || 42813);
    const redirectUri = `http://localhost:${port}`;
    const oauth2 = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

    const codeArgIndex = process.argv.indexOf('--code');
    const pastedCode = codeArgIndex !== -1 ? extractCode(process.argv[codeArgIndex + 1]) : null;

    const state = randomBytes(16).toString('hex');
    if (!pastedCode) {
        const authUrl = oauth2.generateAuthUrl({
            access_type: 'offline',
            prompt: 'consent',
            scope: GOOGLE_SCOPES,
            state
        });

        console.log('\nOpen this URL in your browser and approve access:\n');
        console.log(authUrl + '\n');
    }

    const code = pastedCode || (await waitForCode(port, state));
    const { tokens } = await oauth2.getToken(code);
    oauth2.setCredentials(tokens);

    mkdirSync(dirname(config.google.tokenFile), { recursive: true });
    writeFileSync(
        config.google.tokenFile,
        JSON.stringify({ ...tokens, client_id: clientId, client_secret: clientSecret }, null, 2),
        { mode: 0o600 }
    );
    console.log(`\nSaved token to ${config.google.tokenFile}`);

    const calendar = google.calendar({ version: 'v3', auth: oauth2 });
    const { data: calendars } = await calendar.calendarList.list({ minAccessRole: 'writer', maxResults: 250 });
    console.log('\nYour Google calendars:');
    for (const item of calendars.items || []) {
        console.log(`  - ${item.summary}   id=${item.id}`);
    }
    console.log('\nPut the desired id into GOOGLE_CALENDAR_ID (best: a separate, empty calendar).');

    const tasks = google.tasks({ version: 'v1', auth: oauth2 });
    const { data } = await tasks.tasklists.list({ maxResults: 100 });
    console.log('\nYour Google Tasks lists:');
    for (const list of data.items || []) {
        console.log(`  - ${list.title}   id=${list.id}`);
    }
    console.log('\nPut the desired id into GOOGLE_TASKS_LIST_ID (use "@default" for the default list).');
}

function extractCode(input) {
    if (!input) throw new Error('No code provided after --code');
    const trimmed = input.trim();
    if (!/^https?:/.test(trimmed)) return trimmed; // the raw code
    const code = new URL(trimmed).searchParams.get('code');
    if (!code) throw new Error('No "code" parameter in the pasted URL.');
    return code;
}

function waitForCode(port, state) {
    return new Promise((resolve, reject) => {
        const server = createServer((req, res) => {
            const url = new URL(req.url, `http://localhost:${port}`);
            const code = url.searchParams.get('code');
            const error = url.searchParams.get('error');
            if ((!code && !error) || url.searchParams.get('state') !== state) {
                // Ignore favicon / prefetch / requests that do not belong to this login.
                res.writeHead(204);
                res.end();
                return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end('<h2>untis-sync</h2><p>Authorization received. You can close this tab.</p>');
            server.close();
            if (error) reject(new Error(`OAuth error: ${error}`));
            else resolve(code);
        });
        server.on('error', reject);
        server.listen(port, 'localhost');
    });
}

main().catch((error) => {
    console.error(error.stack || error.message);
    process.exit(1);
});
