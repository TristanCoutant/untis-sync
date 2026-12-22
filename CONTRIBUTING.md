# Contributing

Thanks for helping! Issues and pull requests are welcome in English or German / auf Deutsch oder Englisch.

## Without programming

- Try a target with your own account and tell us in the matching issue what worked and what did not.
- Improve the tutorial where you got stuck.

**Never post** passwords, keys, `.env`, `.ics` files or real names of teachers and students. Replace them
before you paste any output.

## With code

```bash
git clone https://github.com/<you>/untis-sync.git
cd untis-sync
npm install
npm test                     # no accounts or keys needed
```

Create a branch, make the change, add a test, run `npm test`, open a pull request. For bigger changes
please open an issue first. Test data must be invented, see `test/fixtures.js`.

```
src/sync.js          reads WebUntis, then runs every chosen target
src/untis.js         WebUntis access
src/targets/         one file per target
src/google/          Google Calendar and Tasks logic
src/ics.js           iCalendar writer
src/utils/           periods -> blocks, homework -> events
```

## Add a target

1. Create `src/targets/<name>.js`. `todoist.js` is a short example. If the service has a to-do list,
   `shared.js` already does most of the work: open homework, duplicate check, HTTP with retries.

   ```js
   export default {
       name: 'example',
       missing: ({ example }) => [!example.token && 'EXAMPLE_TOKEN'].filter(Boolean),
       async sync({ lessons, homework }, { config, log, dryRun, offline }) { /* ... */ },
       async list({ config, log }) { /* optional: print ids */ }
   };
   ```

2. Add it to the list in `src/targets/index.js`.
3. Read its settings in `src/config.js` and add placeholders to `.env.example`.
4. Add a test to `test/targets.test.js` and a section to `docs/tutorial.md` (and `docs/anleitung.md` if you
   speak German).

Rules every target follows:

- change or delete only what untis-sync created itself, and recognise it reliably
- never undo what the user did, such as ticking off homework
- delete nothing when WebUntis returned nothing
- write nothing when `dryRun` is set, connect to nothing when `offline` is set
- never print keys, not even in error messages
