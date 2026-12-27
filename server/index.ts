process.env.TZ ||= 'Europe/Berlin';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { version } from '../package.json';
import type { NewEvent, PlanResponse, Settings, Suggestion } from '../shared/types.ts';
import { addEvent, CalendarError, calendarDays, listCalendars, resetCalendar, writable } from './calendar.ts';
import { DEMO, getJson, lastUpdate } from './http.ts';
import { highlights, planDay } from './planner.ts';
import { loadActivities, SOURCES } from './sources/index.ts';
import { publicSettings, saveSettings, setPassword, settings } from './store.ts';
import { addDays, now } from './time.ts';
import { cell, forecasts } from './weather.ts';

const app = Fastify({ logger: { level: 'warn' }, bodyLimit: 256 * 1024 });
// Nur JSON annehmen: fremde Webseiten können so keine Formulare an die App schicken
app.removeContentTypeParser('text/plain');

app.setErrorHandler((e: Error & { statusCode?: number }, _req, reply) => {
  if (e instanceof CalendarError) return reply.code(422).send({ message: e.message });
  const code = e.statusCode && e.statusCode < 500 ? e.statusCode : 500;
  if (code === 500) console.error(e);
  return reply.code(code).send({ message: code === 500 ? 'Da ist etwas schiefgegangen. Details stehen im Container-Log.' : e.message });
});

app.get('/health', async () => ({ status: 'ok', version }));

/** Weiter voraus ist Regen zu unsicher, um deshalb etwas wegzulassen */
const SURE_DAYS = 5;

/** Kalender, Aktivitäten und Wetter für die Tage holen */
async function gather(dates: string[]) {
  const s = settings();
  const n = now();
  const from = dates[0];
  // Ohne Angaben für Kleinkinder aussuchen
  const oldest = !s.children.length ? 3 : Math.max(0, ...s.children.map((c) => (Date.parse(`${from}T00:00:00Z`) - Date.parse(`${c}-15T00:00:00Z`)) / 31_557_600_000));
  const homeCell = cell(s.home.lat, s.home.lon);
  const [cal, act] = await Promise.all([calendarDays(from, dates.at(-1)!), loadActivities({ settings: s, dates, oldest })]);
  const relevant = act.items.filter((a) => dates.some((d) => a.occurrences[d]?.length));
  let weather: Awaited<ReturnType<typeof forecasts>> | null = null;
  try {
    weather = await forecasts([homeCell, ...relevant.map((a) => cell(a.lat, a.lon))]);
  } catch { /* Statusanzeige übernimmt */ }
  const plan = (date: string, shown?: Set<string>, sure = true) => planDay({
    date, now: n, events: cal.days[date] ?? [], activities: relevant, home: s.home, shown,
    weatherHome: weather?.data.get(homeCell)?.[date],
    weatherAt: (a) => (sure ? weather?.data.get(cell(a.lat, a.lon))?.[date] : undefined),
  });
  return { cal, act, weather, plan };
}

const DATE = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } as const;

app.get<{ Querystring: { from: string; days: number } }>('/api/plan', {
  schema: { querystring: { type: 'object', required: ['from'], properties: { from: DATE, days: { type: 'integer', minimum: 1, maximum: 7, default: 1 } } } },
}, async (req, reply): Promise<PlanResponse> => {
  const s = settings();
  const n = now();
  const { from, days } = req.query;
  if (Number.isNaN(Date.parse(from)) || from < addDays(n.date, -1) || from > addDays(n.date, 366)) {
    return reply.code(400).send({ message: 'Dieser Tag liegt außerhalb des Kalenders.' }) as never;
  }
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const { cal, act, weather, plan } = await gather(dates);

  const shown = new Set<string>();
  reply.header('cache-control', 'no-store');
  return {
    today: n.date, place: s.home.name, radiusKm: s.radiusKm, hideClash: s.hideClash,
    status: { calendar: cal.state, calendarMessage: cal.message, weather: weather?.state ?? 'error', activities: act.state },
    writable: writable(),
    days: dates.map((date) => {
      const day = plan(date, shown);
      day.ideas.forEach((x) => { if (x.top) shown.add(x.id); });
      return day;
    }),
  };
});

/** Ausblick auf die nächsten zwei Wochen, für die Tagesansicht von heute */
app.get('/api/highlights', async (_req, reply): Promise<Suggestion[]> => {
  const { date } = now();
  const dates = Array.from({ length: 15 }, (_, i) => addDays(date, i));
  const { act, plan } = await gather(dates);
  const days = dates.slice(1).map((d) => plan(d, undefined, d <= addDays(date, SURE_DAYS)));
  // Was es heute schon gibt, steht bereits in der Tagesliste
  const today = new Set(act.items.filter((a) => a.occurrences[date]?.length).map((a) => a.id));
  reply.header('cache-control', 'no-store');
  return highlights(days, today);
});

app.get('/api/settings', async () => ({
  settings: publicSettings(), version, demo: DEMO,
  sources: SOURCES.map(({ id, label, description }) => ({ id, label, description })),
}));

app.get('/api/info', async () => ({
  version,
  updated: { activities: lastUpdate.get('meta.et4.de') ?? null, weather: lastUpdate.get('api.open-meteo.com') ?? null, waslosin: lastUpdate.get('www.waslosin.de') ?? null },
  settings: publicSettings(),
}));

