// The list of targets. To add one, create a file next to this one and list it here.
//
// A target is an object with:
//   name                      what people write into TARGET
//   missing(config, wants)    names of settings that are not filled in yet
//   sync(data, context)       does the work
//   list(context)             optional: prints ids for `npm run list -- <name>`
//
// data    = { lessons, homework }; either is null when it is switched off.
//           lessons: WebUntis periods without cancelled ones
//           homework: { homeworks, lessons } as WebUntis returns it
// context = { config, log, dryRun, offline }
//           dryRun: write nothing. offline: settings are missing, do not connect either.
import caldav from './caldav.js';
import google from './google.js';
import ics from './ics.js';
import todoist from './todoist.js';
import trello from './trello.js';

export const targets = [ics, google, caldav, trello, todoist];

const ALIASES = { tuta: 'ics' };

// TARGET is a comma-separated list, e.g. "ics,trello".
export function parseTargets(value) {
    const names = String(value)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .map((s) => ALIASES[s] || s);
    const chosen = [...new Set(names)].map((name) => targets.find((t) => t.name === name));
    if (!chosen.length || chosen.includes(undefined)) {
        const known = targets.map((t) => t.name).join(', ');
        throw new Error(`Invalid TARGET "${value}". Use one or more of: ${known} (separated by commas).`);
    }
    return chosen;
}
