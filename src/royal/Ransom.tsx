import type { CSSProperties } from 'react';

/** Deterministic pseudo-randomness so that a word looks the same on every render. */
function rand(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Background per letter: white scrap, black scrap or no background. */
const PAPERS = ['w', 'k', 'n'] as const;
const FONT_COUNT = 5;

/**
 * Lettering as if cut out of newspapers: every letter with its own typeface, size, tilt
 * and its own paper. Purely decorative; the text itself belongs in the aria-label
 * of the surrounding element.
 */
export function Ransom({ text }: { text: string }) {
  let index = 0;
  let lastPaper = '';
  const words = text.split(' ').filter(Boolean);

  return (
    <span className="rx-ransom" aria-hidden="true">
      {words.map((word, w) => (
        <span className="rx-word" key={w}>
          {[...word].map((ch) => {
            const i = index++;
            const seed = ch.codePointAt(0)! * 31 + i * 977 + text.length;
            let paper: string = i === 0 ? 'w' : PAPERS[Math.floor(rand(seed) * PAPERS.length)];
            // Two identical scraps next to each other look like a bar.
            if (paper === lastPaper && paper !== 'n') paper = paper === 'w' ? 'k' : 'w';
            lastPaper = paper;
            const font = Math.floor(rand(seed + 1) * FONT_COUNT);
            const lower = font >= 2 && rand(seed + 2) < 0.35 && ch.toLowerCase() !== ch.toUpperCase();
            const style = {
              '--i': i,
              '--r': `${((rand(seed + 3) - 0.5) * 16).toFixed(1)}deg`,
              '--y': `${((rand(seed + 4) - 0.5) * 0.18).toFixed(3)}em`,
              '--s': (i === 0 ? 1.28 : 0.86 + rand(seed + 5) * 0.34).toFixed(2),
            } as CSSProperties;
            return (
              <span className={`rx-letter rx-paper-${paper} rx-font-${font}`} style={style} key={i}>
                {lower ? ch.toLowerCase() : ch.toUpperCase()}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

/** Five-pointed, slightly crooked star, as if cut with scissors. */
export function Star({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 0 63 32 98 36 71 56 80 93 50 72 19 90 30 57 2 33 38 33Z" fill="currentColor" />
    </svg>
  );
}
