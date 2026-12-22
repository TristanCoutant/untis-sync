# untis-sync

Puts your WebUntis timetable and homework into your calendar or to-do app.

| App | `TARGET` | Tested |
|---|---|---|
| Tuta, Apple, Outlook, Proton, Thunderbird | `ics` | only Tuta |
| Trello (only homework) | `trello` | partly |
| Google Calendar + Tasks | `google` | not yet |
| Nextcloud, iCloud, Fastmail | `caldav` | not yet |
| Todoist (only homework) | `todoist` | not yet |

## Setup

You need [Node.js](https://nodejs.org) 22+.

```bash
git clone https://github.com/TristanCoutant/untis-sync.git
cd untis-sync
npm install
cp .env.example .env   # put your login in here
npm run sync
```

More: [Tutorial](docs/tutorial.md) / [Anleitung](docs/anleitung.md)

Never share your `.env`, your password is in there.

## Help

Try an app that isn't tested yet and tell me if it works, or look at the
[issues](https://github.com/TristanCoutant/untis-sync/issues). [How to help](CONTRIBUTING.md)

Thanks to [ShashwatSingh321](https://github.com/ShashwatSingh321) for the Docker files.

MIT license, not an official Untis project.
