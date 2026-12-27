import { CloudSun, House, MapPin, Umbrella } from 'lucide-react';
import type { DayPlan, Segment, Suggestion } from '../../../shared/types.ts';
import { CATEGORY_ICON, hm, PART_LABEL, when } from '../format.ts';

export function FitIcon({ s, size = 16 }: { s: Suggestion; size?: number }) {
  const Icon = s.setting === 'indoor' ? House : s.fit === 'geht' ? Umbrella : CloudSun;
  return <Icon size={size} className="mt-px shrink-0" aria-hidden />;
}

export function IdeaCard({ s, narrow, onOpen }: { s: Suggestion; narrow: boolean; onOpen: (s: Suggestion) => void }) {
  const Icon = CATEGORY_ICON[s.category];
  return (
    <button type="button" onClick={() => onOpen(s)}
      className={`flex w-full cursor-pointer rounded-2xl bg-surface text-left transition-colors hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-accent ${narrow ? 'flex-col gap-2 p-3' : 'gap-3 p-3.5'}`}>
      <span className={`grid shrink-0 place-items-center rounded-xl bg-accent/10 text-accent ${narrow ? 'size-9' : 'size-11'}`}><Icon size={narrow ? 19 : 22} strokeWidth={1.8} aria-hidden /></span>
      <span className="min-w-0">
        <span lang="de" className={`block font-semibold leading-snug hyphens-auto [overflow-wrap:anywhere] ${narrow ? 'line-clamp-3 text-sm' : 'line-clamp-2'}`}>{s.title}</span>
        <span className="mt-0.5 block text-sm text-muted">{narrow ? <>{when(s)}<br />{s.city}{s.km >= 2 && `, ${s.km} km`}</> : `${when(s)}, ${s.city}${s.km < 2 ? '' : `, ${s.km} km`}`}</span>
        <span className={`mt-1.5 flex gap-1.5 text-sm leading-snug ${s.fit === 'geht' || s.fit === 'unbekannt' ? 'text-[#80500a]' : 'text-accent'}`}><FitIcon s={s} />{s.reason}</span>
      </span>
    </button>
  );
}

function EventBlock({ seg, narrow }: { seg: Extract<Segment, { type: 'event' }>; narrow: boolean }) {
  return (
    <div className="space-y-2">
      {seg.events.map((e) => (
        <div key={e.id} className={`rounded-2xl bg-foreground text-background ${seg.past ? 'opacity-55' : ''} ${narrow ? 'p-3' : 'px-4 py-3.5'}`}>
          <p lang="de" className="flex gap-2 leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere]">
            {e.color && <span className="mt-1.5 size-2.5 shrink-0 rounded-full ring-2 ring-background/30" style={{ background: e.color }} />}{e.title}
          </p>
          <p className="mt-0.5 text-sm opacity-80">{hm(e.start)}–{hm(e.end)}</p>
          {e.location && <p className="mt-0.5 flex gap-1 text-sm opacity-80"><MapPin size={15} className="mt-0.5 shrink-0" aria-hidden /><span className="line-clamp-2">{e.location}</span></p>}
        </div>
      ))}
    </div>
  );
}

/** Tageskalender: feste Termine dunkel, freie Bereiche mit Ideen gefüllt */
export function Timeline({ day, narrow = false, onOpen }: { day: DayPlan; narrow?: boolean; onOpen: (s: Suggestion) => void }) {
  if (!day.segments.length) {
    return <p className="rounded-2xl bg-surface px-4 py-5 text-sm text-muted">{day.isPast ? 'Dieser Tag ist vorbei.' : day.isToday ? 'Heute steht nichts mehr an.' : 'Keine Termine.'}</p>;
  }
  return (
    <ol className="space-y-4">
      {day.segments.map((seg) => {
        const label = seg.type === 'free' ? `${PART_LABEL[seg.part]} frei` : '';
        const content = seg.type === 'event' ? <EventBlock seg={seg} narrow={narrow} /> : (
          <div className="space-y-2">
            <h3 className="flex items-baseline justify-between gap-2 text-sm font-semibold text-muted">
              <span>{label}</span>{narrow && <span className="font-normal tabular-nums">{hm(seg.from)}</span>}
            </h3>
            {seg.suggestions.map((s) => <IdeaCard key={s.id} s={s} narrow={narrow} onOpen={onOpen} />)}
            {!seg.suggestions.length && <p className="text-sm text-muted">{seg.to - seg.from < 100 ? 'Zu kurz für einen Ausflug.' : 'Nichts Passendes gefunden.'}</p>}
          </div>
        );
        return (
          <li key={`${seg.type}${seg.from}`} className={narrow ? '' : 'grid grid-cols-[3rem_1fr] gap-3'}>
            {!narrow && <time className={`text-sm tabular-nums text-muted ${seg.type === 'event' ? 'pt-3.5' : ''}`}>{hm(seg.from)}</time>}
            {content}
          </li>
        );
      })}
    </ol>
  );
}
