import { CalendarDays, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import { Kalender } from './kalender/Kalender.tsx';

export interface AppModule { id: string; label: string; icon: LucideIcon; view: ComponentType }

/** Bereiche der App. Ab zwei Einträgen erscheint unten automatisch die Navigation. */
export const MODULES: AppModule[] = [
  { id: 'kalender', label: 'Kalender', icon: CalendarDays, view: Kalender },
];
