export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Meteorologische Jahreszeit eines Datums „2026-12-28“ */
export function seasonOf(date: string): Season {
  const m = Number(date.slice(5, 7));
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
}

/** Lichterkette am Hof: 1. Dezember bis Dreikönig */
export const isFestive = (date: string) => date.slice(5, 7) === '12' || date.slice(5) <= '01-06';

/** Ist es draußen dunkel? Sonnenstand grob gerechnet für das Emsland, auf etwa zehn Minuten genau. */
export function isDark(now: Date): boolean {
  const day = (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 1)) / 86_400_000;
  const tilt = (-23.44 * Math.PI / 180) * Math.cos((2 * Math.PI / 365) * (day + 10));
  const half = Math.acos(-Math.tan(52.7 * Math.PI / 180) * Math.tan(tilt)) * (720 / Math.PI) + 5;
  const noon = 720 - 7.3 * 4 - now.getTimezoneOffset();
  const min = now.getHours() * 60 + now.getMinutes();
  return min < noon - half || min > noon + half;
}
