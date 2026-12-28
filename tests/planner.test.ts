import { describe, expect, it } from 'vitest';
import type { Activity, CalEvent, HourWeather } from '../shared/types.ts';
import { eventsFromIcs, toIcs } from '../server/calendar.ts';
import { highlights, freeRanges, headline, planDay, visit } from '../server/planner.ts';
import { kidScore, minAge, placeMinAge, settingOf } from '../server/sources/classify.ts';
import { closed, isRegular, mergeSame, openings, spread } from '../server/sources/destinationOne.ts';
import { dropDoubles } from '../server/sources/index.ts';
import { findDates, fromPost } from '../server/sources/waslosin.ts';
import { isDark, isFestive, seasonOf } from '../web/src/season.ts';
import { hoursOn } from '../server/sources/ownPlaces.ts';
import { DEFAULT_SETTINGS } from '../server/defaults.ts';
import { holiday, midnight, monday } from '../server/time.ts';
import { rate } from '../server/weather.ts';

const hours = (o: Partial<HourWeather> = {}): HourWeather[] =>
  Array.from({ length: 24 }, (_, hour) => ({ hour, temp: 12, feels: 11, rain: 0, prob: 5, code: 2, wind: 10, gust: 20, snow: 0, ...o }));
const ev = (start: number, end: number, o: Partial<CalEvent> = {}): CalEvent => ({ id: `${start}`, title: 'Termin', start: start * 60, end: end * 60, allDay: false, busy: true, ...o });
const act = (id: string, o: Partial<Activity> = {}): Activity => ({
  id, source: 't', kind: 'termin', title: id, lat: 52.69, lon: 7.29, setting: 'outdoor', category: 'markt', kidScore: 30, hints: [],
  occurrences: { '2027-01-09': [{ start: 600, end: 1080, fixed: false }] }, ...o,
});
const plan = (o: Partial<Parameters<typeof planDay>[0]> = {}) => planDay({
  date: '2027-01-09', now: { date: '2027-01-05', min: 600 }, events: [], activities: [act('Markt')], home: { name: 'Meppen', lat: 52.69, lon: 7.29 },
  weatherHome: hours(), weatherAt: () => hours(), ...o,
});
const ideas = (d: ReturnType<typeof plan>) => d.ideas.map((s) => s.title);

describe('Freie Bereiche', () => {
  it('spart belegte Termine aus und ignoriert ganztägige und „frei“-Termine', () => {
    expect(freeRanges([ev(10, 11), ev(9, 12, { busy: false }), ev(0, 24, { allDay: true })])).toEqual([{ from: 480, to: 600 }, { from: 660, to: 1080 }]);
  });
  it('fasst überlappende Termine zusammen und lässt kurze Lücken weg', () => {
    expect(freeRanges([ev(9, 12), ev(10, 11), ev(12.5, 18)])).toEqual([{ from: 480, to: 540 }]);
  });
});

describe('Besuchszeit', () => {
  const gap = { from: 480, to: 720 };
  it('rechnet Hin- und Rückfahrt ein', () => {
    expect(visit({ start: 480, end: 1080, fixed: false }, gap, gap, 30)).toEqual({ from: 510, to: 690 });
  });
  it('nimmt feste Termine nur, wenn sie ganz hineinpassen', () => {
    expect(visit({ start: 660, end: 720, fixed: true }, gap, gap, 20)).toBeNull();
    expect(visit({ start: 600, end: 660, fixed: true }, gap, gap, 20)).toEqual({ from: 600, to: 660 });
  });
});

