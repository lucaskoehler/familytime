import type { Activity, SourceState } from '../../shared/types.ts';
import { km } from '../geo.ts';
import { events, pois } from './destinationOne.ts';
import { ownPlaces } from './ownPlaces.ts';
import type { ActivitySource, SourceContext } from './types.ts';

/** Hier neue Quellen eintragen */
export const SOURCES: ActivitySource[] = [events, pois, ownPlaces];

export async function loadActivities(ctx: SourceContext): Promise<{ items: Activity[]; state: SourceState }> {
  const active = SOURCES.filter((s) => ctx.settings.sources[s.id] !== false);
  const results = await Promise.allSettled(active.map((s) => s.load(ctx)));
  const items: Activity[] = [];
  let state: SourceState = active.length ? 'ok' : 'off';
  const hidden = new Set(ctx.settings.hidden.map((h) => h.id));
  for (const r of results) {
    if (r.status === 'rejected') { state = 'error'; continue; }
    if (r.value.state === 'stale' && state === 'ok') state = 'stale';
    items.push(...r.value.items);
  }
  // Eigene Orte dürfen etwas außerhalb liegen (z. B. Emsflower)
  const near = items.filter((a) => !hidden.has(a.id) && km(ctx.settings.home, a) <= ctx.settings.radiusKm * (a.own ? 1.25 : 1));
  // Eigene Einträge ersetzen gleichnamige aus den offenen Daten
  const own = near.filter((a) => a.own).map((a) => a.title.toLowerCase().split(' ')[0]);
  return { items: near.filter((a) => a.own || !own.some((n) => a.title.toLowerCase().includes(n))), state };
}
