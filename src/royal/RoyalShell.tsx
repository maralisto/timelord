import { Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { markIntroPlayed, prefersReducedMotion, shouldPlayIntro, useDesign } from '../design';
import { isoWeek, parts, weekdayIdx } from '../lib/dates';
import { MONTHS, WD_LONG, WD_SHORT } from '../lib/format';
import { ROUTES, SAVE_LABEL, SaveNotices, onMenuKey, useRoute } from '../routes';
import { useStore } from '../store';
import { Ransom, Star } from './Ransom';
import './royal.css';

/** Neigung, Einzug und Schriftgröße je Menüpunkt – bewusst unregelmäßig. */
const TILT = [
  { rot: -6, dx: 4, size: 2.4 },
  { rot: -3, dx: 28, size: 1.9 },
  { rot: -7, dx: 12, size: 2.6 },
  { rot: -2, dx: 32, size: 1.85 },
  { rot: -5, dx: 8, size: 2.3 },
  { rot: -3, dx: 36, size: 2.05 },
  { rot: -6, dx: 14, size: 1.8 },
];

/** Dauer des Intros und Zeitpunkt, ab dem es den Blick auf die App freigibt. */
const INTRO_MS = 1650;
const INTRO_REVEAL_MS = 1150;
/** So lange braucht der Wischer, bis er die alte Seite ganz verdeckt. */
const WIPE_COVER_MS = 190;

const vars = (v: Record<string, string | number>) => v as CSSProperties;

export function RoyalShell() {
  const { saveState, today } = useStore();
  const { setDesign } = useDesign();
  const route = useRoute();

  const [intro, setIntro] = useState(() => shouldPlayIntro('royal'));
  /** Die gerade sichtbare Seite; folgt `route` erst, wenn der Wischer die alte verdeckt. */
  const [shown, setShown] = useState(route);
  const [wipe, setWipe] = useState(0);
  /** Verzögerung, mit der die Seitenelemente einfliegen (nach Intro bzw. Wischer). */
  const [enter, setEnter] = useState(intro ? INTRO_REVEAL_MS : 60);

  useEffect(() => {
    if (!intro) return;
    markIntroPlayed('royal');
    const timer = setTimeout(() => setIntro(false), INTRO_MS);
    return () => clearTimeout(timer);
  }, [intro]);

  useEffect(() => {
    if (route === shown) return;
    const swap = () => {
      setEnter(110);
      setShown(route);
      window.scrollTo(0, 0);
    };
    if (prefersReducedMotion()) {
      swap();
      return;
    }
    setWipe((n) => n + 1);
    const timer = setTimeout(swap, WIPE_COVER_MS);
    return () => clearTimeout(timer);
  }, [route, shown]);

  // Die Markierung gleitet zum gewählten Menüpunkt; dessen Lage wird ausgemessen.
  const navRef = useRef<HTMLElement>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
      if (el) setCursor({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    };
    measure();
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    return () => window.removeEventListener('resize', measure);
  }, [route]);

  const routeIndex = ROUTES.findIndex((r) => r.id === route);
  const shownRoute = ROUTES.find((r) => r.id === shown)!;
  const Page = shownRoute.page;
  const date = parts(today);
  const weekday = weekdayIdx(today);

  return (
    <div className="rx-app" style={vars({ '--rx-enter': `${intro ? INTRO_REVEAL_MS : 0}ms` })}>
      <div className="rx-bg" aria-hidden="true">
        <div className="rx-bg-burst" />
        <div className="rx-bg-dots" />
        <Star className="rx-star rx-star-1" />
        <Star className="rx-star rx-star-2" />
        <Star className="rx-star rx-star-3" />
        <Star className="rx-star rx-star-4" />
        <div className="rx-ghost" key={shown}>
          {shownRoute.label}
        </div>
      </div>

      <aside className="rx-side">
        <div className="rx-slab rx-slab-edge" aria-hidden="true" />
        <div className="rx-slab" aria-hidden="true" />
        <Star className="rx-star rx-star-5" />
        <Star className="rx-star rx-star-6" />
        <a className="rx-brand" href="#/uebersicht" aria-label="TimeLord Royal – zur Übersicht">
          <Clock />
          <Ransom text="TimeLord" />
          <span className="rx-brand-tag" aria-hidden="true">
            Royal
          </span>
        </a>

        <nav className="rx-menu" ref={navRef} onKeyDown={onMenuKey} aria-label="Hauptmenü">
          {cursor ? (
            <span
              className="rx-cursor"
              aria-hidden="true"
              style={vars({
                '--x': `${cursor.x}px`,
                '--y': `${cursor.y}px`,
                '--w': `${cursor.w}px`,
                '--h': `${cursor.h}px`,
                '--rot': `${TILT[routeIndex].rot}deg`,
              })}
            >
              <span className="rx-cursor-red" />
              <span className="rx-cursor-white" />
              <Star className="rx-cursor-star" />
            </span>
          ) : null}
          {ROUTES.map((r, i) => (
            <a
              key={r.id}
              href={`#/${r.id}`}
              className={`rx-item${r.id === route ? ' active' : ''}`}
              aria-current={r.id === route ? 'page' : undefined}
              style={vars({ '--i': i, '--rot': `${TILT[i].rot}deg`, '--dx': `${TILT[i].dx}px`, '--size': `${TILT[i].size}rem` })}
            >
              <r.icon size={20} />
              <span>{r.label}</span>
            </a>
          ))}
        </nav>

        <div className="rx-foot">
          <div
            className="rx-date"
            role="img"
            aria-label={`${WD_LONG[weekday]}, ${date.d}. ${MONTHS[date.m - 1]} ${date.y}, Kalenderwoche ${isoWeek(today)}`}
          >
            <span className="rx-date-day">{date.d}</span>
            <span className="rx-date-month">/{date.m}</span>
            <span className="rx-date-wd">{WD_SHORT[weekday]}</span>
            <span className="rx-date-kw">KW {isoWeek(today)}</span>
          </div>
          <div className={`rx-save rx-save-${saveState}`}>
            <Star className="rx-save-star" />
            {SAVE_LABEL[saveState]}
          </div>
          <button className="rx-switch" onClick={() => setDesign('classic')} title="Zum klassischen Design wechseln">
            Klassisches Design
          </button>
          <button className="rx-switch" onClick={() => setDesign('metro')} title="Zum Metro-Design wechseln">
            Metro-Design
          </button>
        </div>
      </aside>

      <main className="main rx-main">
        <SaveNotices />
        <div className="rx-page" key={shown} style={vars({ '--rx-enter': `${enter}ms` })}>
          <Suspense fallback={<p className="rx-loading">Lädt …</p>}>
            <Page />
          </Suspense>
        </div>
      </main>

      {wipe > 0 ? (
        <div className="rx-wipe" key={wipe} aria-hidden="true">
          <span className="rx-wipe-white" />
          <span className="rx-wipe-red" />
          <span className="rx-wipe-black" />
          <Star className="rx-wipe-star" />
        </div>
      ) : null}

      {intro ? (
        <div className="rx-intro" aria-hidden="true">
          <div className="rx-intro-burst" />
          <Star className="rx-intro-star" />
          <div className="rx-intro-title">
            <Ransom text="TimeLord" />
            <span className="rx-intro-tag">Royal</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Stern mit Zeigern, die die echte Uhrzeit zeigen; der Sekundenzeiger tickt. */
function Clock() {
  const [start] = useState(() => {
    const now = new Date();
    return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  });
  // Negative Verzögerung = die Animation ist beim Start schon so weit wie die Uhrzeit.
  return (
    <svg className="rx-clock" viewBox="0 0 100 100" aria-hidden="true">
      <path className="rx-clock-face" d="M50 0 63 32 98 36 71 56 80 93 50 72 19 90 30 57 2 33 38 33Z" />
      <line className="rx-clock-hour" x1="50" y1="52" x2="50" y2="34" style={{ animationDelay: `-${start % 43200}s` }} />
      <line className="rx-clock-minute" x1="50" y1="52" x2="50" y2="26" style={{ animationDelay: `-${start % 3600}s` }} />
      <line className="rx-clock-second" x1="50" y1="52" x2="50" y2="24" style={{ animationDelay: `-${start % 60}s` }} />
    </svg>
  );
}
