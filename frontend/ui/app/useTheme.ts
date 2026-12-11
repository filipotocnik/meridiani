import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { MapTheme } from '@meridiani/components';
import { THEME_KEY } from './theme';
import { readPreference, savePreference } from './preferences';

// Shranjena izbira ima prednost pred nastavitvijo sistema
const initialTheme = (): MapTheme => {
  const saved = readPreference(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export function useTheme() {
  const [theme, setTheme] = useState<MapTheme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const apply = () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      savePreference(THEME_KEY, next);
      setTheme(next);
    };
    if (document.startViewTransition && CSS.supports('selector(:active-view-transition-type(atlas-theme))') &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition({ update: () => flushSync(apply), types: ['atlas-theme'] });
    } else {
      apply();
    }
  };

  return { theme, toggleTheme };
}
