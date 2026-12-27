import ical, { type VEvent } from 'node-ical';
import { createDAVClient } from 'tsdav';
import type { CalendarInfo, CalEvent, SourceState } from '../shared/types.ts';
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

let client: { key: string; dav: Client } | null = null;
const cache = new Map<string, { at: number; data: Record<string, CalEvent[]> }>();
export function resetCalendar(): void { client = null; cache.clear(); }

export interface CalendarResult { days: Record<string, CalEvent[]>; state: SourceState; message?: string }

/** Alle Termine der Tage from … to. Monatsweise geladen, fünf Minuten gemerkt */
export async function calendarDays(from: string, to: string): Promise<CalendarResult> {
  if (DEMO) return { days: eventsFromIcs(demoCalendar, from, to, { name: 'Familie', color: '#8E5BA6', key: 'demo' }), state: 'ok' };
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

  const password = getPassword();
  if (!password || !c.username) throw new CalendarError('Für iCloud fehlt noch die Anmeldung.');
  if (client?.key !== c.username) client = { key: c.username, dav: await login(c.username, password) };
  const dav = client.dav;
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
