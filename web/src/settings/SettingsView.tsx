import { Button, Input, Label, Skeleton, Slider, Switch, TextField } from '@heroui/react';
import { ChevronLeft, ChevronRight, Info, MapPin, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import type { Settings } from '../../../shared/types.ts';
import { api, forgetPlans, type SettingsResponse } from '../api.ts';
import { CalendarSettings } from './CalendarSettings.tsx';

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-[28px] bg-surface p-5">
      <div><h2 className="text-lg font-semibold">{title}</h2>{hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}</div>
      {children}
    </section>
  );
}

export function Toggle({ label, hint, on, onChange }: { label: ReactNode; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <Switch isSelected={on} onChange={onChange} className="w-full">
      <Switch.Content className="flex w-full items-center justify-between gap-4 text-left">
        <span><span className="block font-medium">{label}</span>{hint && <span className="block text-sm font-normal text-muted">{hint}</span>}</span>
        <Switch.Control className="shrink-0"><Switch.Thumb /></Switch.Control>
      </Switch.Content>
    </Switch>
  );
}

export function SettingsView({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<SettingsResponse>('/settings').then(setData, (e: Error) => setError(e.message)); }, []);

  const apply = (settings: Settings) => { setData((d) => d && { ...d, settings }); forgetPlans(); };
  const save = async (patch: Partial<Settings>, path = '/settings') => {
    setError('');
    const before = data!.settings;
    if (path === '/settings') apply({ ...before, ...patch });
    try { apply(await api<Settings>(path, 'PATCH', patch)); } catch (e) { apply(before); setError((e as Error).message); }
  };

  const s = data?.settings;
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-2">
        <Button variant="ghost" isIconOnly aria-label="Zurück zum Kalender" onPress={onBack}><ChevronLeft size={24} aria-hidden /></Button>
        <h1 className="text-lg font-semibold">Einstellungen</h1>
      </header>
      {error && <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
      {!s && !error && <><Skeleton className="h-44 rounded-[28px]" /><Skeleton className="h-64 rounded-[28px]" /></>}
      {s && (
        <>
          <Area s={s} save={save} />
          <CalendarSettings calendar={s.calendar} onSaved={apply} />
          <Children s={s} save={save} />
          <Section title="Anzeige">
            <Toggle label="Überschneidungen ausblenden" hint="Zeigt nur Ideen, die neben euren Terminen Platz haben." on={s.hideClash} onChange={(v) => void save({ hideClash: v })} />
          </Section>
          <Section title="Woher die Ideen kommen">
            {data.sources.map((q) => <Toggle key={q.id} label={q.label} hint={q.description} on={s.sources[q.id] !== false} onChange={(v) => void save({ sources: { ...s.sources, [q.id]: v } })} />)}
            {s.sources.places !== false && s.places.map((p) => (
              <div key={p.id} className="border-l-2 border-separator pl-4">
                <Toggle label={p.title} hint={p.city} on={p.enabled} onChange={(v) => void save({ enabled: v } as never, `/places/${p.id}`)} />
              </div>
            ))}
          </Section>
          {s.hidden.length > 0 && (
            <Section title="Ausgeblendet" hint="Diese Ideen werden nicht mehr vorgeschlagen.">
              <ul className="space-y-1">
                {s.hidden.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3"><span className="min-w-0 truncate">{h.title}</span>
                    <Button size="sm" variant="ghost" onPress={() => void save({ hidden: s.hidden.filter((x) => x.id !== h.id) })}><RotateCcw size={16} aria-hidden />Einblenden</Button></li>
                ))}
              </ul>
            </Section>
          )}
          <a href="#info" className="flex items-center justify-between rounded-[28px] bg-surface px-5 py-4 font-medium"><span className="flex items-center gap-2"><Info size={20} className="text-accent" aria-hidden />Über die App und ihre Quellen</span><ChevronRight size={20} className="text-muted" aria-hidden /></a>
        </>
      )}
    </main>
  );
}

