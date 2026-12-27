import { Alert, Button, Skeleton, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { CalendarDays, ChevronLeft, ChevronRight, Info, Settings } from 'lucide-react';
import { useState } from 'react';
import type { DayPlan, PlanResponse, Suggestion } from '../../../../shared/types.ts';
import { api, forgetPlans, type SettingsResponse, usePlan } from '../../api.ts';
import { DayHead, DaySummary } from '../../components/DaySummary.tsx';
import { IdeaDrawer } from '../../components/IdeaDrawer.tsx';
import { IdeaList, Timeline, WeekendGrid } from '../../components/Timeline.tsx';
import { addDays, dayLong, dayName, saturday, todayLocal } from '../../format.ts';

type View = 'day' | 'weekend';
const stored = (): View => { try { return localStorage.getItem('familytime.view') === 'weekend' ? 'weekend' : 'day'; } catch { return 'day'; } };

export function Kalender() {
  const [view, setView] = useState<View>(stored);
  const [today, setToday] = useState(todayLocal);
  const [date, setDate] = useState(today);
  const [idea, setIdea] = useState<Suggestion | null>(null);

  const step = view === 'day' ? 1 : 7;
  const count = view === 'day' ? 1 : 2;
  const from = view === 'day' ? date : saturday(date);
  const first = view === 'day' ? today : saturday(today);
  const { plan, error, refresh } = usePlan(from, count, addDays(from, step));

  // Der Server kennt das richtige Datum, auch wenn die App über Nacht offen blieb
  if (plan && plan.today > today) { setToday(plan.today); if (date < plan.today) setDate(plan.today); }

  const switchTo = (v: View) => {
    setView(v);
    // Beim Wechsel beim gezeigten Wochenende bleiben, aber nie in der Vergangenheit landen
    if (v === 'day' && date < today) setDate(today);
    if (v === 'day' && view === 'weekend' && from > today) setDate(from);
    try { localStorage.setItem('familytime.view', v); } catch { /* egal */ }
  };
  const go = (n: number) => { setDate(n < 0 && addDays(from, n) < first ? today : addDays(from, n)); scrollTo({ top: 0 }); };

  const hide = async (s: Suggestion) => {
    const { settings } = await api<SettingsResponse>('/settings');
    await api('/settings', 'PATCH', { hidden: [...settings.hidden, { id: s.id, title: s.title }] });
    forgetPlans();
    setIdea(null);
    await refresh(true);
  };

  const title = view === 'day'
    ? (date === today ? 'Heute' : date === addDays(today, 1) ? 'Morgen' : dayName(date))
    : (from === first ? 'Dieses Wochenende' : 'Wochenende');
  const holiday = view === 'day' && plan?.days[0].holiday;
  const sub = view === 'day'
    ? `${date === today || date === addDays(today, 1) ? `${dayName(date)}, ` : ''}${dayLong(date)}${holiday ? `, ${holiday}` : ''}`
    : `${from.slice(5, 7) === addDays(from, 1).slice(5, 7) ? `${Number(from.slice(8))}.` : dayLong(from)} bis ${dayLong(addDays(from, 1))}`;

  return (
    <main>
      <div className="flex items-center gap-2">
        <ToggleButtonGroup fullWidth size="lg" className="flex-1" disallowEmptySelection selectionMode="single" aria-label="Ansicht" selectedKeys={[view]} onSelectionChange={(k) => { const v = [...k][0]; if (v) switchTo(v as View); }}>
          <ToggleButton id="day">Tag</ToggleButton>
          <ToggleButton id="weekend">Wochenende</ToggleButton>
        </ToggleButtonGroup>
        <Button size="lg" variant="ghost" isIconOnly aria-label="Einstellungen" className="-mr-2" onPress={() => { location.hash = 'einstellungen'; }}><Settings size={22} aria-hidden /></Button>
      </div>

      <header className="mt-4 mb-3 flex items-center gap-1.5">
        <div className="min-w-0 flex-1" aria-live="polite">
          <h1 className="text-[1.75rem] leading-none font-semibold tracking-[-0.015em]">{title}</h1>
          <p className="mt-1.5 text-sm leading-tight text-muted">{sub}</p>
        </div>
        {from > first && <Button size="lg" variant="ghost" className="px-3" onPress={() => { setDate(today); scrollTo({ top: 0 }); }}>Heute</Button>}
        <Button size="lg" variant="secondary" isIconOnly aria-label={view === 'day' ? 'Vorheriger Tag' : 'Vorheriges Wochenende'} isDisabled={from <= first} onPress={() => go(-step)}><ChevronLeft size={22} aria-hidden /></Button>
        <Button size="lg" variant="secondary" isIconOnly aria-label={view === 'day' ? 'Nächster Tag' : 'Nächstes Wochenende'} onPress={() => go(step)}><ChevronRight size={22} aria-hidden /></Button>
      </header>

      {error && (
        <Alert status="danger" className="mb-4">
          <Alert.Indicator /><Alert.Content><Alert.Title>Laden hat nicht geklappt</Alert.Title><Alert.Description>{error}</Alert.Description></Alert.Content>
          <Button size="sm" variant="secondary" onPress={() => void refresh(true)}>Nochmal</Button>
        </Alert>
      )}
      {!plan && !error && <Loading weekend={view === 'weekend'} />}
      {plan && <Notices plan={plan} />}
      {plan && view === 'day' && <Day key={plan.days[0].date} day={plan.days[0]} onOpen={setIdea} onTomorrow={() => go(1)} />}
      {plan && view === 'weekend' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-5">{plan.days.map((d) => <DayHead key={d.date} day={d} onOpen={() => { switchTo('day'); setDate(d.date); scrollTo({ top: 0 }); }} />)}</div>
          {plan.days.some((d) => d.allDay.length) && <div className="grid grid-cols-2 gap-3 sm:gap-5">{plan.days.map((d) => <div key={d.date}><AllDay day={d} /></div>)}</div>}
          <WeekendGrid days={plan.days} onOpen={setIdea} />
        </div>
      )}
      <a href="#info" className="mx-auto mt-6 flex min-h-11 w-fit items-center gap-1.5 px-3 text-sm text-muted underline underline-offset-2"><Info size={16} aria-hidden />Woher kommen die Infos?</a>
      <IdeaDrawer idea={idea} onClose={() => setIdea(null)} onHide={hide} />
    </main>
  );
}

