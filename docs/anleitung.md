# Anleitung

[In English](tutorial.md)

Vier Schritte: **[1. Installieren](#1-installieren) → [2. WebUntis-Login](#2-webuntis-login) →
[3. App auswählen](#3-app-auswählen) → [4. Starten](#4-starten)**

Danach: [automatisch laufen lassen](#automatisch-laufen-lassen) · [Probleme](#probleme)

## 1. Installieren

1. [Node.js](https://nodejs.org) installieren (Version 22 oder neuer).
2. Auf der [Projektseite](https://github.com/TristanCoutant/untis-sync) auf **Code → Download ZIP** klicken
   und die Datei entpacken.
3. In diesem Ordner ein Terminal öffnen und eingeben:

   ```bash
   npm install
   ```

4. Die Datei `.env.example` kopieren und die Kopie `.env` nennen. Dort stehen alle deine Einstellungen.

## 2. WebUntis-Login

Im Browser bei WebUntis anmelden und die Adresse ansehen:

`https://`**`example.webuntis.com`**`/WebUntis/?school=`**`deine-schule`**

Beide Teile und deine Zugangsdaten in `.env` eintragen:

```ini
WEBUNTIS_SERVER=example.webuntis.com
WEBUNTIS_SCHOOL=deine-schule
WEBUNTIS_USERNAME=dein.name
WEBUNTIS_PASSWORD=dein_passwort
```

Prüfen:

```bash
npm run login-check
```

✅ Es erscheint `WebUntis login OK.`

## 3. App auswählen

| Ich benutze … | weiter bei |
|---|---|
| Tuta, Apple, Outlook, Proton, Thunderbird | [ics](#ics) – am einfachsten, ohne Schlüssel |
| Google Kalender | [google](#google) |
| Nextcloud, iCloud, Fastmail | [caldav](#caldav) |
| Trello (nur Hausaufgaben) | [trello](#trello) |
| Todoist (nur Hausaufgaben) | [todoist](#todoist) |

Bei mehreren Apps jeden Abschnitt machen und alle eintragen: `TARGET=ics,trello`

### ics

```ini
TARGET=ics
```

Das ist alles. [Schritt 4](#4-starten) erstellt im Ordner `out` zwei Dateien: `stundenplan.ics` und
`hausaufgaben.ics`. So kommen sie in deinen Kalender:

- **Importieren:** in der App einen leeren Kalender anlegen und die Datei importieren. Geht schnell,
  aktualisiert sich aber nie.
- **Abonnieren:** die Dateien ins Internet stellen und der App die Adresse geben. Dann aktualisiert sich
  alles von selbst. In Tuta: **+ → Von URL**.

> ⚠️ Wer die Adresse kennt, kann deinen Stundenplan lesen. Nimm eine lange, zufällige Adresse und nie ein
> öffentliches Repository.

<details>
<summary><b>Kostenlos abonnieren mit einem geheimen GitHub-Gist</b></summary>

<br>

1. Schritt 4 einmal ausführen, damit es die zwei Dateien gibt.
2. Auf [gist.github.com](https://gist.github.com) einen **geheimen** Gist mit beiden Dateien anlegen. Der
   letzte Teil der Adresse ist die Gist-ID.
3. Ein GitHub-Token erstellen, das nur Gists bearbeiten darf.
4. In `.env` ergänzen:

   ```ini
   GIST_ID=deine-gist-id
   GIST_TOKEN=dein-token
   ICS_PUBLISH_CMD=node ../scripts/publish-gist.mjs
   ICS_PUBLIC_BASE_URL=https://gist.githubusercontent.com/dein-name/deine-gist-id/raw
   ```

5. `npm run sync` ausführen. Das lädt die Dateien hoch und zeigt die zwei Adressen für deine Kalender-App.

</details>

<details>
<summary><b>Abonnieren mit eigenem Server</b></summary>

<br>

`ICS_PUBLISH_CMD` läuft nach jedem Sync im Ordner `out`. Jeder Befehl, der Dateien hochlädt, passt:

```ini
ICS_PUBLISH_CMD=rsync -a ./ du@server:/var/www/langer-zufaelliger-pfad/
ICS_PUBLIC_BASE_URL=https://example.org/langer-zufaelliger-pfad
```

</details>

### google

1. In der [Google Cloud Console](https://console.cloud.google.com) ein Projekt anlegen und die
   **Google Calendar API** und die **Google Tasks API** einschalten.
2. Den OAuth-Zustimmungsbildschirm einrichten und dich selbst als Testnutzer eintragen.
3. Einen OAuth-Client vom Typ **Desktop-App** erstellen. Die JSON-Datei herunterladen und im Projektordner
   als `credentials.json` speichern.
4. In Google Kalender einen neuen, leeren Kalender anlegen.
5. `npm run auth` ausführen und den angezeigten Link öffnen. Danach erscheinen die IDs deiner Kalender.
6. Die ID des neuen Kalenders in `.env` eintragen:

   ```ini
   TARGET=google
   GOOGLE_CALENDAR_ID=abc123@group.calendar.google.com
   GOOGLE_TASKS_LIST_ID=@default
   ```

<details>
<summary><b>Kein Browser auf diesem Computer?</b></summary>

<br>

Den Link auf einem anderen Gerät öffnen. Nach der Zustimmung landet der Browser auf einer Adresse, die mit
`http://localhost` beginnt. Diese kopieren und eingeben:

```bash
npm run auth -- --code "hier die Adresse einfügen"
```

</details>

### caldav

1. In den Sicherheitseinstellungen deines Kontos ein **App-Passwort** erstellen.
2. Einen neuen, leeren Kalender anlegen, zum Beispiel „Schule“.
3. `.env` ausfüllen:

   ```ini
   TARGET=caldav
   CALDAV_URL=https://cloud.example.org/remote.php/dav
   CALDAV_USERNAME=dein-benutzername
   CALDAV_PASSWORD=dein-app-passwort
   CALDAV_CALENDAR=Schule
   ```

   | Dienst | `CALDAV_URL` |
   |---|---|
   | Nextcloud | `https://dein-server/remote.php/dav` |
   | iCloud | `https://caldav.icloud.com` |
   | Fastmail | `https://caldav.fastmail.com` |

4. Mit `npm run list -- caldav` prüfen. Das zeigt die Namen deiner Kalender.

Hausaufgaben werden ganztägige Termine. Wenn du lieber echte Aufgaben möchtest: `CALDAV_HOMEWORK_AS=tasks`.

### trello

1. Auf [trello.com/power-ups/admin](https://trello.com/power-ups/admin) ein Power-Up anlegen (Name egal) und
   einen **API-Schlüssel** erzeugen. Der Link daneben erstellt ein **Token**.
2. `.env` ausfüllen:

   ```ini
   TARGET=trello
   TRELLO_KEY=dein-schluessel
   TRELLO_TOKEN=dein-token
   ```

3. `npm run list -- trello` ausführen. Die Zeile `TRELLO_LIST_ID=…` der gewünschten Liste in `.env` kopieren,
   ohne den Namen dahinter.

### todoist

1. In Todoist **Einstellungen → Integrationen → Entwickler** öffnen und das API-Token kopieren.
2. `.env` ausfüllen:

   ```ini
   TARGET=todoist
   TODOIST_TOKEN=dein-token
   ```

Die Aufgaben landen im Eingang. Für ein Projekt `npm run list -- todoist` ausführen und dessen
`TODOIST_PROJECT_ID` kopieren.

## 4. Starten

```bash
npm run dry-run     # Vorschau, ändert nichts
npm run sync        # jetzt richtig
```

✅ In der letzten Zeile steht `Sync finished.`

Weitere Einstellungen, zum Beispiel Pausenlänge oder Zeitzone, sind in Teil 4 von `.env` erklärt.

## Automatisch laufen lassen

| System | So geht es |
|---|---|
| Windows | in der Aufgabenplanung eine Aufgabe anlegen, die `scripts\run-windows.cmd` startet |
| Linux, macOS | cron: `0 */3 * * * /pfad/zu/untis-sync/scripts/run.sh` (alle 3 Stunden) |
| Linux-Server | die zwei Dateien in [`scripts/systemd`](../scripts/systemd) anpassen und nach `/etc/systemd/system/` kopieren, dann `systemctl enable --now untis-sync.timer` |
| Überall | `npm run daemon` laufen lassen |

Was passiert ist, steht in `logs/sync.log` (Windows und cron).

## Probleme

| Du siehst | Das hilft |
|---|---|
| `Settings missing for …` | die genannten Einstellungen in `.env` ausfüllen |
| WebUntis-Login klappt nicht | Server und Schule aus [Schritt 2](#2-webuntis-login) prüfen. Single Sign-on geht noch nicht |
| `Homework could not be read` | falls deine Schule keine Hausaufgaben in WebUntis nutzt: `SYNC_HOMEWORK=false` |
| `invalid_grant` (Google) | `npm run auth` erneut ausführen. Solange dein Google-Projekt auf „Test“ steht, endet die Anmeldung nach 7 Tagen |
| `Invalid credentials` (CalDAV) | ein App-Passwort verwenden |
| `HTTP 401` (Trello, Todoist) | Schlüssel oder Token ist falsch oder nicht mehr gültig |
| Falsche Uhrzeiten | `CALENDAR_TIMEZONE` setzen |

Etwas anderes? [Issue öffnen](https://github.com/TristanCoutant/untis-sync/issues/new/choose). Vorher Namen,
Passwörter und Schlüssel entfernen.
