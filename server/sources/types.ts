import type { Activity, Settings, SourceState } from '../../shared/types.ts';

export interface SourceContext {
  settings: Settings;
  /** Tage, für die Vorschläge gebraucht werden (YYYY-MM-DD) */
  dates: string[];
  /** Alter des ältesten Kindes in Jahren */
  oldest: number;
}

/**
 * Eine Quelle liefert Aktivitäten im gemeinsamen Format. Neue Quelle: Datei anlegen,
 * in sources/index.ts eintragen, fertig. Filter, Wetter und Oberfläche greifen automatisch.
 */
export interface ActivitySource {
  id: string;
  label: string;
  description: string;
  load(ctx: SourceContext): Promise<{ items: Activity[]; state: SourceState }>;
}
