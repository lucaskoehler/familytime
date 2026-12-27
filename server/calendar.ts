import { createHash } from 'node:crypto';
import ical, { type VEvent } from 'node-ical';
import { createDAVClient } from 'tsdav';
import type { CalendarInfo, CalEvent, NewEvent, SourceState } from '../shared/types.ts';
import { demoCalendar } from './demo/index.ts';
import { DEMO } from './http.ts';
import { getPassword, settings } from './store.ts';
import { addDays, local, midnight } from './time.ts';

const SERVER = process.env.CALDAV_URL ?? 'https://caldav.icloud.com';

/** Meldung, die in der Oberfläche verständlich ist */
export class CalendarError extends Error {}

async function login(username: string, password: string) {
  try {
    return await createDAVClient({ serverUrl: SERVER, credentials: { username, password }, authMethod: 'Basic', defaultAccountType: 'caldav' });
  } catch (e) {
    const m = (e as Error).message;
    console.error('CalDAV-Anmeldung:', m);
    throw new CalendarError(/401|403|credential|unauthori|homeUrl|principal/i.test(m)
      ? 'iCloud hat die Anmeldung abgelehnt. Prüfe Apple-Account und appspezifisches Passwort.'
      : 'iCloud ist gerade nicht erreichbar.');
  }
}
type Client = Awaited<ReturnType<typeof login>>;

export async function listCalendars(username: string, password: string): Promise<CalendarInfo[]> {
  const client = await login(username, password);
  const list = await client.fetchCalendars();
  return list.filter((c) => !c.components || c.components.includes('VEVENT')).map((c) => ({
    url: c.url,
    name: typeof c.displayName === 'string' && c.displayName ? c.displayName : 'Kalender',
    color: c.calendarColor?.match(/^#[0-9a-f]{6}/i)?.[0],
  }));
}

/** ICS-Text in Termine je Tag umrechnen, Serientermine eingeschlossen */
export function eventsFromIcs(ics: string, from: string, to: string, cal: { name?: string; color?: string; key: string }): Record<string, CalEvent[]> {
  const out: Record<string, CalEvent[]> = {};
  const range = { from: midnight(addDays(from, -1)), to: midnight(addDays(to, 1)) };
  for (const v of Object.values(ical.sync.parseICS(ics))) {
    if (!v || v.type !== 'VEVENT' || !(v as VEvent).start) continue;
    const ev = v as VEvent;
    if (ev.status === 'CANCELLED') continue;
    let list: { start: Date; end: Date; event: VEvent; isFullDay: boolean }[];
    try {
      list = ical.expandRecurringEvent(ev, { ...range, expandOngoing: true });
    } catch (e) {
      console.error('Termin übersprungen:', (e as Error).message);
      continue;
    }
    for (const i of list) {
      if (i.event.status === 'CANCELLED') continue;
      const s = local(i.start), e = local(i.end);
      const title = plain(i.event.summary) || 'Termin';
      const id = `${cal.key}:${ev.uid}:${i.start.toISOString()}`;
      const common = { id, title, location: plain(i.event.location) || undefined, color: cal.color, calendar: cal.name, busy: i.event.transparency !== 'TRANSPARENT' };
      for (let d = s.date, n = 0; d <= e.date && n < 400; d = addDays(d, 1), n++) {
        if (d < from || d > to) continue;
        const start = d === s.date ? s.min : 0;
        const end = d === e.date ? e.min : 24 * 60;
        if (d !== s.date && end === 0) continue; // endet genau um Mitternacht
        const whole = i.isFullDay || (start === 0 && end === 24 * 60);
        (out[d] ??= []).push({ ...common, id: `${id}:${d}`, start, end, allDay: whole });
      }
    }
  }
  return out;
}
const plain = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' && 'val' in v ? String((v as { val: unknown }).val) : '').trim();

const DEMO_CAL: CalendarInfo = { url: 'demo', name: 'Familie', color: '#8E5BA6' };
const demoAdded = new Map<string, string>();

/** Kalender, in die eingetragen werden kann: die ausgewählten aus iCloud. Freigabe-Links sind nur zum Lesen. */
export function writable(): CalendarInfo[] {
  if (DEMO) return [DEMO_CAL];
  const c = settings().calendar;
  return c.mode === 'icloud' ? c.available.filter((x) => c.selected.includes(x.url)) : [];
}

const ZONE = ['BEGIN:VTIMEZONE', 'TZID:Europe/Berlin',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'];
const esc = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n|\r/g, '\\n');
/** Zeilen dürfen höchstens 75 Byte lang sein */
const fold = (line: string) => {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 74) { out.push(cur); cur = ' '; }
    cur += ch;
  }
  return [...out, cur].join('\r\n');
};

