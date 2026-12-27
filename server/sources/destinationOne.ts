import type { Activity, Category, Occurrence, Setting, SourceState } from '../../shared/types.ts';
import { getJson } from '../http.ts';
import { addDays, holiday, local, midnight, monday, TZ, weekday } from '../time.ts';
import { categoryOf, kidScore, minAge, placeMinAge, type RawInfo, settingOf } from './classify.ts';
import type { ActivitySource, SourceContext } from './types.ts';

/**
 * Open-Data-Schnittstelle von destination.one: enthält die Veranstaltungen und Ausflugsziele der
 * Städte, Gemeinden und des Emsland Tourismus unter offenen Lizenzen (CC0, CC BY, CC BY-SA).
 * Doku: https://help.destination.one/portal/de/kb/articles/meta-service-search
 */
const API = 'https://meta.et4.de/rest.ashx/search/?experience=open-data&template=ET2014A.json&mkt=de';
const PAGE = 200;

interface Interval { weekdays: string[]; start: string; end: string; repeatUntil?: string; freq?: string; interval?: number }
interface Item {
  global_id: string; title: string; categories: string[]; features: string[]; city?: string; street?: string; name?: string; web?: string;
  changed?: string;
  geo?: { main?: { latitude?: number; longitude?: number } };
  texts: { rel: string; type: string; value?: string }[];
  attributes: { key: string; value: string }[];
  addresses: { rel: string; name?: string }[];
  timeIntervals: Interval[];
}
interface Page { overallcount: number; items: Item[] }

async function all(query: string, ttlMin: number): Promise<{ items: Item[]; state: SourceState }> {
  const items: Item[] = [];
  let state: SourceState = 'ok';
  for (let offset = 0; offset < 1200; offset += PAGE) {
    const r = await getJson<Page>(`${API}${query}&limit=${PAGE}&offset=${offset}`, ttlMin, 24 * 7);
    if (r.state === 'stale') state = 'stale';
    items.push(...r.data.items);
    if (!r.data.items.length || items.length >= r.data.overallcount) break;
  }
  return { items, state };
}

const area = ({ settings: s }: SourceContext) => `&latitude=${s.home.lat}&longitude=${s.home.lon}&distance=${s.radiusKm * 1000}`;
const attr = (i: Item, key: string) => i.attributes.find((a) => a.key === key)?.value;
const text = (i: Item, rel: string) => i.texts.find((t) => t.rel === rel && t.type === 'text/plain')?.value?.trim() || undefined;
const clean = (s?: string) => s?.replace(/\s*\n\s*/g, '\n').replace(/[ \t]+/g, ' ').trim();
/** Die Schnittstelle kürzt Zeitzonen auf „+01“ */
export const parseDate = (s: string) => new Date(s.replace(/([+-]\d\d)$/, '$1:00'));

function link(i: Item): string | undefined {
  const w = i.web?.trim();
  if (!w) return undefined;
  try {
    const u = new URL(/^https?:/i.test(w) ? w : `https://${w}`);
    if (!/^https?:$/.test(u.protocol)) return undefined;
    [...u.searchParams.keys()].filter((k) => /^(utm_|fbclid)/.test(k)).forEach((k) => u.searchParams.delete(k));
    return u.href;
  } catch { return undefined; }
}

function price(i: Item): string | undefined {
  const free = i.features.some((f) => /kostenfrei|eintritt frei/i.test(f));
  const paid = i.features.includes('kostenpflichtig');
  // Manche Einträge haben beide Merkmale gesetzt, dann ist die Angabe wertlos
  const info = clean(text(i, 'PRICE_INFO'));
  if (info) return info.length > 220 ? `${info.slice(0, 217)}…` : info;
  return free && !paid ? 'Kostenlos' : undefined;
}

