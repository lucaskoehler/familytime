# Familytime: Projektkontext für Claude

Selbstgehostete Familien-App für Lucas' Homelab: Tageskalender mit Wetter und kindgerechten Ausflugsideen um Meppen. Startet bewusst einfach und zeigt nur Informationen an. UI-Sprache ist **Deutsch**, Nutzung überwiegend am iPhone.

## Vorgaben von Lucas

- HeroUI (v3) und Lucide-Icons.
- Hauptansicht ist der Tag (Konzept seit 0.4.0): oben die Karte mit Vormittag/Mittag/Nachmittag, nur Wetter. Darunter alle Termine, je eine einzeilige dunkle Karte (Titel links, Uhrzeit rechts). Darunter **alle** passenden Aktivitäten in zwei Listen (seit 0.5.0): zuerst Besonderes (einmalig oder nur kurze Zeit), dann was immer wieder geht (Bäder, Hallen, Wochenmarkt, Dauerausstellungen; `isRegular()`). Besonderes nach Beginn, ohne Uhrzeit am Ende. „Geht immer wieder“ (seit 0.9.0) nach Fahrzeit, zuerst nur fünf, der Rest hinter „Alle zeigen“. Spielplätze höchstens drei.
- „Passend“ heißt: samt Fahrt in einer Lücke im Kalender machbar. Was mit einem Termin kollidiert, wird seit 0.6.1 nicht weggelassen, sondern steht hinten in seiner Liste, zart ziegelrot hinterlegt (`clash`, Farben `--clash*` in `app.css`). Der Schalter „Überschneidungen ausblenden“ (`settings.hideClash`, **standardmäßig aus**) blendet das in Tag, Wochenende und „Demnächst“ aus. Er gehört in die Einstellungen, nicht in die Tagesansicht (Wunsch von Lucas). Bei gutem Wetter auch Drinnen zeigen, bei schlechtem **nichts für draußen**.
- Auf der Seite von heute steht zwischen beiden Listen „Demnächst“: bis zu fünf besondere Termine der nächsten 14 Tage (`/api/highlights`), jede Sache einmal, das Datum je Tag nur einmal.
- Ab 1024 px (iPad quer) zwei Spalten: links Karte, Termine, Besonderes, rechts „Demnächst“ und „Geht immer wieder“.
- Am Wochenende je Tag Termine und eine Auswahl (`top`, sechs Stück), „Alle zeigen“ öffnet den Tag.
- Umschalter Tag/Wochenende, am Wochenende Samstag und Sonntag **immer nebeneinander**, auch am Handy. Pfeile, nie in die Vergangenheit.
- Vorschläge müssen kindgeeignet sein **und** zum Wetter passen. Umkreis einstellbar (Standard 30 km).
- Seit 0.2.0: Platz sparen. „Heute“ steht neben den Pfeilen und nur, wenn man weggeblättert hat. Die Wetterkarte bleibt niedrig. Ideen zeigen drinnen/draußen nur als farbiges Icon (blau, grün, gelb für beides), die Wetterbegründung steht in der Detailansicht.
- Gestaltung seit 0.3.0: Die Landschaft ist das eine Besondere (Himmel je Tagesdrittel, Mühle dreht nach Wind, Lastenrad fährt mit der Uhrzeit, Schafe wandern, Jahreszeiten seit 0.9.0 in `season.ts`: Laub, Wiese, Tulpen/Heuballen/Kürbisse/Schneemann, Lichterkette im Dezember, Licht im Fenster bei Dunkelheit; seit 0.8.0 zufällige Ereignisse je nach Wetter in `Life.tsx`, immer nur eins zur Zeit und hinter der Schrift). Alles andere bleibt ruhig: eine Schrift, Ideen als Liste auf einem Blatt statt Einzelkarten, feste Termine dunkel, alles linksbündig an denselben Spalten.
- Beim Laden zeigt `Loading.tsx` Platzhalter im Aufbau der echten Ansicht. Ändert sich der Aufbau, dort mitziehen.
- Info-Seite (`InfoView.tsx`) nennt alle Quellen. Bei neuen Quellen dort ergänzen.
- Leicht erweiterbar.

## Aufbau

- `shared/types.ts`: Typen für Server und Oberfläche. Uhrzeiten sind Minuten seit Mitternacht (Ortszeit).
- `server/planner.ts`: freie Bereiche, Besuchszeit mit Fahrt, Liste und Auswahl des Tages, Satz zum Tag.
- `server/weather.ts`: Open-Meteo je Rasterzelle, `rate()` mit allen Wetterschwellen.
- `server/sources/`: Quellen (`ActivitySource`), `classify.ts` = Kindereignung und drinnen/draußen.
- `server/calendar.ts`: iCloud per CalDAV (tsdav) oder ICS-Link. Schreibt nur neue Termine (`addEvent`, nur iCloud) und nur auf Knopfdruck in der Detailansicht. Bestehende Termine nie ändern oder löschen.
- `server/store.ts`: `data/settings.json`, Passwort verschlüsselt und nie an die Oberfläche geben.
- `web/src/modules/`: Bereiche der App.

## Erweitern

- **Neue Quelle:** Datei in `server/sources/`, in `SOURCES` eintragen. Filter, Wetter, Schalter in den Einstellungen kommen von selbst.
- **Neuer Bereich** (z. B. Einkaufsliste): Komponente anlegen, in `web/src/modules/index.ts` eintragen. Ab zwei Bereichen erscheint unten die Navigation.

## Regeln

- Die Kalender von Meppen, Lingen, Haren, Haselünne und Geeste speisen sich aus derselben destination.one-Datenbank, die `events` liest. Nicht zusätzlich auslesen.
- waslosin.de ist ein Nachrichtenportal: `waslosin.ts` liest Datum und Uhrzeit aus dem Anreißer. Nur Titel, Termin und Link zeigen, nie Artikeltext. Fehlgriffe als Testfall aufnehmen.
- emsland.com nicht auslesen: `robots.txt` sperrt die Ergebnisseiten. Die offene Schnittstelle liefert dieselben Termine.
- Merkmale der Datenquelle sind unzuverlässig: „kostenfrei“ und „kostenpflichtig“ stehen oft gleichzeitig drin, die Kategorie „Familie, Kinder und Jugendliche“ klebt auch an Weinabenden. Neue Ausreißer als Testfall in `tests/planner.test.ts` aufnehmen.
- Altersgrenze: `minAge()` für Veranstaltungen, `placeMinAge()` für Ausflugsziele (liest auch Preislisten, aber keine Tarife). Maßstab ist das älteste Kind aus den Einstellungen, ohne Angabe 3 Jahre.
- Das Repo ist öffentlich: keine Namen, Geburtsdaten, Adressen oder Zugangsdaten in Code, Tests oder Demo-Daten. Persönliches gehört in `data/`.
- Heller Modus, Farben über die Tokens in `web/src/app.css`, Tippflächen mindestens 44 px am Handy, höchstens ein gefüllter Button pro Ansicht.
- Vor dem Commit: `npm run check && npm test`, bei Änderungen an der Oberfläche `tests/smoke.mjs` gegen den Demo-Modus. Version in `package.json`.
