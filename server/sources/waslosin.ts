import type { Activity, Occurrence, SourceState } from '../../shared/types.ts';
import { getJson } from '../http.ts';
import { addDays, now } from '../time.ts';
import { categoryOf, kidScore, minAge, type RawInfo, settingOf } from './classify.ts';
import type { ActivitySource } from './types.ts';

/**
 * waslosin.de ist ein Nachrichtenportal, kein Kalender. Über die öffentliche WordPress-Schnittstelle
 * holen wir nur Überschrift, Link und Anreißer der Rubrik „Kultur & Leben“ und lesen daraus Tag und Uhrzeit.
 * Angezeigt werden Titel, Termin und der Link zum Artikel, nie dessen Text.
 */
const API = 'https://www.waslosin.de/wp-json/wp/v2/posts?categories=40&per_page=100&_fields=id,date,link,title,excerpt';

interface Post { id: number; date: string; link: string; title: { rendered: string }; excerpt: { rendered: string } }

/** Ortsmitte, weil Artikel keine Koordinaten haben. Was außerhalb des Umkreises liegt, fällt danach weg. */
export const TOWNS: Record<string, [lat: number, lon: number]> = {
  Meppen: [52.6917, 7.2916], Lingen: [52.5231, 7.3176], Haren: [52.7919, 7.2371], Haselünne: [52.6726, 7.4857], Geeste: [52.6, 7.27],
  Twist: [52.64, 7.09], Sögel: [52.8433, 7.518], Lathen: [52.8667, 7.3167], Herzlake: [52.6833, 7.6], Freren: [52.4862, 7.5432],
  Bawinkel: [52.6, 7.4], Lengerich: [52.55, 7.53], Emsbüren: [52.393, 7.292], Werlte: [52.85, 7.6833], Dörpen: [52.9667, 7.3333],
  Papenburg: [53.0774, 7.4043], Nordhorn: [52.4319, 7.0676], Spelle: [52.3667, 7.4667], Lähden: [52.75, 7.5667],
};

const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const ENTITY: Record<string, string> = { amp: '&', quot: '"', nbsp: ' ', lt: '<', gt: '>', ndash: '–', hellip: '…' };
export const plainText = (html: string): string => html.replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n))).replace(/&(\w+);/g, (m, n: string) => ENTITY[n] ?? m)
  .replace(/\s+/g, ' ').trim();

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const time = (h: string, m?: string) => Number(h) * 60 + Number(m ?? 0);

/** Alle künftigen Termine in einem Anreißer. Ohne Jahreszahl gilt der nächste passende Tag nach dem Erscheinen. */
export function findDates(text: string, published: string): Record<string, Occurrence[]> {
  const days = new Set<string>();
  const add = (d: number, m: number, y?: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return;
    const year = Number(published.slice(0, 4));
    let day = iso(y ?? year, m, d);
    if (!y && day < published) day = iso(year + 1, m, d);
    // Höchstens ein Jahr voraus, nichts Vergangenes
    if (day >= published && day <= addDays(published, 400)) days.add(day);
  };
  for (const m of text.matchAll(/(\d{1,2})\.\s*(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)(?:\s+(\d{4}))?/gi)) {
    add(Number(m[1]), MONTHS.indexOf(m[2].toLowerCase()) + 1, m[3] ? Number(m[3]) : undefined);
  }
  for (const m of text.matchAll(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g)) add(Number(m[1]), Number(m[2]), Number(m[3]));
  if (!days.size || days.size > 6) return {};

  const T = String.raw`(\d{1,2})(?:[:.](\d{2}))?`;
  let list: Occurrence[];
  const range = text.match(new RegExp(`von ${T}(?: Uhr)? bis ${T} Uhr`, 'i'));
  const two = text.match(new RegExp(`um ${T}(?: Uhr)? und (?:um )?${T} Uhr`, 'i'));
  const one = text.match(new RegExp(`(?:um|ab) ${T} Uhr`, 'i'));
  const single = (s: number): Occurrence => ({ start: s, end: s + 90, fixed: true, timeUnknown: 'end' });
  if (range) {
    const s = time(range[1], range[2]), e = time(range[3], range[4]);
    list = [{ start: s, end: e, fixed: e - s <= 150 }];
  } else if (two) list = [single(time(two[1], two[2])), single(time(two[3], two[4]))];
  else if (one) list = [single(time(one[1], one[2]))];
  else list = [{ start: 10 * 60, end: 18 * 60, fixed: false, timeUnknown: 'time' }];
  if (list.some((o) => o.start >= 24 * 60 || o.end <= o.start)) return {};
  return Object.fromEntries([...days].map((d) => [d, list]));
}

