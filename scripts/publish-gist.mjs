// Uploads the .ics files to a secret GitHub gist that Tuta can subscribe to.
// Needs GIST_ID plus a token that may only edit gists, either as GIST_TOKEN or in
// the file .gist-token. Use it with ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from '../src/config.js';

const { id, tokenFile } = config.gist;
const token = config.gist.token || (existsSync(tokenFile) ? readFileSync(tokenFile, 'utf8').trim() : '');
if (!id) throw new Error('GIST_ID is not set');
if (!token) throw new Error('No gist token: set GIST_TOKEN or create .gist-token');

const files = {};
for (const name of [config.ics.lessonFile, config.ics.homeworkFile]) {
    const path = join(config.ics.outDir, name);
    if (existsSync(path)) files[name] = { content: readFileSync(path, 'utf8') };
}
if (!Object.keys(files).length) throw new Error(`No .ics files in ${config.ics.outDir}`);

const response = await fetch(`https://api.github.com/gists/${id}`, {
    method: 'PATCH',
    headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'untis-sync'
    },
    body: JSON.stringify({ files }),
    signal: AbortSignal.timeout(60000)
});
if (!response.ok) throw new Error(`gist update failed: HTTP ${response.status}`);
console.log('gist updated');
