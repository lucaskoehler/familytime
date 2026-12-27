import type { CSSProperties, ReactNode } from 'react';
import type { PartSummary, Sky as SkyKind } from '../../../shared/types.ts';

const TOP: Record<SkyKind, string> = {
  clear: '#7cc4e8', partly: '#9bcfe6', cloudy: '#b7c9cf', fog: '#cdd7d8', drizzle: '#aabfc7', rain: '#9bb1bb', snow: '#cddbe3', thunder: '#97a5b8',
};
export const skyGradient = (parts: PartSummary[]): string => {
  const c = parts.map((p) => TOP[p.weather?.sky ?? 'cloudy']);
  return `linear-gradient(90deg, ${c[0]} 12%, ${c[1]} 50%, ${c[2]} 88%)`;
};

const CLOUD = 'M24 46a14 14 0 0 1 1-28 20 20 0 0 1 38-3 16 16 0 0 1 11 31z';

/** Himmelsstück eines Tagesdrittels: Sonne, Wolken und was herunterfällt */
export function SkyPiece({ sky }: { sky: SkyKind }) {
  const falls = sky === 'rain' || sky === 'drizzle' || sky === 'thunder';
  const dark = sky === 'rain' || sky === 'thunder';
  return (
    <svg viewBox="0 0 100 92" className="mx-auto h-full w-auto overflow-visible" aria-hidden="true">
      {(sky === 'clear' || sky === 'partly') && <circle cx={sky === 'clear' ? 50 : 66} cy={sky === 'clear' ? 34 : 24} r={sky === 'clear' ? 24 : 19} fill="#f8c33e" />}
      {falls && (
        <g stroke="#e9f4f8" strokeWidth={sky === 'drizzle' ? 2 : 3} strokeLinecap="round">
          {[[26, 58], [38, 68], [50, 56], [62, 70], [72, 58]].slice(0, sky === 'drizzle' ? 4 : 5).map(([x, y], i) => (
            <line key={x} className="drop" style={{ animationDelay: `${-i * 0.23}s` }} x1={x} y1={y} x2={x - 2} y2={y + (sky === 'drizzle' ? 6 : 12)} />
          ))}
        </g>
      )}
      {sky === 'snow' && [[26, 60], [40, 72], [52, 58], [64, 74], [74, 62]].map(([x, y], i) => (
        <circle key={x} className="flake" style={{ animationDelay: `${-i * 0.7}s` }} cx={x} cy={y} r="3" fill="#fff" />
      ))}
      {sky === 'thunder' && <path d="M52 48 42 66h9l-5 16 16-22h-9l6-12z" fill="#f8c33e" />}
      {sky !== 'clear' && sky !== 'fog' && <path d={CLOUD} fill={dark ? '#6f8794' : '#fff'} />}
      {(sky === 'cloudy' || dark) && <path d={CLOUD} transform="translate(-14 10) scale(.8)" fill={dark ? '#8aa0ab' : '#e6eef0'} />}
      {sky === 'fog' && [22, 36, 50, 64].map((y, i) => <rect key={y} x={i % 2 ? 24 : 10} y={y} width="66" height="6" rx="3" fill="#fff" opacity=".85" />)}
    </svg>
  );
}

/** Schafe: wo sie stehen, wie weit sie wandern (Vorzeichen = Richtung) und wie lange eine Runde dauert */
const SHEEP = [[388, 73, -30, 31], [412, 76, 26, 38], [610, 73, 34, 27]];

