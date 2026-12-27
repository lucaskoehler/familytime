import { Button, Input, Label, TextField, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { CircleCheck } from 'lucide-react';
import { useState } from 'react';
import type { Settings } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { Section, Toggle } from './SettingsView.tsx';

export function CalendarSettings({ calendar: c, onSaved }: { calendar: Settings['calendar']; onSaved: (s: Settings) => void }) {
  const [edit, setEdit] = useState(false);
  const [way, setWay] = useState<'icloud' | 'ics'>(c.mode === 'ics' ? 'ics' : 'icloud');
  const [user, setUser] = useState(c.username);
  const [password, setPassword] = useState('');
  const [url, setUrl] = useState(c.icsUrls.join(' '));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (job: () => Promise<Settings>) => {
    setBusy(true); setError('');
    try { onSaved(await job()); setEdit(false); setPassword(''); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const connect = () => run(() => (way === 'icloud'
    ? api('/calendar/icloud', 'POST', { username: user, password })
    : api('/calendar/ics', 'POST', { urls: url.split(/\s+/).filter(Boolean) })));
  const pick = (u: string, on: boolean) => run(() => api('/calendar/icloud', 'PATCH', { selected: on ? [...c.selected, u] : c.selected.filter((x) => x !== u) }));
  const alert = error && <p role="alert" className="text-sm text-danger">{error}</p>;

  if (c.mode !== 'off' && !edit) {
    return (
      <Section title="Familienkalender">
        <p className="flex items-center gap-2 font-medium"><CircleCheck size={20} className="shrink-0 text-accent" aria-hidden /><span className="min-w-0 truncate">{c.mode === 'icloud' ? `Verbunden als ${c.username}` : 'Verbunden über Freigabe-Link'}</span></p>
        {c.mode === 'icloud' && c.available.map((k) => (
          <Toggle key={k.url} on={c.selected.includes(k.url)} onChange={(v) => void pick(k.url, v)}
            label={<span className="flex items-center gap-2"><span className="size-3 shrink-0 rounded-full" style={{ background: k.color ?? 'var(--muted)' }} />{k.name}</span>} />
        ))}
        {alert}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onPress={() => setEdit(true)}>Zugang ändern</Button>
          <Button size="sm" variant="ghost" isDisabled={busy} onPress={() => void run(() => api('/calendar', 'DELETE'))}>Trennen</Button>
        </div>
      </Section>
    );
  }
  return (
    <Section title="Familienkalender" hint="Familytime liest mit und trägt nur ein, was ihr selbst speichert. Bestehende Termine bleiben unverändert.">
      <ToggleButtonGroup fullWidth disallowEmptySelection selectionMode="single" aria-label="Verbindungsart" selectedKeys={[way]} onSelectionChange={(k) => { const v = [...k][0]; if (v) { setWay(v as typeof way); setError(''); } }}>
        <ToggleButton id="icloud">Apple-Account</ToggleButton><ToggleButton id="ics">Freigabe-Link</ToggleButton>
      </ToggleButtonGroup>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void connect(); }}>
        {way === 'icloud' ? (
          <>
            <p className="text-sm text-muted">Erstelle auf <a className="font-medium text-accent underline underline-offset-2" href="https://account.apple.com/account/manage" target="_blank" rel="noreferrer">account.apple.com</a> unter „Anmelden und Sicherheit“ ein app-spezifisches Passwort. Es wird verschlüsselt auf eurem Server gespeichert.</p>
            <TextField fullWidth isRequired value={user} onChange={setUser}><Label>Apple-Account (E-Mail)</Label><Input type="email" autoComplete="off" className="text-base" /></TextField>
            <TextField fullWidth isRequired value={password} onChange={setPassword}><Label>App-spezifisches Passwort</Label><Input type="password" autoComplete="off" placeholder="xxxx-xxxx-xxxx-xxxx" className="text-base" /></TextField>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">In der Kalender-App beim Familienkalender auf das Info-Symbol tippen, „Öffentlicher Kalender“ einschalten und den Link hier einfügen. Dafür braucht es kein Passwort, aber jeder mit dem Link kann mitlesen, und Eintragen geht nicht.</p>
            <TextField fullWidth isRequired value={url} onChange={setUrl}><Label>Link zum Kalender</Label><Input inputMode="url" autoComplete="off" autoCapitalize="none" placeholder="webcal://p01-caldav.icloud.com/…" className="text-base" /></TextField>
          </>
        )}
        {alert}
        <div className="flex gap-2">
          <Button type="submit" isDisabled={busy}>{busy ? 'Wird geprüft …' : 'Verbinden'}</Button>
          {edit && <Button variant="ghost" onPress={() => { setEdit(false); setError(''); }}>Abbrechen</Button>}
        </div>
      </form>
    </Section>
  );
}