describe('Wetter entscheidet', () => {
  it('schlägt bei Regen nichts für draußen vor, aber Drinnen-Angebote', () => {
    const wet = hours({ rain: 1, prob: 90, code: 61 });
    const d = plan({ activities: [act('Markt'), act('Halle', { setting: 'indoor', category: 'spielen' })], weatherAt: () => wet, weatherHome: wet });
    expect(ideas(d)).toEqual(['Halle']);
    expect(d.headline).toMatch(/drinnen/);
  });
  it('prüft das Wetter am Ort der Aktivität', () => {
    const d = plan({ activities: [act('Hier'), act('Dort')], weatherAt: (a) => (a.id === 'Dort' ? hours({ rain: 2, prob: 95, code: 63 }) : hours()) });
    expect(ideas(d)).toEqual(['Hier']);
  });
  it('bewertet Sturm, Kälte, Glätte und Baden', () => {
    expect(rate(hours({ gust: 70 }), 'outdoor').fit).toBe('schlecht');
    expect(rate(hours({ feels: -8 }), 'outdoor').fit).toBe('schlecht');
    expect(rate(hours({ code: 66 }), 'mixed').fit).toBe('schlecht');
    expect(rate(hours({ feels: 18 }), 'outdoor', 'summer').fit).toBe('schlecht');
    expect(rate(hours({ feels: 26 }), 'outdoor', 'summer').fit).toBe('gut');
    expect(rate([], 'outdoor').fit).toBe('unbekannt');
  });
});

