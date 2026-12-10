import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';

/**
 * 'classic': das ursprüngliche Design.
 * 'royal':   zweite Version mit schrägen Menüs in Rot, Schwarz und Weiß samt Animationen.
 * 'metro':   dritte Version: Schwarz, große dünne Schrift in Kleinbuchstaben, Kacheln und Drehtür-Übergänge.
 * Alle teilen sich Seiten, Rechenlogik und Datendatei; die Wahl merkt sich der Browser.
 */
export type Design = 'classic' | 'royal' | 'metro';

export const DESIGNS: { id: Design; label: string; desc: string }[] = [
  { id: 'classic', label: 'Klassisch', desc: 'Ruhig und sachlich, mit hellem und dunklem Modus.' },
  { id: 'royal', label: 'Royal', desc: 'Rot, Schwarz und Weiß mit schrägen Menüs, Schnipsel-Schrift und Animationen.' },
  {
    id: 'metro',
    label: 'Metro',
    desc: 'Schwarz mit großer, dünner Schrift in Kleinbuchstaben, Kacheln und Drehtür-Übergängen.',
  },
];

const DESIGN_KEY = 'timelord.design';
const introKey = (design: Design) => `timelord.${design}.intro`;

const ICONS: Record<Design, string> = {
  classic:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%234f46e5'/%3E%3Ccircle cx='16' cy='16' r='9' fill='none' stroke='%23fff' stroke-width='2.4'/%3E%3Cpath d='M16 10.5V16l3.6 2.4' fill='none' stroke='%23fbbf24' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E",
  royal:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23e60012'/%3E%3Cpath d='M16 1l4.2 10.2L31 11.5l-8.6 6.4L25.6 29 16 22.9 6.2 28.8l3.5-10.6L1 10.6l11.5.4z' fill='%23000'/%3E%3Cpath d='M16 10.5V17l3.8 2' fill='none' stroke='%23fff' stroke-width='2.6'/%3E%3C/svg%3E",
  metro:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23ec008c'/%3E%3Cstop offset='1' stop-color='%23f58220'/%3E%3C/linearGradient%3E%3Crect width='32' height='32' fill='url(%23g)'/%3E%3Ccircle cx='16' cy='16' r='9.5' fill='none' stroke='%23fff' stroke-width='2'/%3E%3Cpath d='M16 10.5V16h4.5' fill='none' stroke='%23fff' stroke-width='2'/%3E%3C/svg%3E",
};

function readDesign(): Design {
  try {
    const stored = localStorage.getItem(DESIGN_KEY);
    return DESIGNS.find((d) => d.id === stored)?.id ?? 'classic';
  } catch {
    return 'classic';
  }
}

// Schon vor dem ersten Rendern setzen, damit auch der Ladebildschirm im richtigen Design erscheint.
document.documentElement.dataset.design = readDesign();

/** Auf dieses Design wurde in diesem Fenster gerade umgeschaltet: Sein Intro läuft dann noch einmal. */
let justSwitched: Design | null = null;

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Das Intro eines Designs läuft einmal je Browser-Sitzung und bei jedem Umschalten auf dieses Design. */
export function shouldPlayIntro(design: Design): boolean {
  if (prefersReducedMotion()) return false;
  if (justSwitched === design) return true;
  try {
    return sessionStorage.getItem(introKey(design)) !== '1';
  } catch {
    return true;
  }
}

export function markIntroPlayed(design: Design): void {
  justSwitched = null;
  try {
    sessionStorage.setItem(introKey(design), '1');
  } catch {
    // Ohne Sitzungsspeicher läuft das Intro eben bei jedem Laden.
  }
}

const DesignContext = createContext<{ design: Design; setDesign: (design: Design) => void } | null>(null);

export function useDesign() {
  const value = useContext(DesignContext);
  if (!value) throw new Error('DesignProvider fehlt');
  return value;
}

export function DesignProvider({ children }: { children: ReactNode }) {
  const [design, setState] = useState<Design>(readDesign);

  const setDesign = useCallback((next: Design) => {
    justSwitched = next;
    try {
      localStorage.setItem(DESIGN_KEY, next);
    } catch {
      // Dann gilt die Wahl nur bis zum Neuladen.
    }
    setState(next);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.design = design;
    document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', ICONS[design]);
  }, [design]);

  // Umschalten in einem anderen Fenster übernehmen.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DESIGN_KEY) setState(readDesign());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return <DesignContext.Provider value={{ design, setDesign }}>{children}</DesignContext.Provider>;
}