function AllDay({ day }: { day: DayPlan }) {
  if (!day.allDay.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Ganztägig">
      {day.allDay.map((e) => <li key={e.id} className="flex items-start gap-2 rounded-xl bg-default px-3 py-1.5 text-sm font-medium"><CalendarDays size={16} className="mt-0.5 shrink-0" aria-hidden />{e.title}</li>)}
    </ul>
  );
}

function Day({ day, onOpen, onTomorrow }: { day: DayPlan; onOpen: (s: Suggestion) => void; onTomorrow: () => void }) {
  const [all, setAll] = useState(false);
  const more = all ? day.more : day.more.slice(0, 3);
  return (
    <div className="space-y-5">
      <DaySummary day={day} onOpen={onOpen} />
      <AllDay day={day} />
      <Timeline day={day} onOpen={onOpen} />
      {day.over && day.isToday && <Button size="lg" fullWidth onPress={onTomorrow}>Was geht morgen?</Button>}
      {more.length > 0 && (
        <section>
          <h2 className="mb-1.5 text-sm font-semibold">Geht auch</h2>
          <IdeaList items={more} onOpen={onOpen} />
          {more.length < day.more.length && <Button variant="ghost" fullWidth size="lg" onPress={() => setAll(true)}>{day.more.length - more.length} weitere zeigen</Button>}
        </section>
      )}
    </div>
  );
}

/** Hinweise nur, wenn etwas fehlt */
function Notices({ plan }: { plan: PlanResponse }) {
  const { calendar, calendarMessage, weather, activities } = plan.status;
  const list: { text: string; link?: boolean }[] = [];
  if (calendar === 'off') list.push({ text: 'Euer Familienkalender ist noch nicht verbunden.', link: true });
  if (calendar === 'error') list.push({ text: calendarMessage ?? 'Der Kalender antwortet gerade nicht.', link: true });
  if (calendar === 'stale') list.push({ text: 'Der Kalender antwortet gerade nicht, ihr seht den letzten Stand.' });
  if (weather === 'error') list.push({ text: 'Das Wetter ist gerade nicht abrufbar. Vorschläge sind nicht aufs Wetter abgestimmt.' });
  if (weather === 'stale') list.push({ text: 'Das Wetter ist nicht ganz frisch.' });
  if (activities === 'error') list.push({ text: 'Ein Teil der Veranstaltungen ließ sich nicht laden.' });
  if (!list.length) return null;
  return (
    <ul className="mb-4 space-y-2">
      {list.map((n) => (
        <li key={n.text} className="flex items-center justify-between gap-3 rounded-2xl bg-[#fdf0d5] px-4 py-3 text-sm text-[#5c3b06]">
          <span>{n.text}</span>{n.link && <a href="#einstellungen" className="shrink-0 font-semibold underline underline-offset-2">{calendar === 'off' ? 'Verbinden' : 'Prüfen'}</a>}
        </li>
      ))}
    </ul>
  );
}

function Loading({ weekend }: { weekend: boolean }) {
  return (
    <div role="status" aria-label="Wird geladen" className={weekend ? 'grid grid-cols-2 gap-3' : 'space-y-6'}>
      {(weekend ? [1, 2] : [1]).map((n) => (
        <div key={n} className="space-y-4"><Skeleton className={`rounded-[28px] ${weekend ? 'h-32' : 'h-64'}`} /><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-24 rounded-2xl" /></div>
      ))}
    </div>
  );
}