describe('Tagesplan', () => {
  it('listet Termine: ganztägige zuerst, dann nach Uhrzeit, vergangene markiert', () => {
    const d = plan({ now: { date: '2027-01-09', min: 13 * 60 }, events: [ev(15, 16, { title: 'B' }), ev(9, 10, { title: 'A' }), ev(0, 24, { title: 'G', allDay: true })] });
    expect(d.events.map((e) => [e.title, e.past])).toEqual([['G', false], ['A', true], ['B', false]]);
  });
  it('listet Besonderes zuerst, darin nach Beginn, ohne Uhrzeit zuletzt', () => {
    const on = (start: number, end: number, o = {}) => ({ occurrences: { '2027-01-09': [{ start, end, fixed: end - start <= 150, ...o }] } });
    const d = plan({ activities: [
      act('Spielplatz', { kind: 'ort', category: 'spielen', ...on(540, 990) }), act('Unklar', on(600, 1080, { timeUnknown: 'time' })),
      act('Theater', on(900, 960)), act('Bad', { kind: 'ort', setting: 'indoor', category: 'baden', ...on(540, 1080) }),
      act('Wochenmarkt', { regular: true, ...on(480, 780) }), act('Fest', on(600, 1080)),
    ] });
    expect(ideas(d)).toEqual(['Fest', 'Theater', 'Unklar', 'Wochenmarkt', 'Bad', 'Spielplatz']);
  });
  it('fasst doppelt eingetragene Veranstaltungen zusammen, auch mit falschem Ort', () => {
    const day = (o: object) => ({ occurrences: { '2026-12-28': [{ start: 600, end: 1080, fixed: false, ...o }] } });
    const camp = { title: 'Weihnachtsmarkt im Ferienpark', url: 'http://park.example/de/markt' };
    const wrong = act('w', { ...camp, city: 'Lingen (Ems)', ...day({ timeUnknown: 'time' }) });
    const right = act('r', { ...camp, url: 'https://www.park.example/de/markt/', city: 'Haren (Ems)', ...day({ start: 900, end: 1320 }) });
    const [one, ...rest] = mergeSame([wrong, right]);
    expect(rest).toEqual([]);
    expect(one).toMatchObject({ city: 'Haren (Ems)', occurrences: { '2026-12-28': [{ start: 900 }] } });
    expect(one.occurrences['2026-12-28']).toHaveLength(1);
    // Gleicher Name in zwei Orten ohne gemeinsame Seite bleibt getrennt, ebenso kurze Allerweltsnamen
    expect(mergeSame([act('a', { title: 'Weihnachtsmarkt am Rathaus', city: 'A', ...day({}) }), act('b', { title: 'Weihnachtsmarkt am Rathaus', city: 'B', ...day({}) })])).toHaveLength(2);
    expect(mergeSame([act('a', { title: 'Flohmarkt', url: 'https://x.example/termine', city: 'A', ...day({}) }), act('b', { title: 'Flohmarkt', url: 'https://x.example/termine', city: 'B', ...day({}) })])).toHaveLength(2);
  });
  it('trennt Alltag von Besonderem', () => {
    const t = (start: string, end: string, o = {}) => ({ weekdays: [], start: `${start}T10:00:00+01:00`, end: `${end}T18:00:00+01:00`, ...o });
    const at = '2026-12-28';
    expect(isRegular('Ausstellung', [t('2026-06-05', '2026-06-05', { freq: 'Daily', repeatUntil: '2027-01-15T22:00:00+01:00' })], at)).toBe(true);
    expect(isRegular('Treffen', [t('2026-08-03', '2026-08-03', { freq: 'Monthly' })], at)).toBe(true);
    expect(isRegular('Schau', [t('2026-10-16', '2027-01-30')], at)).toBe(true);
    expect(isRegular('Wochenmarkt', [t(at, at)], at)).toBe(true);
    expect(isRegular('Weihnachtsmarkt', [t('2025-11-24', '2025-11-24', { freq: 'Daily', repeatUntil: '2025-12-23T21:00:00+01:00' }), t(at, at, { freq: 'Daily', repeatUntil: '2026-12-30T19:00:00+01:00' })], at)).toBe(false);
    expect(isRegular('Neujahrsempfang', [t('2020-01-12', '2020-01-12', { freq: 'Yearly' })], '2027-01-10')).toBe(false);
  });
  it('zeigt jede Vorstellung einzeln, einen Ort mit Mittagspause einmal', () => {
    const two = (fixed: boolean) => ({ occurrences: { '2027-01-09': [{ start: 660, end: 720, fixed }, { start: 900, end: 1020, fixed }] } });
    expect(ideas(plan({ activities: [act('Oper', two(true)), act('Halle', { kind: 'ort', ...two(false) })] }))).toEqual(['Oper', 'Oper', 'Halle']);
  });
  it('stellt nach hinten, was mit einem Termin kollidiert, und nennt ihn', () => {
    const show = act('Theater', { occurrences: { '2027-01-09': [{ start: 900, end: 960, fixed: true }] } });
    const late = act('Fest', { occurrences: { '2027-01-09': [{ start: 1020, end: 1080, fixed: true }] } });
    const d = plan({ activities: [show, late], events: [ev(14.5, 16, { title: 'Besuch' })] });
    expect(d.ideas.map((s) => [s.title, s.clash?.title])).toEqual([['Fest', undefined], ['Theater', 'Besuch']]);
    expect(plan({ activities: [show], events: [ev(10, 11)] }).ideas[0].clash).toBeUndefined();
  });
  it('zeigt auch an vollen Tagen, was immer geht, aber nicht was schon geplant ist', () => {
    const bad = act('Hallenbad', { kind: 'ort', setting: 'indoor', category: 'baden', occurrences: { '2027-01-09': [{ start: 600, end: 1080, fixed: false }] } });
    const zoo = act('Zoo Musterstadt', { ...bad, id: 'zoo', title: 'Zoo Musterstadt', own: true });
    const d = plan({ activities: [bad, zoo], events: [ev(10, 16, { title: 'Zoo mit Freunden' }), ev(16, 17)] });
    expect(d.ideas.map((s) => [s.title, s.clash?.title])).toEqual([['Hallenbad', 'Zoo mit Freunden']]);
    expect(ideas(plan({ activities: [act('Fest')], events: [ev(10, 11, { title: 'Fest' })] }))).toEqual([]);
  });
  it('zeigt bei gutem Wetter auch Drinnen, bei Regen nichts für draußen', () => {
    const activities = [act('Halle', { setting: 'indoor' }), act('Markt'), act('Unklar', { setting: 'unknown' }), act('Zoo', { setting: 'mixed' })];
    expect(ideas(plan({ activities })).sort()).toEqual(['Halle', 'Markt', 'Unklar', 'Zoo']);
    expect(ideas(plan({ activities, weatherAt: () => hours({ rain: 0.4, prob: 80, code: 61 }) })).sort()).toEqual(['Halle', 'Zoo']);
  });
  it('schiebt Draußen-Ziele in den trockenen Tagesteil', () => {
    const w = hours().map((h) => (h.hour < 14 ? { ...h, rain: 1, prob: 90, code: 61 } : h));
    expect(plan({ weatherAt: () => w }).ideas[0]).toMatchObject({ title: 'Markt', start: 840 });
  });
  it('schlägt heute nichts Vergangenes vor', () => {
    expect(plan({ now: { date: '2027-01-09', min: 15 * 60 } }).ideas[0].start).toBeGreaterThanOrEqual(900);
    expect(plan({ now: { date: '2027-01-09', min: 22 * 60 } })).toMatchObject({ over: true, ideas: [] });
  });
  it('wählt am Wochenende lieber andere Ziele als am Vortag', () => {
    const activities = ['A', 'B', 'C', 'D'].map((id, i) => act(id, { kind: 'ort', setting: 'indoor', category: 'spielen', kidScore: 40 - i * 4 }));
    const top = (d: ReturnType<typeof plan>) => d.ideas.filter((s) => s.top).map((s) => s.title).sort();
    expect(top(plan({ activities }))).toContain('A');
    expect(top(plan({ activities, shown: new Set(['A', 'B']) }))).toEqual(['C', 'D']);
  });
  it('fasst das Wetter in einem Satz zusammen', () => {
    const w = (rain: number) => ({ sky: 'rain' as const, temp: 5, feels: 3, rain, prob: rain ? 80 : 5, gust: 20, label: '' });
    const p = (key: 'morning' | 'noon' | 'afternoon', rain: number) => ({ key, from: 0, to: 0, weather: w(rain) });
    expect(headline([p('morning', 0), p('noon', 0), p('afternoon', 2)])).toBe('Nachmittags Regen, sonst trocken');
    expect(headline([p('morning', 0), p('noon', 1), p('afternoon', 2)])).toBe('Nur vormittags trocken, sonst Regen');
  });
});

