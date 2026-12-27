import type { Activity, CalEvent, DayPlan, HourWeather, Occurrence, PartKey, PartSummary, Settings, Suggestion } from '../shared/types.ts';
import { driveMinutes, km } from './geo.ts';
import { DAY_END, DAY_START, holiday, PARTS, weekday } from './time.ts';
import { hoursIn, partWeather, rate } from './weather.ts';

export interface PlanInput {
  date: string;
  now: { date: string; min: number };
  events: CalEvent[];
  activities: Activity[];
  home: Settings['home'];
  weatherHome: HourWeather[] | undefined;
  weatherAt: (a: Activity) => HourWeather[] | undefined;
  /** Ziele, die in derselben Ansicht schon an einem anderen Tag ausgewählt sind */
  shown?: Set<string>;
}

const MIN_GAP = 45;
/** Kurze Auswahl für die Wochenendansicht */
const TOP = 6;
/** Spielplätze gibt es zu Dutzenden, die besten reichen */
const PLAYGROUNDS = 3;
interface Range { from: number; to: number }

/** Freie Bereiche des Tages: alles außerhalb der belegten Termine */
export function freeRanges(events: CalEvent[], from = DAY_START, to = DAY_END): Range[] {
  const busy = events.filter((e) => e.busy && !e.allDay && e.end > from && e.start < to).sort((a, b) => a.start - b.start);
  const out: Range[] = [];
  let pos = from;
  for (const e of busy) {
    if (e.start - pos >= MIN_GAP) out.push({ from: pos, to: e.start });
    pos = Math.max(pos, e.end);
  }
  if (to - pos >= MIN_GAP) out.push({ from: pos, to });
  return out;
}