function base(i: Item): Omit<Activity, 'kind' | 'source' | 'setting' | 'category' | 'kidScore' | 'occurrences'> | null {
  const g = i.geo?.main;
  if (!g?.latitude || !g?.longitude) return null;
  const author = i.addresses.find((a) => a.rel === 'copyright')?.name ?? i.addresses.find((a) => a.rel === 'author')?.name;
  const desc = clean(text(i, 'details')) ?? clean(text(i, 'teaser'));
  return {
    id: i.global_id, title: i.title.trim().replace(/\s+/g, ' ').replace(/ -- /g, ': '), place: i.name?.trim() || undefined,
    street: i.street?.trim() || undefined, city: i.city, lat: g.latitude, lon: g.longitude,
    description: desc && desc.length > 700 ? `${desc.slice(0, desc.lastIndexOf(' ', 690))} …` : desc,
    url: link(i), price: price(i), hints: [],
    attribution: [author, attr(i, 'license')?.replace('CC-', 'CC '), 'via destination.one'].filter(Boolean).join(', '),
  };
}

const info = (i: Item): RawInfo => ({
  title: i.title, text: [text(i, 'teaser'), text(i, 'details')].filter(Boolean).join(' '),
  categories: i.categories.filter(Boolean), features: i.features,
});

/** Zeitraum einer Veranstaltung auf einzelne Tage verteilen */
export function spread(startIso: string, endIso: string, hideEnd: boolean): Record<string, Occurrence> {
  const s = local(parseDate(startIso));
  const e = local(parseDate(endIso));
  const out: Record<string, Occurrence> = {};
  if (hideEnd || (s.date === e.date && e.min >= 23 * 60 + 55 && s.min > 0)) {
    out[s.date] = { start: s.min, end: s.min + 90, fixed: true, timeUnknown: 'end' };
    return out;
  }
  for (let d = s.date, n = 0; d <= e.date && n < 60; d = addDays(d, 1), n++) {
    const first = d === s.date, last = d === e.date;
    if (last && !first && e.min === 0) break;
    const from = first ? s.min : 0;
    const to = last ? e.min : 24 * 60;
    if (from === 0 && to === 24 * 60) out[d] = { start: 10 * 60, end: 18 * 60, fixed: false, timeUnknown: 'time' };
    else out[d] = { start: from || 10 * 60, end: to, fixed: to - from <= 150, ...(first && last ? {} : { timeUnknown: 'time' as const }) };
  }
  return out;
}

const LONG = 56 * 86_400_000;
const ROUTINE = /wochenmarkt|krabbel|spielkreis|eltern-kind|bilderbuchkino|vorlese(stunde|zeit)/i;
/** Alltag statt Besonderheit: läuft länger als acht Wochen oder heißt nach einem festen Angebot. Jährliches bleibt besonders. */
export function isRegular(title: string, list: Interval[], date: string): boolean {
  if (ROUTINE.test(title)) return true;
  return list.some((t) => {
    if (t.freq === 'Yearly') return false;
    const from = parseDate(t.start), to = t.freq ? (t.repeatUntil ? parseDate(t.repeatUntil) : null) : parseDate(t.end);
    return local(from).date <= date && (!to || (local(to).date >= date && to.getTime() - from.getTime() > LONG));
  });
}

export const events: ActivitySource = {
  id: 'events',
  label: 'Kalender der Städte und Gemeinden',
  description: 'Meppen, Lingen, Haren, Haselünne, Geeste und weitere Orte, dazu der Emsland Tourismus',
  async load(ctx) {
    // Immer ganze Kalenderwochen laden, damit Blättern aus dem Zwischenspeicher kommt
    const weeks = [...new Set(ctx.dates.map(monday))];
    const byId = new Map<string, Activity>();
    let state: SourceState = 'ok';
    for (const w of weeks) {
      const iso = (d: string) => encodeURIComponent(`${d}T00:00:00${offset(d)}`);
      const r = await all(`${area(ctx)}&type=Event&startdate=${iso(w)}&enddate=${iso(addDays(w, 7))}&unrollIntervals=true&sort=start%20asc`, 6 * 60);
      if (r.state === 'stale') state = 'stale';
      for (const i of r.items) {
        const start = attr(i, 'interval_start'), end = attr(i, 'interval_end');
        const b = base(i);
        if (!b || !start || !end) continue;
        if (attr(i, 'DETAILS_ABGESAGT') === 'true' || i.features.includes('abgesagt')) continue;
        const raw = info(i);
        const score = kidScore(raw, ctx.oldest);
        if (!score) continue;
        let a = byId.get(b.id);
        if (!a) {
          a = { ...b, source: 'events', kind: 'termin', setting: settingOf(raw), category: categoryOf(raw), kidScore: score, occurrences: {} };
          if (isRegular(i.title, i.timeIntervals ?? [], local(parseDate(start)).date)) a.regular = true;
          if (i.features.includes('Anmeldung erforderlich') || /anmeldung (ist )?(erforderlich|notwendig)|um anmeldung/i.test(raw.text)) a.hints.push('Anmeldung nötig');
          const age = minAge(`${raw.title} ${raw.text.slice(0, 1500)}`);
          if (age) a.hints.push(`Ab ${age} ${age === 1 ? 'Jahr' : 'Jahren'}`);
          byId.set(b.id, a);
        }
        for (const [d, o] of Object.entries(spread(start, end, attr(i, 'interval_hide_end') === 'true'))) {
          const list = (a.occurrences[d] ??= []);
          if (!list.some((x) => x.start === o.start && x.end === o.end)) list.push(o);
        }
      }
    }
    return { items: mergeSame([...byId.values()]), state };
  },
};