describe('Eignung für die Kinder', () => {
  const r = (title: string, o: { text?: string; categories?: string[]; features?: string[] } = {}) => ({ title, text: '', categories: [], features: [], ...o });
  it('sortiert Erwachsenentermine aus', () => {
    for (const t of ['Preisdoppelkopf in Ohrte', 'Sprechstunde Family Live', 'Mittagstisch Dalum', 'Ohnsorg-Theater - Barfuß im Park', 'Kinder- und Jugendtrauergruppe']) {
      expect(kidScore(r(t, { categories: ['Familie, Kinder und Jugendliche'].filter(() => !t.startsWith('Ohnsorg')) }), 3), t).toBe(0);
    }
    expect(kidScore(r('Gemälde von Judith Kötter', { categories: ['Ausstellung', 'Familie, Kinder und Jugendliche'] }), 3)).toBe(0);
  });
  it('hält echte Grenzfälle aus dem Emsland-Kalender auseinander', () => {
    const family = { categories: ['Familie, Kinder und Jugendliche'] };
    for (const t of ['Kolpingfamilie Bawinkel: Bosseln der Männergruppe', 'Budenzauber Emsland 2027', 'Gitarrenabend mit Ilija Tošić', 'Bereit für den Valentinstag: Herzen backen']) {
      expect(kidScore(r(t, family), 3), t).toBe(0);
    }
    for (const t of ['Bilderbuchkino "Mama Muh fährt Schlitten"', 'Bilderbücher entdecken', 'Zauberer Anton auf der Kinder-Weihnachtsbühne', 'Wochenmarkt in Haren (Ems)']) {
      expect(kidScore(r(t, { ...family, features: ['Zielgruppe Erwachsene'] }), 3), t).toBeGreaterThan(0);
    }
  });
  it('erkennt passende Angebote und Altersgrenzen', () => {
    expect(kidScore(r('Krabbelgruppe', { features: ['für Kinder (0-3 Jahre)'] }), 3)).toBeGreaterThan(30);
    expect(kidScore(r('Weihnachtsmarkt Lingen'), 3)).toBeGreaterThan(0);
    expect(kidScore(r('Kinderwerkstatt', { text: 'Basteln für Kinder ab 6 Jahren' }), 3)).toBe(0);
    expect(kidScore(r('Kinderwerkstatt', { text: 'Basteln für Kinder ab 6 Jahren' }), 7)).toBeGreaterThan(0);
    expect(kidScore(r('Kindertheater', { features: ['abgesagt'] }), 3)).toBe(0);
    expect(minAge('Für Kinder von 0-3 Jahren')).toBe(0);
  });
  it('erkennt Altersgrenzen von Ausflugszielen auch in Preislisten', () => {
    const digger = 'Grundpreise Bagger:\n15 Min. Minibagger 19,50 € (ab 6 Jahren)\n21-Tonnen-Bagger 39,00 € (ab 14 Jahren)\nAb 21 Personen 52,00 €';
    expect(placeMinAge(r('Baggerpark', { text: 'Ein Kindheitstraum wird wahr.' }), digger)).toBe(6);
    expect(placeMinAge(r('Baggerpark', { features: ['für Kinder (3-6 Jahre)'] }), digger)).toBeUndefined();
    expect(placeMinAge(r('Trampolinhalle', { text: 'Kinder ab 6 Jahren, Jugendliche und Erwachsene' }))).toBe(6);
    // Tarife sind keine Altersgrenzen
    expect(placeMinAge(r('Hallenbad'), 'Erwachsene: 3,00 €\nKinder von 4-17 Jahren: 1,50 €\nKinder unter 4 Jahren: frei')).toBeUndefined();
    expect(placeMinAge(r('Theaterhaus', { text: 'Kinder im Alter von 0 – 12 Jahren' }))).toBe(0);
  });
  it('unterscheidet drinnen und draußen', () => {
    expect(settingOf(r('Weihnachtsmarkt', { features: ['Open Air', 'für jedes Wetter'] }))).toBe('outdoor');
    expect(settingOf(r('Basteln', { features: ['Schlechtwetterangebot'] }))).toBe('indoor');
  });
});