/** Kleiner, pro Tag gleicher Zufall, damit nicht jeden Tag dasselbe Ausflugsziel oben steht */
function shuffle(id: string, date: string): number {
  let h = 2166136261;
  for (const c of id + date) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** Besuchszeit in einem freien Bereich, oder null, wenn es mit Fahrtzeit nicht passt */
export function visit(o: Occurrence, gap: Range, part: Range, drive: number): Range | null {
  const arrive = gap.from + drive;
  const leave = gap.to < DAY_END ? gap.to - drive : gap.to;
  if (o.fixed) {
    if (o.start < part.from || o.start >= part.to) return null;
    const latest = gap.to < DAY_END ? leave : DAY_END + 30;
    return o.start >= arrive && o.end <= latest ? { from: o.start, to: o.end } : null;
  }
  const from = Math.max(o.start, arrive, part.from);
  const to = Math.min(o.end, leave, part.to);
  return to - from >= 60 ? { from: Math.ceil(from / 15) * 15, to } : null;
}

interface Candidate { s: Suggestion; score: number }

/** Der Termin, der im Weg ist */
function clashWith(events: CalEvent[], from: number, to: number): Suggestion['clash'] {
  const busy = events.filter((e) => e.busy);
  const e = busy.find((x) => x.start < to && x.end > from) ?? busy[0];
  return e && { title: e.title, start: e.start, end: e.end };
}

/** Schon geplant: steht als Termin im Kalender, von hier eingetragen oder von Hand („Zoo mit Freunden“) */
function isSame(e: CalEvent, a: Activity): boolean {
  const t = e.title.toLowerCase(), name = a.title.toLowerCase();
  return t.includes(name) || (!!a.own && t.includes(name.split(' ')[0]));
}

export function planDay(p: PlanInput): DayPlan {
  const isToday = p.date === p.now.date;
  const isPast = p.date < p.now.date;
  const startAt = isPast ? 24 * 60 : isToday ? Math.max(DAY_START, Math.ceil(p.now.min / 15) * 15) : DAY_START;
  const over = isPast || startAt > DAY_END - MIN_GAP;
  const split = (gaps: Range[]) => gaps.flatMap((gap) =>
    PARTS.map((part) => ({ gap, from: Math.max(gap.from, part.from), to: Math.min(gap.to, part.to) })).filter((s) => s.to - s.from >= MIN_GAP));

  const slots = split(over ? [] : freeRanges(p.events, startAt));
  /** Der Tag, als gäbe es keine Termine */
  const open = split(over ? [] : [{ from: startAt, to: DAY_END }]);

  const found: Candidate[] = [];
  for (const a of p.activities) {
    if (p.events.some((e) => isSame(e, a))) continue;
    const dist = km(p.home, a);
    const drive = driveMinutes(dist);
    const today = a.occurrences[p.date] ?? [];
    const summer = a.category === 'baden' && a.setting === 'outdoor' ? 'summer' as const : undefined;
    const hours = [...today].sort((x, y) => x.start - y.start).map((o): [number, number] => [o.start, o.end]);
    const special = a.kind === 'termin' && !a.regular;
    const mine: Candidate[] = [];
    for (const o of today) {
      // Tagesteile, in denen Kalender und Wetter passen; der beste, bei Gleichstand der früheste
      const options = (list: typeof slots) => list.flatMap((slot) => {
        const v = visit(o, slot.gap, slot, drive);
        const w = v && rate(hoursIn(p.weatherAt(a), v.from, v.to), a.setting, summer);
        return v && w && w.fit !== 'schlecht' ? [{ v, w }] : [];
      });
      const pick = (l: ReturnType<typeof options>) => l.find((x) => x.w.fit === 'gut') ?? l[0];
      const fits = pick(options(slots));
      const best = fits ?? pick(options(open));
      if (!best) continue;
      const clash = fits ? undefined : clashWith(p.events, best.v.from - drive, best.v.to + drive);
      const { occurrences: _o, kidScore, ...rest } = a;
      mine.push({
        score: kidScore + (special ? 28 : shuffle(a.id, p.date) * 10) + (best.w.fit === 'gut' ? 10 : 0) - dist * 0.5
          - (clash ? 60 : 0) - (a.kind === 'ort' && p.shown?.has(a.id) ? 30 : 0),
        s: {
          ...rest, date: p.date, score: 0, km: Math.round(dist), minutes: drive, start: best.v.from, end: best.v.to, open: [o.start, o.end], hours, fixed: o.fixed,
          timeUnknown: o.timeUnknown, special, clash, top: false, ...best.w, hints: holiday(p.date) && a.kind === 'ort' && !a.own ? [...a.hints, 'Feiertag: offen?'] : a.hints,
        },
      });
    }
    // Passt eine Öffnungszeit, interessieren die anderen nicht
    mine.sort((x, y) => Number(!!x.s.clash) - Number(!!y.s.clash));
    // Vorstellungen einzeln zeigen, Orte mit Mittagspause nur einmal
    found.push(...(mine.every((c) => c.s.fixed) ? mine : mine.slice(0, 1)));
  }
  found.sort((x, y) => y.score - x.score);

  let grounds = 0;
  const kept = found.filter(({ s }) => !(s.kind === 'ort' && s.category === 'spielen' && s.setting === 'outdoor') || ++grounds <= PLAYGROUNDS);

  // Auswahl: das Beste, aber höchstens zwei derselben Art
  const kinds = new Map<string, number>();
  const picked = new Set<string>();
  for (const { s } of kept) {
    const kind = `${s.kind}-${s.category}-${s.setting}`;
    if (picked.size >= TOP || picked.has(s.id) || (kinds.get(kind) ?? 0) >= 2) continue;
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    picked.add(s.id);
    s.top = true;
  }
  for (const c of kept) c.s.score = c.score;

  const parts = PARTS.map((part): PartSummary => ({ ...part, weather: partWeather(hoursIn(p.weatherHome, part.from, part.to)) }));
  return {
    date: p.date, isToday, isPast, over, holiday: holiday(p.date), parts,
    events: p.events.map((e) => ({ ...e, past: isPast || (isToday && !e.allDay && e.end <= p.now.min) }))
      .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start || a.end - b.end),
    ideas: kept.map((c, rank) => ({ s: c.s, rank })).sort((a, b) => Number(b.s.special) - Number(a.s.special) || Number(!!a.s.clash) - Number(!!b.s.clash) || sortTime(a.s) - sortTime(b.s) || a.rank - b.rank).map((x) => x.s),
    headline: isPast ? 'Schon vorbei' : headline(parts, over),
  };
}

