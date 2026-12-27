# Familytime

Was machen wir heute? Tageskalender der Familie mit Wetter und passenden Ausflugsideen in den Lücken. Ein Container, kein Datenbankserver, kein Benutzerkonto, kein API-Schlüssel.

## Funktionen

- **Tag:** Karte mit dem Himmel für Vormittag, Mittag und Nachmittag, darunter die Termine aus iCloud, je eine Zeile, und alles, was an dem Tag geht: zuerst Besonderes, dann was immer möglich ist, jeweils nach Uhrzeit.
- **Wochenende:** Samstag und Sonntag nebeneinander. Die Pfeile springen weiter, nie in die Vergangenheit.
- **Demnächst:** Highlights der nächsten zwei Wochen, damit Karten rechtzeitig besorgt sind.
- **In den Kalender:** Jede Idee lässt sich in der Detailansicht mit Uhrzeit in iCloud eintragen.
- **Wetter entscheidet:** Jede Idee wird mit der Vorhersage an ihrem Ort und zu ihrer Uhrzeit geprüft. Bei Regen fällt weg, was draußen ist.
- **Passend für kleine Kinder:** Abendtermine, Vorträge, Partys und zu hohe Altersangaben werden aussortiert.
- **Einstellungen:** Ort, Umkreis (5–75 km), Kalender, Geburtsmonate der Kinder, Quellen, ausgeblendete Ideen.

## Installation mit Portainer

1. Datenordner anlegen (der Container läuft als UID 1000):
   ```bash
   sudo mkdir -p /opt/familytime/data && sudo chown 1000:1000 /opt/familytime/data
   ```
2. Bei jedem Push auf `main` testet die CI, baut das Image und legt es ab: `ghcr.io/lucaskoehler/familytime`.
3. Portainer → Stacks → Add stack → Inhalt von [`deploy/portainer-stack.yml`](deploy/portainer-stack.yml) einfügen.
4. Im Nginx Proxy Manager einen Proxy-Host auf Port `8098` anlegen, `/health` in Uptime Kuma eintragen.

Ohne GitHub: Ordner auf die VM kopieren, `mkdir -p data && sudo chown 1000:1000 data`, dann `docker compose up -d --build`.

**Nur im Heimnetz oder per VPN betreiben.** Die App hat bewusst keine Anmeldung: Wer sie öffnen kann, sieht den Kalender und kann neue Termine eintragen.

## Kalender verbinden

Einstellungen → Familienkalender.

- **Apple-Account:** app-spezifisches Passwort von account.apple.com. Ändert ihr das normale Apple-Passwort, wird es ungültig und muss neu erstellt werden.
- **Freigabe-Link:** öffentlicher Kalender-Link aus der Kalender-App. Kein Passwort nötig, dafür kann jeder mit dem Link mitlesen.

Das Passwort liegt mit AES-256-GCM verschlüsselt in `data/settings.json`, der Schlüssel in `data/secret.key`. Wer den ganzen Ordner hat, kann es also entschlüsseln. Behandelt Backups davon entsprechend.

## Daten

| Was | Quelle | Auffrischung |
| --- | --- | --- |
| Kalender der Städte und Gemeinden (Meppen, Lingen, Haren, Haselünne, Geeste …), Ausflugsziele | offene Daten der Kommunen und des Emsland Tourismus über destination.one | 6 bzw. 24 Stunden |
| Familientermine aus Artikeln | waslosin.de, Rubrik „Kultur & Leben“ (WordPress-Schnittstelle, Datum aus dem Anreißer gelesen) | 6 Stunden |
| Wetter (16 Tage) | Open-Meteo, frei für private Nutzung | 1 Stunde |
| Lieblingsorte | `places` in `data/settings.json` | – |

Fällt eine Quelle aus, zeigt die App den letzten Stand und weist darauf hin. Öffnungszeiten sind so aktuell, wie die Betreiber sie pflegen, das Datum der letzten Änderung steht dabei. An Feiertagen werden Ausflugsziele aus den offenen Daten nicht vorgeschlagen, weil ihre Wochenzeiten dann oft nicht gelten.

**Lieblingsorte** (Wildlands, Emsflower) lassen sich in `data/settings.json` ergänzen, sobald dort einmal etwas gespeichert wurde. Danach Container neu starten. Sie dürfen bis 25 % außerhalb des Umkreises liegen.

## Entwickeln

```bash
npm install
npm run dev                  # Oberfläche auf :5173, Server auf :8080
npm test && npm run check
npm run build && npm run demo   # ohne Internet, mit Beispieldaten
```
