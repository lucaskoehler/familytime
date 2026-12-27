/**
 * Demo-Modus (FAMILYTIME_DEMO=1): läuft ohne Internet und ohne Kalender.
 * Die Veranstaltungen und Orte sind echte Einträge aus den offenen Daten (Stand 26.12.2026,
 * © Emsland Tourismus GmbH, CC BY-SA 4.0), Wetter und Familientermine sind ausgedacht.
 */
import { addDays, now, parseHM } from '../time.ts';

type E = [id: string, title: string, place: string, street: string, city: string, lat: number, lon: number, cats: string[], feats: string[], times: [string, string, string][], web: string, text: string];
const wm = 'https://www.wim-meppen.de/weihnachtsmarkt/';
const dates = (from: string, to: string, a: string, b: string): [string, string, string][] => {
  const out: [string, string, string][] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push([d, a, b]);
  return out;
};
const EVENTS: E[] = [
  ['e_100082337', 'Weihnachtsmarkt in Meppen', 'Innenstadt Meppen', 'Markt', 'Meppen', 52.6917, 7.2916, ['Weihnachtsmarkt', 'Markt'], ['Open Air', 'für jedes Wetter', 'für Familien'], dates('2026-12-27', '2026-12-30', '10:00', '19:00'), wm, 'Budendorf mit Riesenrad, Weihnachtspyramide und Eislaufbahn in der Meppener Innenstadt.'],
  ['e_100125992', 'Endrik Thier: Zauberei und Jonglage auf der Sparkassen-Kinder-Weihnachtsbühne', 'Weihnachtsmarkt Kinderbühne', 'Hasestr.', 'Meppen', 52.6929, 7.2912, ['Familien/Kinder', 'Show'], ['Open Air', 'für Kinder (jedes Alter)', 'für Familien', 'kostenfrei'], [['2026-12-27', '16:30', '17:00']], wm, 'Zauberei und Jonglage für Kinder.'],
  ['e_100510204', 'Magier Linnert auf der Sparkassen-Kinder-Weihnachtsbühne', 'Weihnachtsmarkt Kinderbühne', 'Hasestr.', 'Meppen', 52.6929, 7.2912, [], ['für Kinder (jedes Alter)', 'für Familien'], [['2026-12-28', '16:30', '17:00']], wm, 'Zauberei für Kinder.'],
  ['e_101151094', 'Zauberer Anton auf der Sparkassen-Kinder-Weihnachtsbühne', 'Weihnachtsmarkt Kinderbühne', 'Hasestr.', 'Meppen', 52.6929, 7.2912, ['Show'], [], [['2026-12-29', '16:30', '17:00']], wm, 'Zauberei für Kinder.'],
  ['e_100083141', 'Weihnachtsmarkt Lingen', 'Lingen, Innenstadt', '', 'Lingen (Ems)', 52.5138, 7.3133, ['Weihnachtsmarkt', 'Markt'], [], [['2026-12-27', '00:00', '24:00']], '', 'Der Lingener Weihnachtsmarkt in der Innenstadt.'],
  ['e_101284449', 'Die Schneekönigin', 'Theater an der Wilhelmshöhe', 'Willy-Brandt-Ring 44', 'Lingen (Ems)', 52.5287, 7.3171, ['Kinderkonzert', 'Oper', 'Familien/Kinder', 'Musik'], [], [['2026-12-29', '11:00', '12:00'], ['2026-12-29', '15:00', '16:00']], '', 'Kinderoper nach Hans Christian Andersen.'],
  ['e_101150457', 'Krabbelgruppe', 'Familienzentrum Haselünne', 'Holzbaumweg 3-5', 'Haselünne', 52.6746, 7.4808, ['Familie, Kinder und Jugendliche', 'Bürgerangebote'], ['Zielgruppe Familien', 'Kinderwagentauglich', 'für Kinder (0-3 Jahre)', 'für Familien'], [['2026-12-29', '10:00', '11:00']], 'http://www.pghl.de/', 'Krabbelgruppe für Kinder von 0-3 Jahren'],
  ['e_101361264', 'Weihnachtsmarkt im EMSLAND-CAMP', 'EMSLAND-CAMP', 'Harener Str. 34', 'Haren (Ems)', 52.7777, 7.1182, ['Weihnachtsmarkt', 'Feste und Märkte', 'Markt'], ['Eintritt frei', 'kostenpflichtig', 'kostenfrei'], dates('2026-12-28', '2026-12-30', '15:00', '22:00'), 'http://emsland-camping.de/de/weihnachtsmarkt-emsland-camp', 'Weihnachtsmarkt direkt am See mit Livemusik und Ständen.'],
  ['e_101384439', 'Wochenmarkt in Meppen (Veränderter Standort)', 'Kaufland Vorplatz', 'Am Neuen Markt 1', 'Meppen', 52.6928, 7.2892, ['Feste und Märkte', 'Wochenmarkt', 'Markt'], ['Open Air'], [['2026-12-29', '08:00', '13:00'], ['2027-01-02', '08:00', '13:00'], ['2027-01-09', '08:00', '13:00']], 'https://www.made-in-meppen.de/', 'Regionale Lebensmittel direkt vom Erzeuger.'],
  ['e_101345143', 'Ausstellung Blickwinkel 51 "Spiel mit Farben, Natur und Landschaft"', 'VHS Meppen', '', 'Meppen', 52.6921, 7.299, ['Ausstellung', 'Kunst und Kultur'], ['Schlechtwetterangebot', 'Zielgruppe Erwachsene', 'Zielgruppe Familien', 'Kinderwagentauglich', 'für Familien'], [['2026-12-28', '08:00', '13:00']], '', 'Gemeinschaftsausstellung'],
  ['e_1', 'Preisdoppelkopf in Ohrte', '', '', 'Bippen', 52.58, 7.68, ['Begegnungsangebote'], [], [['2026-12-27', '19:30', '23:59']], '', ''],
];
type P = [id: string, title: string, street: string, city: string, lat: number, lon: number, cat: string, feats: string[], times: [string, string, string][], web: string, text: string, price?: string];
const KFL = 'Kinderferienland Niedersachsen';
const PLACES: P[] = [
  ['p_100150458', 'Zappelarena Twist', 'Neuringe 19b', 'Twist', 52.6306, 7.0339, 'Indoorspielplatz', ['Schlechtwetterangebot', 'für Familien', KFL], [['Sa Su', '10:00', '14:00'], ['We Th Fr', '15:00', '19:00'], ['Sa Su', '15:00', '19:00']], 'http://www.zappelarena.de/twist', 'Klettern, toben, rutschen und hüpfen in der Halle.', 'Krabbelkinder frei, unter 3 Jahre 7 €, ab 3 Jahre 13 €, Erwachsene 7 €'],
  ['p_100028583', 'Indoor-Spielparadies Western-Joe', 'Lünsfelder Straße 19', 'Freren', 52.4879, 7.5494, 'Indoorspielplatz', ['für Kinder (0-3 Jahre)', 'für Familien'], [['Sa Su', '10:00', '19:00'], ['Mo We Th Fr', '14:00', '19:00']], '', 'Spielhalle im Western-Stil.'],
  ['p_100038182', 'Springmaus Kinderspieleland', 'Im Sande 1', 'Sögel', 52.8328, 7.5075, 'Indoorspielplatz', ['Schlechtwetterangebot'], [['Sa Su', '10:00', '19:00'], ['Mo We Th Fr', '15:00', '19:00']], '', 'Hallenspielplatz in Sögel.'],
  ['p_100046116', 'Gaudischeune bei Meutstege', 'Hebel 28', 'Haren (Ems)', 52.7864, 7.1721, 'Indoorspielplatz', ['für Familien'], [['Tu We Th Fr Sa Su', '11:00', '19:00']], '', 'Spielscheune mit Gastronomie.'],
  ['p_100028525', 'Emsbad Meppen', 'Nagelshof 60', 'Meppen', 52.6908, 7.2857, 'Hallenbad', [], [['Sa', '10:00', '17:00'], ['Su', '10:00', '18:00'], ['Tu We Th Fr', '06:00', '08:00'], ['Mo', '14:00', '20:00'], ['We Th', '15:00', '21:00'], ['Fr', '14:00', '21:00']], '', 'Hallen- und Freibad in Meppen.'],
  ['p_100028547', 'Harske Badehuus', 'Am Sportzentrum 3', 'Haren (Ems)', 52.7877, 7.2341, 'Hallenbad', ['für Familien', KFL], [['Sa Su', '10:00', '18:00'], ['Tu We Th Fr', '13:00', '20:00']], '', 'Hallenbad in Haren.'],
  ['p_100028640', 'Linus Lingen', '', 'Lingen (Ems)', 52.529, 7.306, 'Hallenbad', ['Schlechtwetterangebot', 'für Familien', KFL], [['Sa Su', '09:00', '19:00'], ['Mo We Fr', '09:00', '20:00'], ['Tu Th', '09:00', '21:00']], '', 'Freizeitbad in Lingen.'],
  ['p_100028654', 'Miniwelten Lathen', '', 'Niederlangen', 52.866, 7.31, 'Museum', ['für Kinder (jedes Alter)', KFL], [['Su', '14:30', '17:30']], '', 'Modelleisenbahnen und kleine Welten.'],
  ['p_100028722', 'Speichersee Geeste', '', 'Geeste', 52.592, 7.29, 'Spielplatz', [], [], '', 'Rundweg am See mit Spielplatz.'],
  ['p_100145778', 'Spielplätze "Am See"', '', 'Haselünne', 52.669, 7.5, 'Spielplatz', [], [], '', 'Spielplätze am Haselünner See.'],
];
// Ausgedachte Artikel im Stil des Portals
const post = (id: number, date: string, title: string, excerpt: string) => ({ id, date: `${date}T10:00:00`, link: 'https://www.waslosin.de/', title: { rendered: title }, excerpt: { rendered: `<p>${excerpt}</p>\n` } });
const POSTS = [
  post(1, '2026-12-20', 'Kasper kommt nach Geeste &#8211; Puppentheater im Heimathaus', 'Geeste (pm). Am Montag, den 28. Dezember 2026, um 15 Uhr zeigt eine Puppenbühne im Heimathaus ein Stück für die ganze Familie.'),
  post(2, '2026-12-07', 'Kinderoper &#8222;Die Schneekönigin&#8220; in Lingen', 'Lingen (pm). Am Dienstag, den 29. Dezember 2026, ist ein Familienstück im Theater zu sehen. Die Vorstellungen beginnen um 11 und 15 Uhr.'),
  post(3, '2026-12-21', 'Kinder spenden für guten Zweck', 'Meppen (pm). Am 27. Dezember 2026 übergaben Kinder eine Spende.'),
];
const LONG: Record<string, string> = { Mo: 'Monday', Tu: 'Tuesday', We: 'Wednesday', Th: 'Thursday', Fr: 'Friday', Sa: 'Saturday', Su: 'Sunday' };
const isoAt = (d: string, t: string) => (t === '24:00' ? `${addDays(d, 1)}T00:00:00+01` : `${d}T${t}:00+01`);
const common = (lic = 'CC-BY-SA') => ({ attributes: [{ key: 'license', value: lic }], addresses: [{ rel: 'copyright', name: 'Emsland Tourismus GmbH' }], changed: '2026-12-17T13:51:00+01:00' });

