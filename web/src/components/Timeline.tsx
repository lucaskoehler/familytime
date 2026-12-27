import { Button, Switch } from '@heroui/react';
import { CalendarX2, House, type LucideIcon, Trees } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CalEvent, DayPlan, Suggestion } from '../../../shared/types.ts';
import { dayShort, dayWeek, hm, isAnytime, span, when, where } from '../format.ts';

type Open = (s: Suggestion) => void;

/** Drinnen blau, draußen grün, beides gelb. Ist es nicht angegeben, bleibt der Platz leer. */
export const SETTING: Record<Suggestion['setting'], { label: string; icons: LucideIcon[]; tone: string } | null> = {
  indoor: { label: 'Drinnen', icons: [House], tone: 'bg-[#e2e6f6] text-[#3d4b95]' },
  outdoor: { label: 'Draußen', icons: [Trees], tone: 'bg-[#dcefdc] text-[#23652f]' },
  mixed: { label: 'Drinnen und draußen', icons: [House, Trees], tone: 'bg-[#faedc8] text-[#76520a]' },
  unknown: null,
};

export function SettingBadge({ setting, small = false }: { setting: Suggestion['setting']; small?: boolean }) {
  const x = SETTING[setting];
  if (!x) return null;
  return (
    <span role="img" aria-label={x.label} title={x.label} className={`inline-flex shrink-0 items-center gap-1 rounded-full ${small ? 'h-6 px-1.5' : 'h-8 px-2'} ${x.tone}`}>
      {x.icons.map((Icon, i) => <Icon key={i} size={small ? 14 : 17} aria-hidden />)}
    </span>
  );
}