/** Flaches Land mit Mühle, Hof und Birken. Die Flügel drehen je nach Wind, die Schafe grasen und wandern. */
export function Land({ parts, small = false, wind = 10, behind, front: ahead, hop }: { parts: PartSummary[]; small?: boolean; wind?: number; behind?: ReactNode; front?: ReactNode; hop?: number }) {
  const cold = parts.some((p) => p.weather && p.weather.temp < 12);
  const snow = parts.some((p) => p.weather?.sky === 'snow' && p.weather.rain >= 0.5);
  const gust = Math.max(wind, ...parts.map((p) => p.weather?.gust ?? 10));
  const [back, front, dark] = snow ? ['#e8f0f3', '#ffffff', '#4a6a6c'] : ['#8db598', '#5f9a78', '#1f5648'];
  return (
    <svg viewBox="0 0 800 90" preserveAspectRatio="xMidYMax slice" className={`land -mt-1 block w-full ${small ? 'h-8' : 'aspect-[800/90] min-h-11'}`} aria-hidden="true" style={{ '--turn': `${Math.max(3, 420 / gust)}s` } as CSSProperties}>
      <path d="M0 60c140-9 300-3 420-7s260-2 380 5v32H0z" fill={back} />
      {behind}
      <g transform="translate(200 0)">
        <path d="M121 72l4-30h14l4 30z" fill={dark} /><path d="M123 42a9 9 0 0 1 18 0z" fill="#a4432f" />
        <g className="sails" stroke="#f4f7f7" strokeWidth="3" strokeLinecap="round"><path d="M132 40V12M132 40v28M132 40h28M132 40h-28" /><path d="M136 14v18M128 66V48M158 44h-18M106 36h18" strokeWidth="5" opacity=".75" /></g>
        <circle cx="132" cy="40" r="3" fill={dark} />
      </g>
      <g fill={dark}><circle cx="470" cy="50" r="13" /><circle cx="484" cy="55" r="9" /><rect x="468" y="58" width="4" height="16" /></g>
      {cold && <g fill="#fff">{[0, 1, 2].map((i) => <circle key={i} className="smoke" style={{ animationDelay: `${-i * 2}s` }} cx="540" cy="40" r="3.5" />)}</g>}
      <path d="M537 42h6v12h-6z" fill="#7e3325" />
      <g><path d="M505 72V56h44v16z" fill="#f4f0ea" /><path d="M499 57l28-17 28 17z" fill="#a4432f" /><rect x="522" y="61" width="8" height="11" fill={dark} /></g>
      <g fill={dark}><ellipse cx="60" cy="48" rx="9" ry="17" /><rect x="58" y="56" width="4" height="18" /><ellipse cx="84" cy="54" rx="7" ry="13" /><rect x="82" y="60" width="4" height="14" /><circle cx="705" cy="50" r="14" /><rect x="703" y="58" width="4" height="16" /></g>
      <path d="M0 72c160-8 330 2 480-2s230-4 320 1v19H0z" fill={front} />
      {SHEEP.map(([x, y, far, round], i) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <g className={hop === i ? 'hop' : undefined}>
            <g className="wander" style={{ '--far': `${far}px`, '--dir': Math.sign(far), animationDuration: `${round}s` } as CSSProperties}>
              <path d="M-4 4v5M4 4v5" stroke="#2b3d3f" strokeWidth="1.6" /><ellipse rx="8" ry="5" fill={snow ? '#cfdbdf' : '#fff'} />
              <circle className="graze" style={{ animationDuration: `${7 + i * 2.3}s` }} cx="8" cy="-2" r="3" fill="#2b3d3f" />
            </g>
          </g>
        </g>
      ))}
      {ahead}
    </svg>
  );
}

/** Die Familie auf dem Lastenrad fährt mit der Uhrzeit durch den Tag: links acht Uhr, rechts sechs Uhr abends */
export function NowRider() {
  const now = new Date();
  const m = now.getHours() * 60 + now.getMinutes();
  if (m < 480 || m >= 1080) return null;
  const third = m < 720 ? (m - 480) / 240 : m < 840 ? 1 + (m - 720) / 120 : 2 + (m - 840) / 240;
  return (
    <svg viewBox="0 0 52 34" role="img" aria-label={`Jetzt: ${now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`}
      className="rider absolute bottom-0.5 h-7 w-[43px]" style={{ left: `calc(${(third / 3) * 100}% - ${(third / 3) * 43}px)` }}>
      <g fill="none" stroke="#12343b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="27" r="5.5" /><circle cx="44" cy="28" r="4.5" /><path d="M10 27l6-9h9l3 9h16M16 18l5 9h7M14 16h5M25 18l1-4h4" />
      </g>
      <path d="M28 18h16l-3 8H30z" fill="#f8c33e" />
      <path d="M14 16l2-8 4 1 2 5 5 1" fill="none" stroke="#a4432f" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18.5" cy="4.5" r="3.4" fill="#12343b" />
      <circle cx="33.5" cy="14.5" r="2.7" fill="#12343b" /><circle cx="39.5" cy="15.5" r="2.2" fill="#a4432f" />
    </svg>
  );
}