/** Ausgedachtes Wetter: ein Muster je Wochentag, damit alle Fälle vorkommen */
const PATTERN: Record<number, (h: number) => [temp: number, rain: number, prob: number, code: number, gust: number]> = {
  0: (h) => (h < 12 ? [4 + h / 6, 0, 10, 2, 22] : [6, h < 14 ? 0.1 : 0.9, h < 14 ? 40 : 85, h < 14 ? 3 : 61, 38]),
  1: (h) => [3 + h / 8, 0, 5, h < 10 ? 45 : 3, 18],
  2: (h) => [7, 0.7, 88, 61, 48],
  3: (h) => [2 + Math.max(0, 4 - Math.abs(13 - h)), 0, 0, 0, 15],
  4: (h) => [0, h > 9 && h < 16 ? 0.5 : 0, 70, 73, 25],
  5: (h) => [5, 0, 20, 3, 30],
  6: (h) => (h < 11 ? [2, 0.6, 80, 61, 30] : [5, 0, 15, 2, 28]),
};
function weather(date: string) {
  const f = PATTERN[new Date(`${date}T12:00:00Z`).getUTCDay()];
  return Array.from({ length: 24 }, (_, h) => ({ t: `${date}T${String(h).padStart(2, '0')}:00`, v: f(h) }));
}

