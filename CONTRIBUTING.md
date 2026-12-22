# Contributing

Thanks for helping! Issues and pull requests are welcome.

> **Never post** passwords, keys, `.env`, `.ics` files or real names of teachers and students.

## Without programming

- **Test:** pick an issue labelled [testing](https://github.com/TristanCoutant/untis-sync/labels/testing),
  try it with your own account and write what worked and what did not.
- **Explain:** improve the tutorial where you got stuck.
- **Report:** [open an issue](https://github.com/TristanCoutant/untis-sync/issues/new/choose).

## With code

Good starting points are labelled
[good first issue](https://github.com/TristanCoutant/untis-sync/labels/good%20first%20issue).

1. Fork the repository and create a branch.
2. `npm install`, then make your change.
3. Add a test with invented data (see `test/fixtures.js`) and run `npm test`. You need no accounts or keys.
4. Open a pull request. For big changes, please open an issue first.

### Where is what?

| Path | Content |
|---|---|
| `src/sync.js` | start here: reads WebUntis, then runs every chosen target |
| `src/targets/` | one file per target |
| `src/google/` | details of Google Calendar and Tasks |
| `src/untis.js` | WebUntis login and data |
| `src/config.js` | reads `.env` |
| `src/ics.js`, `src/utils/` | builds events out of lessons and homework |
| `scripts/` | Google login, upload, automatic start |
| `test/` | tests |

### Add a target

1. Copy `src/targets/todoist.js` to `src/targets/<name>.js` and adapt it. The comment at the top of
   `src/targets/index.js` explains the parts.
2. Add it to the list in `src/targets/index.js`.
3. Read its settings in `src/config.js` and add placeholders to `.env.example`.
4. Add a test to `test/targets.test.js` and a section to the tutorial.

Every target must follow these rules:

- Only change or delete what untis-sync created itself.
- Never undo what the user did, such as ticking off homework.
- Delete nothing if WebUntis returned nothing.
- Write nothing if `dryRun` is set, connect to nothing if `offline` is set.
- Never print keys, not even in error messages.
