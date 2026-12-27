import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlanResponse, Settings, Suggestion } from '../../shared/types.ts';

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, ...(body !== undefined && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
  } catch {
    throw new Error('Familytime ist nicht erreichbar. Bist du im Heimnetz oder per VPN verbunden?');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message ?? `Fehler ${res.status}`);
  return data as T;
}

export interface SettingsResponse { settings: Settings; version: string; demo: boolean; sources: { id: string; label: string; description: string }[] }

const plans = new Map<string, { at: number; data: PlanResponse }>();
export const forgetPlans = () => { plans.clear(); ahead = null; };

let ahead: { at: number; data: Suggestion[] } | null = null;
/** Ausblick für heute. undefined = lädt noch, leer = nichts gefunden oder nicht erreichbar */
export function useHighlights(plan: PlanResponse): Suggestion[] | undefined {
  const [list, setList] = useState(ahead?.data);
  useEffect(() => {
    if (ahead && Date.now() - ahead.at < 30 * 60_000) { setList(ahead.data); return; }
    let on = true;
    api<Suggestion[]>('/highlights').then((data) => { ahead = { at: Date.now(), data }; if (on) setList(data); }, () => { if (on) setList((l) => l ?? []); });
    return () => { on = false; };
  }, [plan]);
  return list;
}

const loadPlan = async (from: string, days: number) => {
  const data = await api<PlanResponse>(`/plan?from=${from}&days=${days}`);
  plans.set(`${from}/${days}`, { at: Date.now(), data });
  return data;
};

/** Tagesplan laden: gemerkte Tage sofort zeigen, im Hintergrund auffrischen, den nächsten Schritt vorladen */
export function usePlan(from: string, days: number, next: string) {
  const key = `${from}/${days}`;
  const [, redraw] = useState(0);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const keyRef = useRef(key);
  keyRef.current = key;

  const refresh = useCallback(async (force = false) => {
    const hit = plans.get(key);
    if (!force && hit && Date.now() - hit.at < 5 * 60_000) return;
    try {
      await loadPlan(from, days);
      if (keyRef.current === key) setError(null);
    } catch (e) {
      if (keyRef.current === key) setError({ key, message: (e as Error).message });
    }
    redraw((n) => n + 1);
  }, [key, from, days]);

  useEffect(() => {
    void refresh().then(() => { if (!plans.has(`${next}/${days}`)) void loadPlan(next, days).catch(() => {}); });
    const onShow = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', onShow);
    const timer = setInterval(() => void refresh(), 10 * 60_000);
    return () => { document.removeEventListener('visibilitychange', onShow); clearInterval(timer); };
  }, [refresh, next, days]);

  return { plan: plans.get(key)?.data ?? null, error: error?.key === key ? error.message : null, refresh };
}