export function demoJson(url: string): unknown {
  const u = new URL(url);
  if (u.host.startsWith('geocoding')) {
    return { results: [
      { name: 'Meppen', admin1: 'Niedersachsen', country_code: 'DE', latitude: 52.6906, longitude: 7.291 },
      { name: 'Lingen', admin1: 'Niedersachsen', country_code: 'DE', latitude: 52.5231, longitude: 7.3176 },
    ].filter((r) => r.name.toLowerCase().includes(u.searchParams.get('name')!.toLowerCase())) };
  }
  if (u.host === 'api.open-meteo.com') {
    const today = now().date;
    const rows = Array.from({ length: 16 }, (_, i) => weather(addDays(today, i))).flat();
    const one = { hourly: {
      time: rows.map((r) => r.t), temperature_2m: rows.map((r) => r.v[0]), apparent_temperature: rows.map((r) => r.v[0] - 3),
      precipitation: rows.map((r) => r.v[1]), precipitation_probability: rows.map((r) => r.v[2]), weather_code: rows.map((r) => r.v[3]),
      wind_speed_10m: rows.map((r) => r.v[4] / 2), wind_gusts_10m: rows.map((r) => r.v[4]), snowfall: rows.map((r) => (r.v[3] === 73 ? r.v[1] : 0)),
    } };
    return u.searchParams.get('latitude')!.split(',').map(() => one);
  }
  if (u.host === 'www.waslosin.de') return POSTS;
  if (u.searchParams.get('type') === 'Event') {
    const a = u.searchParams.get('startdate')!.slice(0, 10), b = u.searchParams.get('enddate')!.slice(0, 10);
    const items = EVENTS.flatMap(([id, title, name, street, city, latitude, longitude, categories, features, times, web, text]) =>
      times.filter(([d]) => d >= a && d < b).map(([d, s, e]) => ({
        global_id: id, title, name, street, city, categories, features, web, geo: { main: { latitude, longitude } }, timeIntervals: [],
        texts: [{ rel: 'details', type: 'text/plain', value: text }], ...common(),
        attributes: [...common().attributes, { key: 'interval_start', value: isoAt(d, s) }, { key: 'interval_end', value: isoAt(d, e) }],
      })));
    return { overallcount: items.length, items };
  }
  const items = PLACES.map(([id, title, street, city, latitude, longitude, cat, features, times, web, text, price]) => ({
    global_id: id, title, street, city, categories: [cat], features, web, geo: { main: { latitude, longitude } },
    texts: [{ rel: 'details', type: 'text/plain', value: text }, { rel: 'PRICE_INFO', type: 'text/plain', value: price }], ...common(),
    timeIntervals: times.map(([days, s, e]) => ({
      weekdays: days.split(' ').map((d) => LONG[d]), start: `2024-01-01T${s}:00+01:00`, end: `2024-01-01T${e}:00+01:00`, freq: 'Weekly', interval: 1,
    })),
  }));
  return { overallcount: items.length, items };
}

