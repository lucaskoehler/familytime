import { Button, Drawer } from '@heroui/react';
import { CalendarX2, Car, Clock, CloudSun, Euro, ExternalLink, EyeOff, Info, MapPin } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import type { CalendarInfo, Suggestion } from '../../../shared/types.ts';
import { dayLong, dayName, span, when } from '../format.ts';
import { SaveEvent } from './SaveEvent.tsx';
import { SETTING } from './Timeline.tsx';

const Row = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <li className="flex gap-3"><span className="mt-0.5 shrink-0 text-accent">{icon}</span><div className="min-w-0 whitespace-pre-line">{children}</div></li>
);
const link = 'button inline-flex flex-1';

export function IdeaDrawer({ idea, calendars, onClose, onSaved, onHide }: { idea: Suggestion | null; calendars: CalendarInfo[]; onClose: () => void; onSaved: () => void; onHide: (s: Suggestion) => Promise<void> }) {
  // Inhalt stehen lassen, während die Karte nach unten gleitet
  const [shown, setShown] = useState(idea);
  const [error, setError] = useState('');
  useEffect(() => { if (idea) { setShown(idea); setError(''); } }, [idea]);
  const s = idea ?? shown;
  const Icon = (s && SETTING[s.setting]?.icons[0]) ?? CloudSun;
  return (
    <Drawer.Backdrop isOpen={!!idea} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Drawer.Content placement="bottom">
        <Drawer.Dialog className="mx-auto max-w-xl">
          <Drawer.Handle />
          <Drawer.CloseTrigger aria-label="Schließen" />
          {s && (
            <>
              <Drawer.Header><Drawer.Heading className="pr-10 text-xl leading-tight font-semibold">{s.title}</Drawer.Heading></Drawer.Header>
              <Drawer.Body>
                <ul className="space-y-3 text-foreground">
                  <Row icon={<Icon size={20} aria-hidden />}>{s.reason}</Row>
                  <Row icon={<Clock size={20} aria-hidden />}>
                    {dayName(s.date)}, {dayLong(s.date)}<br />
                    {when(s, true).replace(/^offen/, 'Geöffnet')}
                    {!s.clash && !s.fixed && s.timeUnknown !== 'time' && <span className="block text-sm text-muted">Passt bei euch {span(s.start, s.end)}</span>}
                  </Row>
                  {s.clash && <Row icon={<CalendarX2 size={20} aria-hidden />}>Überschneidet sich mit „{s.clash.title}“{s.clash.end - s.clash.start < 1440 && `, ${span(s.clash.start, s.clash.end)}`}</Row>}
                  <Row icon={<MapPin size={20} aria-hidden />}>{[...new Set([s.place, s.street, s.city])].filter(Boolean).join(', ')}</Row>
                  {s.km >= 2 && <Row icon={<Car size={20} aria-hidden />}>Etwa {s.minutes} Minuten Fahrt ({s.km} km Luftlinie)</Row>}
                  {s.price && <Row icon={<Euro size={20} aria-hidden />}>{s.price}</Row>}
                  {s.hints.map((h) => <Row key={h} icon={<Info size={20} aria-hidden />}>{h}</Row>)}
                </ul>
                {s.description && <p className="mt-5 leading-relaxed whitespace-pre-line text-foreground">{s.description}</p>}
                {s.attribution && <p className="mt-4 text-sm text-muted">Quelle: {s.attribution}</p>}
                {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
              </Drawer.Body>
              <Drawer.Footer className="flex-wrap gap-2">
                <a className={`${link} button--secondary button--lg`} href={`https://maps.apple.com/?daddr=${s.lat},${s.lon}`} target="_blank" rel="noreferrer"><Car size={18} aria-hidden />Route</a>
                {s.url && <a className={`${link} button--secondary button--lg`} href={s.url} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden />Webseite</a>}
                <SaveEvent key={`${s.id}-${s.date}-${s.open[0]}`} idea={s} calendars={calendars} onSaved={onSaved} />
                <Button variant="ghost" fullWidth onPress={() => void onHide(s).catch((e: Error) => setError(e.message))}><EyeOff size={18} aria-hidden />Nicht mehr vorschlagen</Button>
              </Drawer.Footer>
            </>
          )}
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}