describe('Datenquellen', () => {
  it('beachtet Ruhetage und Saison, auch wenn die Zeiten „täglich“ sagen', () => {
    const season = 'In der Saison täglich von 11:00 - 18:00 Uhr geöffnet.';
    expect(closed('2026-12-30', 'Montag, Dienstag', season)).toBe(true);
    expect(closed('2027-05-05', 'Montag, Dienstag', season)).toBe(false);
    expect(closed('2027-05-04', 'Montag, Dienstag', season)).toBe(true);
    expect(closed('2026-12-30', 'jeden 1. Mittwoch im Monat')).toBe(false);
    expect(closed('2026-12-30')).toBe(false);
  });
  it('versteht verkürzte Zeitzonen, ganztägige und mehrtägige Einträge', () => {
    expect(spread('2026-12-27T10:00:00+01', '2026-12-27T19:00:00+01', false)).toEqual({ '2026-12-27': { start: 600, end: 1140, fixed: false } });
    expect(spread('2026-12-27T00:00:00+01', '2026-12-28T00:00:00+01', false)['2026-12-27'].timeUnknown).toBe('time');
    expect(Object.keys(spread('2026-12-28T15:00:00+01', '2026-12-30T15:00:00+01', false))).toEqual(['2026-12-28', '2026-12-29', '2026-12-30']);
    expect(spread('2026-12-27T12:30:00+01', '2026-12-27T23:59:00+01', true)['2026-12-27']).toMatchObject({ start: 750, end: 840, timeUnknown: 'end' });
  });
  it('liest Öffnungszeiten je Wochentag und beachtet das Saisonende', () => {
    const t = { weekdays: ['Saturday', 'Sunday'], start: '2026-03-20T10:00:00+01:00', end: '2026-03-20T18:00:00+01:00', freq: 'Weekly', repeatUntil: '2026-11-01T18:00:00+01:00' };
    expect(openings([t], '2026-10-31')).toHaveLength(1);
    expect(openings([t], '2026-10-30')).toHaveLength(0);
    expect(openings([t], '2026-12-26')).toHaveLength(0);
    // Sommerzeit: 10 Uhr bleibt 10 Uhr
    expect(openings([t], '2026-07-04')[0].start).toBe(600);
  });
  it('kennt Sonderzeiten eigener Orte', () => {
    const [w, e] = DEFAULT_SETTINGS.places;
    expect(hoursOn(w, '2026-12-27')).toEqual(['11:00', '21:00']);
    expect(hoursOn(w, '2026-12-25')).toEqual(['11:00', '16:00']);
    expect(hoursOn(w, '2026-12-31')).toBeNull();
    expect(hoursOn(w, '2027-02-01')).toEqual(['10:00', '17:00']);
    expect(hoursOn(e, '2027-12-24')).toBeNull();
  });
});

