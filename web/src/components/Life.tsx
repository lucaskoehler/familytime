import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import type { PartSummary } from '../../../shared/types.ts';

/**
 * Was in der Landschaft ab und zu passiert. Immer nur eins zur Zeit, in zufälligen Abständen.
 * Neues Ereignis: Eintrag in EVENTS, dann in SkyLife (fliegt über die ganze Karte) oder groundLife (läuft durchs Land) zeichnen.
 */
type Name = 'birds' | 'balloon' | 'leaves' | 'tractor' | 'rabbit' | 'hop';
export interface LifeEvent { id: number; name: Name; back: boolean; y: number; n: number; seconds: number }
interface Conditions { wet: boolean; storm: boolean; snow: boolean; gust: number }

const EVENTS: Record<Name, { weight: number; seconds: [number, number]; when: (c: Conditions) => boolean }> = {
  birds: { weight: 3, seconds: [11, 16], when: (c) => !c.storm },
  balloon: { weight: 1.5, seconds: [34, 42], when: (c) => !c.wet && !c.snow && c.gust < 35 },
  leaves: { weight: 2, seconds: [6, 9], when: (c) => c.gust >= 35 && !c.snow },
  tractor: { weight: 1.5, seconds: [22, 28], when: () => true },
  rabbit: { weight: 2, seconds: [8, 11], when: () => true },
  hop: { weight: 2, seconds: [2, 2], when: () => true },
};
const between = (a: number, b: number) => a + Math.random() * (b - a);

const conditions = (parts: PartSummary[]): Conditions => {
  const sky = parts.map((p) => p.weather?.sky);
  const gust = Math.max(0, ...parts.map((p) => p.weather?.gust ?? 0));
  return { wet: sky.some((s) => s === 'rain' || s === 'drizzle' || s === 'thunder'), storm: gust >= 65 || sky.includes('thunder'), snow: sky.includes('snow'), gust };
};

function pick(c: Conditions, last?: Name): Name {
  const list = (Object.keys(EVENTS) as Name[]).filter((n) => n !== last && EVENTS[n].when(c));
  let r = Math.random() * list.reduce((sum, n) => sum + EVENTS[n].weight, 0);
  return list.find((n) => (r -= EVENTS[n].weight) <= 0) ?? list[0];
}

export function useLife(parts: PartSummary[]): LifeEvent | null {
  const [event, setEvent] = useState<LifeEvent | null>(null);
  const latest = useRef(parts);
  latest.current = parts;
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer = 0, id = 0;
    const wait = (ms: number, last?: Name) => {
      timer = window.setTimeout(() => {
        // Im Hintergrund nichts anfangen, sonst taucht es beim Zurückkommen mitten im Bild auf
        if (document.hidden) { wait(3000, last); return; }
        const c = conditions(latest.current);
        // Zum Auftakt Vögel, damit gleich etwas lebt
        const name = !id && EVENTS.birds.when(c) ? 'birds' : pick(c, last);
        const seconds = between(...EVENTS[name].seconds);
        setEvent({ id: ++id, name, back: Math.random() < 0.5, y: Math.random(), n: Math.floor(Math.random() * 3), seconds });
        timer = window.setTimeout(() => { setEvent(null); wait(between(3000, 10_000), name); }, seconds * 1000);
      }, ms);
    };
    wait(1200);
    return () => clearTimeout(timer);
  }, []);
  return event;
}

const FLOCK = [[30, 14], [18, 7], [17, 22], [5, 2], [4, 29]];
const LEAVES = [[0, 10, '#c98a2b'], [26, 34, '#a4432f'], [48, 4, '#d9a94a'], [70, 26, '#8a6a2f'], [92, 14, '#c98a2b']] as const;

