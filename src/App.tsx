import { LayoutGrid, Sparkles } from 'lucide-react';
import { Suspense } from 'react';
import { useDesign } from './design';
import { MetroShell } from './metro/MetroShell';
import { ROUTES, SAVE_LABEL, SaveNotices, useRoute } from './routes';
import { RoyalShell } from './royal/RoyalShell';
import { useStore } from './store';

export function App() {
  const { design } = useDesign();
  if (design === 'royal') return <RoyalShell />;
  if (design === 'metro') return <MetroShell />;
  return <ClassicShell />;
}

function ClassicShell() {
  const { saveState } = useStore();
  const { setDesign } = useDesign();
  const route = useRoute();
  const Page = ROUTES.find((r) => r.id === route)!.page;

  return (
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#/uebersicht">
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="var(--primary)" />
            <circle cx="16" cy="16" r="9" fill="none" stroke="#fff" strokeWidth="2.4" />
            <path d="M16 10.5V16l3.6 2.4" fill="none" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>TimeLord</span>
        </a>
        <nav>
          {ROUTES.map((r) => (
            <a key={r.id} href={`#/${r.id}`} className={r.id === route ? 'active' : ''} aria-current={r.id === route ? 'page' : undefined}>
              <r.icon size={18} />
              <span>{r.label}</span>
            </a>
          ))}
        </nav>
        <div className="design-switches">
          <button className="design-switch" onClick={() => setDesign('royal')} title="Zum Royal-Design wechseln">
            <Sparkles size={15} />
            <span>Royal-Design</span>
          </button>
          <button className="design-switch" onClick={() => setDesign('metro')} title="Zum Metro-Design wechseln">
            <LayoutGrid size={15} />
            <span>Metro-Design</span>
          </button>
        </div>
        <div className={`save-state save-${saveState}`}>{SAVE_LABEL[saveState]}</div>
      </aside>

      <main className="main">
        <SaveNotices />
        <Suspense fallback={<p className="muted">Lädt …</p>}>
          <Page />
        </Suspense>
      </main>
    </div>
  );
}
