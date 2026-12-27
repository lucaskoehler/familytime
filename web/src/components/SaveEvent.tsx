import { Button, Input, Label, TextField } from '@heroui/react';
import { CalendarPlus, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import type { CalendarInfo, Suggestion } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { dayName, dayShort, hm, span } from '../format.ts';

const parse = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const LAST = 'familytime.calendar';
const stored = () => { try { return localStorage.getItem(LAST); } catch { return null; } };

/** Vorschlag für die Dauer: feste Termine wie angekündigt, sonst zwei Stunden ab dann, wenn es passt */
const times = (s: Suggestion): [number, number] => (s.fixed ? [s.open[0], Math.min(s.open[1], 1439)] : [s.start, Math.min(s.start + 120, s.end)]);

/** Aktivität in den Kalender eintragen: ein Knopf, der Uhrzeit und (bei mehreren) Kalender aufklappt */
export function SaveEvent({ idea: s, calendars, onSaved }: { idea: Suggestion; calendars: CalendarInfo[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(hm(times(s)[0]));
  const [to, setTo] = useState(hm(times(s)[1]));
  const [calendar, setCalendar] = useState(() => calendars.find((c) => c.url === stored())?.url ?? calendars[0]?.url ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  if (done) return <p role="status" tabIndex={-1} ref={(el) => el?.focus()} className="flex w-full items-center gap-2 py-2.5 font-medium outline-none"><CircleCheck size={20} className="shrink-0 text-accent" aria-hidden />{done}</p>;
  if (!calendars.length) {
    return <p className="w-full text-sm text-muted">Zum Eintragen in den Kalender braucht Familytime euren <a href="#einstellungen" className="font-medium text-accent underline underline-offset-2">Apple-Account</a>.</p>;
  }
  if (!open) return <Button size="lg" variant="secondary" fullWidth onPress={() => setOpen(true)}><CalendarPlus size={18} aria-hidden />In den Kalender</Button>;

  const save = async () => {
    const [start, end] = [parse(from), parse(to)];
    if (!(end > start)) { setError('Das Ende muss nach dem Beginn liegen.'); return; }
    setBusy(true); setError('');
    try {
      const location = [...new Set([s.place, s.street, s.city])].filter(Boolean).join(', ').slice(0, 300);
      const cal = await api<CalendarInfo>('/calendar/events', 'POST', { calendar, id: s.id, date: s.date, start, end, title: s.title.slice(0, 300), ...(location && { location }), ...(s.url && { url: s.url }) });
      try { localStorage.setItem(LAST, calendar); } catch { /* egal */ }
      setDone(`Eingetragen in „${cal.name}“, ${span(start, end)}`);
      onSaved();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <form aria-label="In den Kalender" className="w-full space-y-3 rounded-2xl bg-surface-secondary p-3.5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p className="font-semibold">{dayName(s.date)}, {dayShort(s.date)}</p>
      <div className="grid grid-cols-2 gap-3">
        <TextField fullWidth isRequired value={from} onChange={setFrom}><Label>Von</Label><Input type="time" className="text-base" /></TextField>
        <TextField fullWidth isRequired value={to} onChange={setTo}><Label>Bis</Label><Input type="time" className="text-base" /></TextField>
      </div>
      {s.timeUnknown && <p className="text-sm text-muted">{s.timeUnknown === 'time' ? 'Der Veranstalter nennt keine Uhrzeit' : 'Das Ende ist nicht angegeben'}, bitte anpassen.</p>}
      {calendars.length > 1 && (
        <label className="block text-sm font-medium">Kalender
          <select value={calendar} onChange={(e) => setCalendar(e.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-border bg-surface px-3 text-base font-normal">
            {calendars.map((c) => <option key={c.url} value={c.url}>{c.name}</option>)}
          </select>
        </label>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="lg" className="flex-1" isDisabled={busy}>{busy ? 'Wird eingetragen …' : 'Eintragen'}</Button>
        <Button size="lg" variant="ghost" onPress={() => { setOpen(false); setError(''); }}>Abbrechen</Button>
      </div>
    </form>
  );
}
