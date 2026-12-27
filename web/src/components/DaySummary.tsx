import { CalendarDays, CloudOff } from 'lucide-react';
import type { DayPlan, Suggestion } from '../../../shared/types.ts';
import { CATEGORY_ICON, deg, PART_LABEL, SKY_ICON } from '../format.ts';
import { Land, skyGradient, SkyPiece } from './Sky.tsx';

const ideas = (day: DayPlan) => day.segments.flatMap((s) => (s.type === 'free' ? s.suggestions : []));

/** Große Karte der Tagesansicht: der Himmel des Tages in drei Teilen, darunter was ansteht */
export function DaySummary({ day, onOpen }: { day: DayPlan; onOpen: (s: Suggestion) => void }) {
  return (
    <section aria-label="Der Tag auf einen Blick" className="overflow-hidden rounded-[28px] bg-surface">
      <div style={{ background: skyGradient(day.parts) }}>
        <h2 className="px-5 pt-5 text-xl leading-tight font-semibold">{day.headline}</h2>
        <div className="mt-4 grid grid-cols-3">
          {day.parts.map((p) => (
            <div key={p.key} className="px-1 text-center">
              <h3 className="text-sm font-semibold">{PART_LABEL[p.key]}</h3>
              {p.weather ? (
                <>
                  <p className="text-[2rem] leading-tight font-semibold tabular-nums">{deg(p.weather.temp)}</p>
                  <p className="min-h-10 text-sm leading-tight">{p.weather.label}</p>
                  <div className="h-[84px]"><SkyPiece sky={p.weather.sky} /></div>
                </>
              ) : (
                <div className="flex h-[156px] flex-col items-center justify-center gap-2 text-sm"><CloudOff size={24} aria-hidden /><span>Noch offen</span></div>
              )}
            </div>
          ))}
        </div>
        <Land parts={day.parts} />
      </div>
      <div className="grid grid-cols-3 divide-x divide-separator py-4">
        {day.parts.map((p) => {
          const idea = p.plan.type === 'idea' ? ideas(day).find((s) => s.id === p.plan.id) : undefined;
          const Icon = idea ? CATEGORY_ICON[idea.category] : CalendarDays;
          const body = (
            <>
              <span className="mb-1 flex items-center gap-1 text-sm text-muted">
                {(idea || p.plan.type === 'event') && <Icon size={15} aria-hidden />}{idea ? 'Idee' : p.plan.type === 'event' ? 'Termin' : ''}
              </span>
              <span className={`line-clamp-3 text-sm leading-snug font-medium [overflow-wrap:anywhere] hyphens-auto ${p.plan.type === 'free' || p.plan.type === 'over' ? 'text-muted' : ''}`}>{p.plan.text}</span>
            </>
          );
          return idea
            ? <button key={p.key} type="button" onClick={() => onOpen(idea)} className="flex cursor-pointer flex-col items-start justify-start px-3 text-left focus-visible:outline-2 focus-visible:outline-accent">{body}</button>
            : <div key={p.key} className="px-3">{body}</div>;
        })}
      </div>
    </section>
  );
}

/** Kleine Fassung für die Wochenend-Spalten */
export function DayStrip({ day }: { day: DayPlan }) {
  return (
    <section aria-label="Wetter" className="overflow-hidden rounded-2xl" style={{ background: skyGradient(day.parts) }}>
      <div className="grid grid-cols-3 px-1 pt-3 pb-2 text-center">
        {day.parts.map((p) => {
          const Icon = p.weather ? SKY_ICON[p.weather.sky] : CloudOff;
          return (
            <div key={p.key} className="flex flex-col items-center gap-1">
              <Icon size={24} strokeWidth={1.8} aria-label={`${PART_LABEL[p.key]}: ${p.weather?.label ?? 'noch keine Vorhersage'}`} />
              <span className="text-base font-semibold tabular-nums">{p.weather ? deg(p.weather.temp) : '–'}</span>
            </div>
          );
        })}
      </div>
      <p className="min-h-[3.4rem] px-3 pb-3 text-center text-sm leading-tight font-medium text-balance">{day.headline}</p>
    </section>
  );
}
