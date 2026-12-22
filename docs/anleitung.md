# Anleitung

[English](tutorial.md)

## 1. Installieren

1. [Node.js](https://nodejs.org) 22 oder neuer installieren
2. Dieses Projekt herunterladen (**Code → Download ZIP**) und entpacken
3. Im Ordner ein Terminal öffnen und `npm install` eingeben
4. `.env.example` kopieren und die Kopie `.env` nennen

## 2. WebUntis-Login

Öffne WebUntis im Browser. In der Adresse stehen dein Server und deine Schule:
`https://SERVER/WebUntis/?school=SCHULE`

Trag beides mit Benutzername und Passwort in `.env` ein und teste es:

```bash
npm run login-check
```

## 3. Deine App

Stell in `.env` bei `TARGET` deine App ein. Mehrere gehen auch: `TARGET=ics,trello`

### ics

Für Tuta, Apple, Outlook, Proton und Thunderbird. Du brauchst keine Schlüssel.

`npm run sync` macht zwei Dateien in `out`. Die kannst du in deinen Kalender importieren.

Wenn sich alles von selbst aktualisieren soll, müssen die Dateien online sein. Das geht mit einem
**geheimen** Gist:

1. Auf [gist.github.com](https://gist.github.com) einen geheimen Gist mit beiden Dateien machen
2. Ein GitHub-Token machen, das nur Gists bearbeiten darf
3. Das in `.env` eintragen:

   ```ini
   GIST_ID=deine-gist-id
   GIST_TOKEN=dein-token
   ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
   ICS_PUBLIC_BASE_URL=https://gist.githubusercontent.com/dein-name/deine-gist-id/raw
   ```

4. `npm run sync` starten und die zwei Links in der Kalender-App hinzufügen (Tuta: **+ → Von URL**)

Jeder mit dem Link kann deinen Stundenplan sehen, also gib ihn nicht weiter.

### google

1. In der [Google Cloud Console](https://console.cloud.google.com) ein Projekt machen
2. Google Calendar API und Google Tasks API einschalten
3. OAuth-Zustimmungsbildschirm einrichten und dich als Testnutzer eintragen
4. Einen OAuth-Client (**Desktop-App**) machen und die JSON-Datei hier als `credentials.json` speichern
5. Einen neuen leeren Kalender machen
6. `npm run auth` starten, den Link öffnen und die Kalender-ID bei `GOOGLE_CALENDAR_ID` eintragen

Kein Browser auf dem PC? Öffne den Link woanders, kopier die `http://localhost...`-Adresse, auf der du landest,
und starte `npm run auth -- --code "Adresse"`.

### caldav

1. In deinem Konto ein App-Passwort machen
2. Einen neuen leeren Kalender machen
3. Die `CALDAV_`-Zeilen in `.env` ausfüllen
4. `npm run list -- caldav` zeigt, ob es klappt

| App | `CALDAV_URL` |
|---|---|
| Nextcloud | `https://dein-server/remote.php/dav` |
| iCloud | `https://caldav.icloud.com` |
| Fastmail | `https://caldav.fastmail.com` |

### trello

1. Auf [trello.com/power-ups/admin](https://trello.com/power-ups/admin) ein Power-Up machen
2. API-Schlüssel und Token in `.env` eintragen
3. `npm run list -- trello` starten und die ID deiner Liste bei `TRELLO_LIST_ID` eintragen

### todoist

Dein API-Token (**Einstellungen → Integrationen → Entwickler**) bei `TODOIST_TOKEN` eintragen.

## 4. Starten

```bash
npm run dry-run   # zeigt nur, was passieren würde
npm run sync
```

## Automatisch laufen lassen

| | |
|---|---|
| Windows | Aufgabenplanung mit `scripts\run-windows.cmd` |
| Linux, macOS | cron: `0 */3 * * * /pfad/zu/untis-sync/scripts/run.sh` |
| Linux-Server | die systemd-Dateien in [`scripts/systemd`](../scripts/systemd) |
| Docker | `mkdir -p out`, dann `docker compose up -d --build` (nicht für Google) |

## Probleme

| Problem | Lösung |
|---|---|
| Login geht nicht | Server und Schule prüfen. Single Sign-on geht noch nicht |
| `Homework could not be read` | `SYNC_HOMEWORK=false` |
| Google: `invalid_grant` | `npm run auth` nochmal starten (im Modus „Test“ alle 7 Tage) |
| CalDAV: `Invalid credentials` | App-Passwort benutzen |
| Trello, Todoist: `HTTP 401` | Schlüssel oder Token falsch |