type Save = (patch: Partial<Settings>) => Promise<void>;

function Area({ s, save }: { s: Settings; save: Save }) {
  const [radius, setRadius] = useState(s.radiusKm);
  const [edit, setEdit] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ name: string; detail: string; lat: number; lon: number }[] | null>(null);
  const [error, setError] = useState('');
  const search = async () => {
    setError('');
    try { setHits(await api(`/orte?q=${encodeURIComponent(q.trim())}`)); } catch { setHits(null); setError('Die Ortssuche antwortet gerade nicht.'); }
  };
  return (
    <Section title="Umgebung">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-medium"><MapPin size={20} className="text-accent" aria-hidden />{s.home.name}</p>
        <Button size="sm" variant="secondary" onPress={() => setEdit(!edit)}>{edit ? 'Abbrechen' : 'Ort ändern'}</Button>
      </div>
      {edit && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 1) void search(); }}>
          <TextField value={q} onChange={setQ} fullWidth><Label>Neuer Ort</Label>
            <div className="flex gap-2"><Input className="flex-1 text-base" enterKeyHint="search" autoComplete="off" /><Button type="submit" isDisabled={q.trim().length < 2}>Suchen</Button></div>
          </TextField>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {hits && !hits.length && <p className="text-sm text-muted">Keinen Ort mit diesem Namen gefunden.</p>}
          {hits?.map((h) => (
            <button key={`${h.lat}${h.lon}`} type="button" className="block w-full cursor-pointer rounded-xl bg-surface-secondary px-4 py-2.5 text-left hover:bg-default" onClick={() => { void save({ home: { name: h.name, lat: h.lat, lon: h.lon } }); setEdit(false); setHits(null); setQ(''); }}>
              {h.name}<span className="block text-sm text-muted">{h.detail}</span>
            </button>
          ))}
        </form>
      )}
      <Slider value={radius} minValue={5} maxValue={75} step={5} onChange={(v) => setRadius(v as number)} onChangeEnd={(v) => void save({ radiusKm: v as number })}>
        <Label>Umkreis</Label>
        <Slider.Output>{`${radius} km`}</Slider.Output>
        <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
      </Slider>
    </Section>
  );
}

function age(birth: string): string {
  const [y, m] = birth.split('-').map(Number);
  const n = new Date();
  const months = (n.getFullYear() - y) * 12 + n.getMonth() + 1 - m;
  if (months < 0) return 'noch nicht geboren';
  if (months < 24) return `${months} ${months === 1 ? 'Monat' : 'Monate'} alt`;
  return `${Math.floor(months / 12)} Jahre alt`;
}

function Children({ s, save }: { s: Settings; save: Save }) {
  const [list, setList] = useState(s.children);
  const change = (next: string[]) => { setList(next); if (next.every((c) => /^\d{4}-\d\d$/.test(c))) void save({ children: next }); };
  return (
    <Section title="Kinder" hint={list.length ? 'Angebote, für die alle zu jung sind, fallen automatisch weg.' : 'Tragt die Geburtsmonate ein, dann passen die Ideen zum Alter. Bis dahin gilt: Kleinkind, 3 Jahre.'}>
      {list.map((c, i) => (
        <div key={i} className="flex items-end gap-2">
          <TextField className="flex-1" value={c} onChange={(v) => change(list.map((x, n) => (n === i ? v : x)))}>
            <Label>Geburtsmonat{/^\d{4}-\d\d$/.test(c) && `, ${age(c)}`}</Label><Input type="month" className="text-base" />
          </TextField>
          <Button variant="ghost" isIconOnly aria-label="Kind entfernen" onPress={() => change(list.filter((_, n) => n !== i))}><Trash2 size={18} aria-hidden /></Button>
        </div>
      ))}
      <Button variant="secondary" size="sm" onPress={() => setList([...list, ''])}><Plus size={16} aria-hidden />Kind hinzufügen</Button>
    </Section>
  );
}