const offset = (date: string) => {
  const h = (Date.parse(`${date}T00:00:00Z`) - midnight(date).getTime()) / 3_600_000;
  return `+0${h}:00`;
};

const page = (a: Activity) => a.url?.toLowerCase().replace(/^https?:\/\/(www\.)?|[/#?]+$/g, '');
const vague = (a: Activity) => Object.values(a.occurrences).flat().filter((o) => o.timeUnknown === 'time').length;

/**
 * Dieselbe Veranstaltung an zwei Orten eingetragen, meist weil beim zweiten Mal der Ort nicht stimmt:
 * gleicher längerer Titel, dieselbe Unterseite im Netz und ein gemeinsamer Tag.
 */
const sameTwice = (a: Activity, b: Activity) => a.title.length >= 18 && !!page(a)?.includes('/') && page(a) === page(b)
  && Object.keys(a.occurrences).some((d) => b.occurrences[d]);

/** Mehrfach eingetragene Termine zusammenlegen. Ort und Angaben kommen vom Eintrag mit den genaueren Uhrzeiten. */
export function mergeSame(list: Activity[]): Activity[] {
  const seen = new Map<string, Activity[]>();
  for (const a of [...list].sort((x, y) => vague(x) - vague(y))) {
    const key = a.title.toLowerCase().trim();
    const known = seen.get(key) ?? [];
    seen.set(key, known);
    const other = known.find((b) => b.city === a.city || sameTwice(a, b));
    if (!other) { known.push(a); continue; }
    if (!a.regular) delete other.regular;
    for (const [d, o] of Object.entries(a.occurrences)) {
      const have = (other.occurrences[d] ??= []);
      // „Uhrzeit offen“ sagt nichts Neues, wenn es schon eine Uhrzeit gibt
      have.push(...o.filter((x) => !have.some((y) => y.start === x.start) && !(x.timeUnknown === 'time' && have.length)));
    }
  }
  return [...seen.values()].flat();
}

/** Welche Ausflugsziele für kleine Kinder taugen */
const POI: { cats: string[]; score: number; setting: Setting; category: Category; needsHours: boolean; summer?: boolean; needsFamily?: boolean }[] = [
  { cats: ['Indoorspielplatz'], score: 32, setting: 'indoor', category: 'spielen', needsHours: true },
  { cats: ['Zoo', 'Zoo/ Tierpark', 'Tierpark', 'Tiergehege', 'Streichelzoo', 'Wildpark'], score: 30, setting: 'outdoor', category: 'tiere', needsHours: true },
  { cats: ['Erlebnisbad', 'Freizeitbad', 'Hallenbad'], score: 24, setting: 'indoor', category: 'baden', needsHours: true },
  { cats: ['Freizeitpark'], score: 26, setting: 'outdoor', category: 'park', needsHours: true },
  { cats: ['Freibad'], score: 24, setting: 'outdoor', category: 'baden', needsHours: true, summer: true },
  { cats: ['Badesee'], score: 20, setting: 'outdoor', category: 'baden', needsHours: false, summer: true },
  { cats: ['Spielplatz', 'Kinderspielplatz'], score: 10, setting: 'outdoor', category: 'spielen', needsHours: false },
  { cats: ['Museum', 'Regionalmuseum', 'Freilichtmuseum', 'Museen'], score: 8, setting: 'indoor', category: 'museum', needsHours: true, needsFamily: true },
];
const SKIP = /bolzplatz|skate|pumptrack|tauchen|stand up|geschlossen|hundestrand|fkk|defibrillator|trampolinpark/i;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Öffnungszeiten eines Tages aus den Wochenregeln der Quelle */
export function openings(list: Interval[], date: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const t of list) {
    const s = local(parseDate(t.start));
    const e = local(parseDate(t.end));
    if (date < s.date) continue;
    if (t.repeatUntil && date > local(parseDate(t.repeatUntil)).date) continue;
    if (!t.freq && date !== s.date) continue;
    if (t.weekdays?.length && !t.weekdays.includes(DAYS[weekday(date)])) continue;
    const end = e.min === 0 ? 24 * 60 : e.min;
    if (!out.some((o) => o.start === s.min && o.end === end)) out.push({ start: s.min, end, fixed: false });
  }
  return out;
}

/** Angaben, die den hinterlegten Zeiten widersprechen: Ruhetage und „in der Saison“ (dann nur April bis Oktober) */
export function closed(date: string, dayoff = '', notes = ''): boolean {
  const month = Number(date.slice(5, 7));
  if (/\bin der saison\b|saisonbetrieb/i.test(notes) && (month < 4 || month > 10)) return true;
  // „jeden 1. Montag im Monat“ ist kein wöchentlicher Ruhetag
  if (/\d|erste|letzte|außer|monat/i.test(dayoff)) return false;
  return new RegExp(`\\b${['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][weekday(date)]}`, 'i').test(dayoff);
}

const MONTH = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: TZ });

