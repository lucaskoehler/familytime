/** Gemeinsame Typen für Server und Oberfläche. Uhrzeiten sind Minuten seit Mitternacht (Ortszeit). */

export type PartKey = 'morning' | 'noon' | 'afternoon';
export type Setting = 'indoor' | 'outdoor' | 'mixed' | 'unknown';
/** Wie gut das Wetter passt. „schlecht“ wird gar nicht erst vorgeschlagen. */
export type Fit = 'gut' | 'geht' | 'schlecht' | 'unbekannt';
export type Category = 'markt' | 'buehne' | 'baden' | 'spielen' | 'tiere' | 'natur' | 'museum' | 'fest' | 'treff' | 'park';

export interface Occurrence {
  start: number;
  end: number;
  /** Fester Termin: man muss von Anfang bis Ende dabei sein (z. B. Theater) */
  fixed: boolean;
  /** Uhrzeit oder Ende fehlt in der Quelle */
  timeUnknown?: 'time' | 'end';
}

/** Einheitliches Format, in das jede Quelle ihre Daten übersetzt. */
export interface Activity {
  id: string;
  source: string;
  kind: 'termin' | 'ort';
  title: string;
  place?: string;
  street?: string;
  city?: string;
  lat: number;
  lon: number;
  setting: Setting;
  category: Category;
  /** Eignung für kleine Kinder, 0 = ungeeignet */
  kidScore: number;
  occurrences: Record<string, Occurrence[]>;
  description?: string;
  url?: string;
  price?: string;
  hints: string[];
  attribution?: string;
  /** Termin, der über Monate läuft oder sich ständig wiederholt (Wochenmarkt, Dauerausstellung) */
  regular?: boolean;
  /** Vom Nutzer gepflegter Ort: gilt auch knapp außerhalb des Radius */
  own?: boolean;
}

export interface Suggestion extends Omit<Activity, 'occurrences' | 'kidScore'> {
  date: string;
  score: number;
  km: number;
  minutes: number;
  /** Ab wann es bei euch passt: nach Terminen, Fahrt und Wetter */
  start: number;
  end: number;
  /** Beginn und Ende der Veranstaltung bzw. des Öffnungsblocks */
  open: [number, number];
  /** Alle Öffnungsblöcke des Tages */
  hours: [number, number][];
  fixed: boolean;
  timeUnknown?: 'time' | 'end';
  fit: Fit;
  reason: string;
  /** Gibt es nur an diesem Tag oder für kurze Zeit; steht vor allem, was immer geht */
  special: boolean;
  /** Kollidiert mit diesem Termin: steht hinten und wird gekennzeichnet */
  clash?: { title: string; start: number; end: number };
  /** Gehört zur kurzen Auswahl für die Wochenendansicht */
  top: boolean;
}

export interface CalEvent {
  id: string;
  title: string;
  location?: string;
  start: number;
  end: number;
  allDay: boolean;
  color?: string;
  calendar?: string;
  busy: boolean;
  past?: boolean;
}

export interface HourWeather {
  hour: number;
  temp: number;
  feels: number;
  rain: number;
  prob: number;
  code: number;
  wind: number;
  gust: number;
  snow: number;
}

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder';

export interface PartWeather {
  sky: Sky;
  temp: number;
  feels: number;
  rain: number;
  prob: number;
  gust: number;
  label: string;
}

export interface PartSummary {
  key: PartKey;
  from: number;
  to: number;
  weather: PartWeather | null;
}

export interface DayPlan {
  date: string;
  isToday: boolean;
  isPast: boolean;
  over: boolean;
  holiday?: string;
  headline: string;
  parts: PartSummary[];
  /** Alle Termine des Tages, ganztägige zuerst */
  events: CalEvent[];
  /** Alle passenden Aktivitäten, nach Uhrzeit sortiert */
  ideas: Suggestion[];
}

export type SourceState = 'ok' | 'stale' | 'error' | 'off';
export interface PlanResponse {
  today: string;
  days: DayPlan[];
  status: { calendar: SourceState; calendarMessage?: string; weather: SourceState; activities: SourceState };
  place: string;
  radiusKm: number;
  hideClash: boolean;
  /** Kalender, in die Familytime eintragen kann; leer ohne iCloud-Anmeldung */
  writable: CalendarInfo[];
}

/** Aktivität für den Kalender. Zeiten in Minuten seit Mitternacht. */
export interface NewEvent { calendar: string; id: string; date: string; start: number; end: number; title: string; location?: string; url?: string }

export interface OwnPlace {
  id: string;
  title: string;
  city: string;
  street?: string;
  lat: number;
  lon: number;
  setting: Setting;
  category: Category;
  /** [öffnet, schließt] als HH:MM, gilt für alle Tage ohne eigene Regel */
  hours: [string, string];
  /** Abweichungen; MM-DD oder YYYY-MM-DD, bis einschließlich „to“. hours: null = geschlossen */
  exceptions?: { from: string; to: string; hours: [string, string] | null }[];
  url?: string;
  price?: string;
  note?: string;
  enabled: boolean;
}

export interface CalendarInfo { url: string; name: string; color?: string }

export interface Settings {
  home: { name: string; lat: number; lon: number };
  radiusKm: number;
  /** Ideen weglassen, die sich mit einem Termin überschneiden */
  hideClash: boolean;
  /** Geburtsmonate YYYY-MM */
  children: string[];
  sources: Record<string, boolean>;
  places: OwnPlace[];
  hidden: { id: string; title: string }[];
  calendar: {
    mode: 'off' | 'icloud' | 'ics';
    username: string;
    /** nur Server → Oberfläche: ob ein Passwort gespeichert ist */
    hasPassword?: boolean;
    icsUrls: string[];
    available: CalendarInfo[];
    /** ausgewählte Kalender-URLs */
    selected: string[];
  };
}
