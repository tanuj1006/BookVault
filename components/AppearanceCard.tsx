'use client';

import { useEffect, useState } from 'react';
import { getTextSize, getTheme, setTextSize, setTheme, TEXT_SIZES, THEMES, type TextSize, type Theme } from '@/lib/appearance';

/** Light / dark / system theme and text size. Saved on this device only. */
export default function AppearanceCard() {
  const [theme, setThemeState] = useState<Theme | null>(null);
  const [size, setSizeState] = useState<TextSize | null>(null);

  // Read after mount: localStorage is not available on the server.
  useEffect(() => {
    setThemeState(getTheme());
    setSizeState(getTextSize());
  }, []);

  return (
    <section className="card settings-card" aria-labelledby="appearance-h">
      <h2 id="appearance-h">Appearance</h2>
      <div className="field">
        <span className="label" id="theme-l">Theme</span>
        <div className="segmented fit" role="group" aria-labelledby="theme-l">
          {THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={theme === t.id} onClick={() => { setTheme(t.id); setThemeState(t.id); }}>
              {t.label}
            </button>
          ))}
        </div>
        <p className="note">System follows your phone or computer&apos;s own light/dark setting.</p>
      </div>
      <div className="field">
        <span className="label" id="size-l">Text size</span>
        <div className="segmented fit" role="group" aria-labelledby="size-l">
          {TEXT_SIZES.map((s) => (
            <button key={s.id} type="button" aria-pressed={size === s.id} onClick={() => { setTextSize(s.id); setSizeState(s.id); }}>
              {s.label}
            </button>
          ))}
        </div>
        <p className="size-preview">The quick brown fox reads a good book on a rainy afternoon.</p>
      </div>
      <p className="note">Saved on this device, so your phone and PC can look different.</p>
    </section>
  );
}