const vevent = (uid: string, day: string, from: string, to: string, title: string, extra = '') => {
  const t = (s: string) => `${day.replaceAll('-', '')}T${String(Math.floor(parseHM(s) / 60)).padStart(2, '0')}${s.slice(3)}00`;
  return `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTAMP:20261201T000000Z\r\nDTSTART;TZID=Europe/Berlin:${t(from)}\r\nDTEND;TZID=Europe/Berlin:${t(to)}\r\nSUMMARY:${title}\r\n${extra}END:VEVENT\r\n`;
};
export const demoCalendar = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Familytime//Demo//DE\r\n${
  vevent('d1', '2026-12-27', '12:00', '14:00', 'Mittagessen bei Oma', 'LOCATION:Haren\r\n')
}${vevent('d2', '2026-12-29', '09:00', '09:45', 'Kinderarzt U7', 'LOCATION:Meppen\r\n')
}${vevent('d3', '2027-01-02', '15:00', '17:30', 'Kindergeburtstag Mia', 'LOCATION:Geeste\r\n')
}${vevent('d4', '2027-01-04', '16:00', '17:00', 'Kinderturnen', 'RRULE:FREQ=WEEKLY\r\n')
}BEGIN:VEVENT\r\nUID:d5\r\nDTSTAMP:20261201T000000Z\r\nDTSTART;VALUE=DATE:20270102\r\nDTEND;VALUE=DATE:20270104\r\nSUMMARY:Besuch aus Münster\r\nTRANSP:TRANSPARENT\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
