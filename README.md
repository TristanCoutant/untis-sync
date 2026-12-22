# untis-sync

Get your **WebUntis** timetable and homework into the calendar and to-do app you already use.

**Tutorial, step by step: [English](docs/tutorial.md) · [Deutsch](docs/anleitung.md)**

| `TARGET` | Works with | Timetable | Homework | Tested |
|---|---|---|---|---|
| `ics` | Tuta, Apple, Outlook, Proton, Thunderbird and other apps that read `.ics` | events | all-day events | real account (Tuta) |
| `trello` | Trello | – | cards | reading with a real account, creating cards simulated |
| `caldav` | Nextcloud, iCloud, Fastmail and other CalDAV servers | events | all-day events or to-dos | against a Radicale server |
| `google` | Google Calendar + Google Tasks | events | tasks | only against a simulated API |
| `todoist` | Todoist | – | tasks | only against a simulated API |

You can combine them: `TARGET=ics,trello`. What still needs testing is listed
under [`testing`](https://github.com/TristanCoutant/untis-sync/labels/testing). Something you use is missing?
[Adding a target](CONTRIBUTING.md#add-a-target) takes one file.

## Quick start

You need [Node.js](https://nodejs.org) 22 or newer and a WebUntis account with a **password** (accounts
that can only sign in through school single sign-on do not work yet).

```bash
git clone https://github.com/TristanCoutant/untis-sync.git
cd untis-sync
npm install                 # only ics/trello/todoist: npm install --omit=optional (much smaller)
cp .env.example .env        # fill in WEBUNTIS_... and choose TARGET
npm run login-check         # is the WebUntis login correct?
npm run dry-run             # shows what would happen, writes nothing
npm run sync
```

| Command | What it does |
|---|---|
| `npm run sync` | one sync run |
| `npm run dry-run` | the same without writing anything |
| `npm run list -- trello` | shows the ids or names to put into `.env` (also `google`, `caldav`, `todoist`) |
| `npm run auth` | Google login |
| `npm run daemon` | keeps running and syncs every `SYNC_INTERVAL_MINUTES` |
| `npm test` | runs the tests, no account needed |

How to run it automatically with systemd, cron or the Windows Task Scheduler is
[in the tutorial](docs/tutorial.md#4-run-it-automatically). Every setting is explained in
[`.env.example`](.env.example).

## Good to know

- **One event per block, not per 45 minutes.** Breaks of up to `MERGE_MAX_GAP_MINUTES` (20) stay
  inside a block, a free period starts a new event. Google gets one event per subject instead.
- **Cancelled lessons are left out.**
- **Your own entries are safe.** Only entries created by untis-sync are changed or deleted. Trello cards
  and Todoist tasks are never touched again after they were created. Finished homework stays finished.
- **If WebUntis returns nothing,** existing entries are kept instead of being deleted.
- **Your keys stay with you.** `.env`, tokens and the generated files are in `.gitignore`. `.env` holds
  your school password in plain text, so never share or commit it.
- Event texts are in German (`Lehrer`, `Fällig`, …).

## Contributing

Help is very welcome, also without programming: try a target with your own account and report how it
went. Start with the [open issues](https://github.com/TristanCoutant/untis-sync/issues), especially
[help wanted](https://github.com/TristanCoutant/untis-sync/labels/help%20wanted) and
[good first issue](https://github.com/TristanCoutant/untis-sync/labels/good%20first%20issue), and read
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Unofficial project, not affiliated with Untis or any of the services above.
