import { ChevronRight, CloudOff } from 'lucide-react';
import type { DayPlan } from '../../../shared/types.ts';
import { dayName, deg, PART_LABEL } from '../format.ts';
import { groundLife, SkyLife, useLife } from './Life.tsx';
import { Land, NowRider, skyGradient, SkyPiece } from './Sky.tsx';

/** Tagesansicht: der Himmel des Tages in drei Teilen */
export function DaySummary({ day }: { day: DayPlan }) {
  const life = useLife(day.parts);
  return (
    <section aria-label="Der Tag auf einen Blick" className="relative overflow-hidden rounded-3xl" style={{ background: skyGradient(day.parts) }}>
      <SkyLife event={life} />
      <h2 className="relative px-4 pt-3.5 text-lg leading-tight font-semibold">{day.headline}</h2>
      <div className="relative mt-2.5 grid grid-cols-3">
        {day.parts.map((p) => (
          <div key={p.key} className="pr-1 pl-4">
            <h3 className="text-sm">{PART_LABEL[p.key]}</h3>
            <div className="-ml-1 flex h-11 items-center gap-2">
              {p.weather
                ? <><span className="h-10 w-11 shrink-0"><SkyPiece sky={p.weather.sky} /></span><span className="text-2xl font-semibold tabular-nums">{deg(p.weather.temp)}</span></>
                : <CloudOff size={22} className="ml-1" aria-hidden />}
            </div>
            <p className="text-sm leading-tight">{p.weather?.label ?? 'Noch offen'}</p>
          </div>
        ))}
      </div>
      <div className="relative"><Land parts={day.parts} date={day.date} isToday={day.isToday} {...groundLife(life)} />{day.isToday && <NowRider />}</div>
    </section>
  );
}

/** Wochenend-Kopf: derselbe Himmel, dieselbe Landschaft, nur kleiner */
export function DayHead({ day, onOpen }: { day: DayPlan; onOpen: () => void }) {
  return (
    <section aria-label={dayName(day.date)} className={`flex min-w-0 flex-col overflow-hidden rounded-2xl ${day.isPast ? 'opacity-55' : ''}`} style={{ background: skyGradient(day.parts) }}>
      <h2 className="font-semibold">
        <button type="button" disabled={day.isPast} aria-label={`${dayName(day.date)} öffnen`} onClick={onOpen} className="flex min-h-11 w-full cursor-pointer items-center justify-between px-3 text-left disabled:cursor-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
          {dayName(day.date)}{!day.isPast && <ChevronRight size={18} aria-hidden />}
        </button>
      </h2>
      {day.holiday && <p className="-mt-2 px-3 text-sm">{day.holiday}</p>}
      {!day.isPast && (
        <div className="grid grid-cols-3 px-1.5 text-center">
          {day.parts.map((p) => (
            <div key={p.key} role="img" aria-label={`${PART_LABEL[p.key]}: ${p.weather ? `${p.weather.label}, ${deg(p.weather.temp)}` : 'noch keine Vorhersage'}`}>
              <div className="flex h-9 items-center justify-center">{p.weather ? <SkyPiece sky={p.weather.sky} /> : <CloudOff size={20} aria-hidden />}</div>
              <p className="font-semibold tabular-nums">{p.weather ? deg(p.weather.temp) : '–'}</p>
            </div>
          ))}
        </div>
      )}
      <p className="mb-auto px-3 pt-1 text-sm leading-tight">{day.headline}</p>
      <div className="mt-1"><Land parts={day.parts} date={day.date} isToday={day.isToday} small /></div>
    </section>
  );
}
