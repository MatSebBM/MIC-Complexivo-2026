import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { applyTheme, getSavedTheme, resolveTheme, themes, type Theme } from '../lib/themes';

const ThemeContext = createContext<{ theme: Theme; choose: (theme: Theme) => void } | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => getSavedTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function choose(next: Theme) {
    setTheme(next);
    applyTheme(next);
  }

  return <ThemeContext.Provider value={{ theme, choose }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const preference = useContext(ThemeContext);
  const current = preference?.theme ?? getSavedTheme();
  const isDark = current.endsWith('-dark');
  const setDarkMode = (dark: boolean) => {
    if (!preference) return;
    const palette = current.replace(/-(light|dark)$/, '');
    preference.choose(resolveTheme(`${palette}-${dark ? 'dark' : 'light'}`));
  };
  return { theme: current, choose: preference?.choose, isDark, setDarkMode };
}

export function ThemeSwitcher() {
  const preference = useContext(ThemeContext);
  if (!preference) return null;

  return (
    <label className="theme-switcher">
      <span>
        <i className="pi pi-palette" aria-hidden="true" />
        Cambiar tema
      </span>
      <span className="theme-select">
        <select
          aria-label="Cambiar tema visual"
          value={preference.theme}
          onChange={(event) => preference.choose(resolveTheme(event.target.value))}
        >
          {themes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <i className="pi pi-angle-down" aria-hidden="true" />
      </span>
    </label>
  );
}