/** Liegt hinter der Schrift über der ganzen Karte. Farben hell oder Linien fein, damit alles lesbar bleibt. */
export function SkyLife({ event: e }: { event: LifeEvent | null }) {
  if (!e) return null;
  let what: ReactNode;
  let top = 0;
  if (e.name === 'birds') {
    top = 6 + e.y * 46;
    what = (
      <svg viewBox="0 0 42 36" className="h-9 w-[42px] overflow-visible">
        {FLOCK.slice(0, 3 + e.n).map(([x, y], i) => (
          <g key={x} transform={`translate(${x} ${y})`}><path className="wing" vectorEffect="non-scaling-stroke" style={{ animationDelay: `${-i * 0.17}s` }} d="M-6-2.5Q-2.5-4 0 0Q2.5-4 6-2.5" fill="none" stroke="#24454c" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></g>
        ))}
      </svg>
    );
  } else if (e.name === 'balloon') {
    top = 22 + e.y * 26;
    what = (
      <svg viewBox="0 0 32 44" className="h-11 w-8 overflow-visible">
        <path d="M16 1C7 1 2 7.500 2 15c0 7 6 11 10 17h8c4-6 10-10 10-17C30 7.500 25 1 16 1z" fill="#f3c65a" />
        <path d="M16 1c-4 0-6.500 6.500-6.500 14 0 7 2 11 4 17h5c2-6 4-10 4-17C22.500 7.500 20 1 16 1z" fill="#ee9c82" /><path d="M16 1c-1.600 0-2.600 6.500-2.600 14 0 7 1 11 1.600 17h2c.6-6 1.600-10 1.600-17 0-7.500-1-14-2.600-14z" fill="#fbeedd" />
        <path d="M12.500 32l1 5M19.500 32l-1 5" stroke="#6b4a33" strokeWidth=".8" /><rect x="12.500" y="37" width="7" height="5.500" rx="1.200" fill="#8a6242" />
      </svg>
    );
  } else if (e.name === 'leaves') {
    top = 48 + e.y * 14;
    what = (
      <svg viewBox="0 0 100 44" className="h-11 w-[100px] overflow-visible">
        {LEAVES.map(([x, y, fill], i) => (
          <g key={x} transform={`translate(${x} ${y})`}><path className="leaf" style={{ animationDelay: `${-i * 0.5}s` }} d="M-4.500 0Q0-4.500 4.500 0Q0 4.500-4.500 0z" fill={fill} /></g>
        ))}
      </svg>
    );
  } else return null;
  return (
    <div className="life pointer-events-none absolute inset-0" style={e.back ? { transform: 'scaleX(-1)' } : undefined} aria-hidden>
      <div key={e.id} className="fly absolute inset-x-0" style={{ top: `${top}%`, animationDuration: `${e.seconds}s` }}>
        <div className={e.name === 'balloon' ? 'rise' : 'sway'} style={{ '--seconds': `${e.seconds}s` } as CSSProperties}>{what}</div>
      </div>
    </div>
  );
}

/** Was durchs Land läuft, gezeichnet in den Einheiten der Landschaft: hinten der Trecker, vorn der Hase */
export function groundLife(e: LifeEvent | null): { behind?: ReactNode; front?: ReactNode; hop?: number } {
  if (!e) return {};
  if (e.name === 'hop') return { hop: e.n };
  const across = (y: number, what: ReactNode) => (
    <g key={e.id} transform={e.back ? `translate(800 ${y}) scale(-1 1)` : `translate(0 ${y})`}><g className="cross" style={{ animationDuration: `${e.seconds}s` }}>{what}</g></g>
  );
  if (e.name === 'tractor') {
    return {
      behind: across(63, (
        <g className="rumble">
          <path d="M-50-15h26v9h-26z" fill="#8a6242" /><path d="M-52-15q3-9 14-9t15 9z" fill="#e0bd5c" /><path d="M-24-7h12" stroke="#2b3d3f" strokeWidth="2" />
          <path d="M-12-22h13l2 9h13v8h-28z" fill="#c2502f" /><path d="M-9-19h8l1.500 6h-9.500z" fill="#d8ecf2" /><path d="M11-13v-7" stroke="#2b3d3f" strokeWidth="2.200" />
          <g fill="#2b3d3f"><circle cx="-44" cy="-4" r="4" /><circle cx="-31" cy="-4" r="4" /><circle cx="-6" cy="-6" r="7.500" /><circle cx="12" cy="-4" r="4.500" /></g>
          <g fill="#e0bd5c"><circle cx="-6" cy="-6" r="2.600" /><circle cx="12" cy="-4" r="1.600" /></g>
        </g>
      )),
    };
  }
  if (e.name === 'rabbit') {
    return {
      front: across(85, (
        <g className="hops">
          <ellipse cx="0" cy="-6" rx="8" ry="5.500" fill="#7d5b45" /><circle cx="8" cy="-11" r="4.200" fill="#7d5b45" />
          <path d="M6.500-14l-3-9M9-14.500l-.5-9" stroke="#7d5b45" strokeWidth="2.600" strokeLinecap="round" /><circle cx="-8" cy="-7" r="2.600" fill="#fff" /><circle cx="9.500" cy="-11.500" r=".9" fill="#1c1512" />
          <path d="M-5-1.500h5M4-1.500h4" stroke="#5f4433" strokeWidth="2.400" strokeLinecap="round" />
        </g>
      )),
    };
  }
  return {};
}
