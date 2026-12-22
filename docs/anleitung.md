# Anleitung

[English version](tutorial.md)

1. [WebUntis verbinden](#1-webuntis-verbinden)
2. [Ziel wählen](#2-ziel-wählen): [ics](#ics-tuta-apple-outlook-proton-thunderbird) ·
   [google](#google) · [caldav](#caldav-nextcloud-icloud-fastmail) · [trello](#trello) · [todoist](#todoist)
3. [Erster Lauf](#3-erster-lauf)
4. [Automatisch laufen lassen](#4-automatisch-laufen-lassen)
5. [Probleme](#5-probleme)

## 1. WebUntis verbinden

[Node.js](https://nodejs.org) 22 oder neuer installieren, dann:

```bash
git clone https://github.com/TristanCoutant/untis-sync.git
cd untis-sync
npm install
cp .env.example .env
```

WebUntis im Browser öffnen und anmelden. Die Adresse sieht so aus:
`https://SERVER/WebUntis/?school=SCHULE`. Diese Werte in `.env` eintragen:

```ini
WEBUNTIS_SERVER=example.webuntis.com
WEBUNTIS_SCHOOL=deine-schule
WEBUNTIS_USERNAME=dein.name
WEBUNTIS_PASSWORD=dein_passwort
```

`npm run login-check` muss `WebUntis login OK.` melden.

## 2. Ziel wählen

In `.env` bei `TARGET` einen oder mehrere Namen eintragen, z. B. `TARGET=ics,trello`, und die passenden
Abschnitte ausfüllen.

### ics (Tuta, Apple, Outlook, Proton, Thunderbird)

Braucht keine Schlüssel. `npm run sync` schreibt `out/stundenplan.ics` und `out/hausaufgaben.ics`. Zwei
Möglichkeiten:

**A) Einmal importieren.** In der Kalender-App einen leeren Kalender anlegen und die Datei importieren.
Einfach, aktualisiert sich aber nicht.

**B) Abonnieren.** Die Dateien ins Internet stellen und ihre Adresse als Kalender abonnieren. Die App
lädt sie dann selbst neu; wie oft, entscheidet die App.

- Tuta: **+ → Von URL**
- Andere: nach „Kalender abonnieren“, „per URL hinzufügen“ oder „aus dem Internet“ suchen

> Wer die Adresse kennt, kann deinen Stundenplan mit Räumen und Lehrernamen lesen. Nimm eine lange, nicht
> erratbare Adresse und nie ein öffentliches Repository.

`ICS_PUBLISH_CMD` läuft nach jedem Sync im Ausgabeordner und kann die Dateien überallhin hochladen, z. B.
`rsync -a ./ du@server:/var/www/langer-zufaelliger-pfad/`.

Ohne eigenen Webspace geht ein geheimer GitHub-Gist (nicht gelistet, aber auch nicht geschützt):

1. `npm run sync` ausführen und auf [gist.github.com](https://gist.github.com) einen **geheimen** Gist mit
   beiden Dateien anlegen. Der letzte Teil der Adresse ist die Gist-ID.
2. Ein GitHub-Token erstellen, das nur Gists bearbeiten darf.
3. In `.env`:

   ```ini
   GIST_ID=deine-gist-id
   GIST_TOKEN=dein-token
   ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
   ICS_PUBLIC_BASE_URL=https://gist.githubusercontent.com/<name>/<gist-id>/raw
   ```

4. Der nächste Sync lädt die Dateien hoch und zeigt die Adressen zum Abonnieren.

### google

1. In der [Google Cloud Console](https://console.cloud.google.com) ein Projekt anlegen und die
   **Google Calendar API** und die **Google Tasks API** aktivieren.
2. Den OAuth-Zustimmungsbildschirm einrichten und dich selbst als Testnutzer eintragen.
3. Einen OAuth-Client vom Typ **Desktop-App** erstellen, die JSON-Datei herunterladen und als
   `credentials.json` im Projektordner speichern.
4. In Google Kalender einen neuen, leeren Kalender anlegen.
5. `npm run auth` ausführen und den angezeigten Link öffnen. Danach werden deine Kalender und
   Aufgabenlisten aufgelistet.
6. In `.env`:

   ```ini
   GOOGLE_CALENDAR_ID=...@group.calendar.google.com
   GOOGLE_TASKS_LIST_ID=@default
   ```

Kein Browser auf dem Rechner? Den Link woanders öffnen, die `http://localhost…`-Adresse kopieren, auf der
du landest, und `npm run auth -- --code "<diese Adresse>"` ausführen.

### caldav (Nextcloud, iCloud, Fastmail)

1. In den Sicherheitseinstellungen deines Kontos ein **App-Passwort** erstellen. Nicht das normale Passwort
   verwenden.
2. Einen neuen, leeren Kalender anlegen.
3. In `.env`:

   ```ini
   CALDAV_URL=https://cloud.example.org/remote.php/dav
   CALDAV_USERNAME=dein-benutzername
   CALDAV_PASSWORD=dein-app-passwort
   CALDAV_CALENDAR=Schule
   ```

   | Dienst | `CALDAV_URL` |
   |---|---|
   | Nextcloud | `https://<dein Server>/remote.php/dav` |
   | iCloud | `https://caldav.icloud.com` |
   | Fastmail | `https://caldav.fastmail.com` |
   | andere | siehe Hilfeseiten des Anbieters |

4. `npm run list -- caldav` prüft die Anmeldung und zeigt die Kalendernamen.

Hausaufgaben werden ganztägige Termine im selben Kalender. Für echte Aufgaben `CALDAV_HOMEWORK_AS=tasks`
setzen und, falls Aufgaben eine eigene Liste haben, `CALDAV_HOMEWORK_CALENDAR`.

### trello

1. Auf [trello.com/power-ups/admin](https://trello.com/power-ups/admin) ein Power-Up anlegen (Name egal)
   und einen **API-Schlüssel** erzeugen. Daneben steht ein Link, um ein **Token** zu erstellen.
2. Beides in `.env` als `TRELLO_KEY` und `TRELLO_TOKEN` eintragen.
3. `npm run list -- trello` zeigt deine Boards. Die Zeile `TRELLO_LIST_ID=…` der gewünschten Liste
   übernehmen und, falls die Karten ein Label bekommen sollen, eine Zeile `TRELLO_LABEL_ID=…`.

### todoist

1. In Todoist unter **Einstellungen → Integrationen → Entwickler** das API-Token kopieren und als
   `TODOIST_TOKEN` eintragen.
2. Optional: `npm run list -- todoist` zeigt deine Projekte für `TODOIST_PROJECT_ID`. Ohne Angabe landen die
   Aufgaben im Eingang.

## 3. Erster Lauf

```bash
npm run dry-run
npm run sync
```

Der Probelauf (`dry-run`) zeigt, welche Einstellungen fehlen und was angelegt würde.

## 4. Automatisch laufen lassen

- **Linux, systemd:** die zwei Dateien in [`examples/systemd`](../examples/systemd) anpassen, nach
  `/etc/systemd/system/` kopieren und `systemctl enable --now untis-sync.timer` ausführen
- **Linux/macOS, cron:** `0 */3 * * * /pfad/zu/untis-sync/run.sh`
- **Windows:** in der Aufgabenplanung eine Aufgabe anlegen, die `run-windows.cmd` startet
- **Überall:** `npm run daemon`

`run.sh` und `run-windows.cmd` schreiben nach `logs/sync.log`.

## 5. Probleme

| Meldung | Lösung |
|---|---|
| `Settings missing for …` | die genannten Einstellungen in `.env` ausfüllen |
| WebUntis-Login klappt nicht | Schulname und Server in der Adresszeile prüfen; Konten nur mit Single Sign-on gehen noch nicht |
| `Homework could not be read` | deine Schule nutzt es vielleicht nicht: `SYNC_HOMEWORK=false` |
| Google: `invalid_grant` | `npm run auth` erneut ausführen. Solange der Zustimmungsbildschirm auf „Test“ steht, beendet Google die Anmeldung nach 7 Tagen |
| CalDAV: `Invalid credentials` | App-Passwort verwenden |
| Trello/Todoist: `HTTP 401` | Schlüssel oder Token ist falsch oder wurde widerrufen |
| Falsche Uhrzeiten | `CALENDAR_TIMEZONE` setzen |

Geht immer noch nicht? [Issue öffnen](https://github.com/TristanCoutant/untis-sync/issues/new/choose), aber
vorher Namen, Passwörter und Schlüssel aus der Ausgabe entfernen.
