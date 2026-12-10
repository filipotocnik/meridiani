import { useEffect, useState } from 'react';
import type { MapTheme } from '@meridiani/components';
import { THEME_KEY } from './theme';

// Shranjena izbira ima prednost pred nastavitvijo sistema
const initialTheme = (): MapTheme => {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export function useTheme() {
  const [theme, setTheme] = useState<MapTheme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    setTheme(next);
  };

  return { theme, toggleTheme };
}
