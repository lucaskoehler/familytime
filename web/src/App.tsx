import { useEffect, useState } from 'react';
import { MODULES } from './modules/index.ts';
import { InfoView } from './settings/InfoView.tsx';
import { SettingsView } from './settings/SettingsView.tsx';

const read = () => location.hash.replace(/^#\/?/, '');

export function App() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const f = () => { setRoute(read()); scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  if (route === 'einstellungen') return <SettingsView onBack={() => { location.hash = ''; }} />;

  if (route === 'info') return <InfoView />;

  const mod = MODULES.find((m) => m.id === route) ?? MODULES[0];
  const View = mod.view;
  return (
    <div className={`mx-auto max-w-3xl px-4 lg:max-w-6xl lg:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] ${MODULES.length > 1 ? 'pb-28' : 'pb-[max(2rem,env(safe-area-inset-bottom))]'}`}>
      <View />
      {MODULES.length > 1 && (
        <nav className="fixed inset-x-0 bottom-0 flex justify-center gap-2 bg-surface px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {MODULES.map((m) => (
            <a key={m.id} href={`#${m.id}`} aria-current={m === mod ? 'page' : undefined} className={`flex min-w-20 flex-col items-center gap-0.5 rounded-xl py-1.5 text-sm ${m === mod ? 'text-accent' : 'text-muted'}`}><m.icon size={22} aria-hidden />{m.label}</a>
          ))}
        </nav>
      )}
    </div>
  );
}
