# Tutorial

[Deutsch](anleitung.md)

## 1. Install

1. Install [Node.js](https://nodejs.org) 22 or newer
2. Download this project (**Code → Download ZIP**) and unpack it
3. Open a terminal in the folder and run `npm install`
4. Copy `.env.example` and name the copy `.env`

## 2. WebUntis login

Open WebUntis in your browser. The address has your server and school in it:
`https://SERVER/WebUntis/?school=SCHOOL`

Put them into `.env` with your username and password, then test it:

```bash
npm run login-check
```

## 3. Your app

Set `TARGET` in `.env`. You can use more than one: `TARGET=ics,trello`

### ics

For Tuta, Apple, Outlook, Proton and Thunderbird. No keys needed.

`npm run sync` makes two files in `out`. Import them into your calendar.

If you want it to update by itself, the files have to be online. You can use a **secret** gist:

1. Make a secret gist with both files on [gist.github.com](https://gist.github.com)
2. Make a GitHub token that can only edit gists
3. Put this into `.env`:

   ```ini
   GIST_ID=your-gist-id
   GIST_TOKEN=your-token
   ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
   ICS_PUBLIC_BASE_URL=https://gist.githubusercontent.com/your-name/your-gist-id/raw
   ```

4. Run `npm run sync` and add the two links it shows to your calendar app (Tuta: **+ → From URL**)

Everyone with the link can see your timetable, so don't share it.

### google

1. Make a project in the [Google Cloud Console](https://console.cloud.google.com)
2. Turn on the Google Calendar API and the Google Tasks API
3. Set up the OAuth consent screen and add yourself as a test user
4. Make an OAuth client (**Desktop app**) and save its JSON file here as `credentials.json`
5. Make a new empty calendar
6. Run `npm run auth`, open the link and copy the calendar id into `GOOGLE_CALENDAR_ID`

No browser on that computer? Open the link somewhere else, copy the `http://localhost...` address you end up
on and run `npm run auth -- --code "address"`.

### caldav

1. Make an app password in your account settings
2. Make a new empty calendar
3. Fill in the `CALDAV_` lines in `.env`
4. `npm run list -- caldav` shows if it works

| App | `CALDAV_URL` |
|---|---|
| Nextcloud | `https://your-server/remote.php/dav` |
| iCloud | `https://caldav.icloud.com` |
| Fastmail | `https://caldav.fastmail.com` |

### trello

1. Make a Power-Up on [trello.com/power-ups/admin](https://trello.com/power-ups/admin)
2. Copy the API key and the token into `.env`
3. Run `npm run list -- trello` and copy the id of your list into `TRELLO_LIST_ID`

### todoist

Copy your API token (**Settings → Integrations → Developer**) into `TODOIST_TOKEN`.

## 4. Start

```bash
npm run dry-run   # only shows what it would do
npm run sync
```

## Run it automatically

| | |
|---|---|
| Windows | Task Scheduler with `scripts\run-windows.cmd` |
| Linux, macOS | cron: `0 */3 * * * /path/to/untis-sync/scripts/run.sh` |
| Linux server | the systemd files in [`scripts/systemd`](../scripts/systemd) |
| Docker | `mkdir -p out`, then `docker compose up -d --build` (not for Google) |

## Problems

| Problem | Fix |
|---|---|
| Login doesn't work | check server and school. Single sign-on doesn't work yet |
| `Homework could not be read` | `SYNC_HOMEWORK=false` |
| Google: `invalid_grant` | run `npm run auth` again (in "Testing" mode every 7 days) |
| CalDAV: `Invalid credentials` | use an app password |
| Trello, Todoist: `HTTP 401` | wrong key or token |
