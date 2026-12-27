import type { Activity, CalEvent, DayPlan, HourWeather, Occurrence, PartKey, PartSummary, Segment, Settings, Suggestion } from '../shared/types.ts';
import { driveMinutes, km } from './geo.ts';
import { addDays, DAY_END, DAY_START, holiday, PARTS } from './time.ts';
import { hoursIn, partWeather, rate } from './weather.ts';

export interface PlanInput {
  date: string;
  now: { date: string; min: number };
  events: CalEvent[];
  activities: Activity[];
  home: Settings['home'];
  weatherHome: HourWeather[] | undefined;
  weatherAt: (a: Activity) => HourWeather[] | undefined;
  /** Ziele, die in derselben Ansicht schon an einem anderen Tag stehen: nach hinten */
  shown?: Set<string>;
}

const MIN_GAP = 45;
const PER_PART = 3;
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

/** Lädt das Wetter eher nach drinnen ein? Bei trockenem Wetter sollen Draußen-Ideen vorn stehen. */
function indoorDay(hours: HourWeather[] | undefined, r: Range): boolean {
  const w = hoursIn(hours, r.from, r.to);
  return w.some((h) => h.feels < -2 || h.feels > 28 || h.gust >= 60) || w.reduce((s, h) => s + h.rain, 0) >= 0.5 || w.some((h) => h.prob >= 65);
}

interface Candidate { a: Activity; s: Suggestion; score: number; slot: string }

export function planDay(p: PlanInput): DayPlan {
  const isToday = p.date === p.now.date;
  const isPast = p.date < p.now.date;
  const startAt = isPast ? 24 * 60 : isToday ? Math.max(DAY_START, Math.ceil(p.now.min / 15) * 15) : DAY_START;
  const over = isPast || startAt > DAY_END - MIN_GAP;
  const timed = p.events.filter((e) => !e.allDay).sort((a, b) => a.start - b.start || a.end - b.end);
  const gaps = over ? [] : freeRanges(p.events, startAt);

  const slots = gaps.flatMap((gap) =>
    PARTS.map((part) => ({ gap, part: part.key, from: Math.max(gap.from, part.from), to: Math.min(gap.to, part.to) }))
      .filter((s) => s.to - s.from >= MIN_GAP));

  const candidates: Candidate[] = [];
  for (const a of p.activities) {
    const dist = km(p.home, a);
    const drive = driveMinutes(dist);
    for (const o of a.occurrences[p.date] ?? []) {
      for (const slot of slots) {
        const v = visit(o, slot.gap, slot, drive);
        if (!v) continue;
        const summer = a.category === 'baden' && a.setting === 'outdoor' ? 'summer' as const : undefined;
        const w = rate(hoursIn(p.weatherAt(a), v.from, v.to), a.setting, summer);
        if (w.fit === 'schlecht') continue;
        const { occurrences: _o, kidScore, ...rest } = a;
        const score = (a.kind === 'termin' ? 22 : 0) + kidScore + (o.fixed ? 6 : 0) + (w.fit === 'gut' ? (a.setting === 'indoor' && !indoorDay(p.weatherHome, slot) ? 6 : 18) : 0)
          - dist * (slot.part === 'noon' ? 0.9 : 0.5) - (o.timeUnknown === 'time' ? 6 : 0) + (a.kind === 'ort' ? shuffle(a.id, p.date) * 10 : 0) - (a.kind === 'ort' && p.shown?.has(a.id) ? 25 : 0);
        candidates.push({
          a, score, slot: `${slot.from}`,
          s: { ...rest, km: Math.round(dist), minutes: drive, start: v.from, end: v.to, open: [o.start, o.end], fixed: o.fixed, timeUnknown: o.timeUnknown, part: slot.part, ...w,
            hints: holiday(p.date) && a.kind === 'ort' && !a.own ? [...a.hints, 'Feiertag: offen?'] : a.hints },
        });
      }
    }
  }
  candidates.sort((x, y) => y.score - x.score);

  // Bestes zuerst verteilen: jede Idee einmal pro Tag, höchstens drei je Bereich, nicht dreimal dieselbe Art
  const used = new Set<string>();
  const perSlot = new Map<string, Suggestion[]>();
  const perKind = new Map<string, number>();
  const minScore = 12;
  for (const c of candidates) {
    const list = perSlot.get(c.slot) ?? [];
    const kind = c.a.kind === 'ort' ? `${c.a.category}-${c.a.setting}` : `t-${c.a.category}`;
    if (c.score < minScore || used.has(c.a.id) || list.length >= PER_PART) continue;
    if ((perKind.get(kind) ?? 0) >= (kind === 'spielen-outdoor' ? 1 : 2)) continue;
    used.add(c.a.id);
    perKind.set(kind, (perKind.get(kind) ?? 0) + 1);
    perSlot.set(c.slot, [...list, c.s]);
  }
  const more: Suggestion[] = [];
  for (const c of candidates) {
    if (more.length >= 8) break;
    if (used.has(c.a.id) || c.score < 0) continue;
    if (c.a.category === 'spielen' && c.a.setting === 'outdoor' && more.some((m) => m.category === 'spielen' && m.setting === 'outdoor')) continue;
    used.add(c.a.id);
    more.push(c.s);
  }

  const segments: Segment[] = [
    ...groupEvents(timed).map((g): Segment => ({ type: 'event', ...g, past: isPast || (isToday && g.to <= p.now.min) })),
    ...slots.map((s): Segment => ({ type: 'free', from: s.from, to: s.to, part: s.part, suggestions: perSlot.get(`${s.from}`) ?? [] })),
  ].sort((a, b) => a.from - b.from || (a.type === 'event' ? -1 : 1));

  const parts = PARTS.map((part): PartSummary => ({
    ...part, weather: partWeather(hoursIn(p.weatherHome, part.from, part.to)),
    plan: planFor(part, segments, isPast || (isToday && p.now.min >= part.to - 15)),
  }));

  return {
    date: p.date, isToday, isPast, over, holiday: holiday(p.date), parts, segments, more,
    allDay: p.events.filter((e) => e.allDay), headline: isPast ? 'Schon vorbei' : headline(parts, over),
  };
}