describe('waslosin.de', () => {
  const post = (title: string, excerpt: string, date = '2026-12-17') => ({ id: 1, date: `${date}T12:00:00`, link: 'https://x', title: { rendered: title }, excerpt: { rendered: `<p>${excerpt}</p>` } });
  it('liest Tag und Uhrzeit in den üblichen Schreibweisen', () => {
    const at = (t: string) => Object.entries(findDates(t, '2026-12-17')).map(([d, o]) => [d, ...o.map((x) => x.start)]);
    expect(at('Am Samstag, den 13. Februar 2027, um 15:00 Uhr')).toEqual([['2027-02-13', 900]]);
    expect(at('Am Sonntag, den 17.01.2027 um 19:30 Uhr')).toEqual([['2027-01-17', 1170]]);
    expect(at('am 29. Dezember 2026. Die Vorstellungen beginnen um 11 und 15 Uhr')).toEqual([['2026-12-29', 660, 900]]);
    expect(at('Am 5. Januar wird gefeiert')).toEqual([['2027-01-05', 600]]);
    expect(findDates('Von 11 bis 18 Uhr am 14. Februar 2027', '2026-12-17')['2027-02-14'][0]).toEqual({ start: 660, end: 1080, fixed: false });
    expect(at('Am 10.12.2026 fiel der Startschuss')).toEqual([]);
  });
  it('nimmt Familientermine und lässt Meldungen weg', () => {
    const a = fromPost(post('Lingen &#8211; Theater präsentiert \u201eAladin &#8211; das Musical\u201c', 'Lingen (pm). Am 13. Februar 2027, um 15:00 Uhr erleben Groß und Klein ein Musical für die ganze Familie.'), 3);
    expect(a).toMatchObject({ title: 'Aladin – das Musical', city: 'Lingen', setting: 'indoor' });
    const no = [
      post('Anmeldeschluss für Kitaplatzvergabe', 'Meppen (pm). Für Kinder endet die Frist am 15. Januar 2027.'),
      post('Komödie im Theater', 'Meppen (pm). Am 17.01.2027 um 19:00 Uhr.'),
      post('X-Mas Pool-Party für Kinder', 'Meppen (pm). Am 22. Dezember 2026 von 17.00 bis 20.00 Uhr für Kinder zwischen 8 und 15 Jahren.'),
      post('Kinderfest in Kapstadt', 'Kapstadt (pm). Am 22. Dezember 2026 für die ganze Familie.'),
    ];
    for (const p of no) expect(fromPost(p, 3), p.title.rendered).toBeNull();
  });
  it('erkennt doppelte Termine aus beiden Quellen', () => {
    const day = { '2026-12-29': [{ start: 660, end: 720, fixed: true }] };
    const list = [act('Die Schneekönigin', { source: 'events', city: 'Lingen (Ems)', occurrences: day }), act('Märchenhafte Oper Schneekönigin', { source: 'waslosin', city: 'Lingen', url: 'https://x', occurrences: day }), act('Puppentheater', { source: 'waslosin', city: 'Lingen', occurrences: day })];
    expect(dropDoubles(list).map((a) => [a.title, a.url])).toEqual([['Die Schneekönigin', 'https://x'], ['Puppentheater', undefined]]);
  });
});

