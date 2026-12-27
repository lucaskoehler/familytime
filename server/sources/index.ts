import type { Activity, SourceState } from '../../shared/types.ts';
import { km } from '../geo.ts';
import { events, pois } from './destinationOne.ts';
import { ownPlaces } from './ownPlaces.ts';
import type { ActivitySource, SourceContext } from './types.ts';
import { waslosin } from './waslosin.ts';

/** Hier neue Quellen eintragen. Reihenfolge = Vorrang bei doppelten Terminen */
export const SOURCES: ActivitySource[] = [events, waslosin, pois, ownPlaces];

const COMMON = /^(weihnachtsmarkt|wochenmarkt|meppen(er)?|lingen(er)?|haren(er)?|haselünne|theater|kinder|familie|musical|präsentiert|traditionell(e|er|es|en)?)$/;
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-zäöüß]+/).filter((w) => w.length >= 5 && !COMMON.test(w)));
const town = (a: Activity) => a.city?.replace(/ \(.*/, '');

/** Derselbe Termin aus zwei Quellen: gleicher Ort, gleicher Tag und ein gemeinsames markantes Wort im Titel */
export function dropDoubles(list: Activity[]): Activity[] {
  const out: Activity[] = [];
  for (const a of list) {
    if (a.source === 'waslosin') {
      const w = words(a.title);
      const twin = out.find((b) => b.kind === 'termin' && b.source !== 'waslosin' && town(b) === town(a)
        && Object.keys(a.occurrences).some((d) => b.occurrences[d]) && [...words(b.title)].some((x) => w.has(x)));
      if (twin) { twin.url ??= a.url; continue; }
    }
    out.push(a);
  }
  return out;
}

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
  const near = items.filter((a) => km(ctx.settings.home, a) <= ctx.settings.radiusKm * (a.own ? 1.25 : 1));
  // Eigene Einträge ersetzen gleichnamige aus den offenen Daten
  const own = near.filter((a) => a.own).map((a) => a.title.toLowerCase().split(' ')[0]);
  return { items: dropDoubles(near).filter((a) => !hidden.has(a.id) && (a.own || !own.some((n) => a.title.toLowerCase().includes(n)))), state };
}
