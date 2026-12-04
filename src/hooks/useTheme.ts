import { useEffect } from 'react';

export type Theme = 'light' | 'dark' | 'system';

// Nocturne is dark only; the theme switch was removed. Kept so existing callers compile.
const setTheme = (_theme: Theme) => {};

export function useTheme() {
  useEffect(() => {
    document.documentElement.dataset.theme = 'dark';
  }, []);

  return { theme: 'dark' as const, resolvedTheme: 'dark' as const, setTheme };
}