/** Sich überlappende Termine zu einem Block zusammenfassen */
function groupEvents(events: CalEvent[]): (Range & { events: CalEvent[] })[] {
  const out: (Range & { events: CalEvent[] })[] = [];
  for (const e of events) {
    const last = out.at(-1);
    if (last && e.start < last.to) { last.events.push(e); last.to = Math.max(last.to, e.end); }
    else out.push({ from: e.start, to: e.end, events: [e] });
  }
  return out;
}

function planFor(part: { key: PartKey; from: number; to: number }, segments: Segment[], over: boolean): PartSummary['plan'] {
  if (over) return { type: 'over', text: 'Vorbei' };
  const ev = segments.flatMap((s) => (s.type === 'event' ? s.events : []))
    .filter((e) => e.start < part.to && e.end > part.from)
    .sort((a, b) => overlap(b, part) - overlap(a, part))[0];
  if (ev) return { type: 'event', text: ev.title, id: ev.id };
  const idea = segments.flatMap((s) => (s.type === 'free' && s.part === part.key ? s.suggestions : []))[0];
  return idea ? { type: 'idea', text: idea.title, id: idea.id } : { type: 'free', text: 'Nichts geplant' };
}
const overlap = (e: CalEvent, p: Range) => Math.min(e.end, p.to) - Math.max(e.start, p.from);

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
  if (wet.length === 3) return kind === 'Schnee' ? 'Schnee den ganzen Tag' : 'Nasser Tag, drinnen ist es heute schöner';
  if (wet.length === 0) {
    if (w.some((x) => x!.gust >= 65)) return 'Trocken, aber stürmisch';
    if (Math.max(...w.map((x) => x!.temp)) <= 0) return 'Trocken und frostig, warm einpacken';
    if (sky.filter((s) => s === 'clear').length >= 2) return cold < 8 ? 'Sonnig, aber kalt' : cold >= 24 ? 'Sonnig und warm, ab nach draußen' : 'Sonne satt, ab nach draußen';
    return 'Den ganzen Tag trocken';
  }
  if (wet.length === 1) return `${cap(PART_NAME[wet[0].key])} ${kind}, sonst trocken`;
  return `Nur ${PART_NAME[dry[0].key]} trocken, sonst ${kind}`;
}

/** Samstag der Woche, zu der das Datum gehört (Sonntag zählt zum laufenden Wochenende) */
export function saturdayOf(date: string, weekday: number): string {
  return weekday === 0 ? addDays(date, -1) : addDays(date, 6 - weekday);
}