/** Ausblick: das Beste der nächsten Tage, jede Sache einmal, möglichst über Orte und Tage verteilt */
export function highlights(days: DayPlan[], skip: Set<string>, max = 5): Suggestion[] {
  const free = (d: string) => [0, 6].includes(weekday(d)) || !!holiday(d);
  const seen = new Set(skip);
  const list = days.flatMap((d) => d.ideas).filter((s) => s.special && !seen.has(s.id) && seen.add(s.id))
    .sort((a, b) => b.score + (free(b.date) ? 8 : 0) - a.score - (free(a.date) ? 8 : 0));
  const places = new Set<string>();
  const perDay = new Map<string, number>();
  const first = list.filter((s) => {
    const k = `${s.place ?? s.id}|${s.city}`, n = perDay.get(s.date) ?? 0;
    if (places.has(k) || n >= 2) return false;
    places.add(k);
    perDay.set(s.date, n + 1);
    return true;
  });
  return [...first, ...list.filter((s) => !first.includes(s))].slice(0, max)
    .sort((a, b) => a.date.localeCompare(b.date) || sortTime(a) - sortTime(b));
}

/** Besonderes zuerst, darin was frei passt vor Überschneidungen, dann nach Beginn; was keine Uhrzeit hat, kommt ans Ende seiner Gruppe */
const sortTime = (s: Suggestion) => (isAnytime(s) ? 24 * 60 : s.open[0]);
export const isAnytime = (s: Suggestion) => s.timeUnknown === 'time' || (s.kind === 'ort' && s.setting === 'outdoor' && s.category === 'spielen');

const PART_NAME: Record<PartKey, string> = { morning: 'vormittags', noon: 'mittags', afternoon: 'nachmittags' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Ein Satz zum Tag: wann ist es trocken, wohin damit? */
export function headline(parts: PartSummary[], over = false): string {
  if (over) return 'Für heute ist alles gelaufen';
  const w = parts.map((p) => p.weather);
  if (w.some((x) => !x)) return 'Die Wettervorhersage kommt noch';
  const wet = parts.filter((p) => p.weather!.rain >= 0.3 || p.weather!.prob >= 65);
  const dry = parts.filter((p) => !wet.includes(p));
  const sky = w.map((x) => x!.sky);
  const cold = Math.max(...w.map((x) => x!.feels));
  const kind = wet.some((p) => p.weather!.sky === 'thunder') ? 'Gewitter' : wet.some((p) => p.weather!.sky === 'snow') ? 'Schnee' : 'Regen';
  if (wet.length === 3) return kind === 'Schnee' ? 'Schnee den ganzen Tag' : 'Nasser Tag, drinnen ist es schöner';
  if (wet.length === 0) {
    if (w.some((x) => x!.gust >= 65)) return 'Trocken, aber stürmisch';
    if (Math.max(...w.map((x) => x!.temp)) <= 0) return 'Trocken und frostig, warm einpacken';
    if (sky.filter((s) => s === 'clear').length >= 2) return cold < 8 ? 'Sonnig, aber kalt' : cold >= 24 ? 'Sonnig und warm, ab nach draußen' : 'Sonne satt, ab nach draußen';
    return 'Den ganzen Tag trocken';
  }
  if (wet.length === 1) return `${cap(PART_NAME[wet[0].key])} ${kind}, sonst trocken`;
  return `Nur ${PART_NAME[dry[0].key]} trocken, sonst ${kind}`;
}
