import { Button } from '@heroui/react';
import { CalendarDays, ChevronLeft, CloudSun, ExternalLink, Heart, type LucideIcon, MapPin, Newspaper, Ticket } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import type { Settings } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { SettingBadge } from '../components/Timeline.tsx';
import { Section } from './SettingsView.tsx';

interface Info { version: string; updated: { activities: number | null; weather: number | null; waslosin: number | null }; settings: Settings }

const stamp = (t: number | null) => (t ? `Zuletzt geholt: ${new Date(t).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} Uhr` : 'Seit dem Start noch nicht abgerufen');

function Source({ icon: Icon, title, href, link, children }: { icon: LucideIcon; title: string; href?: string; link?: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <Icon size={20} className="mt-0.5 shrink-0 text-accent" aria-hidden />
      <div className="min-w-0 space-y-1">
        <h3 className="font-semibold">{title}</h3>
        {children}
        {href && <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 py-1 text-sm font-medium text-accent underline underline-offset-2">{link}<ExternalLink size={14} aria-hidden /></a>}
      </div>
    </li>
  );
}
const Small = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>;

export function InfoView() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<Info>('/info').then(setInfo, (e: Error) => setError(e.message)); }, []);
  const s = info?.settings;
  const places = s?.places.filter((p) => p.enabled) ?? [];
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-2">
        <Button variant="ghost" isIconOnly aria-label="Zurück" onPress={() => { if (history.length > 1) history.back(); else location.hash = ''; }}><ChevronLeft size={24} aria-hidden /></Button>
        <h1 className="text-lg font-semibold">Woher die Infos kommen</h1>
      </header>
      {error && <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
      <Section title="Quellen">
        <ul className="space-y-5">
          <Source icon={Ticket} title="Kalender der Städte und Gemeinden" href="https://www.emsland.com/veranstaltungen" link="Kalender des Emsland Tourismus">
            <p>Meppen, Lingen, Haren, Haselünne, Geeste und weitere Orte tragen ihre Termine in eine gemeinsame Datenbank ein, ebenso Vereine und der Emsland Tourismus. Familytime liest deren offene Daten über destination.one.</p>
            <Small>Alle 6 Stunden neu. {info && stamp(info.updated.activities)}</Small>
          </Source>
          <Source icon={Newspaper} title="waslosin.de" href="https://www.waslosin.de/" link="Nachrichten aus dem Emsland">
            <p>Kein Kalender, sondern ein Nachrichtenportal. Familytime sucht in Überschrift und Anreißer der Rubrik „Kultur & Leben“ nach Familienterminen. Weil Tag und Uhrzeit aus dem Text gelesen sind, lohnt ein Blick in den Artikel.</p>
            <Small>Alle 6 Stunden neu. {info && stamp(info.updated.waslosin)}</Small>
          </Source>
          <Source icon={MapPin} title="Ausflugsziele" href="https://open.destination.one/" link="Offene Daten von destination.one">
            <p>Indoor-Spielplätze, Bäder, Tierparks, Spielplätze und Museen aus derselben Datenbank. Die Öffnungszeiten pflegen die Betreiber, manche Angaben sind älter. Der Stand steht bei jeder Idee.</p>
            <Small>Einmal am Tag neu. Urheber und Lizenz (CC0, CC BY oder CC BY-SA) stehen ebenfalls bei der Idee.</Small>
          </Source>
          <Source icon={CloudSun} title="Wetter" href="https://open-meteo.com/" link="Weather data by Open-Meteo.com">
            <p>Stündliche Vorhersage für 16 Tage, jeweils für den Ort der Idee. Auch die Ortssuche in den Einstellungen läuft darüber.</p>
            <Small>Jede Stunde neu, Lizenz CC BY 4.0. {info && stamp(info.updated.weather)}</Small>
          </Source>
          <Source icon={CalendarDays} title="Eure Termine">
            <p>{s?.calendar.mode === 'icloud' ? 'Direkt aus eurem iCloud-Kalender, mit app-spezifischem Passwort.' : s?.calendar.mode === 'ics' ? 'Aus dem freigegebenen Link eures Kalenders.' : 'Noch kein Kalender verbunden.'} Familytime trägt nur ein, was ihr bei einer Idee selbst speichert. Eure Termine gehen an niemanden weiter.</p>
            <Small>Alle 5 Minuten neu.</Small>
          </Source>
          {places.length > 0 && (
            <Source icon={Heart} title="Lieblingsorte">
              <p>Von Hand eingetragen, mit Zeiten von den Webseiten der Betreiber (Stand Dezember 2026):</p>
              <ul>{places.map((p) => <li key={p.id}>{p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 py-1 text-sm font-medium text-accent underline underline-offset-2">{p.title}<ExternalLink size={14} aria-hidden /></a> : p.title}</li>)}</ul>
            </Source>
          )}
        </ul>
      </Section>
      <Section title="So entstehen die Ideen">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Nur was im Umkreis liegt{s && ` (${s.radiusKm} km um ${s.home.name})`} und für kleine Kinder passt.</li>
          <li>Zuerst kommt, was samt Fahrt in eine freie Lücke im Kalender passt (8 bis 18 Uhr). Was sich mit einem Termin überschneidet, steht rötlich dahinter. In den Einstellungen lässt es sich ausblenden.</li>
          <li>Ideen für draußen fallen weg, wenn es dort zu nass, zu kalt oder zu stürmisch wird. Drinnen geht immer.</li>
          <li>Angebote mit einem Mindestalter fallen weg, wenn alle Kinder jünger sind.</li>
          <li>Von den vielen Spielplätzen erscheinen je Tag drei.</li>
        </ul>
        <ul className="space-y-2" aria-label="Bedeutung der Symbole">
          <li className="flex items-center gap-3"><SettingBadge setting="indoor" />Drinnen</li>
          <li className="flex items-center gap-3"><SettingBadge setting="outdoor" />Draußen</li>
          <li className="flex items-center gap-3"><SettingBadge setting="mixed" />Drinnen und draußen</li>
          <li className="text-sm text-muted">Ohne Symbol: Der Veranstalter hat dazu nichts angegeben.</li>
        </ul>
      </Section>
      {info && <p className="px-5 text-sm text-muted">Familytime {info.version}</p>}
    </main>
  );
}
