# Tutorial

[Deutsche Version](anleitung.md)

1. [Connect WebUntis](#1-connect-webuntis)
2. [Choose a target](#2-choose-a-target): [ics](#ics-tuta-apple-outlook-proton-thunderbird) ·
   [google](#google) · [caldav](#caldav-nextcloud-icloud-fastmail) · [trello](#trello) · [todoist](#todoist)
3. [First sync](#3-first-sync)
4. [Run it automatically](#4-run-it-automatically)
5. [Problems](#5-problems)

## 1. Connect WebUntis

Install [Node.js](https://nodejs.org) 22 or newer, then:

```bash
git clone https://github.com/TristanCoutant/untis-sync.git
cd untis-sync
npm install
cp .env.example .env
```

Open WebUntis in the browser and log in. The address looks like
`https://SERVER/WebUntis/?school=SCHOOL`. Put these values into `.env`:

```ini
WEBUNTIS_SERVER=example.webuntis.com
WEBUNTIS_SCHOOL=your-school
WEBUNTIS_USERNAME=your.username
WEBUNTIS_PASSWORD=your_password
```

`npm run login-check` must answer `WebUntis login OK.`

## 2. Choose a target

Set `TARGET` in `.env` to one or more names, e.g. `TARGET=ics,trello`, and fill in the matching
sections below.

### ics (Tuta, Apple, Outlook, Proton, Thunderbird)

Needs no keys. `npm run sync` writes `out/stundenplan.ics` and `out/hausaufgaben.ics`. Two ways to use
them:

**A) Import once.** Create an empty calendar in your app and import the file. Easy, but it does not
update itself.

**B) Subscribe.** Put the files online and add their address as a subscribed calendar. The app then
refetches them by itself; how often is up to the app.

- Tuta: **+ → From URL**
- Others: look for "subscribe to calendar", "add by URL" or "from the internet"

> Whoever knows the address can read your timetable, including rooms and teacher names. Use a long,
> unguessable address and never a public repository.

`ICS_PUBLISH_CMD` is run inside the output folder after every sync and can upload the files anywhere,
for example `rsync -a ./ you@server:/var/www/some-long-random-path/`.

Without your own web space you can use a secret GitHub gist (unlisted, but not protected):

1. Run `npm run sync`, then create a **secret** gist with both files on
   [gist.github.com](https://gist.github.com). The last part of its address is the gist id.
2. Create a GitHub token that may only edit gists.
3. In `.env`:

   ```ini
   GIST_ID=your-gist-id
   GIST_TOKEN=your-token
   ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
   ICS_PUBLIC_BASE_URL=https://gist.githubusercontent.com/<user>/<gist-id>/raw
   ```

4. The next sync uploads the files and prints the addresses to subscribe to.

### google

1. Create a project in the [Google Cloud Console](https://console.cloud.google.com) and enable the
   **Google Calendar API** and the **Google Tasks API**.
2. Set up the OAuth consent screen and add yourself as a test user.
3. Create an OAuth client of type **Desktop app**, download the JSON file and save it in the project
   folder as `credentials.json`.
4. Create a new, empty calendar in Google Calendar.
5. Run `npm run auth` and open the printed link. Afterwards it lists your calendars and task lists.
6. In `.env`:

   ```ini
   GOOGLE_CALENDAR_ID=...@group.calendar.google.com
   GOOGLE_TASKS_LIST_ID=@default
   ```

No browser on that machine? Open the link elsewhere, copy the `http://localhost…` address you end up on
and run `npm run auth -- --code "<that address>"`.

### caldav (Nextcloud, iCloud, Fastmail)

1. Create an **app password** in the security settings of your account. Do not use your normal password.
2. Create a new, empty calendar.
3. In `.env`:

   ```ini
   CALDAV_URL=https://cloud.example.org/remote.php/dav
   CALDAV_USERNAME=your-username
   CALDAV_PASSWORD=your-app-password
   CALDAV_CALENDAR=Schule
   ```

   | Service | `CALDAV_URL` |
   |---|---|
   | Nextcloud | `https://<your server>/remote.php/dav` |
   | iCloud | `https://caldav.icloud.com` |
   | Fastmail | `https://caldav.fastmail.com` |
   | other | see the help pages of your provider |

4. `npm run list -- caldav` checks the login and shows the calendar names.

Homework becomes all-day events in the same calendar. For real to-dos set `CALDAV_HOMEWORK_AS=tasks`
and, if tasks live in their own list, `CALDAV_HOMEWORK_CALENDAR`.

### trello

1. Create a Power-Up at [trello.com/power-ups/admin](https://trello.com/power-ups/admin) (any name) and
   generate an **API key**. Next to it there is a link to create a **token**.
2. Put both into `.env` as `TRELLO_KEY` and `TRELLO_TOKEN`.
3. `npm run list -- trello` shows your boards. Copy the `TRELLO_LIST_ID=…` line of the list you want,
   and a `TRELLO_LABEL_ID=…` line if the cards should get a label.

### todoist

1. In Todoist open **Settings → Integrations → Developer** and copy the API token to `TODOIST_TOKEN`.
2. Optional: `npm run list -- todoist` shows your projects for `TODOIST_PROJECT_ID`. Without it, tasks go
   to the inbox.

## 3. First sync

```bash
npm run dry-run
npm run sync
```

The dry run tells you which settings are missing and what would be created.

## 4. Run it automatically

- **Linux, systemd:** adjust the two files in [`examples/systemd`](../examples/systemd), copy them to
  `/etc/systemd/system/` and run `systemctl enable --now untis-sync.timer`
- **Linux/macOS, cron:** `0 */3 * * * /path/to/untis-sync/run.sh`
- **Windows:** create a task in the Task Scheduler that starts `run-windows.cmd`
- **Anywhere:** `npm run daemon`

`run.sh` and `run-windows.cmd` write to `logs/sync.log`.

## 5. Problems

| Message | Solution |
|---|---|
| `Settings missing for …` | fill in the listed settings in `.env` |
| WebUntis login fails | check school name and server in the address bar; single sign-on accounts do not work yet |
| `Homework could not be read` | your school may not use it: `SYNC_HOMEWORK=false` |
| Google: `invalid_grant` | run `npm run auth` again. While the consent screen is in "Testing", Google ends the login after 7 days |
| CalDAV: `Invalid credentials` | use an app password |
| Trello/Todoist: `HTTP 401` | key or token is wrong or was revoked |
| Wrong times | set `CALENDAR_TIMEZONE` |

Still stuck? [Open an issue](https://github.com/TristanCoutant/untis-sync/issues/new/choose), but remove
names, passwords and keys from the output first.