export const pois: ActivitySource = {
  id: 'pois',
  label: 'Ausflugsziele',
  description: 'Indoor-Spielplätze, Schwimmbäder, Tierparks, Spielplätze und Museen mit Kinderangebot',
  async load(ctx) {
    const cats = [...new Set(POI.flatMap((p) => p.cats))].map((c) => `"${c}"`).join(' OR ');
    const r = await all(`${area(ctx)}&type=POI&q=${encodeURIComponent(`category:(${cats})`)}`, 24 * 60);
    const seen = new Map<string, Activity>();
    for (const i of r.items) {
      const rule = POI.find((p) => p.cats.some((c) => i.categories.includes(c)));
      const b = base(i);
      if (!rule || !b || SKIP.test(i.title)) continue;
      const family = i.features.some((f) => /Kinderferienland|Kinderspielecke|für Kinder \((0-3|3-6|jedes)/.test(f));
      if (rule.needsFamily && !family) continue;
      if (rule.needsHours && !i.timeIntervals.length) continue;
      const age = placeMinAge(info(i), text(i, 'PRICE_INFO'));
      if (age !== undefined && age > Math.max(ctx.oldest, 1)) continue;
      const setting: Setting = rule.setting === 'indoor' && i.categories.includes('Freibad') ? 'indoor' : rule.setting;
      const a: Activity = {
        ...b, place: undefined, source: 'pois', kind: 'ort', setting, category: rule.category,
        kidScore: rule.score + (family ? 8 : 0), occurrences: {},
      };
      if (age) a.hints.push(`Ab ${age} ${age === 1 ? 'Jahr' : 'Jahren'}`);
      if (rule.needsHours && i.changed) a.hints.push(`Öffnungszeiten laut Eintrag, Stand ${MONTH.format(parseDate(i.changed))}`);
      for (const d of ctx.dates) {
        const m = Number(d.slice(5, 7));
        if (rule.summer && (m < 5 || m > 9)) continue;
        if (rule.needsHours) {
          // An Feiertagen gelten die Wochenzeiten nicht verlässlich
          if (holiday(d) || closed(d, text(i, 'dayoff'), text(i, 'openings'))) continue;
          const o = openings(i.timeIntervals, d);
          if (o.length) a.occurrences[d] = o;
        } else {
          a.occurrences[d] = [{ start: 9 * 60, end: m >= 4 && m <= 9 ? 19 * 60 : m === 3 || m === 10 ? 18 * 60 : 16 * 60 + 30, fixed: false }];
        }
      }
      const key = `${a.title.toLowerCase().replace(/[^a-zäöüß]/g, '')}|${a.city}`;
      if (!seen.has(key)) seen.set(key, a);
    }
    return { items: [...seen.values()], state: r.state };
  },
};
