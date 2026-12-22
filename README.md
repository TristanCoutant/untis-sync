# untis-sync

A small Node.js script that reads your timetable and homework from **WebUntis** and puts them into

- **Tuta Calendar**, as two `.ics` files you import or subscribe to, and/or
- **Google Calendar** and **Google Tasks**, through the Google API.

|  | Tuta | Google |
|---|---|---|
| Timetable | one event per block, e.g. 07:55–09:30 | one event per subject (double periods are joined) |
| Homework | all-day events on the due date | tasks with a due date |
| Updates | when Tuta refetches the subscribed file | directly on every run |
| Setup | WebUntis login only | WebUntis login + your own Google OAuth client |

Event texts are in German (`Lehrer`, `Fällig`, …). This is an unofficial project, not affiliated
with Untis, Tuta or Google.

## Quick start

You need [Node.js](https://nodejs.org) 22 or newer and a WebUntis account with a **password**.
Accounts that can only sign in through school single sign-on (Microsoft, IServ, …) will not work.

```bash
git clone https://github.com/TristanCoutant/untis-sync.git
cd untis-sync
npm install                 # Tuta only: npm install --omit=optional (skips the Google library)
cp .env.example .env        # then fill in the four WEBUNTIS_ values
npm run login-check
npm run dry-run             # shows what would be synced, writes nothing
npm run sync
```

Choose the target in `.env`:

```ini
TARGET=tuta          # default
TARGET=google
TARGET=tuta,google   # both
```

## Tuta Calendar

Tuta has no public API and no CalDAV, so the script writes `out/stundenplan.ics` and
`out/hausaufgaben.ics`.

**Import (manual, one-off).** In Tuta Calendar create an empty calendar, open its menu, choose
**Import** and pick the file.

**Subscribe (updates itself).** Put the files at a web address and add it in Tuta Calendar with
**+ → From URL**. Anything that uploads files works; set the command as `ICS_PUBLISH_CMD`, it runs
inside `ICS_OUT_DIR` after every sync.

> **Privacy:** whoever knows the address can read your timetable, including rooms and teacher names.
> Use a long, unguessable address, and never a public repository.

A secret GitHub gist is one option (secret means unlisted, not protected):

1. Run `npm run sync` once, then `gh gist create out/stundenplan.ics out/hausaufgaben.ics`
   (or create a secret gist on gist.github.com). The last part of its address is the gist ID.
2. Create a GitHub token that may only edit gists.
3. Add to `.env`:

   ```ini
   GIST_ID=your-gist-id
   GIST_TOKEN=your-token
   ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
   ICS_PUBLIC_BASE_URL=https://gist.githubusercontent.com/<user>/<gist-id>/raw
   ```

4. `npm run sync` now uploads the files and prints the two addresses to subscribe to.

## Google Calendar and Google Tasks

1. In the [Google Cloud Console](https://console.cloud.google.com) create a project and enable the
   **Google Calendar API** and the **Google Tasks API**.
2. Set up the OAuth consent screen and add yourself as a test user.
3. Create an OAuth client of type **Desktop app**, download the JSON file and save it in this folder
   as `credentials.json`.
4. Create a separate, empty calendar for the timetable in Google Calendar.
5. Run `npm run auth` and open the printed link. It saves the token to
   `~/.config/untis-sync/token.json` and lists your calendars and task lists with their IDs.
6. Add to `.env`:

   ```ini
   TARGET=google
   GOOGLE_CALENDAR_ID=...@group.calendar.google.com
   GOOGLE_TASKS_LIST_ID=@default
   ```

7. `npm run dry-run`, then `npm run sync`.

No browser on that machine? Open the link elsewhere, copy the `http://localhost…` address you end up
on, and run `npm run auth -- --code "<that address>"`.

While the consent screen is in "Testing", Google lets the token expire after 7 days. If you see
`invalid_grant`, run `npm run auth` again, or publish the app in the consent screen settings.

The script only changes events and tasks it created itself. Tasks you ticked off stay ticked off.

## How blocks are built (Tuta)

A block runs from the start of the first period to the end of the last one. Breaks of up to
`MERGE_MAX_GAP_MINUTES` (default 20) stay inside a block, longer ones start a new event:

| WebUntis | Calendar |
|---|---|
| 07:55–08:40, 08:45–09:30 | 07:55–09:30 |
| 07:55–09:30, 09:50–11:25 (20-minute break) | 07:55–11:25 |
| 07:55–09:30, 11:35–13:10 (free period) | two events |

Cancelled lessons are left out. The description lists every period with time, room and teacher.

## Run it automatically

- **Linux, systemd:** adjust and install the two files in [`examples/systemd`](examples/systemd)
- **Linux/macOS, cron:** `0 */3 * * * /path/to/untis-sync/run.sh`
- **Windows:** create a Task Scheduler task that starts `run-windows.cmd`
- **Anywhere:** `npm run daemon` keeps running and syncs every `SYNC_INTERVAL_MINUTES`

## Settings

All settings go into `.env`; [`.env.example`](.env.example) explains each one. Real environment
variables take precedence over the file. The most useful ones:

| Variable | Default | Meaning |
|---|---|---|
| `TARGET` | `tuta` | `tuta`, `google` or `tuta,google` |
| `SYNC_CALENDAR` / `SYNC_HOMEWORK` | `true` | turn the timetable or homework off |
| `SYNC_SCOPE` | `year` | `year` or `window` (`SYNC_DAYS_BACK` / `SYNC_DAYS_AHEAD`) |
| `CALENDAR_TIMEZONE` | `Europe/Berlin` | time zone of your school |
| `MERGE_MAX_GAP_MINUTES` | `20` | longest break inside one block |
| `BLOCK_TITLE` | `subjects` | `subjects` or `schule` |
| `ICS_OUT_DIR` | `./out` | where the `.ics` files are written |

Optional: with `TRELLO_KEY`, `TRELLO_TOKEN` and `TRELLO_LIST_ID` set, every open homework entry also
becomes one Trello card. Cards are never changed or deleted afterwards.

## Safety

- If WebUntis returns nothing, existing files, events and tasks are kept instead of being emptied.
- `.env`, tokens, `credentials.json`, `out/` and `logs/` are in `.gitignore`. Keep it that way: `.env`
  holds your school password in plain text.

## What has been tested

`npm test` covers block building, the `.ics` format and the sync logic for both Google services with a
stand-in for the Google API. The Tuta path is used daily with a real school account. The current
version of the Google path has **not** been run against a real Google account yet; try it with an
empty calendar first.
