import { House, type LucideIcon, MapPin, Trees } from 'lucide-react';
import type { CalEvent, DayPlan, Segment, Suggestion } from '../../../shared/types.ts';
import { CATEGORY_ICON, hm, PART_LABEL, when, where } from '../format.ts';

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

/** Alle Ideen eines freien Bereichs auf einem Blatt, durch Linien getrennt */
export function IdeaList({ items, narrow = false, onOpen }: { items: Suggestion[]; narrow?: boolean; onOpen: Open }) {
  return (
    <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface">
      {items.map((s) => {
        const Icon = CATEGORY_ICON[s.category];
        return (
          <li key={s.id}>
            <button type="button" onClick={() => onOpen(s)}
              className={`flex w-full cursor-pointer text-left hover:bg-surface-secondary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${narrow ? 'px-3 py-2.5' : 'items-center gap-3 px-3.5 py-3'}`}>
              {!narrow && <Icon size={22} strokeWidth={1.7} className="shrink-0 text-muted" aria-hidden />}
              <span className="block min-w-0 flex-1">
                <span lang="de" className={`block leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere] ${narrow ? 'line-clamp-3 text-sm' : 'line-clamp-2'}`}>{s.title}</span>
                <span className="mt-0.5 flex items-end justify-between gap-1 text-sm leading-snug text-muted">
                  <span>{narrow ? <>{when(s)}<br />{where(s)}</> : `${when(s)}, ${where(s)}`}</span>
                  {narrow && <SettingBadge setting={s.setting} small />}
                </span>
              </span>
              {!narrow && <SettingBadge setting={s.setting} />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function EventBlock({ events, past, narrow }: { events: CalEvent[]; past: boolean; narrow: boolean }) {
  return (
    <div className="space-y-1.5">
      {events.map((e) => (
        <div key={e.id} className={`flex gap-3 rounded-2xl bg-foreground text-background ${past ? 'opacity-55' : ''} ${narrow ? 'p-2.5' : 'px-3.5 py-3'}`}>
          <span className="w-1 shrink-0 rounded-full" style={{ background: e.color ?? 'var(--background)' }} aria-hidden />
          <div className="min-w-0">
            <p lang="de" className={`leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere] ${narrow ? 'text-sm' : ''}`}>{e.title}</p>
            <p className="text-sm opacity-80">{hm(e.start)}–{hm(e.end)}</p>
            {e.location && <p className="flex gap-1 text-sm opacity-80"><MapPin size={14} className="mt-[3px] shrink-0" aria-hidden /><span className="line-clamp-2">{e.location}</span></p>}
          </div>
        </div>
      ))}
    </div>
  );
}

const hasIdeas = (d: DayPlan) => d.segments.some((s) => s.type === 'free' && s.suggestions.length > 0);

/** Keine einzige Idee: sagen, was hilft */
function NoIdeas({ narrow = false }: { narrow?: boolean }) {
  return (
    <p className={`rounded-2xl border border-dashed border-border text-sm ${narrow ? 'p-3' : 'px-4 py-3.5'}`}>
      Keine Idee passt zu Wetter und Zeit. <a href="#einstellungen" className="font-semibold text-accent underline underline-offset-2">Umkreis vergrößern</a>
    </p>
  );
}

/** Tageskalender: feste Termine dunkel, freie Bereiche mit Ideen gefüllt */
export function Timeline({ day, onOpen }: { day: DayPlan; onOpen: Open }) {
  if (!day.segments.length) return <p className="text-sm text-muted">{day.isToday ? 'Heute steht nichts mehr an.' : 'Keine Termine.'}</p>;
  const ideas = hasIdeas(day);
  const row = (key: string, time: number, content: React.ReactNode, top = '') => (
    <li key={key} className="grid grid-cols-[2.75rem_1fr] gap-2"><time className={`text-sm text-muted tabular-nums ${top}`}>{hm(time)}</time><div className="min-w-0">{content}</div></li>
  );
  return (
    <ol className="space-y-4">
      {day.segments.map((seg) => {
        if (seg.type === 'event') return row(`e${seg.from}`, seg.from, <EventBlock events={seg.events} past={seg.past} narrow={false} />, 'pt-3');
        return row(`f${seg.from}`, seg.from, (
          <>
            <h3 className={`text-sm font-semibold ${seg.suggestions.length ? 'mb-1.5' : 'text-muted'}`}>{PART_LABEL[seg.part]} frei</h3>
            {seg.suggestions.length > 0 && <IdeaList items={seg.suggestions} onOpen={onOpen} />}
          </>
        ));
      })}
      {!ideas && !day.over && !day.more.length && <li><NoIdeas /></li>}
    </ol>
  );
}

const ROWS = [
  { key: 'morning', label: 'Vormittag', from: 0, to: 720 },
  { key: 'noon', label: 'Mittag', from: 720, to: 840 },
  { key: 'afternoon', label: 'Nachmittag', from: 840, to: 1080 },
  { key: 'evening', label: 'Abend', from: 1080, to: 1441 },
];

/** Wochenende (je zwei Ideen, mehr zeigt der Tag): gleiche Tageszeit steht in beiden Spalten auf einer Höhe */
export function WeekendGrid({ days, onOpen }: { days: DayPlan[]; onOpen: Open }) {
  const cell = (d: DayPlan, r: (typeof ROWS)[number]) => d.segments.filter((s) => s.from >= r.from && s.from < r.to);
  /** Termin aus einer früheren Tageszeit, der hier noch läuft */
  const running = (d: DayPlan, r: (typeof ROWS)[number]) => d.segments.find((s) => s.type === 'event' && s.from < r.from && s.to > r.from + 30);
  const rows = ROWS.filter((r) => (r.key === 'evening' ? days.some((d) => cell(d, r).length) : !days.every((d) => d.isPast && !cell(d, r).length)));
  const block = (seg: Segment) => (seg.type === 'event'
    ? <EventBlock key={`e${seg.from}`} events={seg.events} past={seg.past} narrow />
    : seg.suggestions.length > 0 && <IdeaList key={`f${seg.from}`} items={seg.suggestions.slice(0, 2)} narrow onOpen={onOpen} />);
  return (
    <div className="space-y-5">
      {rows.map((r) => (
        <section key={r.key} aria-label={r.label}>
          <h3 className="mb-1.5 text-sm font-semibold">{r.label}</h3>
          <div className="grid grid-cols-2 gap-3 sm:gap-5">
            {days.map((d) => {
              const segs = cell(d, r);
              const shown = segs.some((s) => s.type === 'event' || s.suggestions.length);
              const still = running(d, r);
              return (
                <div key={d.date} className="min-w-0 space-y-2">
                  {segs.map(block)}
                  {!shown && (still?.type === 'event'
                    ? <p className="text-sm text-muted">Noch bis {hm(still.to)}: {still.events[0].title}</p>
                    : r.key === 'morning' && !hasIdeas(d) && !d.over ? <NoIdeas narrow />
                      : <p className="text-sm text-muted">{d.isPast ? '' : d.isToday && !segs.length ? 'Vorbei' : r.key === 'evening' ? '' : 'Frei'}</p>)}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
