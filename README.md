# untis-sync

Copies your WebUntis timetable and homework to your calendar or to-do app.

How to set it up: [English](docs/tutorial.md), [Deutsch](docs/anleitung.md)

## Supported apps

| `TARGET` | App | Timetable | Homework |
|---|---|---|---|
| `ics` | Tuta, Apple, Outlook, Proton, Thunderbird | yes | yes |
| `google` | Google Calendar and Google Tasks | yes | yes |
| `caldav` | Nextcloud, iCloud, Fastmail | yes | yes |
| `trello` | Trello | no | yes |
| `todoist` | Todoist | no | yes |

You can use more than one, e.g. `TARGET=ics,trello`.

I use it with Tuta and Trello. Google, CalDAV and Todoist have not been tried with a real account yet, and
creating Trello cards has only been tested with fake data since the last rewrite. If you try one of them,
please tell me in the [issues](https://github.com/TristanCoutant/untis-sync/issues) if it works.

## Quick start

Needs Node.js 22 or newer.

```bash
git clone https://github.com/TristanCoutant/untis-sync.git
cd untis-sync
npm install
cp .env.example .env     # add your WebUntis login
npm run dry-run          # shows what it would do
npm run sync
```

To run it every few hours you can use the Windows Task Scheduler, cron, systemd or Docker. The
[tutorial](docs/tutorial.md#run-it-automatically) explains how.

## Notes

- Lessons in a row become one event. With Google it is one event per subject.
- Cancelled lessons are left out.
- It only changes or deletes entries it made itself.
- Your password is stored in `.env` on your computer. Don't share that file.

## Not working yet

- Schools with single sign-on ([#10](https://github.com/TristanCoutant/untis-sync/issues/10))
- Exams from WebUntis ([#8](https://github.com/TristanCoutant/untis-sync/issues/8))
- Event texts in other languages than German ([#7](https://github.com/TristanCoutant/untis-sync/issues/7))
- Google in Docker

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). Thanks to
[ShashwatSingh321](https://github.com/ShashwatSingh321) for the Docker files.

MIT license. Not affiliated with Untis.
