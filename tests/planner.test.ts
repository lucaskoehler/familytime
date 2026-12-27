import { describe, expect, it } from 'vitest';
import type { Activity, CalEvent, HourWeather } from '../shared/types.ts';
import { eventsFromIcs } from '../server/calendar.ts';
import { freeRanges, headline, planDay, visit } from '../server/planner.ts';
import { kidScore, minAge, settingOf } from '../server/sources/classify.ts';
import { openings, spread } from '../server/sources/destinationOne.ts';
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
const ideas = (d: ReturnType<typeof plan>) => [...d.segments.flatMap((s) => (s.type === 'free' ? s.suggestions : [])), ...d.more].map((s) => s.title);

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
  it('bietet jede Idee nur einmal an und stellt Termine dazwischen', () => {
    const d = plan({ events: [ev(12, 14)] });
    expect(d.segments.map((s) => s.type)).toEqual(['free', 'event', 'free']);
    expect(ideas(d)).toEqual(['Markt']);
    expect(d.parts[1].plan).toMatchObject({ type: 'event', text: 'Termin' });
  });
  it('schlägt heute nichts Vergangenes vor', () => {
    const d = plan({ now: { date: '2027-01-09', min: 15 * 60 } });
    expect(d.segments.every((s) => s.from >= 900)).toBe(true);
    expect(d.parts[0].plan.type).toBe('over');
    expect(plan({ now: { date: '2027-01-09', min: 22 * 60 } })).toMatchObject({ over: true, segments: [] });
  });
  it('zeigt am Wochenende lieber andere Ziele als am Vortag', () => {
    const ort = (id: string, kidScore: number) => act(id, { kind: 'ort', setting: 'indoor', category: 'spielen', kidScore });
    const activities = [ort('A', 40), ort('B', 36), ort('C', 32), ort('D', 32)];
    const first = plan({ activities }), shown = new Set(['A', 'B']);
    const top = (d: ReturnType<typeof plan>) => d.segments.flatMap((x) => (x.type === 'free' ? x.suggestions.map((s) => s.title) : [])).sort();
    expect(top(first)).toContain('A');
    expect(top(plan({ activities, shown }))).toEqual(['C', 'D']);
  });
  it('fasst das Wetter in einem Satz zusammen', () => {
    const w = (rain: number) => ({ sky: 'rain' as const, temp: 5, feels: 3, rain, prob: rain ? 80 : 5, gust: 20, label: '' });
    const p = (key: 'morning' | 'noon' | 'afternoon', rain: number) => ({ key, from: 0, to: 0, weather: w(rain), plan: { type: 'free' as const, text: '' } });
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
  it('unterscheidet drinnen und draußen', () => {
    expect(settingOf(r('Weihnachtsmarkt', { features: ['Open Air', 'für jedes Wetter'] }))).toBe('outdoor');
    expect(settingOf(r('Basteln', { features: ['Schlechtwetterangebot'] }))).toBe('indoor');
  });
});

describe('Datenquellen', () => {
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