/** Alle Termine des Tages, je eine Zeile: Titel links, Uhrzeit rechts */
export function EventList({ events, narrow = false }: { events: CalEvent[]; narrow?: boolean }) {
  if (!events.length) return null;
  return (
    <ul className="space-y-1.5" aria-label="Termine">
      {events.map((e) => (
        <li key={e.id} className={`flex items-center rounded-xl bg-foreground text-background ${e.past ? 'opacity-55' : ''} ${narrow ? 'min-h-9 gap-2 px-2 text-sm' : 'min-h-11 gap-3 px-3'}`}>
          <span className={`w-1 shrink-0 rounded-full ${narrow ? 'h-5' : 'h-6'}`} style={{ background: e.color ?? 'var(--background)' }} aria-hidden />
          <span title={e.title} className="min-w-0 flex-1 truncate font-semibold">{e.title}</span>
          {e.allDay
            ? !narrow && <span className="shrink-0 text-sm opacity-80">Ganztägig</span>
            : <span className="shrink-0 text-sm tabular-nums opacity-80">{narrow ? hm(e.start) : span(e.start, e.end)}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Zeitspalte: Beginn groß, Ende klein darunter */
function Time({ s }: { s: Suggestion }) {
  if (isAnytime(s)) return <span className="w-13 shrink-0 pt-0.5 text-sm leading-snug text-muted">{s.timeUnknown === 'time' ? 'Uhrzeit offen' : 'Immer'}</span>;
  return (
    <span className="w-13 shrink-0 tabular-nums">
      <span className={`block leading-snug font-semibold ${s.clash ? 'text-muted' : ''}`}>{hm(s.open[0])}</span>
      {!s.timeUnknown && <span className="block text-sm leading-snug text-muted"><span className="sr-only">bis </span>{hm(s.open[1])}</span>}
    </span>
  );
}

/** Datumsspalte im Ausblick */
const DateCol = ({ s }: { s: Suggestion }) => (
  <time dateTime={s.date} className="w-13 shrink-0">
    <span className="block leading-snug font-semibold">{dayWeek(s.date)}</span>
    <span className="block text-sm leading-snug text-muted tabular-nums">{dayShort(s.date)}</span>
  </time>
);

/** Steht einmal vor allem, was sich mit einem Termin überschneidet */
const Clash = ({ narrow }: { narrow: boolean }) => (
  <p className={`flex items-start gap-2 border-b border-(--clash-line) bg-(--clash-head) text-sm leading-snug font-medium text-(--clash-text) ${narrow ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}>
    <CalendarX2 size={16} className="mt-px shrink-0" aria-hidden />Überschneidet sich mit euren Terminen
  </p>
);

export function IdeaRows({ items, narrow = false, ahead = false, onOpen }: { items: Suggestion[]; narrow?: boolean; ahead?: boolean; onOpen: Open }) {
  return (
    <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface">
      {items.map((s, i) => (
        <li key={`${s.id}-${s.date}-${s.open[0]}`} className={s.clash ? 'border-(--clash-line)! bg-(--clash)' : ''}>
          {!ahead && s.clash && !items[i - 1]?.clash && <Clash narrow={narrow} />}
          <button type="button" onClick={() => onOpen(s)}
            className={`flex w-full cursor-pointer text-left ${s.clash ? 'hover:bg-(--clash-head)' : 'hover:bg-surface-secondary'} focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${narrow ? 'px-3 py-2.5' : 'min-h-14 items-start gap-3 px-3.5 py-3'}`}>
            {!narrow && (ahead ? <DateCol s={s} /> : <Time s={s} />)}
            <span className="block min-w-0 flex-1">
              <span lang="de" className={`block leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere] ${s.clash ? 'text-muted' : ''} ${narrow ? 'line-clamp-3 text-sm' : 'line-clamp-2'}`}>{s.title}</span>
              <span className="mt-0.5 flex items-end justify-between gap-1 text-sm leading-snug text-muted">
                <span>{narrow ? <><span className="whitespace-nowrap">{when(s).replace(/^offen /, '')}</span><br />{where(s)}</> : ahead ? `${when(s)}, ${where(s)}` : where(s)}</span>
                {narrow && <SettingBadge setting={s.setting} small />}
              </span>
              {ahead && s.clash && <span className="mt-1 flex items-start gap-1.5 text-sm leading-snug text-(--clash-text)"><CalendarX2 size={15} className="mt-px shrink-0" aria-hidden />Überschneidet sich</span>}
            </span>
            {!narrow && <span className="self-center"><SettingBadge setting={s.setting} /></span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Keine einzige Idee: sagen, was hilft */
function NoIdeas({ narrow = false, hidden }: { narrow?: boolean; hidden: boolean }) {
  if (hidden) return <p className={`rounded-2xl border border-dashed border-border text-sm ${narrow ? 'p-3' : 'px-4 py-3.5'}`}>Alles, was offen hat, überschneidet sich mit euren Terminen.</p>;
  return (
    <p className={`rounded-2xl border border-dashed border-border text-sm ${narrow ? 'p-3' : 'px-4 py-3.5'}`}>
      Zum Wetter passt gerade nichts, das offen hat. <a href="#einstellungen" className="font-semibold text-accent underline underline-offset-2">Umkreis vergrößern</a>
    </p>
  );
}

/** Filter für alles, was mit einem Termin kollidiert. Gilt für Tag und Wochenende, gemerkt je Gerät. */
export function ClashFilter({ on, count, onChange }: { on: boolean; count: number; onChange: (v: boolean) => void }) {
  return (
    <Switch isSelected={on} onChange={onChange} className="-mt-2.5 mb-2.5 w-full">
      <Switch.Content className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-sm">
        <span>Überschneidungen ausblenden{count > 0 && <span className="text-muted"> ({count})</span>}</span>
        <Switch.Control className={`shrink-0 ${on ? '' : 'bg-[#a9babd]!'}`}><Switch.Thumb /></Switch.Control>
      </Switch.Content>
    </Switch>
  );
}

const visible = (ideas: Suggestion[], hideClash: boolean) => (hideClash ? ideas.filter((s) => !s.clash) : ideas);

/** Erst das Besondere, dann was immer geht. Die Reihenfolge darin kommt vom Server. */
const groups = (items: Suggestion[], special: string) => [
  { title: special, items: items.filter((s) => s.special) },
  { title: 'Geht immer wieder', items: items.filter((s) => !s.special) },
].filter((g) => g.items.length);

/** Tagesansicht: alles, was geht */
export function IdeaList({ day, hideClash, onOpen, ahead }: { day: DayPlan; hideClash: boolean; onOpen: Open; ahead?: ReactNode }) {
  if (day.over) return <>{day.isToday && <p className="text-sm text-muted">Für heute ist es zu spät.</p>}{ahead}</>;
  const list = groups(visible(day.ideas, hideClash), day.isToday ? 'Besonderes heute' : 'Besonderes an diesem Tag');
  const special = list.filter((g) => g.items[0].special);
  const rest = list.filter((g) => !g.items[0].special);
  const show = (g: (typeof list)[number]) => (
    <section key={g.title}>
      <h2 className="mb-1.5 text-sm font-semibold">{g.title}</h2>
      <IdeaRows items={g.items} onOpen={onOpen} />
    </section>
  );
  return <>{!list.length && <NoIdeas hidden={day.ideas.length > 0} />}{special.map(show)}{ahead}{rest.map(show)}</>;
}

/** Wochenende: Termine, dann eine Auswahl je Tag. Beide Listen beginnen auf derselben Höhe. */
export function WeekendGrid({ days, hideClash, filter, onOpen, onDay }: { days: DayPlan[]; hideClash: boolean; filter: ReactNode; onOpen: Open; onDay: (date: string) => void }) {
  return (
    <div className="space-y-4">
      {days.some((d) => d.events.length) && (
        <div className="grid grid-cols-2 gap-3 sm:gap-5">{days.map((d) => <div key={d.date} className="min-w-0"><EventList events={d.events} narrow /></div>)}</div>
      )}
      {filter}
      <div className="grid grid-cols-2 items-start gap-3 sm:gap-5">
        {days.map((d) => {
          const ideas = visible(d.ideas, hideClash);
          const top = ideas.filter((s) => s.top);
          const count = new Set(ideas.map((s) => s.id)).size;
          return (
            <div key={d.date} className="min-w-0">
              <div className="space-y-3">
                {groups(top, 'Besonderes').map((g) => <section key={g.title}><h3 className="mb-1.5 text-sm font-semibold">{g.title}</h3><IdeaRows items={g.items} narrow onOpen={onOpen} /></section>)}
              </div>
              {count > new Set(top.map((s) => s.id)).size && <Button variant="ghost" size="lg" fullWidth className="mt-1 px-2" onPress={() => onDay(d.date)}>Alle {count} zeigen</Button>}
              {!top.length && !d.isPast && (d.over ? <p className="text-sm text-muted">Für heute ist es zu spät.</p> : <NoIdeas narrow hidden={d.ideas.length > 0} />)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
