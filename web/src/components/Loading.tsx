import { Skeleton } from '@heroui/react';
import type { PartSummary } from '../../../shared/types.ts';
import { PART_LABEL, todayLocal } from '../format.ts';
import { Land, skyGradient } from './Sky.tsx';

/** Platzhalter im Aufbau der echten Ansicht, damit beim Eintreffen der Daten nichts springt. Die Mühle dreht solange schnell. */
const PARTS: PartSummary[] = (['morning', 'noon', 'afternoon'] as const).map((key) => ({ key, from: 0, to: 0, weather: null }));
const WIND = 90;
/** Zeilen unterschiedlich lang, wie echte Titel */
const TITLES = ['w-3/5', 'w-4/5', 'w-1/2', 'w-2/3', 'w-3/4'];
const Bar = ({ className }: { className: string }) => <Skeleton className={`rounded-full ${className}`} />;

export function Rows({ count, narrow = false }: { count: number; narrow?: boolean }) {
  return (
    <div>
      <div className={`flex items-center ${narrow ? 'mb-1.5 h-5' : 'mb-2 h-[1.4rem]'}`}><Bar className={`${narrow ? 'h-3 w-24' : 'h-4 w-36'} bg-default`} /></div>
      <ul className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface">
        {TITLES.slice(0, count).map((w) => (
          <li key={w} className={narrow ? 'space-y-2.5 px-3 py-3.5' : 'flex h-[4.25rem] items-center gap-3 px-3.5'}>
            {!narrow && <div className="w-14 shrink-0 space-y-2.5"><Bar className="h-3.5 w-11" /><Bar className="h-3 w-9" /></div>}
            <div className="min-w-0 flex-1 space-y-2.5"><Bar className={`h-3.5 ${w}`} /><Bar className="h-3 w-1/3" /></div>
            {!narrow && <Bar className="size-8 shrink-0" />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DayLoading() {
  return (
    <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:space-y-0">
      <div className="space-y-6"><div className="space-y-2">
        <div className="overflow-hidden rounded-3xl" style={{ background: skyGradient(PARTS) }}>
          <p className="px-4 pt-3.5 text-lg leading-tight font-semibold">Mal sehen, was geht …</p>
          <div className="mt-2.5 grid grid-cols-3">
            {PARTS.map((p) => (
              <div key={p.key} className="pr-1 pl-4">
                <p className="text-sm">{PART_LABEL[p.key]}</p>
                <div className="flex h-11 items-center gap-2"><Bar className="size-8 bg-white/45" /><Bar className="h-5 w-8 bg-white/45" /></div>
                <div className="flex h-[1.1rem] items-center"><Bar className="h-3 w-14 bg-white/45" /></div>
              </div>
            ))}
          </div>
          <Land parts={PARTS} date={todayLocal()} wind={WIND} />
        </div>
        <Skeleton className="h-11 rounded-xl bg-default" />
      </div>
      <Rows count={2} /></div>
      <Rows count={5} />
    </div>
  );
}

function WeekendLoading() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5">
      {[0, 1].map((n) => (
        <div key={n} className="min-w-0 space-y-5">
          <div className="overflow-hidden rounded-2xl" style={{ background: skyGradient(PARTS) }}>
            <div className="flex h-11 items-center px-3"><Bar className="h-4 w-20 bg-white/45" /></div>
            <div className="grid grid-cols-3 justify-items-center px-1.5">{PARTS.map((p) => <div key={p.key} className="flex h-15 flex-col items-center justify-center gap-2"><Bar className="size-7 bg-white/45" /><Bar className="h-3 w-6 bg-white/45" /></div>)}</div>
            <div className="flex h-10 items-center px-3"><Bar className="h-3 w-4/5 bg-white/45" /></div>
            <Land parts={PARTS} date={todayLocal()} small wind={WIND} />
          </div>
          <Skeleton className="h-9 rounded-xl bg-default" />
          <Rows count={5} narrow />
        </div>
      ))}
    </div>
  );
}

export function Loading({ weekend }: { weekend: boolean }) {
  return (
    <div role="status" aria-label="Wird geladen" className="loading">
      <div aria-hidden>{weekend ? <WeekendLoading /> : <DayLoading />}</div>
    </div>
  );
}
