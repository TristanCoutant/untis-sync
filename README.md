# untis-sync

**Your WebUntis timetable and homework, automatically in the app you already use.**

```
              ┌─ timetable ─→  Tuta · Apple · Outlook · Google · Nextcloud · …
  WebUntis ───┤
              └─ homework ──→  the same calendars · Google Tasks · Trello · Todoist
```

## Set it up

### 👉 [Tutorial in English](docs/tutorial.md) · [Anleitung auf Deutsch](docs/anleitung.md)

You need [Node.js](https://nodejs.org) 22 or newer and a WebUntis username and password. No programming.

Already know your way around?

```bash
git clone https://github.com/TristanCoutant/untis-sync.git
cd untis-sync
npm install
cp .env.example .env     # fill in your login
npm run dry-run          # preview, changes nothing
npm run sync
```

## What works with what?

| I use … | `TARGET` | Timetable | Homework | Tested with a real account? |
|---|---|:-:|:-:|---|
| Tuta, Apple, Outlook, Proton, Thunderbird | `ics` | ✅ | ✅ | Tuta yes, [others open](https://github.com/TristanCoutant/untis-sync/issues/4) |
| Google Calendar and Tasks | `google` | ✅ | ✅ | [not yet](https://github.com/TristanCoutant/untis-sync/issues/1) |
| Nextcloud, iCloud, Fastmail (CalDAV) | `caldav` | ✅ | ✅ | [not yet](https://github.com/TristanCoutant/untis-sync/issues/2), only with a test server |
| Trello | `trello` | – | ✅ | reading yes, creating cards not yet |
| Todoist | `todoist` | – | ✅ | [not yet](https://github.com/TristanCoutant/untis-sync/issues/3) |

You can use several at once, for example `TARGET=ics,trello`.

## Questions

**Can it break my calendar?** It only changes or deletes entries it created itself. Homework you ticked off
stays ticked off.

**Where does my password go?** It stays on your computer in the file `.env` and is only sent to your
WebUntis server. Never share that file.

**What about cancelled lessons?** They are left out.

**Do I get an event for every 45 minutes?** No. Lessons that follow each other become one event. In Google,
that is one event per subject.

**My school uses single sign-on.** That [does not work yet](https://github.com/TristanCoutant/untis-sync/issues/10).

## Help out

Testing with your own account helps the most, and you do not need to program for it.
[Here is how](CONTRIBUTING.md).

---

[MIT license](LICENSE) · Unofficial, not affiliated with Untis or the other services.
