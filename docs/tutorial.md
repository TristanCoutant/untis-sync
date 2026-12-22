# Tutorial

[Deutsch](anleitung.md)

## 1. Install

1. Install [Node.js](https://nodejs.org) (version 22 or newer).
2. On the [project page](https://github.com/TristanCoutant/untis-sync) click **Code → Download ZIP** and
   unpack it.
3. Open a terminal in that folder and run:

   ```bash
   npm install
   ```

4. Make a copy of the file `.env.example` and name it `.env`. All your settings go in there.

## 2. WebUntis login

Log in to WebUntis in your browser and look at the address:

`https://`**`example.webuntis.com`**`/WebUntis/?school=`**`your-school`**

Put both parts and your login into `.env`:

```ini
WEBUNTIS_SERVER=example.webuntis.com
WEBUNTIS_SCHOOL=your-school
WEBUNTIS_USERNAME=your.username
WEBUNTIS_PASSWORD=your_password
```

Check it:

```bash
npm run login-check
```

It should say `WebUntis login OK.`

## 3. Choose your app

| App | Section |
|---|---|
| Tuta, Apple, Outlook, Proton, Thunderbird | [ics](#ics) (easiest, no keys needed) |
| Google Calendar | [google](#google) |
| Nextcloud, iCloud, Fastmail | [caldav](#caldav) |
| Trello (homework only) | [trello](#trello) |
| Todoist (homework only) | [todoist](#todoist) |

If you want several, do each section and list them all: `TARGET=ics,trello`

### ics

```ini
TARGET=ics
```

That's all you need here. [Step 4](#4-start) creates two files in the folder `out`: `stundenplan.ics` (timetable) and
`hausaufgaben.ics` (homework).

You can import them into an empty calendar. That's quick, but it won't update. To get updates, put the files
online and subscribe to the address in your calendar app. In Tuta that's **+ → From URL**.

> Anyone who knows the address can read your timetable. Use a long, random address and never a public
> repository.

#### Subscribe with a secret GitHub gist (free)

1. Do step 4 once so that the two files exist.
2. On [gist.github.com](https://gist.github.com) create a **secret** gist with both files. The last part of
   its address is the gist id.
3. Create a GitHub token that may only edit gists.
4. Add to `.env`:

   ```ini
   GIST_ID=your-gist-id
   GIST_TOKEN=your-token
   ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
   ICS_PUBLIC_BASE_URL=https://gist.githubusercontent.com/your-name/your-gist-id/raw
   ```

5. Run `npm run sync`. It uploads the files and prints the two addresses for your calendar app.

#### Subscribe with your own server

`ICS_PUBLISH_CMD` runs in the folder `out` after every sync. Use any command that uploads files:

```ini
ICS_PUBLISH_CMD=rsync -a ./ you@server:/var/www/some-long-random-path/
ICS_PUBLIC_BASE_URL=https://example.org/some-long-random-path
```

### google

1. In the [Google Cloud Console](https://console.cloud.google.com) create a project and switch on the
   **Google Calendar API** and the **Google Tasks API**.
2. Set up the OAuth consent screen and add yourself as a test user.
3. Create an OAuth client of type **Desktop app**. Download its JSON file and save it in the project folder
   as `credentials.json`.
4. Create a new, empty calendar in Google Calendar.
5. Run `npm run auth` and open the link it shows. Afterwards it lists the ids of your calendars.
6. Put the id of the new calendar into `.env`:

   ```ini
   TARGET=google
   GOOGLE_CALENDAR_ID=abc123@group.calendar.google.com
   GOOGLE_TASKS_LIST_ID=@default
   ```

#### No browser on that computer?

Open the link on another device. After you agree, the browser ends up on an address that starts with
`http://localhost`. Copy it and run:

```bash
npm run auth -- --code "paste the address here"
```

### caldav

1. Create an **app password** in the security settings of your account.
2. Create a new, empty calendar, for example "Schule".
3. Fill in `.env`:

   ```ini
   TARGET=caldav
   CALDAV_URL=https://cloud.example.org/remote.php/dav
   CALDAV_USERNAME=your-username
   CALDAV_PASSWORD=your-app-password
   CALDAV_CALENDAR=Schule
   ```

   | Service | `CALDAV_URL` |
   |---|---|
   | Nextcloud | `https://your-server/remote.php/dav` |
   | iCloud | `https://caldav.icloud.com` |
   | Fastmail | `https://caldav.fastmail.com` |

4. Check it with `npm run list -- caldav`. It shows the names of your calendars.

Homework becomes all-day events. If you prefer real to-dos, set `CALDAV_HOMEWORK_AS=tasks`.

### trello

1. Create a Power-Up at [trello.com/power-ups/admin](https://trello.com/power-ups/admin) (any name) and
   generate an **API key**. The link next to it creates a **token**.
2. Fill in `.env`:

   ```ini
   TARGET=trello
   TRELLO_KEY=your-key
   TRELLO_TOKEN=your-token
   ```

3. Run `npm run list -- trello`. Copy the line `TRELLO_LIST_ID=…` of the list you want into `.env`, without
   the name behind it.

### todoist

1. In Todoist open **Settings → Integrations → Developer** and copy the API token.
2. Fill in `.env`:

   ```ini
   TARGET=todoist
   TODOIST_TOKEN=your-token
   ```

Tasks go to your inbox. For a project, run `npm run list -- todoist` and copy its `TODOIST_PROJECT_ID`.

## 4. Start

```bash
npm run dry-run     # only shows what it would do
npm run sync
```

At the end it should say `Sync finished.`

There are more settings in part 4 of `.env`, e.g. for breaks and the time zone.

## Run it automatically

| System | How |
|---|---|
| Windows | in the Task Scheduler, create a task that starts `scripts\run-windows.cmd` |
| Linux, macOS | cron: `0 */3 * * * /path/to/untis-sync/scripts/run.sh` (every 3 hours) |
| Linux server | adapt the two files in [`scripts/systemd`](../scripts/systemd) and copy them to `/etc/systemd/system/`, then `systemctl enable --now untis-sync.timer` |
| Docker | run `mkdir -p out`, then `docker compose up -d --build` (works with everything except Google) |
| Any | leave `npm run daemon` running |

With Windows and cron, the output goes to `logs/sync.log`.

## Problems

| Problem | Fix |
|---|---|
| `Settings missing for …` | fill in the settings it names in `.env` |
| WebUntis login fails | check server and school from [step 2](#2-webuntis-login). Single sign-on does not work yet |
| `Homework could not be read` | if your school does not use homework in WebUntis: `SYNC_HOMEWORK=false` |
| `invalid_grant` (Google) | run `npm run auth` again. While your Google project is in "Testing", the login ends after 7 days |
| `Invalid credentials` (CalDAV) | use an app password |
| `HTTP 401` (Trello, Todoist) | key or token is wrong or no longer valid |
| Wrong times | set `CALENDAR_TIMEZONE` |

If it's something else, [open an issue](https://github.com/TristanCoutant/untis-sync/issues/new/choose). Remove
names, passwords and keys first.
