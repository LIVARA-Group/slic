import { useSyncExternalStore } from 'react';

/**
 * Appearance store: accent, density, corner radius and text size.
 * Light/dark itself stays with next-themes.
 *
 * Everything is applied as inline CSS variables on <html>, so no global.css is needed:
 *  - --accent / --accent-foreground / --focus   accent color (re-applied when the theme flips)
 *  - --radius                                   corner radius
 *  - --spacing                                  Tailwind v4's spacing unit, which scales all p-*, gap-*, size-*
 *  - font-size                                  rem base
 */

export type AccentId = 'blue' | 'violet' | 'pink' | 'orange' | 'green' | 'teal';
export type DensityId = 'compact' | 'default' | 'comfortable';

interface Tone {
  accent: string;
  foreground: string;
}

export interface AccentOption {
  id: AccentId;
  label: string;
  /** null = keep the theme's own accent */
  light: Tone | null;
  dark: Tone | null;
}

const WHITE = 'oklch(0.99 0 0)';
const INK = 'oklch(0.2 0.02 260)';

export const ACCENTS: readonly AccentOption[] = [
  { id: 'blue', label: 'Blue', light: null, dark: null },
  {
    id: 'violet',
    label: 'Violet',
    light: { accent: 'oklch(0.56 0.22 295)', foreground: WHITE },
    dark: { accent: 'oklch(0.68 0.19 295)', foreground: WHITE },
  },
  {
    id: 'pink',
    label: 'Pink',
    light: { accent: 'oklch(0.6 0.23 350)', foreground: WHITE },
    dark: { accent: 'oklch(0.7 0.2 350)', foreground: WHITE },
  },
  {
    id: 'orange',
    label: 'Orange',
    light: { accent: 'oklch(0.7 0.18 50)', foreground: INK },
    dark: { accent: 'oklch(0.76 0.17 55)', foreground: INK },
  },
  {
    id: 'green',
    label: 'Green',
    light: { accent: 'oklch(0.58 0.17 152)', foreground: WHITE },
    dark: { accent: 'oklch(0.72 0.18 152)', foreground: INK },
  },
  {
    id: 'teal',
    label: 'Teal',
    light: { accent: 'oklch(0.58 0.12 195)', foreground: WHITE },
    dark: { accent: 'oklch(0.76 0.13 195)', foreground: INK },
  },
];

const DEFAULT_SWATCH: Tone = { accent: 'oklch(0.62 0.195 254)', foreground: WHITE };

/** Colors for drawing an accent swatch in the current theme. */
export function accentSwatch(option: AccentOption, dark: boolean): Tone {
  return (dark ? option.dark : option.light) ?? DEFAULT_SWATCH;
}

export const DENSITIES: readonly {
  id: DensityId;
  label: string;
  description: string;
  spacing: string | null;
}[] = [
  { id: 'compact', label: 'Compact', description: 'Fits more on screen', spacing: '0.225rem' },
  { id: 'default', label: 'Default', description: 'Balanced', spacing: null },
  {
    id: 'comfortable',
    label: 'Comfortable',
    description: 'More breathing room',
    spacing: '0.275rem',
  },
];

export interface Appearance {
  accent: AccentId;
  density: DensityId;
  /** rem */
  radius: number;
  /** px */
  fontSize: number;
}

export const DEFAULT_APPEARANCE: Appearance = {
  accent: 'blue',
  density: 'default',
  radius: 0.5,
  fontSize: 16,
};

const STORAGE_KEY = 'slic:appearance';

function clamp(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitize(raw: unknown): Appearance {
  const value = isRecord(raw) ? raw : {};

  return {
    accent: ACCENTS.find((item) => item.id === value.accent)?.id ?? DEFAULT_APPEARANCE.accent,

    density: DENSITIES.find((item) => item.id === value.density)?.id ?? DEFAULT_APPEARANCE.density,

    radius: clamp(value.radius, 0, 1, DEFAULT_APPEARANCE.radius),
    fontSize: clamp(value.fontSize, 14, 18, DEFAULT_APPEARANCE.fontSize),
  };
}

function write(value: Appearance) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // storage can be blocked (private mode); the setting still applies for this session
  }
}

function read(): Appearance {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

function setVar(name: string, value: string | null) {
  const style = document.documentElement.style;
  if (value === null) style.removeProperty(name);
  else style.setProperty(name, value);
}

function isDark() {
  const root = document.documentElement;
  return root.classList.contains('dark') || root.dataset.theme === 'dark';
}

function apply(value: Appearance) {
  const accent = ACCENTS.find((item) => item.id === value.accent);
  const tone = isDark() ? accent?.dark : accent?.light;

  setVar('--accent', tone?.accent ?? null);
  setVar('--accent-foreground', tone?.foreground ?? null);
  setVar('--focus', tone?.accent ?? null);

  setVar('--radius', value.radius === DEFAULT_APPEARANCE.radius ? null : `${value.radius}rem`);
  setVar(
    'font-size',
    value.fontSize === DEFAULT_APPEARANCE.fontSize ? null : `${value.fontSize}px`,
  );
  setVar('--spacing', DENSITIES.find((item) => item.id === value.density)?.spacing ?? null);
}

let current: Appearance = read();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAppearance() {
  return current;
}

export function setAppearance(patch: Partial<Appearance>) {
  current = sanitize({ ...current, ...patch });
  write(current);
  apply(current);
  emit();
}

export function resetAppearance() {
  current = DEFAULT_APPEARANCE;
  write(current);
  apply(current);
  emit();
}

export function useAppearance() {
  return useSyncExternalStore(subscribe, getAppearance, () => DEFAULT_APPEARANCE);
}

let stopInit: (() => void) | null = null;

/**
 * Applies the saved appearance and keeps it in sync with theme flips and other tabs.
 * Call once at app start (e.g. in main.tsx). Safe to call again: repeat calls do nothing.
 */
export function initAppearance() {
  if (typeof window === 'undefined' || stopInit) return () => {};

  apply(current);

  // accent has separate light/dark values, so re-apply whenever next-themes flips the theme
  const observer = new MutationObserver(() => apply(current));
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme'],
  });

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    current = read();
    apply(current);
    emit();
  };
  window.addEventListener('storage', onStorage);

  stopInit = () => {
    observer.disconnect();
    window.removeEventListener('storage', onStorage);
    stopInit = null;
  };

  return stopInit;
}
