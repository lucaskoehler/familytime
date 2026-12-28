import type { CSSProperties, ReactNode } from 'react';
import { isDark, isFestive, type Season, seasonOf } from '../season.ts';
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
  // Das Wolkenpaar ragt links heraus, deshalb rückt es samt Regen nach rechts
  const pair = sky === 'cloudy' || dark;
  return (
    <svg viewBox="0 0 100 92" className="mx-auto h-full w-auto overflow-visible" aria-hidden="true">
      {(sky === 'clear' || sky === 'partly') && <circle cx={sky === 'clear' ? 42 : 66} cy={sky === 'clear' ? 34 : 24} r={sky === 'clear' ? 24 : 19} fill="#f8c33e" />}
      <g transform={pair ? 'translate(13 0)' : undefined}>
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
      {pair && <path d={CLOUD} transform="translate(-14 10) scale(.8)" fill={dark ? '#8aa0ab' : '#e6eef0'} />}
      </g>
      {sky === 'fog' && [22, 36, 50, 64].map((y, i) => <rect key={y} x={i % 2 ? 24 : 10} y={y} width="66" height="6" rx="3" fill="#fff" opacity=".85" />)}
    </svg>
  );
}

/** Schafe: wo sie stehen, wie weit sie wandern (Vorzeichen = Richtung) und wie lange eine Runde dauert */
const SHEEP = [[388, 73, -30, 31], [412, 76, 26, 38], [610, 73, 34, 27]];

/** Wiesen hinten und vorn, Laub hell und dunkel */
const LAND: Record<Season, [back: string, front: string, crown: string, shade: string]> = {
  spring: ['#a3cc8f', '#6cab6c', '#8fc06a', '#76ab58'],
  summer: ['#8db598', '#5f9a78', '#2c6a50', '#1f5648'],
  autumn: ['#b9b283', '#8f9b5e', '#d9913a', '#bd6a2c'],
  winter: ['#a5b8a4', '#7d9d86', '#6b5646', '#6b5646'],
};

/** Laubbaum am Punkt des Stammfußes: Krone nach Jahreszeit, im Winter kahl */
function Tree({ x, y, r, season, snow }: { x: number; y: number; r: number; season: Season; snow: boolean }) {
  const [, , crown, shade] = LAND[season];
  if (season === 'winter') {
    return (
      <g transform={`translate(${x} ${y}) scale(${r / 14})`} fill="none" stroke={snow ? '#e8f0f3' : '#5d4a3d'} strokeLinecap="round">
        <path d="M0 0V-20" stroke="#5d4a3d" strokeWidth="3.400" /><path d="M0-14l-10-10M0-14l10-11M0-20l-5-14M0-20l6-13" stroke="#5d4a3d" strokeWidth="2" /><path d="M-6-20l-8-2M-10-24l-2-7M6-21l8-1M10-25l2-6M-3-28l-6-3M4-29l6-3M-5-34l1-5M6-33v-5" strokeWidth="1.300" />
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-2" y={-r - 2} width="4" height={r + 2} fill="#5d4a3d" /><circle cy={-r * 1.6} r={r} fill={shade} /><circle cx={-r * 0.2} cy={-r * 1.75} r={r * 0.72} fill={crown} />
      {season === 'spring' && [[-0.6, -1.5], [0.1, -2.2], [0.5, -1.4], [-0.1, -1.2], [0.6, -2], [-0.5, -2.2]].map(([a, b]) => <circle key={`${a}${b}`} cx={a * r} cy={b * r} r="1.700" fill="#fbe3ea" />)}
      {season === 'summer' && x > 600 && [[-0.5, -1.4], [0.3, -1.9], [0.45, -1.2]].map(([a, b]) => <circle key={a} cx={a * r} cy={b * r} r="1.600" fill="#d9503a" />)}
    </g>
  );
}

/** Kleinigkeiten der Jahreszeit auf der Wiese: Tulpen, Heuballen, Kürbisse, ein Schneemann bei Schnee */
function Seasonal({ season, snow }: { season: Season; snow: boolean }) {
  if (snow) return <g transform="translate(660 74)"><circle cy="-4" r="6" fill="#fff" stroke="#c9d8de" strokeWidth=".8" /><circle cy="-13" r="4.200" fill="#fff" stroke="#c9d8de" strokeWidth=".8" /><path d="M-4-16h8M-2.500-16v-4h5v4z" fill="#2b3d3f" stroke="#2b3d3f" /><path d="M1-13l5 .8-5 .8z" fill="#e07b2c" /></g>;
  if (season === 'spring') return <g>{[250, 262, 274, 286, 640, 652, 664, 676].map((x, i) => <g key={x} transform={`translate(${x} ${i % 2 ? 80 : 77})`}><path d="M0 0v-6" stroke="#3f7f4a" strokeWidth="1.300" /><path d="M-2.400-10l1.200 1.500L0-10.500l1.200 2L2.400-10v3a2.400 2.400 0 0 1-4.800 0z" fill={['#d9503a', '#f3c65a', '#e88fb0'][i % 3]} /></g>)}</g>;
  if (season === 'summer') return <g>{[[250, 73], [276, 72], [650, 72]].map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}><circle cy="-6" r="7" fill="#d9b04c" /><circle cy="-6" r="4" fill="none" stroke="#b98d32" strokeWidth="1.200" /><circle cy="-6" r="1.300" fill="#b98d32" /></g>)}</g>;
  if (season === 'autumn') return <g>{[[562, 75, 5], [572, 76, 4], [255, 79, 4.5]].map(([x, y, q]) => <g key={x} transform={`translate(${x} ${y})`}><path d={`M0 ${-q * 1.6}v-3`} stroke="#4f6b3a" strokeWidth="1.600" /><ellipse cy={-q * 0.8} rx={q * 1.15} ry={q * 0.85} fill="#e07b2c" /><ellipse cy={-q * 0.8} rx={q * 0.45} ry={q * 0.85} fill="#ee9a45" /></g>)}</g>;
  return null;
}

