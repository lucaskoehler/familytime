import type { Activity, OwnPlace } from '../../shared/types.ts';
import { parseHM } from '../time.ts';
import type { ActivitySource } from './types.ts';

/** Öffnungszeit an einem Tag; genaue Datumsangaben (mit Jahr) schlagen jährliche Regeln nicht, wenn diese „geschlossen“ sagen */
export function hoursOn(p: OwnPlace, date: string): [string, string] | null {
  const hit = (p.exceptions ?? []).filter((x) => {
    const d = x.from.length === 5 ? date.slice(5) : date;
    return d >= x.from && d <= x.to;
  });
  if (hit.some((x) => x.hours === null)) return null;
  return hit[0]?.hours ?? p.hours;
}

export const ownPlaces: ActivitySource = {
  id: 'places',
  label: 'Unsere Lieblingsorte',
  description: 'Orte, die wir selbst eingetragen haben',
  async load({ settings, dates }) {
    const items = settings.places.filter((p) => p.enabled).map((p): Activity => {
      const occurrences: Activity['occurrences'] = {};
      for (const d of dates) {
        const h = hoursOn(p, d);
        if (h) occurrences[d] = [{ start: parseHM(h[0]), end: parseHM(h[1]), fixed: false }];
      }
      return {
        id: `own:${p.id}`, source: 'places', kind: 'ort', title: p.title, street: p.street, city: p.city, lat: p.lat, lon: p.lon,
        setting: p.setting, category: p.category, kidScore: 32, occurrences, description: p.note, url: p.url, price: p.price,
        hints: ['Öffnungszeiten von uns eingetragen, vor der Fahrt kurz prüfen'], own: true,
      };
    });
    return { items, state: 'ok' };
  },
};
