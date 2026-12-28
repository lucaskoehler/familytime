import { Button } from '@heroui/react';
import { CalendarX2, House, type LucideIcon, Trees } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { CalEvent, DayPlan, Suggestion } from '../../../shared/types.ts';
import { dayShort, dayWeek, hm, isAnytime, span, town, when, where } from '../format.ts';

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

const EVENT = 'flex rounded-xl bg-foreground text-background';
const Bar = ({ color, className }: { color?: string; className: string }) => <span className={`w-1 shrink-0 rounded-full ${className}`} style={{ background: color ?? 'var(--background)' }} aria-hidden />;

/** Alle Termine des Tages, je eine Zeile: Titel links, Uhrzeit rechts */
export function EventList({ events }: { events: CalEvent[] }) {
  if (!events.length) return null;
  return (
    <ul className="space-y-1.5" aria-label="Termine">
      {events.map((e) => (
        <li key={e.id} className={`${EVENT} min-h-11 items-center gap-3 px-3 ${e.past ? 'opacity-55' : ''}`}>
          <Bar color={e.color} className="h-6" />
          <span title={e.title} className="min-w-0 flex-1 truncate font-semibold">{e.title}</span>
          <span className="shrink-0 text-sm tabular-nums opacity-80">{e.allDay ? 'Ganztägig' : span(e.start, e.end)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Derselbe Termin an beiden Tagen: die Kennung trägt hinten nur das Datum */
const baseId = (e: CalEvent) => e.id.replace(/:\d{4}-\d\d-\d\d$/, '');

/** Termine am Wochenende: was über beide Tage geht als ein Balken, der Rest je Spalte mit Uhrzeit unter dem Titel */
function WeekendEvents({ days }: { days: DayPlan[] }) {
  const both = days[0].events.filter((e) => e.allDay && days[1]?.events.some((x) => x.allDay && baseId(x) === baseId(e)));
  const ids = new Set(both.map(baseId));
  const rest = days.map((d) => d.events.filter((e) => !(e.allDay && ids.has(baseId(e)))));
  if (!both.length && rest.every((l) => !l.length)) return null;
  return (
    <div className="space-y-1.5">
      {both.length > 0 && (
        <ul className="space-y-1.5" aria-label="Termine an beiden Tagen">
          {both.map((e) => <li key={e.id} className={`${EVENT} min-h-10 items-center gap-2.5 px-3 text-sm`}><Bar color={e.color} className="h-5" /><span className="min-w-0 truncate font-semibold">{e.title}</span></li>)}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        {rest.map((list, i) => (
          <ul key={days[i].date} className="min-w-0 space-y-1.5" aria-label={`Termine am ${i ? 'Sonntag' : 'Samstag'}`}>
            {list.map((e) => (
              <li key={e.id} className={`${EVENT} gap-2.5 px-3 py-2 text-sm leading-snug ${e.past ? 'opacity-55' : ''}`}>
                <Bar color={e.color} className="my-0.5" />
                <span className="min-w-0"><span lang="de" className="line-clamp-2 font-semibold hyphens-auto">{e.title}</span>{!e.allDay && <span className="block tabular-nums opacity-80">{span(e.start, e.end)}</span>}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

/** Zeitspalte: Beginn groß, Ende klein darunter */
function Time({ s }: { s: Suggestion }) {
  if (isAnytime(s)) return <span className="w-14 shrink-0 pt-0.5 text-sm leading-snug text-muted">{s.timeUnknown === 'time' ? 'Uhrzeit offen' : 'Immer'}</span>;
  return (
    <span className="w-14 shrink-0 tabular-nums">
      <span className={`block leading-snug font-semibold ${s.clash ? 'text-muted' : ''}`}>{hm(s.open[0])}</span>
      {!s.timeUnknown && <span className="block text-sm leading-snug text-muted"><span className="sr-only">bis </span>{hm(s.open[1])}</span>}
    </span>
  );
}

/** Bei dem, was immer geht, zählt der Weg mehr als die Öffnung */
const Way = ({ s }: { s: Suggestion }) => (
  <span className="w-14 shrink-0 tabular-nums">
    <span className={`block leading-snug font-semibold whitespace-nowrap ${s.clash ? 'text-muted' : ''}`}><span className="sr-only">Fahrzeit </span>{s.minutes}&nbsp;Min.</span>
    <span className="block text-sm leading-snug text-muted">{s.km < 2 ? 'im Ort' : `${s.km}\u00a0km`}</span>
  </span>
);

/** Datumsspalte im Ausblick */
const DateCol = ({ s }: { s: Suggestion }) => (
  <time dateTime={s.date} className="w-14 shrink-0">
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

/** Was in der linken Spalte steht: Uhrzeit, Datum (Ausblick) oder Fahrzeit (geht immer) */
type Lead = 'time' | 'date' | 'way';

export function IdeaRows({ items, narrow = false, lead = 'time', onOpen }: { items: Suggestion[]; narrow?: boolean; lead?: Lead; onOpen: Open }) {
  const meta = (s: Suggestion) => (lead === 'date' ? `${when(s)}, ${where(s)}` : lead === 'way' ? `${town(s)}, ${when(s).replace(/^offen /, '').replace('Jederzeit', 'jederzeit')}` : where(s));
  return (
    <ul className="overflow-hidden rounded-2xl bg-surface">
      {items.map((s, i) => {
        // Im Ausblick steht das Datum je Tag nur einmal, die Linie beginnt dann erst hinter der Datumsspalte
        const same = lead === 'date' && items[i - 1]?.date === s.date;
        const line = i > 0 ? (s.clash ? 'border-t border-(--clash-line)' : 'border-t border-separator') : '';
        return (
          <li key={`${s.id}-${s.date}-${s.open[0]}`} className={`${same ? '' : line} ${s.clash ? 'bg-(--clash)' : ''}`}>
            {lead !== 'date' && s.clash && !items[i - 1]?.clash && <Clash narrow={narrow} />}
            <button type="button" onClick={() => onOpen(s)}
              className={`flex w-full cursor-pointer text-left ${s.clash ? 'hover:bg-(--clash-head)' : 'hover:bg-surface-secondary'} focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${narrow ? 'px-3 py-2.5' : 'min-h-14 items-start gap-3 px-3.5'} ${narrow ? '' : same ? 'pb-3' : 'py-3'}`}>
              {!narrow && (lead === 'way' ? <Way s={s} /> : lead === 'date' ? (same ? <span className="w-14 shrink-0"><span className="sr-only">{dayWeek(s.date)}</span></span> : <DateCol s={s} />) : <Time s={s} />)}
              <span className={`flex min-w-0 flex-1 gap-3 ${same ? `pt-3 ${line}` : ''}`}>
                <span className="block min-w-0 flex-1">
                  <span lang="de" className={`block leading-snug font-semibold [overflow-wrap:anywhere] ${s.clash ? 'text-muted' : ''} ${narrow ? 'line-clamp-3 text-sm hyphens-auto' : 'line-clamp-3 hyphens-manual'}`}>{s.title}</span>
                  <span className="mt-0.5 flex items-end justify-between gap-1 text-sm leading-snug text-muted">
                    <span>{narrow ? <><span className="whitespace-nowrap">{when(s).replace(/^offen /, '')}</span><br />{where(s)}</> : meta(s)}</span>
                    {narrow && <SettingBadge setting={s.setting} small />}
                  </span>
                  {lead === 'date' && s.clash && <span className="mt-1 flex items-start gap-1.5 text-sm leading-snug text-(--clash-text)"><CalendarX2 size={15} className="mt-px shrink-0" aria-hidden />Überschneidet sich</span>}
                </span>
                {!narrow && <span className="self-center"><SettingBadge setting={s.setting} /></span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export const Heading = ({ children }: { children: ReactNode }) => <h2 className="mb-2 text-lg leading-tight font-semibold">{children}</h2>;

/** Keine einzige Idee: sagen, was hilft */
function NoIdeas({ narrow = false, hidden }: { narrow?: boolean; hidden: boolean }) {
  if (hidden) return <p className={`rounded-2xl border border-dashed border-border text-sm ${narrow ? 'p-3' : 'px-4 py-3.5'}`}>Alles, was offen hat, überschneidet sich mit euren Terminen.</p>;
  return (
    <p className={`rounded-2xl border border-dashed border-border text-sm ${narrow ? 'p-3' : 'px-4 py-3.5'}`}>
      Zum Wetter passt gerade nichts, das offen hat. <a href="#einstellungen" className="font-semibold text-accent underline underline-offset-2">Umkreis vergrößern</a>
    </p>
  );
}

/** „Überschneidungen ausblenden“ aus den Einstellungen */
const visible = (ideas: Suggestion[], hideClash: boolean) => (hideClash ? ideas.filter((s) => !s.clash) : ideas);

/** Erst das Besondere, dann was immer geht. Die Reihenfolge darin kommt vom Server. */
const groups = (items: Suggestion[], special: string) => [
  { title: special, items: items.filter((s) => s.special) },
  { title: 'Geht immer wieder', items: items.filter((s) => !s.special) },
].filter((g) => g.items.length);

const FEW = 5;
const near = (a: Suggestion, b: Suggestion) => Number(!!a.clash) - Number(!!b.clash) || a.minutes - b.minutes || a.km - b.km || b.score - a.score;

/** Was immer geht: erst eine bunte Auswahl der besten Ziele, auf Wunsch alle. Sortiert nach Fahrzeit. */
function Evergreens({ items, onOpen }: { items: Suggestion[]; onOpen: Open }) {
  const [all, setAll] = useState(false);
  let shown = items;
  if (!all && items.length > FEW + 1) {
    const kinds = new Map<string, number>();
    const best = [...items].sort((a, b) => Number(!!a.clash) - Number(!!b.clash) || b.score - a.score);
    const mixed = best.filter((s) => {
      const k = `${s.category}-${s.setting}`, n = kinds.get(k) ?? 0;
      kinds.set(k, n + 1);
      return n < 2 && !s.clash;
    });
    shown = [...new Set([...mixed, ...best])].slice(0, FEW);
  }
  return (
    <section>
      <Heading>Geht immer wieder</Heading>
      <IdeaRows items={[...shown].sort(near)} lead="way" onOpen={onOpen} />
      {shown.length < items.length && <Button variant="ghost" size="lg" fullWidth className="mt-1" onPress={() => setAll(true)}>Alle {items.length} zeigen</Button>}
    </section>
  );
}

/** Tagesansicht: links Karte, Termine und Besonderes, rechts (am Handy darunter) der Ausblick und was immer geht */
export function DayColumns({ day, hideClash, onOpen, ahead, children }: { day: DayPlan; hideClash: boolean; onOpen: Open; ahead?: ReactNode; children: ReactNode }) {
  const ideas = day.over ? [] : visible(day.ideas, hideClash);
  const special = ideas.filter((s) => s.special), rest = ideas.filter((s) => !s.special);
  const aside = !!ahead || rest.length > 0;
  return (
    <div className={`space-y-6 ${aside ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0' : ''}`}>
      <div className="min-w-0 space-y-6">
        {children}
        {day.over && day.isToday && <p className="text-muted">Für heute ist es zu spät.</p>}
        {!day.over && !ideas.length && <NoIdeas hidden={day.ideas.length > 0} />}
        {special.length > 0 && <section><Heading>{day.isToday ? 'Besonderes heute' : 'Besonderes an diesem Tag'}</Heading><IdeaRows items={special} onOpen={onOpen} /></section>}
      </div>
      {aside && <div className="min-w-0 space-y-6">{ahead}{rest.length > 0 && <Evergreens items={rest} onOpen={onOpen} />}</div>}
    </div>
  );
}

/** Wochenende: Termine, dann eine Auswahl je Tag. Beide Listen beginnen auf derselben Höhe. */
export function WeekendGrid({ days, hideClash, onOpen, onDay }: { days: DayPlan[]; hideClash: boolean; onOpen: Open; onDay: (date: string) => void }) {
  return (
    <div className="space-y-4">
      <WeekendEvents days={days} />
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
