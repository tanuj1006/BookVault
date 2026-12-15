// Theme and text size are kept per device (a phone in dark mode, a PC in light), in localStorage.

export type Theme = 'system' | 'light' | 'dark';
export type TextSize = 'small' | 'normal' | 'large' | 'xl';

export const THEMES: { id: Theme; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export const TEXT_SIZES: { id: TextSize; label: string }[] = [
  { id: 'small', label: 'Small' },
  { id: 'normal', label: 'Default' },
  { id: 'large', label: 'Large' },
  { id: 'xl', label: 'Larger' },
];

const THEME_KEY = 'bv-theme';
const SIZE_KEY = 'bv-size';

/**
 * Runs in <head> before the page paints, so there is no flash of the wrong theme.
 * Kept as plain ES5 text: it is inlined, not bundled. window.bvApply re-applies after a change.
 */
export const APPEARANCE_SCRIPT = `(function(){
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  function apply(){
    var t, s;
    try { t = localStorage.getItem('${THEME_KEY}'); s = localStorage.getItem('${SIZE_KEY}'); } catch (e) {}
    var dark = t === 'dark' || (t !== 'light' && mq.matches);
    var el = document.documentElement;
    el.setAttribute('data-theme', dark ? 'dark' : 'light');
    if (s && s !== 'normal') el.setAttribute('data-size', s); else el.removeAttribute('data-size');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#121211' : '#F2F1EE');
  }
  apply();
  window.bvApply = apply;
  document.addEventListener('DOMContentLoaded', apply); // the theme-color meta may come after this script
  if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply);
})();`;

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return allowed.includes(v as T) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getTheme(): Theme {
  return read(THEME_KEY, THEMES.map((t) => t.id), 'system');
}

export function getTextSize(): TextSize {
  return read(SIZE_KEY, TEXT_SIZES.map((t) => t.id), 'normal');
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode: still applies for this visit below
  }
  const w = window as unknown as { bvApply?: () => void };
  w.bvApply?.();
}

export const setTheme = (t: Theme) => store(THEME_KEY, t);
export const setTextSize = (s: TextSize) => store(SIZE_KEY, s);
