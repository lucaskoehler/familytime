import {
  Baby, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Cloudy, Drama, Flower2, Landmark, type LucideIcon,
  PartyPopper, Rabbit, Store, Sun, ToyBrick, Trees, WavesLadder,
} from 'lucide-react';
import type { Category, PartKey, Sky, Suggestion } from '../../shared/types.ts';

export const hm = (m: number): string => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** 10:00 → 10, 10:30 → 10:30 */
const short = (m: number) => (m % 60 ? hm(m) : String(Math.floor(m / 60) % 24 || (m ? 24 : 0)));
export const span = (a: number, b: number): string => (a % 60 || b % 60 ? `${hm(a)}–${hm(b)}\u00a0Uhr` : `${short(a)}–${short(b)}\u00a0Uhr`);

const at = (date: string) => new Date(`${date}T12:00:00`);
export const dayName = (date: string) => at(date).toLocaleDateString('de-DE', { weekday: 'long' });
export const dayWeek = (date: string) => at(date).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
export const dayLong = (date: string) => at(date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
export const dayShort = (date: string) => at(date).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
/** Samstag des laufenden Wochenendes (sonntags: gestern) */
export const saturday = (date: string) => (weekday(date) === 0 ? addDays(date, -1) : addDays(date, 6 - weekday(date)));
export const todayLocal = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

export const town = (s: Suggestion) => (s.city ?? '').replace(/ \((Ems|Emsland|NL)\)/, '');
/** „Lingen (Ems), 20 km“ → „Lingen, 20 km“, Zahl und Einheit bleiben zusammen */
export const where = (s: Suggestion) => `${town(s)}${s.km < 2 ? '' : `, ${s.km}\u00a0km`}`;

export const deg = (n: number) => `${n}°`.replace('-', '−');
export const PART_LABEL: Record<PartKey, string> = { morning: 'Vormittag', noon: 'Mittag', afternoon: 'Nachmittag' };

export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  markt: Store, buehne: Drama, baden: WavesLadder, spielen: ToyBrick, tiere: Rabbit, natur: Trees, museum: Landmark, fest: PartyPopper, treff: Baby, park: Flower2,
};
export const SKY_ICON: Record<Sky, LucideIcon> = {
  clear: Sun, partly: CloudSun, cloudy: Cloudy, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, thunder: CloudLightning,
};

/** Ohne brauchbare Uhrzeit: Spielplätze und Termine, bei denen keine angegeben ist */
export const isAnytime = (s: Suggestion) => s.timeUnknown === 'time' || (s.kind === 'ort' && s.category === 'spielen' && s.setting === 'outdoor');

/** Wann: Beginn bei festen Terminen, sonst Öffnungszeit */
export function when(s: Suggestion, allHours = false): string {
  if (s.timeUnknown === 'time') return 'Uhrzeit offen';
  if (s.timeUnknown === 'end') return `ab ${short(s.open[0])}\u00a0Uhr`;
  if (isAnytime(s)) return 'Jederzeit';
  if (s.fixed) return span(...s.open);
  return `offen ${(allHours ? s.hours : [s.open]).map((h) => span(...h)).join(' und ')}`;
}