/** Flaches Land mit Mühle, Hof und Birken. Die Flügel drehen je nach Wind, die Schafe grasen und wandern. */
export function Land({ parts, date, isToday = false, small = false, wind = 10, behind, front: ahead, hop }: { parts: PartSummary[]; date: string; isToday?: boolean; small?: boolean; wind?: number; behind?: ReactNode; front?: ReactNode; hop?: number }) {
  const cold = parts.some((p) => p.weather && p.weather.temp < 12);
  const snow = parts.some((p) => p.weather?.sky === 'snow' && p.weather.rain >= 0.5);
  const gust = Math.max(wind, ...parts.map((p) => p.weather?.gust ?? 10));
  const season = seasonOf(date);
  const [back, front] = snow ? ['#e8f0f3', '#ffffff'] : LAND[season];
  const dark = snow ? '#4a6a6c' : '#1f5648';
  const lit = isToday && isDark(new Date());
  return (
    <svg viewBox="0 0 800 90" preserveAspectRatio="xMidYMax slice" className={`land -mt-1 block w-full ${small ? 'h-8' : 'aspect-[800/90] min-h-11'}`} aria-hidden="true" style={{ '--turn': `${Math.max(3, 420 / gust)}s` } as CSSProperties}>
      <path d="M0 60c140-9 300-3 420-7s260-2 380 5v32H0z" fill={back} />
      {behind}
      <g transform="translate(200 0)">
        <path d="M121 72l4-30h14l4 30z" fill={dark} /><path d="M123 42a9 9 0 0 1 18 0z" fill="#a4432f" />
        <g className="sails" stroke="#f4f7f7" strokeWidth="3" strokeLinecap="round"><path d="M132 40V12M132 40v28M132 40h28M132 40h-28" /><path d="M136 14v18M128 66V48M158 44h-18M106 36h18" strokeWidth="5" opacity=".75" /></g>
        <circle cx="132" cy="40" r="3" fill={dark} />
      </g>
      <Tree x={486} y={73} r={9} season={season} snow={snow} /><Tree x={468} y={74} r={13} season={season} snow={snow} />
      {cold && <g fill="#fff">{[0, 1, 2].map((i) => <circle key={i} className="smoke" style={{ animationDelay: `${-i * 2}s` }} cx="540" cy="40" r="3.5" />)}</g>}
      <path d="M537 42h6v12h-6z" fill="#7e3325" />
      <g><path d="M505 72V56h44v16z" fill="#f4f0ea" /><path d="M499 57l28-17 28 17z" fill="#a4432f" /><rect x="523" y="61" width="8" height="11" fill={dark} />
        <g className={lit ? 'glow' : undefined} fill={lit ? '#ffd24d' : '#9db7bf'}><rect x="510" y="60" width="7" height="6" /><rect x="537" y="60" width="7" height="6" /></g>
        {snow && <path d="M499 57l28-17 28 17-4 0-24-13-24 13z" fill="#fff" />}
        {isFestive(date) && [[503, 56], [511, 57.5], [519, 58], [527, 58], [535, 58], [543, 57.5], [551, 56]].map(([x, y], i) => <circle key={x} className="twinkle" style={{ animationDelay: `${-i * 0.7}s` }} cx={x} cy={y} r="1.500" fill={i % 2 ? '#ffd24d' : '#fff1c4'} />)}
      </g>
      <g fill={dark}><ellipse cx="60" cy="48" rx="9" ry="17" /><rect x="58" y="56" width="4" height="18" /><ellipse cx="84" cy="54" rx="7" ry="13" /><rect x="82" y="60" width="4" height="14" /></g>
      <Tree x={705} y={74} r={14} season={season} snow={snow} />
      <path d="M0 72c160-8 330 2 480-2s230-4 320 1v19H0z" fill={front} />
      <Seasonal season={season} snow={snow} />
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