app.patch<{ Body: Partial<Settings> }>('/api/settings', {
  schema: {
    body: {
      type: 'object', additionalProperties: false,
      properties: {
        home: {
          type: 'object', required: ['name', 'lat', 'lon'], additionalProperties: false,
          properties: { name: { type: 'string', minLength: 1, maxLength: 80 }, lat: { type: 'number', minimum: -90, maximum: 90 }, lon: { type: 'number', minimum: -180, maximum: 180 } },
        },
        radiusKm: { type: 'integer', minimum: 5, maximum: 100 },
        hideClash: { type: 'boolean' },
        children: { type: 'array', maxItems: 10, items: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' } },
        sources: { type: 'object', additionalProperties: { type: 'boolean' } },
        hidden: { type: 'array', maxItems: 1000, items: { type: 'object', required: ['id', 'title'], additionalProperties: false, properties: { id: { type: 'string' }, title: { type: 'string' } } } },
      },
    },
  },
}, async (req) => {
  saveSettings(req.body);
  return publicSettings();
});

app.patch<{ Params: { id: string }; Body: { enabled: boolean } }>('/api/places/:id', {
  schema: { body: { type: 'object', required: ['enabled'], properties: { enabled: { type: 'boolean' } } } },
}, async (req) => {
  saveSettings({ places: settings().places.map((p) => (p.id === req.params.id ? { ...p, enabled: req.body.enabled } : p)) });
  return publicSettings();
});

app.post<{ Body: { username: string; password: string } }>('/api/calendar/icloud', {
  schema: { body: { type: 'object', required: ['username', 'password'], properties: { username: { type: 'string', minLength: 3 }, password: { type: 'string', minLength: 1 } } } },
}, async (req) => {
  const username = req.body.username.trim();
  const available = await listCalendars(username, req.body.password.trim());
  if (!available.length) throw new CalendarError('Anmeldung klappt, aber es gibt dort keinen Kalender.');
  setPassword(req.body.password.trim());
  const before = settings().calendar.selected.filter((u) => available.some((a) => a.url === u));
  saveSettings({ calendar: { ...settings().calendar, mode: 'icloud', username, available, selected: before.length ? before : available.map((a) => a.url) } });
  resetCalendar();
  return publicSettings();
});

app.patch<{ Body: { selected: string[] } }>('/api/calendar/icloud', {
  schema: { body: { type: 'object', required: ['selected'], properties: { selected: { type: 'array', items: { type: 'string' } } } } },
}, async (req) => {
  const c = settings().calendar;
  saveSettings({ calendar: { ...c, selected: c.available.map((a) => a.url).filter((u) => req.body.selected.includes(u)) } });
  resetCalendar();
  return publicSettings();
});

app.post<{ Body: { urls: string[] } }>('/api/calendar/ics', {
  schema: { body: { type: 'object', required: ['urls'], properties: { urls: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', pattern: '^(webcals?|https)://[^\\s]+$' } } } } },
}, async (req) => {
  const before = settings().calendar;
  saveSettings({ calendar: { ...before, mode: 'ics', icsUrls: req.body.urls } });
  resetCalendar();
  const today = now().date;
  const test = await calendarDays(today, today);
  if (test.state === 'error') {
    saveSettings({ calendar: before });
    resetCalendar();
    throw new CalendarError(test.message ?? 'Der Link lässt sich nicht lesen.');
  }
  setPassword(null);
  return publicSettings();
});

app.post<{ Body: NewEvent }>('/api/calendar/events', {
  schema: {
    body: {
      type: 'object', required: ['calendar', 'id', 'date', 'start', 'end', 'title'], additionalProperties: false,
      properties: {
        calendar: { type: 'string', maxLength: 500 }, id: { type: 'string', maxLength: 200 }, date: DATE,
        start: { type: 'integer', minimum: 0, maximum: 1439 }, end: { type: 'integer', minimum: 1, maximum: 1440 },
        title: { type: 'string', minLength: 1, maxLength: 300 }, location: { type: 'string', maxLength: 300 }, url: { type: 'string', maxLength: 1000, pattern: '^https?://[^\\s]+$' },
      },
    },
  },
}, async (req) => {
  if (req.body.end <= req.body.start) throw new CalendarError('Das Ende muss nach dem Beginn liegen.');
  if (Number.isNaN(Date.parse(req.body.date))) throw new CalendarError('Dieses Datum gibt es nicht.');
  return addEvent(req.body);
});

app.delete('/api/calendar', async () => {
  setPassword(null);
  saveSettings({ calendar: { mode: 'off', username: '', icsUrls: [], available: [], selected: [] } });
  resetCalendar();
  return publicSettings();
});

app.get<{ Querystring: { q: string } }>('/api/orte', {
  schema: { querystring: { type: 'object', required: ['q'], properties: { q: { type: 'string', minLength: 2, maxLength: 80 } } } },
}, async (req) => {
  const { data } = await getJson<{ results?: { name: string; admin1?: string; admin3?: string; country_code: string; latitude: number; longitude: number }[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?count=6&language=de&name=${encodeURIComponent(req.query.q)}`, 60 * 24 * 30);
  return (data.results ?? []).map((r) => ({ name: r.name, detail: [r.admin3, r.admin1, r.country_code].filter((x) => x && x !== r.name).join(', '), lat: r.latitude, lon: r.longitude }));
});

const web = [join(dirname(fileURLToPath(import.meta.url)), 'web'), join(process.cwd(), 'dist/web')].find(existsSync);
if (web) {
  await app.register(fastifyStatic, {
    root: web,
    setHeaders: (res, path) => { res.header('cache-control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'); },
  });
  app.setNotFoundHandler((req, reply) => (req.method === 'GET' && !req.url.startsWith('/api/') ? reply.sendFile('index.html') : reply.code(404).send({ message: 'Nicht gefunden' })));
}

await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 8080) });
console.log(`Familytime ${version} läuft auf Port ${process.env.PORT ?? 8080}${DEMO ? ' (Demo-Daten)' : ''}`);
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => void app.close().then(() => process.exit(0)));