export function toIcs(e: NewEvent, stamp = new Date()): { uid: string; ics: string } {
  // Dieselbe Aktivität zur selben Zeit bekommt dieselbe Kennung, so entsteht nichts doppelt
  const uid = `familytime-${createHash('sha1').update(`${e.id}|${e.date}|${e.start}`).digest('hex').slice(0, 24)}`;
  const at = (min: number) => `${(min >= 1440 ? addDays(e.date, 1) : e.date).replaceAll('-', '')}T${String(Math.floor(min / 60) % 24).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Familytime//DE', 'CALSCALE:GREGORIAN', ...ZONE, 'BEGIN:VEVENT', `UID:${uid}`,
    `DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;TZID=Europe/Berlin:${at(e.start)}`, `DTEND;TZID=Europe/Berlin:${at(e.end)}`,
    `SUMMARY:${esc(e.title)}`, ...(e.location ? [`LOCATION:${esc(e.location)}`] : []), ...(e.url ? [`URL:${e.url.replace(/\s/g, '')}`] : []), 'END:VEVENT', 'END:VCALENDAR'];
  return { uid, ics: `${lines.map(fold).join('\r\n')}\r\n` };
}

/** Trägt einen neuen Termin ein. Bestehende Termine fasst Familytime nie an. */
export async function addEvent(e: NewEvent): Promise<CalendarInfo> {
  const cal = writable().find((c) => c.url === e.calendar);
  if (!cal) throw new CalendarError('In diesen Kalender kann Familytime nicht eintragen.');
  const { uid, ics } = toIcs(e);
  const twice = 'Das steht schon im Kalender.';
  if (DEMO) {
    if (demoAdded.has(uid)) throw new CalendarError(twice);
    demoAdded.set(uid, ics);
    return cal;
  }
  const res = await connect().then((dav) => dav.createCalendarObject({ calendar: { url: cal.url }, filename: `${uid}.ics`, iCalString: ics })).catch((x: unknown) => {
    client = null;
    if (x instanceof CalendarError) throw x;
    console.error('Eintragen:', (x as Error).message);
    throw new CalendarError('iCloud ist gerade nicht erreichbar. Es wurde nichts eingetragen.');
  });
  if (res.status === 412) throw new CalendarError(twice);
  if (!res.ok) {
    console.error('Eintragen: HTTP', res.status);
    throw new CalendarError(res.status === 403 ? `„${cal.name}“ lässt sich nur lesen.` : 'iCloud hat den Termin nicht angenommen.');
  }
  // Gleich zeigen, auch wenn iCloud den Termin erst Sekunden später ausliefert
  const hit = cache.get(e.date.slice(0, 7));
  if (hit) for (const [d, l] of Object.entries(eventsFromIcs(ics, e.date, e.date, { ...cal, key: cal.url }))) (hit.data[d] ??= []).push(...l);
  return cal;
}

async function connect(): Promise<Client> {
  const { username } = settings().calendar;
  const password = getPassword();
  if (!password || !username) throw new CalendarError('Für iCloud fehlt noch die Anmeldung.');
  if (client?.key !== username) client = { key: username, dav: await login(username, password) };
  return client.dav;
}

let client: { key: string; dav: Client } | null = null;
const cache = new Map<string, { at: number; data: Record<string, CalEvent[]> }>();
export function resetCalendar(): void { client = null; cache.clear(); }

export interface CalendarResult { days: Record<string, CalEvent[]>; state: SourceState; message?: string }

/** Alle Termine der Tage from … to. Monatsweise geladen, fünf Minuten gemerkt */
export async function calendarDays(from: string, to: string): Promise<CalendarResult> {
  if (DEMO) {
    const days: Record<string, CalEvent[]> = {};
    for (const ics of [demoCalendar, ...demoAdded.values()]) for (const [d, l] of Object.entries(eventsFromIcs(ics, from, to, { ...DEMO_CAL, key: 'demo' }))) (days[d] ??= []).push(...l);
    return { days, state: 'ok' };
  }
  if (settings().calendar.mode === 'off') return { days: {}, state: 'off' };
  const days: Record<string, CalEvent[]> = {};
  let state: SourceState = 'ok';
  let message: string | undefined;
  for (const month of new Set([from.slice(0, 7), to.slice(0, 7)])) {
    const hit = cache.get(month);
    if (hit && Date.now() - hit.at < 5 * 60_000) { Object.assign(days, hit.data); continue; }
    try {
      const data = await loadMonth(month);
      cache.set(month, { at: Date.now(), data });
      Object.assign(days, data);
    } catch (e) {
      client = null;
      console.error('Kalender:', (e as Error).message);
      message = e instanceof CalendarError ? e.message : 'Der Kalender antwortet gerade nicht.';
      if (hit) { Object.assign(days, hit.data); state = 'stale'; } else state = 'error';
    }
  }
  return { days, state, message };
}

async function loadMonth(month: string): Promise<Record<string, CalEvent[]>> {
  const c = settings().calendar;
  const from = `${month}-01`;
  const to = addDays(addDays(from, 32).slice(0, 7) + '-01', -1);
  const out: Record<string, CalEvent[]> = {};
  const add = (d: Record<string, CalEvent[]>) => { for (const [k, v] of Object.entries(d)) (out[k] ??= []).push(...v); };

  if (c.mode === 'ics') {
    await Promise.all(c.icsUrls.map(async (u, n) => {
      const res = await fetch(u.replace(/^webcals?:/i, 'https:'), { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new CalendarError('Der freigegebene Kalender-Link liefert keine Termine mehr.');
      const text = await res.text();
      if (!text.includes('BEGIN:VCALENDAR')) throw new CalendarError('Hinter dem Link steckt kein Kalender.');
      add(eventsFromIcs(text, from, to, { key: `ics${n}`, name: text.match(/^X-WR-CALNAME:(.+)$/m)?.[1].trim() }));
    }));
    return out;
  }

  const dav = await connect();
  const picked = c.available.filter((x) => c.selected.includes(x.url));
  await Promise.all(picked.map(async (cal) => {
    const objects = await dav.fetchCalendarObjects({
      calendar: { url: cal.url },
      timeRange: { start: midnight(addDays(from, -1)).toISOString(), end: midnight(addDays(to, 2)).toISOString() },
    });
    for (const o of objects) if (typeof o.data === 'string') add(eventsFromIcs(o.data, from, to, { ...cal, key: cal.url }));
  }));
  return out;
}
