# Familytime: Projektkontext für Claude

Selbstgehostete Familien-App für Lucas' Homelab: Tageskalender mit Wetter und kindgerechten Ausflugsideen um Meppen. Startet bewusst einfach und zeigt nur Informationen an. UI-Sprache ist **Deutsch**, Nutzung überwiegend am iPhone.

## Vorgaben von Lucas

- HeroUI (v3) und Lucide-Icons.
- Hauptansicht ist der Tag: oben eine schöne Karte mit Vormittag/Mittag/Nachmittag, darunter iCloud-Termine, freie Bereiche mit Vorschlägen gefüllt.
- Umschalter Tag/Wochenende, am Wochenende Samstag und Sonntag **immer nebeneinander**, auch am Handy. Pfeile, nie in die Vergangenheit.
- Vorschläge müssen kindgeeignet sein **und** zum Wetter passen. Umkreis einstellbar (Standard 30 km).
- Seit 0.2.0: Platz sparen. „Heute“ steht neben den Pfeilen und nur, wenn man weggeblättert hat. Die Wetterkarte bleibt niedrig. Ideen zeigen drinnen/draußen nur als farbiges Icon (blau, grün, gelb für beides), die Wetterbegründung steht in der Detailansicht.
- Gestaltung seit 0.3.0: Die Landschaft ist das eine Besondere (Himmel je Tagesdrittel, Mühle dreht nach Wind, Lastenrad fährt mit der Uhrzeit). Alles andere bleibt ruhig: eine Schrift, Ideen als Liste auf einem Blatt statt Einzelkarten, feste Termine dunkel, alles linksbündig an denselben Spalten. Am Wochenende stehen gleiche Tageszeiten auf einer Höhe.
- Info-Seite (`InfoView.tsx`) nennt alle Quellen. Bei neuen Quellen dort ergänzen.
- Leicht erweiterbar.

## Aufbau

- `shared/types.ts`: Typen für Server und Oberfläche. Uhrzeiten sind Minuten seit Mitternacht (Ortszeit).
- `server/planner.ts`: freie Bereiche, Besuchszeit mit Fahrt, Auswahl und Punkte, Satz zum Tag.
- `server/weather.ts`: Open-Meteo je Rasterzelle, `rate()` mit allen Wetterschwellen.
- `server/sources/`: Quellen (`ActivitySource`), `classify.ts` = Kindereignung und drinnen/draußen.
- `server/calendar.ts`: iCloud per CalDAV (tsdav) oder ICS-Link, nur lesend.
- `server/store.ts`: `data/settings.json`, Passwort verschlüsselt und nie an die Oberfläche geben.
- `web/src/modules/`: Bereiche der App.

## Erweitern

- **Neue Quelle:** Datei in `server/sources/`, in `SOURCES` eintragen. Filter, Wetter, Schalter in den Einstellungen kommen von selbst.
- **Neuer Bereich** (z. B. Einkaufsliste): Komponente anlegen, in `web/src/modules/index.ts` eintragen. Ab zwei Bereichen erscheint unten die Navigation.

## Regeln

- emsland.com nicht auslesen: `robots.txt` sperrt die Ergebnisseiten. Die offene Schnittstelle liefert dieselben Termine.
- Merkmale der Datenquelle sind unzuverlässig: „kostenfrei“ und „kostenpflichtig“ stehen oft gleichzeitig drin, die Kategorie „Familie, Kinder und Jugendliche“ klebt auch an Weinabenden. Neue Ausreißer als Testfall in `tests/planner.test.ts` aufnehmen.
- Das Repo ist öffentlich: keine Namen, Geburtsdaten, Adressen oder Zugangsdaten in Code, Tests oder Demo-Daten. Persönliches gehört in `data/`.
- Heller Modus, Farben über die Tokens in `web/src/app.css`, Tippflächen mindestens 44 px am Handy, höchstens ein gefüllter Button pro Ansicht.
- Vor dem Commit: `npm run check && npm test`, bei Änderungen an der Oberfläche `tests/smoke.mjs` gegen den Demo-Modus. Version in `package.json`.
