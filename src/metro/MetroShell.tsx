import { Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { markIntroPlayed, prefersReducedMotion, shouldPlayIntro, useDesign } from '../design';
import { isoWeek, parts, weekdayIdx } from '../lib/dates';
import { MONTHS, WD_LONG } from '../lib/format';
import { ROUTES, SAVE_LABEL, SaveNotices, onMenuKey, useRoute } from '../routes';
import { useStore } from '../store';
import type { ISODate } from '../types';
import './metro.css';

/** Dauer des Intros und Zeitpunkt, ab dem es den Blick auf die App freigibt. */
const INTRO_MS = 1550;
const INTRO_REVEAL_MS = 1100;
/** So lange dreht sich die alte Seite weg, bevor die neue hereindreht. */
const LEAVE_MS = 150;

const vars = (v: Record<string, string | number>) => v as CSSProperties;

export function MetroShell() {
  const { saveState, today } = useStore();
  const { setDesign } = useDesign();
  const route = useRoute();

  const [intro, setIntro] = useState(() => shouldPlayIntro('metro'));
  /** Die gerade sichtbare Seite; folgt `route` erst, wenn die alte weggedreht ist. */
  const [shown, setShown] = useState(route);
  /** Zuletzt ging es im Menü nach oben: Die Drehtür läuft dann andersherum. */
  const [back, setBack] = useState(false);
  /** Verzögerung, mit der die Seitenteile hereindrehen (nach dem Intro). */
  const [enter, setEnter] = useState(intro ? INTRO_REVEAL_MS : 0);

  const routeIndex = ROUTES.findIndex((r) => r.id === route);
  const shownIndex = ROUTES.findIndex((r) => r.id === shown);
  const leaving = route !== shown;

  useEffect(() => {
    if (!intro) return;
    markIntroPlayed('metro');
    const timer = setTimeout(() => setIntro(false), INTRO_MS);
    return () => clearTimeout(timer);
  }, [intro]);

  useEffect(() => {
    if (!leaving) return;
    const swap = () => {
      setEnter(0);
      setBack(routeIndex < shownIndex);
      setShown(route);
      window.scrollTo(0, 0);
    };
    if (prefersReducedMotion()) {
      swap();
      return;
    }
    const timer = setTimeout(swap, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving, route, routeIndex, shownIndex]);

  // Die Laufschrift hinter der Seite rückt so weit, dass der gewählte Bereich vorne steht.
  const twistRef = useRef<HTMLDivElement>(null);
  const [twistX, setTwistX] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const el = twistRef.current?.querySelector<HTMLElement>('.current');
      if (el) setTwistX(el.offsetLeft);
    };
    measure();
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    return () => window.removeEventListener('resize', measure);
  }, [route]);

  // In schmalen Fenstern ist das Menü eine waagrechte Leiste: Der gewählte Punkt rückt nach vorne.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && el) nav.scrollTo({ left: el.offsetLeft, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [route]);

  const Page = ROUTES[shownIndex].page;
  const turnsBack = leaving ? routeIndex < shownIndex : back;

  return (
    <div className="mx-app" style={vars({ '--mx-enter': `${intro ? INTRO_REVEAL_MS : 0}ms` })}>
      <div className="mx-twist" aria-hidden="true">
        <div className="mx-twist-strip" ref={twistRef} style={vars({ '--x': `${-twistX}px` })}>
          {ROUTES.map((r) => (
            <span key={r.id} className={r.id === route ? 'current' : undefined}>
              {r.label}
            </span>
          ))}
        </div>
      </div>

      <aside className="mx-side">
        <a className="mx-brand" href="#/uebersicht" aria-label="TimeLord – zur Übersicht">
          <ClockTile />
        </a>

        <nav className="mx-menu" ref={navRef} onKeyDown={onMenuKey} aria-label="Hauptmenü">
          {ROUTES.map((r, i) => (
            <a
              key={r.id}
              href={`#/${r.id}`}
              className={r.id === route ? 'active' : undefined}
              aria-current={r.id === route ? 'page' : undefined}
              style={vars({ '--i': i })}
            >
              {r.label}
            </a>
          ))}
        </nav>

        <div className="mx-foot">
          <Now today={today} />
          <div className={`mx-save mx-save-${saveState}`}>{SAVE_LABEL[saveState]}</div>
          <div className="mx-switch">
            <span>Design</span>
            <button onClick={() => setDesign('classic')} title="Zum klassischen Design wechseln">
              Klassisch
            </button>
            <button onClick={() => setDesign('royal')} title="Zum Royal-Design wechseln">
              Royal
            </button>
          </div>
        </div>
      </aside>

      <main className="main mx-main">
        <SaveNotices />
        <div
          className={`mx-page${leaving ? ' leaving' : ''}${turnsBack ? ' back' : ''}`}
          key={shown}
          style={vars({ '--mx-enter': `${enter}ms` })}
        >
          <Suspense
            fallback={
              <div className="mx-loading">
                Lädt …
                <Dots />
              </div>
            }
          >
            <Page />
          </Suspense>
        </div>
      </main>

      {intro ? (
        <div className="mx-intro" aria-hidden="true">
          <div className="mx-intro-title">TimeLord</div>
          <div className="mx-intro-pivot">
            {ROUTES.map((r) => (
              <span key={r.id}>{r.label}</span>
            ))}
          </div>
          <Dots />
        </div>
      ) : null}
    </div>
  );
}

const clockTime = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

/** Uhrzeit und Datum wie auf einem Sperrbildschirm; die Uhrzeit läuft mit. */
function Now({ today }: { today: ISODate }) {
  const [time, setTime] = useState(clockTime);
  useEffect(() => {
    const timer = setInterval(() => setTime(clockTime()), 1000);
    return () => clearInterval(timer);
  }, []);

  const date = parts(today);
  const weekday = weekdayIdx(today);
  return (
    <div
      className="mx-now"
      role="img"
      aria-label={`${time} Uhr, ${WD_LONG[weekday]}, ${date.d}. ${MONTHS[date.m - 1]} ${date.y}, Kalenderwoche ${isoWeek(today)}`}
    >
      <span className="mx-now-time">{time}</span>
      <span className="mx-now-day">{WD_LONG[weekday]}</span>
      <span className="mx-now-date">
        {date.d}. {MONTHS[date.m - 1]} · KW {isoWeek(today)}
      </span>
    </div>
  );
}

/** Kachel mit Zeigern, die die echte Uhrzeit zeigen. */
function ClockTile() {
  const [start] = useState(() => {
    const now = new Date();
    return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  });
  // Negative Verzögerung = die Animation ist beim Start schon so weit wie die Uhrzeit.
  return (
    <svg className="mx-clock" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="14" />
      <line className="mx-clock-hour" x1="24" y1="24" x2="24" y2="16.5" style={{ animationDelay: `-${start % 43200}s` }} />
      <line className="mx-clock-minute" x1="24" y1="24" x2="24" y2="13" style={{ animationDelay: `-${start % 3600}s` }} />
    </svg>
  );
}

/** Fünf Punkte, die durchs Bild ziehen: Es wird gearbeitet, Dauer unbekannt. */
function Dots() {
  return (
    <span className="mx-dots" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