const FAMILY = /ganze familie|groß und klein|familienstück|kinder(oper|theater|musical|fest|flohmarkt|konzert)|alle kinder|kinder und familien|kleinen gäste|für familien/i;
const NO_EVENT = /anmeld(eschluss|ung)|spende|versammlung|sitzung|kita-?platz|schnuppertag|schule|gesucht|fällt .*aus|abgesagt|rückblick|begeister(t|n)|bauarbeiten|sonderzug|hospital|krankenhaus|kurs\b/i;

/** Artikel in eine Aktivität übersetzen, null = kein passender Familientermin */
export function fromPost(p: Post, oldest: number): Activity | null {
  const headline = plainText(p.title.rendered);
  const text = plainText(p.excerpt.rendered);
  if (NO_EVENT.test(headline)) return null;
  const town = text.match(/^([A-ZÄÖÜ][\wäöüß-]+)(?: \(Ems\))?(?: \((?:pm|ots)\))?\./)?.[1];
  const place = (town && TOWNS[town]) || undefined;
  if (!place) return null;
  const occurrences = findDates(text, p.date.slice(0, 10));
  if (!Object.keys(occurrences).length) return null;

  const raw: RawInfo = { title: headline, text, categories: [], features: FAMILY.test(text) ? ['für Familien', 'für Kinder (jedes Alter)'] : [] };
  const score = kidScore(raw, oldest);
  if (!score) return null;
  const age = minAge(`${headline} ${text}`);
  // „Theater X präsentiert „Aladin“ in Y“: der Titel in Anführungszeichen ist der bessere Name
  const quoted = headline.match(/[„"]([^“”"]{4,60})[“”"]/)?.[1];
  const inside = /halle|theater|saal|museum|bibliothek|arena|kino|rathaus/i.test(`${headline} ${text}`) && !/umzug|innenstadt|open.?air|eisbahn/i.test(headline);
  return {
    id: `wli:${p.id}`, source: 'waslosin', kind: 'termin', title: (quoted ?? (headline.startsWith(`${town} – `) ? headline.slice(town!.length + 3) : headline)).replace(/ - /g, ' – '),
    city: town, lat: place[0], lon: place[1], setting: inside ? 'indoor' : settingOf(raw), category: categoryOf(raw), kidScore: score, occurrences,
    url: p.link, hints: ['Termin automatisch aus einem Artikel gelesen, bitte dort prüfen', ...(age ? [`Ab ${age} ${age === 1 ? 'Jahr' : 'Jahren'}`] : [])],
    attribution: 'waslosin.de',
  };
}

export const waslosin: ActivitySource = {
  id: 'waslosin',
  label: 'waslosin.de',
  description: 'Veranstaltungstipps aus den Artikeln des Nachrichtenportals',
  async load({ oldest }) {
    // Ab dem Monatsersten vor zwei Monaten, damit die Adresse einen Monat lang gleich bleibt
    const today = now().date;
    const since = `${addDays(`${today.slice(0, 7)}-01`, -45).slice(0, 7)}-01T00:00:00`;
    const items: Activity[] = [];
    let state: SourceState = 'ok';
    for (let page = 1; page <= 5; page++) {
      // Eine Seite zu viel beantwortet WordPress mit einem Fehler, dann war die vorige die letzte
      const r = await getJson<Post[]>(`${API}&after=${since}&page=${page}`, 6 * 60, 24 * 7).catch((e: unknown) => { if (page === 1) throw e; return null; });
      if (!r) break;
      if (r.state === 'stale') state = 'stale';
      for (const p of r.data) { const a = fromPost(p, oldest); if (a) items.push(a); }
      if (r.data.length < 100) break;
    }
    return { items, state };
  },
};
