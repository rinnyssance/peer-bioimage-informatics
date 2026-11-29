import { useEffect, useState } from 'react';

export function useTheme() {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('peer-theme') === 'dark';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    document.body.classList.toggle('dark', dark);
    try {
      localStorage.setItem('peer-theme', dark ? 'dark' : 'light');
    } catch {
      /* Theme still works in memory. */
    }
  }, [dark]);
  return { dark, toggle: () => setDark((current) => !current) };
}