describe('Kalender und Zeit', () => {
  const ics = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTAMP:20260101T000000Z\r\n${body}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  it('löst Serientermine auf, auch über die Zeitumstellung', () => {
    const d = eventsFromIcs(ics('DTSTART;TZID=Europe/Berlin:20261005T160000\r\nDTEND;TZID=Europe/Berlin:20261005T170000\r\nSUMMARY:Turnen\r\nRRULE:FREQ=WEEKLY\r\nEXDATE;TZID=Europe/Berlin:20261102T160000'), '2026-10-12', '2026-11-10', { key: 'k' });
    expect(Object.keys(d).sort()).toEqual(['2026-10-12', '2026-10-19', '2026-10-26', '2026-11-09']);
    expect(Object.values(d).flat().every((e) => e.start === 960 && e.end === 1020)).toBe(true);
  });
  it('verteilt ganztägige und mehrtägige Termine', () => {
    const d = eventsFromIcs(ics('DTSTART;VALUE=DATE:20270102\r\nDTEND;VALUE=DATE:20270104\r\nSUMMARY:Besuch'), '2027-01-01', '2027-01-31', { key: 'k' });
    expect(Object.keys(d)).toEqual(['2027-01-02', '2027-01-03']);
    expect(d['2027-01-03'][0].allDay).toBe(true);
  });
  it('kennt niedersächsische Feiertage und Sommerzeit', () => {
    expect(holiday('2027-03-26')).toBe('Karfreitag');
    expect(holiday('2027-10-31')).toBe('Reformationstag');
    expect(midnight('2027-07-01').toISOString()).toBe('2027-06-30T22:00:00.000Z');
    expect(monday('2026-12-27')).toBe('2026-12-21');
  });
});

describe('Ausblick und Eintragen', () => {
  it('zeigt jede Sache einmal, nach Datum, ohne Alltag und ohne Heutiges', () => {
    const on = (...d: string[]) => ({ occurrences: Object.fromEntries(d.map((x) => [x, [{ start: 900, end: 960, fixed: true }]])) });
    const activities = [act('Fest', on('2027-01-10', '2027-01-11')), act('Theater', on('2027-01-09')), act('Heute', on('2027-01-09')), act('Bad', { kind: 'ort', ...on('2027-01-09') })];
    const days = ['2027-01-09', '2027-01-10', '2027-01-11'].map((date) => plan({ date, activities }));
    expect(highlights(days, new Set(['Heute'])).map((s) => [s.title, s.date])).toEqual([['Theater', '2027-01-09'], ['Fest', '2027-01-10']]);
  });
  it('schreibt Termine, die sich gleich wieder einlesen lassen', () => {
    const e = { calendar: 'x', id: 'e1', date: '2027-07-03', start: 630, end: 1440, title: 'Fest; mit, Zeichen\\und\nUmbruch '.repeat(4).trim(), location: 'Markt 1, Meppen', url: 'https://example.org/a?b=c' };
    const { ics, uid } = toIcs(e);
    expect(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    const [ev] = eventsFromIcs(ics, '2027-07-01', '2027-07-05', { key: 'k' })['2027-07-03'];
    expect(ev).toMatchObject({ start: 630, end: 1440, title: e.title, location: e.location, allDay: false });
    expect(toIcs(e).uid).toBe(uid);
    expect(toIcs({ ...e, start: 700 }).uid).not.toBe(uid);
  });
});

describe('Jahreszeiten', () => {
  it('kennt Jahreszeit und Lichterkette', () => {
    expect(['2026-12-28', '2027-02-28', '2027-03-01', '2027-08-31', '2027-11-30'].map(seasonOf)).toEqual(['winter', 'winter', 'spring', 'summer', 'autumn']);
    expect(['2026-12-01', '2027-01-06', '2027-01-07', '2026-11-30'].map(isFestive)).toEqual([true, true, false, false]);
  });
  it('weiß grob, wann es dunkel ist', () => {
    const at = (iso: string) => { const d = new Date(iso); d.getTimezoneOffset = () => -new Date(iso.slice(0, 19) + 'Z').getTime() / 60000 + d.getTime() / 60000; const h = Number(iso.slice(11, 13)), m = Number(iso.slice(14, 16)); d.getHours = () => h; d.getMinutes = () => m; return isDark(d); };
    expect(['2026-12-28T08:15:00+01:00', '2026-12-28T12:00:00+01:00', '2026-12-28T17:00:00+01:00'].map(at)).toEqual([true, false, true]);
    expect(['2027-06-21T06:00:00+02:00', '2027-06-21T21:15:00+02:00', '2027-06-21T22:30:00+02:00'].map(at)).toEqual([false, false, true]);
  });
});
