// npm run list -- trello   prints the calendars, lists or projects you can sync to.
import { config } from './config.js';
import { targets } from './targets/index.js';

const name = process.argv[2];
const target = targets.find((t) => t.name === name && t.list);
if (!target) {
    const names = targets.filter((t) => t.list).map((t) => t.name);
    console.error(`Usage: npm run list -- <${names.join('|')}>`);
    process.exit(1);
}
try {
    await target.list({ config, log: { info: (line) => console.log(line) } });
} catch (error) {
    console.error(`${name}: ${error.message}. Are the settings for ${name} in .env correct?`);
    process.exit(1);
}
