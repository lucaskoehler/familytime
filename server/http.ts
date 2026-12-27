import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SourceState } from '../shared/types.ts';
import { demoJson } from './demo/index.ts';
import { dataDir } from './store.ts';

export const DEMO = process.env.FAMILYTIME_DEMO === '1';

interface Entry { at: number; data: unknown }
const memory = new Map<string, Entry>();
const running = new Map<string, Promise<{ data: unknown; state: SourceState }>>();

/** Wann eine Quelle zuletzt frische Daten geliefert hat (für die Info-Seite) */
export const lastUpdate = new Map<string, number>();
const note = (url: string, at: number) => { const h = new URL(url).host; lastUpdate.set(h, Math.max(at, lastUpdate.get(h) ?? 0)); };

const cacheFile = (url: string) => join(dataDir, 'cache', `${createHash('sha1').update(url).digest('hex')}.json`);

/**
 * JSON holen, im Speicher und auf Platte zwischenspeichern.
 * Antwortet die Quelle nicht, gilt der letzte Stand („stale“), höchstens maxStale alt.
 */
export async function getJson<T>(url: string, ttlMin: number, maxStaleH = 48): Promise<{ data: T; state: SourceState }> {
  if (DEMO) note(url, Date.now());
  if (DEMO) return { data: demoJson(url) as T, state: 'ok' };
  const file = cacheFile(url);
  let hit = memory.get(url);
  if (!hit && existsSync(file)) {
    try { hit = JSON.parse(readFileSync(file, 'utf8')) as Entry; memory.set(url, hit); } catch { /* defekte Datei: neu laden */ }
  }
  if (hit) note(url, hit.at);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < ttlMin * 60_000) return { data: hit.data as T, state: 'ok' };

  let job = running.get(url);
  if (!job) {
    job = (async () => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { 'user-agent': 'Familytime/0.1 (private Familien-App)' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const entry = { at: Date.now(), data };
        memory.set(url, entry);
        note(url, entry.at);
        if (memory.size > 300) memory.delete(memory.keys().next().value!);
        writeFileSync(file, JSON.stringify(entry));
        return { data, state: 'ok' as const };
      } catch (e) {
        console.error(`Abruf fehlgeschlagen: ${new URL(url).host}: ${(e as Error).message}`);
        if (hit && age < maxStaleH * 3_600_000) return { data: hit.data, state: 'stale' as const };
        throw e;
      } finally {
        running.delete(url);
      }
    })();
    running.set(url, job);
  }
  return job as Promise<{ data: T; state: SourceState }>;
}
