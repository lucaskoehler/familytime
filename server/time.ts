import type { PartKey } from '../shared/types.ts';

export const TZ = 'Europe/Berlin';

export const DAY_START = 8 * 60;
export const DAY_END = 18 * 60;
export const PARTS: { key: PartKey; from: number; to: number }[] = [
  { key: 'morning', from: DAY_START, to: 12 * 60 },
  { key: 'noon', from: 12 * 60, to: 14 * 60 },
  { key: 'afternoon', from: 14 * 60, to: DAY_END },
];

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Datum und Minuten seit Mitternacht in deutscher Ortszeit */
export function local(d: Date): { date: string; min: number } {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

export const now = (): { date: string; min: number } =>
  local(process.env.FAMILYTIME_NOW ? new Date(process.env.FAMILYTIME_NOW) : new Date());

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sonntag … 6 = Samstag */
export const weekday = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();

export const monday = (date: string): string => addDays(date, -((weekday(date) + 6) % 7));

/** Mitternacht Ortszeit als Zeitpunkt (berücksichtigt Sommerzeit) */
export function midnight(date: string): Date {
  for (const off of ['+01:00', '+02:00']) {
    const d = new Date(`${date}T00:00:00${off}`);
    const l = local(d);
    if (l.date === date && l.min === 0) return d;
  }
  return new Date(`${date}T00:00:00+01:00`);
}

export const parseHM = (s: string): number => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
};

function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}

/** Gesetzliche Feiertage in Niedersachsen plus Heiligabend und Silvester */
export function holiday(date: string): string | undefined {
  const fixed: Record<string, string> = {
    '01-01': 'Neujahr', '05-01': 'Tag der Arbeit', '10-03': 'Tag der Deutschen Einheit', '10-31': 'Reformationstag',
    '12-24': 'Heiligabend', '12-25': '1. Weihnachtstag', '12-26': '2. Weihnachtstag', '12-31': 'Silvester',
  };
  const e = easter(Number(date.slice(0, 4)));
  const moving: Record<string, string> = {
    [addDays(e, -2)]: 'Karfreitag', [e]: 'Ostersonntag', [addDays(e, 1)]: 'Ostermontag',
    [addDays(e, 39)]: 'Christi Himmelfahrt', [addDays(e, 49)]: 'Pfingstsonntag', [addDays(e, 50)]: 'Pfingstmontag',
  };
  return fixed[date.slice(5)] ?? moving[date];
}
