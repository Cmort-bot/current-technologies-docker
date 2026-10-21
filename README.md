# Hausübungs-Tracker mit Docker Compose

Abgabe für **Current Technologies (CUT), WS 2026**, Aufgabe Docker
Autor: **Julian-Alexander Amort**

Eine kleine Webanwendung, mit der man Hausübungen (Titel, Fach, Fälligkeitsdatum) anlegen, abhaken und löschen kann. Die Anwendung besteht aus drei Containern, die mit Docker Compose orchestriert werden, dazu kommt Adminer als Datenbank-Oberfläche für die Entwicklung.

## Architektur

```
Browser ──► web (nginx, :8080) ──/api/──► api (Node.js/Express) ──► db (PostgreSQL) ──► Volume db-data
Browser ──► adminer (:8081) ────────────────────────────────────────► db
```

| Service | Image / Build | Aufgabe |
|---|---|---|
| `web` | `./web/Dockerfile` (nginx:1.27-alpine) | liefert das Frontend (HTML/CSS/JS) aus und leitet `/api/` als Reverse Proxy an die API weiter |
| `api` | `./api/Dockerfile` (node:22-alpine, Multi-Stage) | REST-API für die Aufgaben, legt die Tabelle beim Start selbst an |
| `db` | `postgres:17-alpine` | speichert die Daten im benannten Volume `db-data` |
| `adminer` | `adminer:5` | Datenbank-Oberfläche im Browser zum Nachsehen der Tabellen (nur Entwicklung) |

Die Container hängen in zwei Netzen: `frontend` (web, api) und `backend` (api, db, adminer). Der Webserver kann die Datenbank dadurch nicht direkt erreichen.

## Starten

Voraussetzung: Docker mit Docker Compose v2.

```bash
cp .env.example .env      # danach in .env ein eigenes Passwort setzen
docker compose up -d --build
```

Anschließend läuft die Anwendung unter **http://localhost:8080**. Der Port lässt sich in der `.env` über `WEB_PORT` ändern.

### Datenbank ansehen (Adminer)

Unter **http://localhost:8081** läuft Adminer (Port über `ADMINER_PORT` änderbar). Anmelden mit System *PostgreSQL*, Server `db`, Benutzer und Datenbank aus der `.env` (Standard `tracker`) und dem Passwort aus `POSTGRES_PASSWORD`. Dort sieht man die Tabelle `tasks` direkt.

Mit http://localhost:8081/?pgsql=db&username=tracker&db=tracker ist das Formular bis auf das Passwort schon ausgefüllt.

Stoppen:

```bash
docker compose down       # Container weg, Daten bleiben im Volume
docker compose down -v    # löscht zusätzlich das Volume, also alle Daten
```

## Umsetzung der Anforderungen

| Anforderung | Umsetzung |
|---|---|
| Einfache Webanwendung | Aufgabenliste mit Frontend und REST-API (anlegen, abhaken, löschen) inkl. Datenbankanbindung |
| Lauffähig über Dockerfile | `api/Dockerfile` (Multi-Stage-Build, läuft als User `node` statt root) und `web/Dockerfile` |
| Mindestens zwei Container mit Compose | vier Services `web`, `api`, `db`, `adminer` in `docker-compose.yml`, Startreihenfolge über Healthchecks (`depends_on: condition: service_healthy`) |
| Persistente Daten in benanntem Volume | Volume `db-data`, gemountet auf `/var/lib/postgresql/data` |
| Keine Passwörter im Compose-File | Passwort kommt aus der Umgebungsvariable `POSTGRES_PASSWORD` (`.env`, nicht im Repo). Fehlt sie, bricht `docker compose` mit einer Fehlermeldung ab. Im Repo liegt nur die Vorlage `.env.example` |

## Persistenz prüfen

```bash
docker compose up -d
# im Browser ein paar Aufgaben anlegen
docker compose down
docker compose up -d
# die Aufgaben sind noch da, weil sie im Volume liegen
docker volume ls          # zeigt hausuebung-tracker_db-data
```

## Designentscheidungen

**Benanntes Volume statt Bind-Mount:** Die Datenbankdateien verwaltet Docker selbst im Volume `db-data`. Das Volume hängt nicht an einem selbst gewählten Ordner auf dem Host, funktioniert dadurch auf jedem Rechner gleich und überlebt `docker compose down`. Bind-Mounts eignen sich eher für Quellcode, den man live bearbeiten will.

**Zwei getrennte Netze:** Container finden sich über ihren Service-Namen, aber nur innerhalb desselben Netzes. Weil `db` nur im `backend`-Netz hängt, kann der Webserver die Datenbank nicht erreichen. Mit ihr sprechen nur die API und Adminer.

**Adminer auf Port 8081:** Adminer lauscht im Container auf Port 8080. Auf dem Host ist 8080 aber schon vom Webserver belegt, und jeder Host-Port kann nur einmal vergeben werden. Deshalb wird Adminer mit `8081:8080` veröffentlicht.

**Adminer im `backend`-Netz:** Nur dort ist der Hostname `db` auflösbar. Im `frontend`-Netz käme Adminer gar nicht an die Datenbank.

**Adminer nur für die Entwicklung:** Ein offener Port mit Web-Login direkt auf die Datenbank vergrößert die Angriffsfläche. In Produktion würde man den Service weglassen oder zumindest keinen Port nach außen freigeben.

**Healthchecks und Startreihenfolge:** Ein einfaches `depends_on` wartet nur, bis der andere Container gestartet ist, nicht bis die Datenbank wirklich Verbindungen annimmt. Mit `condition: service_healthy` startet die API erst, wenn `pg_isready` erfolgreich ist, und nginx erst, wenn `/api/health` erfolgreich antwortet, also auch die Verbindung zur Datenbank steht.

**Multi-Stage-Build und kein root:** Die erste Stage installiert die Abhängigkeiten, die zweite übernimmt nur `node_modules`, die `package.json` und den Quellcode. Dadurch landet der npm-Cache nicht im fertigen Image. Die API läuft als User `node` statt als root, damit ein Angreifer im Container weniger Rechte hat.

**Passwort über die `.env`:** In `docker-compose.yml` steht kein echtes Passwort, sondern nur der Platzhalter `${POSTGRES_PASSWORD:?...}`. Den Wert liefert die `.env`, die in `.gitignore` eingetragen ist und deshalb nicht im Repository landet. Fehlt die Variable oder ist sie leer, bricht Compose dank `:?` mit einer Fehlermeldung ab, statt mit leerem Passwort zu starten.

## API

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/health` | prüft API und Datenbankverbindung |
| GET | `/api/tasks` | alle Aufgaben (offene zuerst, nach Datum sortiert) |
| POST | `/api/tasks` | neue Aufgabe, Body: `{"title": "...", "course": "...", "due_date": "2026-11-07"}` |
| PATCH | `/api/tasks/:id` | Status ändern, Body: `{"done": true}` |
| DELETE | `/api/tasks/:id` | Aufgabe löschen |

Beispiel:

```bash
curl -X POST http://localhost:8080/api/tasks \
  -H 'Content-Type: application/json' \
  -d '{"title": "Docker Abgabe", "course": "Current Technologies", "due_date": "2026-11-07"}'
```

## Projektstruktur

```
.
├── docker-compose.yml
├── .env.example
├── api/
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   └── src/
│       ├── db.js        # Verbindungspool und Tabellen-Migration
│       └── server.js    # Express-Routen
└── web/
    ├── Dockerfile
    ├── nginx.conf       # statische Dateien + Reverse Proxy auf /api/
    └── public/
        ├── index.html
        ├── app.js
        └── style.css
```
