import type { Fit, HourWeather, PartWeather, Setting, Sky, SourceState } from '../shared/types.ts';
import { getJson } from './http.ts';

interface Raw {
  hourly: Record<'time', string[]> & Record<string, number[]>;
}
export type Forecast = Record<string, HourWeather[]>;

/** Orte auf ein grobes Raster (ca. 7 × 11 km) legen, damit wenige Abfragen reichen */
export const cell = (lat: number, lon: number): string => `${lat.toFixed(1)},${lon.toFixed(1)}`;

function parse(raw: Raw): Forecast {
  const h = raw.hourly;
  const out: Forecast = {};
  h.time.forEach((t, i) => {
    if (h.temperature_2m[i] == null) return;
    (out[t.slice(0, 10)] ??= []).push({
      hour: Number(t.slice(11, 13)), temp: h.temperature_2m[i], feels: h.apparent_temperature[i], rain: h.precipitation[i] ?? 0,
      prob: h.precipitation_probability[i] ?? 0, code: h.weather_code[i], wind: h.wind_speed_10m[i], gust: h.wind_gusts_10m[i] ?? 0,
      snow: h.snowfall[i] ?? 0,
    });
  });
  return out;
}

/** Vorhersage je Rasterzelle, eine gemeinsame Abfrage für alle (Open-Meteo, 16 Tage) */
export async function forecasts(cells: string[]): Promise<{ data: Map<string, Forecast>; state: SourceState }> {
  const list = [...new Set(cells)].sort();
  const data = new Map<string, Forecast>();
  let state: SourceState = 'ok';
  for (let i = 0; i < list.length; i += 40) {
    const chunk = list.slice(i, i + 40);
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${chunk.map((c) => c.split(',')[0]).join(',')}&longitude=${chunk.map((c) => c.split(',')[1]).join(',')}`
      + '&hourly=temperature_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,snowfall'
      + '&timezone=Europe%2FBerlin&forecast_days=16';
    const r = await getJson<Raw | Raw[]>(url, 60, 18);
    if (r.state === 'stale') state = 'stale';
    (Array.isArray(r.data) ? r.data : [r.data]).forEach((raw, n) => data.set(chunk[n], parse(raw)));
  }
  return { data, state };
}

export function skyOf(code: number): Sky {
  if (code >= 95) return 'thunder';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 61 && code <= 67) return 'rain';
  if (code >= 80 && code <= 82) return 'rain';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloudy';
  if (code === 1 || code === 2) return 'partly';
  return 'clear';
}

const LABEL: Record<Sky, string> = {
  clear: 'Sonnig', partly: 'Heiter', cloudy: 'Bewölkt', fog: 'Neblig', drizzle: 'Nieselregen', rain: 'Regen', snow: 'Schnee', thunder: 'Gewitter',
};

/** Stunden im Zeitraum [from, to) in Minuten */
export const hoursIn = (hours: HourWeather[] | undefined, from: number, to: number): HourWeather[] =>
  (hours ?? []).filter((h) => h.hour * 60 < to && (h.hour + 1) * 60 > from);

export function partWeather(hours: HourWeather[]): PartWeather | null {
  if (!hours.length) return null;
  const rain = hours.reduce((s, h) => s + h.rain, 0);
  const prob = Math.max(...hours.map((h) => h.prob));
  const wet = rain >= 0.2;
  // Bei Niederschlag zählt die nasseste Stunde, sonst der häufigste Himmel
  let sky: Sky;
  if (wet) {
    const w = hours.reduce((a, b) => (b.code >= 95 || (a.code < 95 && b.rain > a.rain) ? b : a));
    sky = skyOf(w.code);
    if (!['drizzle', 'rain', 'snow', 'thunder'].includes(sky)) sky = 'drizzle';
  } else {
    const count = new Map<Sky, number>();
    for (const h of hours) {
      const s = skyOf(h.code);
      const dry: Sky = ['drizzle', 'rain', 'snow'].includes(s) ? 'cloudy' : s;
      count.set(dry, (count.get(dry) ?? 0) + 1);
    }
    sky = [...count].sort((a, b) => b[1] - a[1])[0][0];
  }
  const wetHours = hours.filter((h) => h.rain >= 0.1).length;
  let label = LABEL[sky];
  if (wet && (sky === 'rain' || sky === 'snow') && wetHours <= hours.length / 2) label = sky === 'rain' ? 'Etwas Regen' : 'Etwas Schnee';
  if (!wet && prob >= 50) label = 'Schauer möglich';
  return {
    sky, label, rain: Math.round(rain * 10) / 10, prob,
    temp: Math.round(hours.reduce((s, h) => s + h.temp, 0) / hours.length),
    feels: Math.round(hours.reduce((s, h) => s + h.feels, 0) / hours.length),
    gust: Math.round(Math.max(...hours.map((h) => h.gust))),
  };
}

const deg = (n: number) => `${Math.round(n)}°`.replace('-', '−');

/** Passt das Wetter in diesem Zeitraum zur Aktivität? Schwellen sind auf Baby und Kleinkind ausgelegt. */
export function rate(hours: HourWeather[], setting: Setting, need?: 'summer'): { fit: Fit; reason: string } {
  if (!hours.length) {
    if (need === 'summer') return { fit: 'schlecht', reason: 'Nur bei Sommerwetter' };
    return { fit: 'unbekannt', reason: 'Noch keine Wettervorhersage' };
  }
  const rain = hours.reduce((s, h) => s + h.rain, 0);
  const prob = Math.max(...hours.map((h) => h.prob));
  const cold = Math.min(...hours.map((h) => h.feels));
  const warm = Math.max(...hours.map((h) => h.feels));
  const gust = Math.max(...hours.map((h) => h.gust));
  const thunder = hours.some((h) => h.code >= 95);
  const ice = hours.some((h) => [56, 57, 66, 67].includes(h.code)) || hours.reduce((s, h) => s + h.snow, 0) >= 5;

  if (need === 'summer' && (warm < 22 || rain >= 0.5 || thunder)) return { fit: 'schlecht', reason: 'Zu kühl zum Baden' };

  if (setting === 'indoor') {
    if (ice) return { fit: 'geht', reason: 'Drinnen, aber glatte Straßen möglich' };
    if (rain >= 0.5 || prob >= 60) return { fit: 'gut', reason: 'Drinnen, passt zum Regen' };
    if (cold < 5) return { fit: 'gut', reason: `Drinnen, gut bei Kälte (gefühlt ${deg(cold)})` };
    if (warm > 28) return { fit: 'gut', reason: 'Drinnen, raus aus der Hitze' };
    if (warm >= 15) return { fit: 'geht', reason: 'Drinnen, eigentlich zu schönes Wetter' };
    return { fit: 'gut', reason: 'Drinnen, bei jedem Wetter' };
  }

  if (ice) return { fit: 'schlecht', reason: 'Glätte möglich' };
  if (setting === 'unknown' && (rain >= 0.5 || prob >= 70)) return { fit: 'schlecht', reason: 'Zu nass, falls es draußen ist' };
  if (setting === 'mixed' || setting === 'unknown') {
    const where = setting === 'mixed' ? 'Drinnen und draußen' : 'Ob drinnen, ist nicht angegeben';
    if (gust >= 85) return { fit: 'schlecht', reason: 'Zu stürmisch' };
    if (rain >= 5) return { fit: 'geht', reason: `${where}, viel Regen` };
    if (rain >= 0.5 || prob >= 60) return { fit: 'geht', reason: `${where}, Regenjacken mitnehmen` };
    if (cold < 0) return { fit: 'geht', reason: `${where}, gefühlt ${deg(cold)}` };
    return { fit: setting === 'mixed' ? 'gut' : 'geht', reason: `${where}, trocken` };
  }

  if (thunder) return { fit: 'schlecht', reason: 'Gewitter' };
  if (gust >= 65) return { fit: 'schlecht', reason: 'Zu stürmisch' };
  if (rain >= 0.5 || prob >= 70) return { fit: 'schlecht', reason: 'Zu nass' };
  if (cold < -5) return { fit: 'schlecht', reason: 'Zu kalt' };
  if (warm > 33) return { fit: 'schlecht', reason: 'Zu heiß' };
  if (rain >= 0.2 || prob >= 50) return { fit: 'geht', reason: 'Draußen, kurze Schauer möglich' };
  if (cold < 2) return { fit: 'geht', reason: `Draußen und trocken, gefühlt ${deg(cold)}` };
  if (gust >= 45) return { fit: 'geht', reason: 'Draußen, trocken, aber windig' };
  if (warm > 28) return { fit: 'geht', reason: 'Draußen, Schatten suchen' };
  return { fit: 'gut', reason: `Draußen, trocken bei gefühlt ${deg((cold + warm) / 2)}` };
}
